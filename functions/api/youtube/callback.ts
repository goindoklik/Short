import { adminRequest, json, redirectUri, type YoutubeEnv } from "../../_shared/youtube";

export async function onRequest({request,env}:{request:Request;env:YoutubeEnv}) {
  if (request.method !== "GET") return json({error:"Method not allowed"},405);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|; )kubang_youtube_state=([^;]+)/);
  const saved = match ? decodeURIComponent(match[1]) : "";
  const clearCookie = "kubang_youtube_state=; HttpOnly; Secure; SameSite=Lax; Path=/api/youtube/callback; Max-Age=0";
  const fail = (message:string,status=400) => {
    const response = new Response(message,{status,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
    response.headers.append("set-cookie",clearCookie);
    return response;
  };
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail("Konfigurasi Google OAuth belum lengkap.",503);
  if (!code || !state || !saved || state!==saved) return fail("Verifikasi OAuth gagal. Silakan ulangi koneksi.");
  const parts = state.split(".");
  if (parts.length!==3) return fail("State OAuth tidak valid.");
  const unsigned = parts[0]+"."+parts[1];
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(env.GOOGLE_CLIENT_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const signature = Uint8Array.from(atob(parts[2].replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-parts[2].length%4)%4)),c=>c.charCodeAt(0));
  if (!await crypto.subtle.verify("HMAC",key,signature,new TextEncoder().encode(unsigned))) return fail("Tanda tangan OAuth tidak valid.");
  const userId = parts[1];
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token",{
      method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:redirectUri(request,env),grant_type:"authorization_code"}),
    });
    const tokens = await tokenResponse.json() as {refresh_token?:string;access_token?:string;error_description?:string;error?:string};
    if (!tokenResponse.ok || !tokens.access_token) return fail(tokens.error_description||tokens.error||"Google gagal memberikan token.",502);
    const existing = await adminRequest(env,"youtube_oauth_tokens?user_id=eq."+encodeURIComponent(userId)+"&select=refresh_token&limit=1") as Array<{refresh_token:string}>;
    const refreshToken = tokens.refresh_token || existing[0]?.refresh_token;
    if (!refreshToken) return fail("Google tidak mengirim refresh token. Cabut akses Kubang Short di akun Google lalu hubungkan kembali.",502);
    const channelResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet,id&mine=true",{headers:{authorization:"Bearer "+tokens.access_token}});
    const channelData = await channelResponse.json() as {items?:Array<{id:string;snippet?:{title?:string}}>};
    const channel = channelData.items?.[0];
    await adminRequest(env,"youtube_oauth_tokens?on_conflict=user_id",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},
      body:JSON.stringify({user_id:userId,refresh_token:refreshToken,channel_id:channel?.id||null,channel_title:channel?.snippet?.title||null,updated_at:new Date().toISOString()}),
    });
    const response = Response.redirect(new URL("/shorts/?youtube=connected",request.url).toString(),302);
    response.headers.append("set-cookie",clearCookie);
    return response;
  } catch(error) { return fail(error instanceof Error?error.message:"Gagal menyimpan koneksi YouTube.",500); }
}
