type Env = {
  OPENAI_API_KEY?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export async function onRequest({ request, env }: { request: Request; env: Env }) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!env.OPENAI_API_KEY) return json({ error: "OPENAI_API_KEY belum tersedia di Cloudflare Pages." }, 503);

  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json({ error: "Silakan masuk kembali ke Kubang Short." }, 401);

  const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return json({ error: "Konfigurasi Supabase untuk verifikasi login belum lengkap." }, 503);

  const verified = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: { apikey: anonKey, authorization },
  });
  if (!verified.ok) return json({ error: "Sesi login tidak valid. Keluar lalu masuk kembali." }, 401);

  let input: { text?: string; title?: string };
  try {
    input = await request.json() as { text?: string; title?: string };
  } catch {
    return json({ error: "Permintaan thumbnail tidak valid." }, 400);
  }
  const source = String(input.text || input.title || "").trim().slice(0, 5000);
  if (!source) return json({ error: "Isi kata-kata bijak belum tersedia. Lengkapi detail video terlebih dahulu." }, 400);

  const prompt = [
    "Create a premium, emotionally compelling visual artwork for a vertical YouTube Shorts thumbnail for an Indonesian inspirational quote channel named Kubang Kata.",
    "Interpret the meaning and emotional tone of this Indonesian quote and create a single striking cinematic scene that communicates it instantly.",
    "Style: photorealistic cinematic photography, refined editorial art direction, rich natural lighting, strong focal subject, beautiful depth, tasteful contrast, premium color grading, visually memorable and emotionally resonant.",
    "Composition: portrait 2:3, designed to be center-cropped to 9:16; keep the key subject in the central safe area. Make the scene visually clear even at small mobile size.",
    "Do not render any text, letters, numbers, captions, typography, watermarks, logos, borders, or collage panels. Leave the lower-middle area visually calm enough for a short white quote overlay.",
    "Avoid generic stock-photo appearance, clutter, artificial-looking faces, and overly saturated colors.",
    "Indonesian quote context: " + source,
    "Video title: " + String(input.title || "").slice(0, 180),
  ].join("\n");

  try {
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { authorization: "Bearer " + env.OPENAI_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-image-2.5-sunburst",
        prompt,
        size: "1024x1536",
        quality: "medium",
        output_format: "png",
        n: 1,
      }),
    });
    const result = await response.json() as { data?: Array<{ b64_json?: string }>; error?: { message?: string } };
    if (!response.ok) {
      return json({ error: result.error?.message || "Layanan AI gagal membuat thumbnail." }, 502);
    }
    const image = result.data?.[0]?.b64_json;
    if (!image) return json({ error: "AI tidak mengembalikan gambar. Silakan coba lagi." }, 502);
    return json({ image });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Gagal menghubungi layanan AI." }, 502);
  }
}
