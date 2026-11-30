export type YoutubeEnv = {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
export const supabaseUrl = (env: YoutubeEnv) => env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "";
export const anonKey = (env: YoutubeEnv) => env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
export const redirectUri = (request: Request, env: YoutubeEnv) => env.GOOGLE_REDIRECT_URI || new URL("/api/youtube/callback", request.url).toString();

export async function userFromRequest(request: Request, env: YoutubeEnv): Promise<{id:string;email?:string}|null> {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ") || !supabaseUrl(env) || !anonKey(env)) return null;
  const response = await fetch(supabaseUrl(env) + "/auth/v1/user", { headers: { apikey: anonKey(env), authorization } });
  if (!response.ok) return null;
  const user = await response.json() as {id?:string;email?:string};
  return user.id ? {id:user.id,email:user.email} : null;
}
export async function adminRequest(env: YoutubeEnv, path: string, init: RequestInit = {}) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY || !supabaseUrl(env)) throw new Error("Konfigurasi Supabase service role belum lengkap.");
  const response = await fetch(supabaseUrl(env) + "/rest/v1/" + path, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Supabase gagal (" + response.status + "): " + text.slice(0,400));
  return text ? JSON.parse(text) : null;
}
export async function googleAccessToken(env: YoutubeEnv, refreshToken: string): Promise<string> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method:"POST", headers:{"content-type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({
      client_id:env.GOOGLE_CLIENT_ID || "",
      client_secret:env.GOOGLE_CLIENT_SECRET || "",
      refresh_token:refreshToken,
      grant_type:"refresh_token",
    }),
  });
  const result = await response.json() as {access_token?:string;error_description?:string;error?:string};
  if (!response.ok || !result.access_token) throw new Error(result.error_description || result.error || "Gagal memperbarui akses Google.");
  return result.access_token;
}
export function missingGoogleConfig(env: YoutubeEnv) {
  return !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY || !supabaseUrl(env) || !anonKey(env);
}
