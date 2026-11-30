import { json, redirectUri, userFromRequest, type YoutubeEnv } from "../../_shared/youtube";

export async function onRequest({request,env}:{request:Request;env:YoutubeEnv}) {
  if (request.method !== "POST") return json({error:"Method not allowed"},405);
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return json({error:"Tambahkan GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di Cloudflare Pages."},503);
  const user = await userFromRequest(request,env);
  if (!user) return json({error:"Sesi login Kubang Short tidak valid. Silakan masuk kembali."},401);
  const state = crypto.randomUUID() + "." + user.id;
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(env.GOOGLE_CLIENT_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature = await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(state));
  const sig = btoa(String.fromCharCode(...new Uint8Array(signature))).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
  const signedState = state + "." + sig;
  const params = new URLSearchParams({
    client_id:env.GOOGLE_CLIENT_ID,
    redirect_uri:redirectUri(request,env),
    response_type:"code",
    scope:"https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl https://www.googleapis.com/auth/yt-analytics.readonly",
    access_type:"offline",prompt:"consent",include_granted_scopes:"true",state:signedState,
  });
  return new Response(JSON.stringify({url:"https://accounts.google.com/o/oauth2/v2/auth?"+params.toString()}),{status:200,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","set-cookie":"kubang_youtube_state="+encodeURIComponent(signedState)+"; HttpOnly; Secure; SameSite=Lax; Path=/api/youtube/callback; Max-Age=600"}});
}
