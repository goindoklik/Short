import { adminRequest, googleAccessToken, json, userFromRequest, type YoutubeEnv } from "../../_shared/youtube";

export async function onRequest({request,env}:{request:Request;env:YoutubeEnv}) {
  if(request.method!=="POST")return json({error:"Method not allowed"},405);
  const user=await userFromRequest(request,env);
  if(!user)return json({error:"Sesi login tidak valid. Silakan masuk kembali."},401);
  let input:{id?:string};
  try{input=await request.json() as {id?:string};}catch{return json({error:"Permintaan tidak valid."},400);}
  if(!input.id)return json({error:"ID Short wajib diisi."},400);
  try{
    const rows=await adminRequest(env,"shorts?user_id=eq."+encodeURIComponent(user.id)+"&id=eq."+encodeURIComponent(input.id)+"&select=id,title,description,hashtags,tags,stage,video_url,scheduled_at,youtube_video_id&limit=1") as Array<Record<string,unknown>>;
    const row=rows[0];
    if(!row)return json({error:"Short tidak ditemukan."},404);
    if(row.youtube_video_id)return json({error:"Video ini sudah pernah dikirim ke YouTube.",youtube_video_id:row.youtube_video_id,youtube_url:"https://www.youtube.com/watch?v="+row.youtube_video_id},409);
    if(!row.video_url || typeof row.video_url!=="string")return json({error:"File MP4 belum tersedia."},400);
    if(!row.scheduled_at || new Date(String(row.scheduled_at)).getTime()<=Date.now())return json({error:"Atur jadwal terbit pada waktu mendatang dan simpan jadwal terlebih dahulu."},400);
    const tokens=await adminRequest(env,"youtube_oauth_tokens?user_id=eq."+encodeURIComponent(user.id)+"&select=refresh_token&limit=1") as Array<{refresh_token:string}>;
    if(!tokens.length)return json({error:"Channel YouTube belum terhubung. Klik Hubungkan YouTube terlebih dahulu."},409);
    const accessToken=await googleAccessToken(env,tokens[0].refresh_token);
    const path=String(row.video_url).split("/").map(encodeURIComponent).join("/");
    const signedResponse=await fetch(env.SUPABASE_URL+"/storage/v1/object/sign/short-videos/"+path,{
      method:"POST",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":"application/json"},
      body:JSON.stringify({expiresIn:3600}),
    });
    const signedData=await signedResponse.json() as {signedURL?:string};
    if(!signedResponse.ok||!signedData.signedURL)throw new Error("Gagal menyiapkan file video dari penyimpanan.");
    const signedUrl=signedData.signedURL.startsWith("http")?signedData.signedURL:env.SUPABASE_URL+"/storage/v1"+signedData.signedURL;
    const fileResponse=await fetch(signedUrl);
    if(!fileResponse.ok||!fileResponse.body)throw new Error("File MP4 gagal dibaca dari penyimpanan.");
    const title=String(row.title||"Kubang Kata").slice(0,100);
    const description=[String(row.description||""),String(row.hashtags||"")].filter(Boolean).join("\n\n").slice(0,5000);
    const tags=String(row.tags||"").split(/[,\n]/).map(tag=>tag.trim()).filter(Boolean).slice(0,500);
    const metadata={snippet:{title,description,tags,categoryId:"22"},status:{privacyStatus:"private",publishAt:new Date(String(row.scheduled_at)).toISOString(),selfDeclaredMadeForKids:false}};
    const init=await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",{
      method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":"application/json; charset=UTF-8","x-upload-content-type":"video/mp4",...(fileResponse.headers.get("content-length")?{"x-upload-content-length":fileResponse.headers.get("content-length")!}:{})},
      body:JSON.stringify(metadata),
    });
    if(!init.ok){const detail=await init.text();throw new Error("YouTube menolak permintaan upload ("+init.status+"): "+detail.slice(0,500));}
    const uploadUrl=init.headers.get("location");
    if(!uploadUrl)throw new Error("YouTube tidak memberikan alamat upload.");
    const uploaded=await fetch(uploadUrl,{method:"PUT",headers:{"content-type":"video/mp4",...(fileResponse.headers.get("content-length")?{"content-length":fileResponse.headers.get("content-length")!}:{})},body:fileResponse.body});
    const result=await uploaded.json().catch(async()=>({error:await uploaded.text()})) as {id?:string;error?:{message?:string}|string};
    if(!uploaded.ok||!result.id)throw new Error(typeof result.error==="string"?result.error:result.error?.message||"Upload ke YouTube gagal.");
    const videoUrl="https://www.youtube.com/watch?v="+result.id;
    await adminRequest(env,"shorts?id=eq."+encodeURIComponent(String(row.id))+"&user_id=eq."+encodeURIComponent(user.id),{
      method:"PATCH",headers:{Prefer:"return=minimal"},
      body:JSON.stringify({youtube_video_id:result.id,youtube_url:videoUrl,youtube_uploaded_at:new Date().toISOString(),stage:"Terjadwal",updated_at:new Date().toISOString()}),
    });
    return json({success:true,youtube_video_id:result.id,youtube_url:videoUrl,scheduled_at:row.scheduled_at});
  }catch(error){return json({error:error instanceof Error?error.message:"Upload ke YouTube gagal."},502);}
}
