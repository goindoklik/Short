type Env = {
  OPENAI_API_KEY?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
};
type Category = "Kehidupan" | "Renungan" | "Bijak";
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
  const verified = await fetch(supabaseUrl + "/auth/v1/user", { headers: { apikey: anonKey, authorization } });
  if (!verified.ok) return json({ error: "Sesi login tidak valid. Keluar lalu masuk kembali." }, 401);

  let input: { text?: string; title?: string; category?: Category };
  try { input = await request.json() as { text?: string; title?: string; category?: Category }; }
  catch { return json({ error: "Permintaan metadata tidak valid." }, 400); }
  const source = String(input.text || input.title || "").trim().slice(0, 5000);
  if (!source) return json({ error: "Teks kata bijak belum tersedia." }, 400);
  const category: Category = input.category === "Renungan" || input.category === "Bijak" ? input.category : "Kehidupan";
  const playlist = category === "Bijak" ? "Kata Bijak" : category;

  const systemPrompt = [
    "Kamu adalah editor YouTube Shorts berbahasa Indonesia untuk kanal Kubang Kata.",
    "Kategori konten ini: " + category + ". Buat metadata yang benar-benar sesuai dengan kategori tersebut.",
    "Konten terdiri dari tujuh kutipan orisinal yang ditampilkan bergantian. Ambil benang merah dari seluruh kutipan, jangan hanya berfokus pada kutipan pertama.",
    "Jangan mengubah, menulis ulang, atau mengarang kutipan utama. Judul singkat, kuat, natural, dan tidak clickbait berlebihan.",
    "Deskripsi ringkas, hangat, mengajak penonton merenung, dan relevan dengan seluruh isi.",
    "Hashtag 3 sampai 5 item relevan, setiap item diawali # dan sertakan #Shorts.",
    "Tags 8 sampai 15 kata kunci relevan, dipisahkan koma, tanpa tanda #.",
    "Hanya kembalikan JSON valid dengan properti title, description, hashtags, tags. Semua properti berupa string."
  ].join(" ");
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: "Bearer " + env.OPENAI_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini", temperature: 0.7, response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: "Tujuh kata bijak (teks asli harus tetap dipertahankan):\n" + source }
        ]
      })
    });
    const result = await response.json() as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
    if (!response.ok) return json({ error: result.error?.message || "AI gagal membuat metadata video." }, 502);
    const raw = result.choices?.[0]?.message?.content;
    if (!raw) return json({ error: "AI tidak mengembalikan metadata." }, 502);
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const title = String(parsed.title || "").trim().slice(0, 100);
    const description = String(parsed.description || "").trim().slice(0, 5000);
    const hashtags = String(parsed.hashtags || "").trim().slice(0, 500);
    const tags = String(parsed.tags || "").trim().slice(0, 1000);
    if (!title || !description || !hashtags || !tags) return json({ error: "Hasil metadata AI belum lengkap. Silakan coba lagi." }, 502);
    return json({ title, description, hashtags, tags, playlist });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Gagal menghubungi layanan AI." }, 502);
  }
}
