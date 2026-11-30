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
  const quote = String(input.text || input.title || "").trim().slice(0, 1800);
  const title = String(input.title || "").trim().slice(0, 160);
  if (!quote) return json({ error: "Isi kata-kata bijak belum tersedia. Lengkapi detail video terlebih dahulu." }, 400);

  const prompt = [
    "Design one finished, high-impact YouTube Shorts cover poster for the Indonesian inspirational brand KUBANG KATA.",
    "IMPORTANT: This is a COMPLETE GRAPHIC DESIGN, not a background photo. Render the typography, graphic accents, brand name and artwork together as one polished image.",
    "VISUAL IDENTITY (keep consistent on every thumbnail): cinematic and emotional photography; bold editorial poster layout; deep navy or atmospheric sky tones balanced with warm golden light; strong white typography with thick dark shadow/outline; selective bright yellow highlight strokes and vivid red brush-stroke accents; premium contrast; layered depth; crisp, polished art direction.",
    "LAYOUT: vertical portrait poster, 2:3 canvas, composed to remain readable when center-cropped to 9:16. Strong clear hierarchy. Put a small elegant open-book symbol and the exact brand text 'Kubang Kata' near the top. Add a small category label 'Kata Bijak untuk Kehidupan' near the top opposite side. Place the quote prominently in the center in very large, highly legible Indonesian typography. Use red brush lettering for one short emotional transition phrase only if it improves the composition; use yellow highlight brush strokes behind the most important phrase. Add a small red brush-stroke brand ribbon near the bottom with the exact text 'KUBANG KATA'.",
    "QUOTE TEXT — reproduce the Indonesian wording faithfully, with correct spelling and punctuation. Do not translate, paraphrase, invent extra words, or add unrelated text. Break it into balanced short lines and emphasize only a few key words. If the quote is long, prioritize the complete main message while keeping every line readable; never use tiny text.",
    "The visual scene must be specifically inspired by the meaning of the quote, not a generic stock image. Use a compelling human subject or meaningful symbolic scene when appropriate. The artwork should feel emotionally moving and instantly understandable on a phone screen.",
    "No watermarks, no extra logos, no borders, no collage, no UI mockups, no random lettering. Correct Indonesian spelling is essential.",
    "EXACT QUOTE: " + quote,
    "VIDEO TITLE (context only, do not add unless useful): " + title,
  ].join("\n");

  try {
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { authorization: "Bearer " + env.OPENAI_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-image-2.5-sunburst",
        prompt,
        size: "1024x1536",
        quality: "high",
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
