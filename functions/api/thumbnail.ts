type Env = {
  OPENAI_API_KEY?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  KUBANG_USER_ID?: string;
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
  const verifiedUser = await verified.json() as { id?: string };
  if (!env.KUBANG_USER_ID || verifiedUser.id !== env.KUBANG_USER_ID) return json({ error: "Akses pembuatan thumbnail hanya tersedia untuk akun pemilik Kubang Short." }, 403);

  let input: { text?: string; title?: string };
  try {
    input = await request.json() as { text?: string; title?: string };
  } catch {
    return json({ error: "Permintaan thumbnail tidak valid." }, 400);
  }
  const quote = String(input.text || input.title || "").trim().slice(0, 1800);
  const title = String(input.title || "").trim().slice(0, 160);
  if (!quote) return json({ error: "Isi kata-kata bijak belum tersedia. Lengkapi detail video terlebih dahulu." }, 400);

  // Randomize the art direction on every request while preserving Kubang Kata's brand identity.
  const directions = [
    "SCENE: a lone person standing on a quiet mountain ridge at sunrise, wide cinematic landscape, tiny human silhouette, hopeful atmosphere. COMPOSITION: subject on the left third, quote in a clean editorial block on the right.",
    "SCENE: a close cinematic portrait beside a rain-streaked window, soft reflections and intimate emotion. COMPOSITION: close-up subject on the right, quote on the left with generous negative space.",
    "SCENE: a winding road through a misty forest with a bright opening in the distance, symbolic journey and resilience. COMPOSITION: strong central vanishing point, quote arranged in bold stacked lines.",
    "SCENE: an elderly person looking toward a warm sunset, contemplative and deeply human. COMPOSITION: cinematic wide shot with subject in the lower-right area and quote across the upper-left.",
    "SCENE: a single tree standing against dramatic moving clouds after a storm, symbolic strength and renewal. COMPOSITION: minimalist poster with large typography and dramatic sky as negative space.",
    "SCENE: a quiet seashore at blue hour with gentle waves and a distant figure, reflective and peaceful. COMPOSITION: asymmetrical editorial layout, quote aligned to the upper center.",
    "SCENE: hands gently holding a small glowing light in a dark atmospheric setting, symbolic hope and gratitude. COMPOSITION: close detail in the lower half, quote in a strong upper block.",
    "SCENE: a beautiful old street at golden hour with a person walking away, nostalgic and cinematic. COMPOSITION: layered depth, diagonal leading lines, quote in a bold vertical text panel."
  ];
  const palettes = [
    "COLOR PALETTE: emerald green, muted teal, and warm amber highlights.",
    "COLOR PALETTE: midnight blue, silver mist, and soft ivory light.",
    "COLOR PALETTE: burnt orange, charcoal black, and pale gold.",
    "COLOR PALETTE: deep burgundy, dusty rose, and warm cream.",
    "COLOR PALETTE: forest green, bronze, and pale sunrise yellow.",
    "COLOR PALETTE: indigo, lavender haze, and cool white.",
    "COLOR PALETTE: earth brown, copper, and soft sunset peach.",
    "COLOR PALETTE: slate blue, sand beige, and bright golden light."
  ];
  const layouts = [
    "TYPOGRAPHY LAYOUT: oversized left-aligned quote with one key phrase highlighted.",
    "TYPOGRAPHY LAYOUT: centered dramatic headline with varied line sizes and generous spacing.",
    "TYPOGRAPHY LAYOUT: editorial split layout with a narrow vertical accent bar and quote block.",
    "TYPOGRAPHY LAYOUT: bold stacked typography with a large opening phrase and compact supporting lines.",
    "TYPOGRAPHY LAYOUT: asymmetric magazine-cover typography with strong negative space."
  ];
  const randomIndex = (length: number) => crypto.getRandomValues(new Uint32Array(1))[0] % length;
  const direction = directions[randomIndex(directions.length)];
  const palette = palettes[randomIndex(palettes.length)];
  const layout = layouts[randomIndex(layouts.length)];

  const prompt = [
    "Design one finished, premium, emotionally compelling YouTube Shorts cover poster for the Indonesian inspirational brand KUBANG KATA.",
    "IMPORTANT: Create a genuinely new visual concept for this request. Do not reuse a previous thumbnail composition. The visual scene, camera framing, color palette, and typography layout must follow the creative directions below.",
    "BRAND IDENTITY: Keep the exact brand name 'Kubang Kata' visible and recognizable. Use refined editorial typography, high contrast, polished cinematic art direction, and a small tasteful red or yellow brand accent. The overall style must feel premium, not like a repetitive template.",
    direction,
    palette,
    layout,
    "FORMAT: vertical portrait poster, 2:3 canvas, composed to remain readable when center-cropped to 9:16. Integrate a small elegant open-book symbol and the exact brand text 'Kubang Kata' near the top or in a tasteful brand area. Add the small category label 'Kata Bijak untuk Kehidupan' only if it fits cleanly. Place the quote prominently in highly legible Indonesian typography. Add a small discreet 'KUBANG KATA' brand signature near the bottom.",
    "QUOTE TEXT — reproduce the Indonesian wording faithfully, with correct spelling and punctuation. Do not translate, paraphrase, invent extra words, or add unrelated text. Break it into balanced short lines and emphasize only a few key words. If the quote is long, prioritize readability without making the text tiny.",
    "The visual scene must be specifically inspired by the meaning of the quote, not a generic stock image. Avoid repeating the same person, scenery, camera angle, or layout across generations. Make the result emotionally moving and instantly understandable on a phone screen.",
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
