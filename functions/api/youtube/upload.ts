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
    const rows=await adminRequest(env,"shorts?user_id=eq."+encodeURIComponent(user.id)+"&id=eq."+encodeURIComponent(input.id)+"&select=id,title,description,hashtags,tags,video_url,scheduled_at,youtube_video_id&limit=1") as Array<Record<string,unknown>>;
    const row=rows[0];
    if(!row) return json({error:"Short tidak ditemukan."},404);
    if(row.youtube_video_id) return json({error:"Video ini sudah pernah dikirim ke YouTube.",youtube_video_id:row.youtube_video_id,youtube_url:"https://www.youtube.com/watch?v="+row.youtube_video_id},409);
    if(typeof row.video_url!=="string"||!row.video_url) return json({error:"File MP4 belum tersedia."},400);
    if(!row.scheduled_at||new Date(String(row.scheduled_at)).getTime()<=Date.now()) return json({error:"Atur jadwal terbit pada waktu mendatang dan simpan jadwal terlebih dahulu."},400);

    const tokens=await adminRequest(env,"youtube_oauth_tokens?user_id=eq."+encodeURIComponent(user.id)+"&select=refresh_token&limit=1") as Array<{refresh_token:string}>;
    if(!tokens.length) return json({error:"Channel YouTube belum terhubung. Klik Hubungkan YouTube terlebih dahulu."},409);
    const accessToken=await googleAccessToken(env,tokens[0].refresh_token);

    const storagePath=row.video_url.split("/").map(encodeURIComponent).join("/");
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
    const tags=String(row.tags||"").split(/[,\n]/).map(tag=>tag.trim()).filter(Boolean).slice(0,500);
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

    const videoUrl="https://www.youtube.com/watch?v="+result.id;
    await adminRequest(env,"shorts?id=eq."+encodeURIComponent(String(row.id))+"&user_id=eq."+encodeURIComponent(user.id),{
      method:"PATCH",
      headers:{Prefer:"return=minimal"},
      body:JSON.stringify({youtube_video_id:result.id,youtube_url:videoUrl,youtube_uploaded_at:new Date().toISOString(),stage:"Terjadwal",updated_at:new Date().toISOString()}),
    });
    return json({success:true,youtube_video_id:result.id,youtube_url:videoUrl,scheduled_at:row.scheduled_at});
  } catch(error) {
    return json({error:error instanceof Error?error.message:"Upload ke YouTube gagal."},502);
  }
}
