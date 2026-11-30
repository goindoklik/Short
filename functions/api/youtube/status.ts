import { adminRequest, json, userFromRequest, type YoutubeEnv } from "../../_shared/youtube";

export async function onRequest({request,env}:{request:Request;env:YoutubeEnv}) {
  if (request.method!=="GET") return json({error:"Method not allowed"},405);
  const user=await userFromRequest(request,env);
  if(!user)return json({error:"Sesi login tidak valid."},401);
  try{
    const rows=await adminRequest(env,"youtube_oauth_tokens?user_id=eq."+encodeURIComponent(user.id)+"&select=channel_title,channel_id&limit=1") as Array<{channel_title:string|null;channel_id:string|null}>;
    return json({connected:!!rows.length,channel_title:rows[0]?.channel_title||null,channel_id:rows[0]?.channel_id||null});
  }catch(error){return json({error:error instanceof Error?error.message:"Gagal memeriksa koneksi."},500);}
}
