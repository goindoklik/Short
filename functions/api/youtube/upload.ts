import { adminRequest, googleAccessToken, json, supabaseUrl, userFromRequest, type YoutubeEnv } from "../../_shared/youtube";

export async function onRequest({request,env}:{request:Request;env:YoutubeEnv}) {
  if(request.method!=="POST") return json({error:"Method not allowed"},405);
  const user=await userFromRequest(request,env);
  if(!user) return json({error:"Sesi login tidak valid. Silakan masuk kembali."},401);
  let input:{id?:string};
  try { input=await request.json() as {id?:string}; } catch { return json({error:"Permintaan tidak valid."},400); }
  if(!input.id) return json({error:"ID Short wajib diisi."},400);
  const baseUrl=supabaseUrl(env);
  const serviceKey=env.SUPABASE_SERVICE_ROLE_KEY;
  if(!baseUrl||!serviceKey) return json({error:"Konfigurasi Supabase server belum lengkap."},503);

  try {
    const rows=await adminRequest(env,"shorts?user_id=eq."+encodeURIComponent(user.id)+"&id=eq."+encodeURIComponent(input.id)+"&select=id,title,description,hashtags,tags,video_url,thumbnail_url,scheduled_at,youtube_video_id,playlist&limit=1") as Array<Record<string,unknown>>;
    const row=rows[0];
    if(!row) return json({error:"Short tidak ditemukan."},404);
    const existingVideoId=typeof row.youtube_video_id==="string"?row.youtube_video_id:"";
    if(!existingVideoId&&(!row.scheduled_at||new Date(String(row.scheduled_at)).getTime()<=Date.now())) return json({error:"Atur jadwal terbit pada waktu mendatang dan simpan jadwal terlebih dahulu."},400);
    if(!existingVideoId&&(typeof row.video_url!=="string"||!row.video_url)) return json({error:"File MP4 belum tersedia."},400);
    if(existingVideoId&&(!row.thumbnail_url||typeof row.thumbnail_url!=="string")) return json({error:"Thumbnail belum dibuat. Buat Thumbnail AI terlebih dahulu."},400);

    const tokens=await adminRequest(env,"youtube_oauth_tokens?user_id=eq."+encodeURIComponent(user.id)+"&select=refresh_token&limit=1") as Array<{refresh_token:string}>;
    if(!tokens.length) return json({error:"Channel YouTube belum terhubung. Klik Hubungkan YouTube terlebih dahulu."},409);
    const accessToken=await googleAccessToken(env,tokens[0].refresh_token);

    let videoId=existingVideoId;
    if(!videoId) {
      const storagePath=String(row.video_url).split("/").map(encodeURIComponent).join("/");
      const signedResponse=await fetch(baseUrl+"/storage/v1/object/sign/short-videos/"+storagePath,{
        method:"POST",
        headers:new Headers({apikey:serviceKey,authorization:"Bearer "+serviceKey,"content-type":"application/json"}),
        body:JSON.stringify({expiresIn:3600}),
      });
      const signedData=await signedResponse.json() as {signedURL?:string};
      if(!signedResponse.ok||!signedData.signedURL) throw new Error("Gagal menyiapkan file MP4 dari penyimpanan.");
      const signedUrl=signedData.signedURL.startsWith("http")?signedData.signedURL:baseUrl+"/storage/v1"+signedData.signedURL;
      const fileResponse=await fetch(signedUrl);
      if(!fileResponse.ok||!fileResponse.body) throw new Error("File MP4 gagal dibaca dari penyimpanan.");

      const title=String(row.title||"Kubang Kata").slice(0,100);
      const description=[String(row.description||""),String(row.hashtags||"")].filter(Boolean).join("\n\n").slice(0,5000);
      const tags:string[]=[];
      let tagCharacters=0;
      for(const value of String(row.tags||"").split(/[，,\\n]/)){
        const tag=value.trim();
        if(!tag)continue;
        const added=tag.length+(tags.length?1:0);
        if(tagCharacters+added>500)break;
        tags.push(tag);
        tagCharacters+=added;
      }
      const metadata={
        snippet:{title,description,tags,categoryId:"22"},
        status:{privacyStatus:"private",publishAt:new Date(String(row.scheduled_at)).toISOString(),selfDeclaredMadeForKids:false},
      };
      const contentLength=fileResponse.headers.get("content-length");
      const init=await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",{
        method:"POST",
        headers:{
          authorization:"Bearer "+accessToken,
          "content-type":"application/json; charset=UTF-8",
          "x-upload-content-type":"video/mp4",
          ...(contentLength?{"x-upload-content-length":contentLength}:{}),
        },
        body:JSON.stringify(metadata),
      });
      if(!init.ok) throw new Error("YouTube menolak permintaan upload ("+init.status+"): "+(await init.text()).slice(0,500));
      const uploadUrl=init.headers.get("location");
      if(!uploadUrl) throw new Error("YouTube tidak memberikan alamat upload.");
      const uploaded=await fetch(uploadUrl,{method:"PUT",headers:{"content-type":"video/mp4"},body:fileResponse.body});
      const responseText=await uploaded.text();
      let result:{id?:string;error?:{message?:string}|string}={};
      try { result=JSON.parse(responseText) as typeof result; } catch { result={error:responseText}; }
      if(!uploaded.ok||!result.id) throw new Error(typeof result.error==="string"?result.error:result.error?.message||"Upload ke YouTube gagal.");
      videoId=result.id;
      const videoUrl="https://www.youtube.com/watch?v="+videoId;
      await adminRequest(env,"shorts?id=eq."+encodeURIComponent(String(row.id))+"&user_id=eq."+encodeURIComponent(user.id),{
        method:"PATCH",headers:{Prefer:"return=minimal"},
        body:JSON.stringify({youtube_video_id:videoId,youtube_url:videoUrl,youtube_uploaded_at:new Date().toISOString(),stage:"Terjadwal",updated_at:new Date().toISOString()}),
      });
    }

    let thumbnailUploaded=false;
    let thumbnailWarning="";
    if(row.thumbnail_url&&typeof row.thumbnail_url==="string") {
      try {
        const thumbPath=row.thumbnail_url.split("/").map(encodeURIComponent).join("/");
        const thumbSigned=await fetch(baseUrl+"/storage/v1/object/sign/short-thumbnails/"+thumbPath,{
          method:"POST",
          headers:new Headers({apikey:serviceKey,authorization:"Bearer "+serviceKey,"content-type":"application/json"}),
          body:JSON.stringify({expiresIn:600}),
        });
        const thumbData=await thumbSigned.json() as {signedURL?:string};
        if(!thumbSigned.ok||!thumbData.signedURL) throw new Error("Gagal menyiapkan file thumbnail.");
        const thumbUrl=thumbData.signedURL.startsWith("http")?thumbData.signedURL:baseUrl+"/storage/v1"+thumbData.signedURL;
        const thumbFile=await fetch(thumbUrl);
        if(!thumbFile.ok) throw new Error("File thumbnail tidak dapat dibaca.");
        const imageBytes=await thumbFile.arrayBuffer();
        if(imageBytes.byteLength>50*1024*1024) throw new Error("Ukuran thumbnail melebihi batas YouTube 50 MB.");
        let processingStatus="";
        for(let attempt=0;attempt<6;attempt++){
          const processing=await fetch("https://www.googleapis.com/youtube/v3/videos?part=processingDetails&id="+encodeURIComponent(videoId),{headers:{authorization:"Bearer "+accessToken}});
          if(!processing.ok) throw new Error("Gagal memeriksa status pemrosesan video YouTube.");
          const processingData=await processing.json() as {items?:Array<{processingDetails?:{processingStatus?:string}}>};
          processingStatus=processingData.items?.[0]?.processingDetails?.processingStatus||"";
          if(processingStatus==="succeeded") break;
          if(processingStatus==="failed") throw new Error("YouTube gagal memproses video, thumbnail belum dapat dipasang.");
          if(attempt<5) await new Promise(resolve=>setTimeout(resolve,3000));
        }
        if(processingStatus!=="succeeded") throw new Error("Video sudah terkirim, tetapi masih diproses YouTube. Tunggu sebentar lalu klik Kirim Thumbnail untuk mencoba lagi.");
        const thumbResponse=await fetch("https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId="+encodeURIComponent(videoId)+"&uploadType=media",{
          method:"POST",
          headers:{authorization:"Bearer "+accessToken,"content-type":"image/png"},
          body:imageBytes,
        });
        if(!thumbResponse.ok) throw new Error("YouTube menolak thumbnail ("+thumbResponse.status+"): "+(await thumbResponse.text()).slice(0,350));
        thumbnailUploaded=true;
      } catch(error) {
        thumbnailWarning=error instanceof Error?error.message:"Thumbnail gagal dikirim.";
      }
    } else {
      thumbnailWarning="Video terkirim, tetapi thumbnail belum dibuat di Daftar Short.";
    }
    let playlistAdded=false;
    let playlistWarning="";
    const playlistName=typeof row.playlist==="string"?row.playlist:"";
    if(playlistName) {
      try {
        const listResponse=await fetch("https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=50",{headers:{authorization:"Bearer "+accessToken}});
        const listData=await listResponse.json() as {items?:Array<{id:string;snippet?:{title?:string}}>;error?:{message?:string}};
        if(!listResponse.ok) throw new Error(listData.error?.message||"Gagal membaca playlist channel YouTube.");
        const target=listData.items?.find(item=>item.snippet?.title?.trim().toLocaleLowerCase()===playlistName.trim().toLocaleLowerCase());
        if(!target) {
          playlistWarning="Playlist \""+playlistName+"\" belum ditemukan di channel YouTube. Buat playlist dengan nama yang sama, lalu klik Kirim Thumbnail & Playlist untuk menambahkan video."; 
        } else {
          let pageToken="";
          let alreadyInPlaylist=false;
          do {
            const params=new URLSearchParams({part:"snippet",playlistId:target.id,maxResults:"50"});
            if(pageToken)params.set("pageToken",pageToken);
            const existingResponse=await fetch("https://www.googleapis.com/youtube/v3/playlistItems?"+params.toString(),{headers:{authorization:"Bearer "+accessToken}});
            const existingData=await existingResponse.json() as {items?:Array<{snippet?:{resourceId?:{videoId?:string}}}>;nextPageToken?:string;error?:{message?:string}};
            if(!existingResponse.ok)throw new Error(existingData.error?.message||"Gagal memeriksa isi playlist YouTube.");
            alreadyInPlaylist=!!existingData.items?.some(item=>item.snippet?.resourceId?.videoId===videoId);
            pageToken=alreadyInPlaylist?"":(existingData.nextPageToken||"");
          } while(pageToken);
          if(!alreadyInPlaylist) {
            const addResponse=await fetch("https://www.googleapis.com/youtube/v3/playlistItems?part=snippet",{method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":"application/json"},body:JSON.stringify({snippet:{playlistId:target.id,resourceId:{kind:"youtube#video",videoId}}})});
            const addData=await addResponse.json() as {id?:string;error?:{message?:string}};
            if(!addResponse.ok||!addData.id)throw new Error(addData.error?.message||"YouTube gagal menambahkan video ke playlist.");
          }
          playlistAdded=true;
        }
      } catch(error) {
        playlistWarning=error instanceof Error?error.message:"Gagal menambahkan video ke playlist YouTube.";
      }
    }
    return json({success:true,youtube_video_id:videoId,youtube_url:"https://www.youtube.com/watch?v="+videoId,scheduled_at:row.scheduled_at,thumbnail_uploaded:thumbnailUploaded,thumbnail_warning:thumbnailWarning||undefined,playlist_added:playlistAdded,playlist_warning:playlistWarning||undefined});
  } catch(error) {
    return json({error:error instanceof Error?error.message:"Upload ke YouTube gagal."},502);
  }
}
