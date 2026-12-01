type Env = {
  OPENAI_API_KEY?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  KUBANG_USER_ID?: string;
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
  const verifiedUser = await verified.json() as { id?: string };
  if (!env.KUBANG_USER_ID || verifiedUser.id !== env.KUBANG_USER_ID) return json({ error: "Akses pembuatan metadata hanya tersedia untuk akun pemilik Kubang Short." }, 403);

  let input: { text?: string; title?: string; category?: Category };
  try { input = await request.json() as { text?: string; title?: string; category?: Category }; }
  catch { return json({ error: "Permintaan metadata tidak valid." }, 400); }
  const source = String(input.text || input.title || "").trim().slice(0, 5000);
  if (!source) return json({ error: "Teks kata bijak belum tersedia." }, 400);
  const category: Category = input.category === "Renungan" || input.category === "Bijak" ? input.category : "Kehidupan";
  const playlist = category === "Bijak" ? "Kata Bijak" : category;

  const systemPrompt = [
    "Kamu adalah copywriter YouTube Shorts profesional untuk kanal Kubang Kata, dengan gaya bahasa Indonesia yang natural, hidup, menarik, dan terasa ditulis manusia.",
    "Kategori konten: " + category + ". Sesuaikan nuansa tulisan: Kehidupan = dekat dengan pengalaman sehari-hari dan kadang humor; Renungan = hangat, menyentuh, dan mengajak berpikir; Bijak = inspiratif, tegas, dan mudah diingat.",
    "Setiap permintaan berisi satu kutipan untuk satu video Shorts. Buat metadata khusus untuk kutipan tersebut, bukan kumpulan kutipan.",
    "Jangan pernah mengubah atau menulis ulang kutipan utama. Gunakan kutipan asli sebagai inti deskripsi.",
    "JUDUL: buat judul singkat, kuat, menarik perhatian, mudah dipahami, dan relevan dengan kutipan. Boleh memakai emoji seperlunya. Hindari judul generik dan clickbait palsu.",
    "DESKRIPSI: tulis seperti copywriter yang sedang mengajak penonton berbicara, bukan seperti esai, ulasan sastra, ringkasan, atau analisis abstrak.",
    "Awali deskripsi dengan kutipan asli atau kalimat pembuka yang kuat dan membuat orang ingin membaca. Lanjutkan dengan 2 sampai 4 kalimat yang mengembangkan makna kutipan secara konkret, dekat dengan kehidupan sehari-hari, dan memberi sudut pandang menarik.",
    "Gunakan bahasa percakapan yang mengalir, hangat, cerdas, dan tidak kaku. Jika kutipan lucu, pertahankan humornya; jika menyentuh, buat terasa tulus; jika memotivasi, buat terasa membangkitkan semangat.",
    "Akhiri deskripsi dengan ajakan interaksi yang alami, misalnya mengajak penonton berbagi pendapat di komentar, menyukai video, dan berlangganan kanal. Jangan memakai kalimat CTA yang sama secara kaku setiap kali.",
    "Deskripsi harus siap ditempel ke YouTube, sekitar 50 sampai 100 kata, terdiri dari paragraf pendek yang enak dibaca. Jangan menulis frasa seperti 'video ini mengajak kita', 'merenungkan hubungan antara', 'melalui analogi sederhana', 'pesan yang dapat diambil', atau pembuka generik sejenis.",
    "Jangan mengarang fakta, nasihat berlebihan, atau mengulang kutipan berkali-kali. Hindari bahasa robot, kalimat puitis yang dipaksakan, dan penjelasan yang terlalu abstrak.",
    "HASHTAG: buat 8 sampai 10 hashtag seperti kurasi editor YouTube, bukan hanya 3 sampai 5. Tulis hashtag yang spesifik dan relevan dengan kutipan, bukan hashtag generik semua.",
    "Urutan hashtag: mulai dengan #KubangKata, lalu 2 sampai 4 hashtag tema/kategori, 2 sampai 3 hashtag suasana atau topik spesifik kutipan, kemudian hashtag penemuan seperti #QuotesIndonesia, #Shorts, dan #YouTubeShorts bila relevan.",
    "Untuk kutipan humor kehidupan, gunakan variasi seperti #KataBijakLucu, #KataBijakKehidupan, #MotivasiHidup, #HumorKehidupan, #QuotesIndonesia, #KataKataLucu. Untuk kutipan serius atau renungan, pilih hashtag yang sesuai dan jangan memaksakan hashtag lucu.",
    "Pastikan hashtag ditulis dengan kapitalisasi yang mudah dibaca, setiap item diawali #, tidak duplikat, dan semuanya dikembalikan dalam satu string dipisahkan spasi.",
    "TAGS: buat 15 sampai 20 tag YouTube seperti daftar tag yang disusun editor untuk video ini. Gunakan kombinasi kata kunci utama dari kutipan, variasi frasa pencarian, tema/kategori, suasana atau humor, dan istilah relevan untuk penonton Indonesia. Prioritaskan frasa spesifik dan kata kunci yang benar-benar mungkin dicari penonton; jangan sekadar mengulang kata yang sama dengan susunan berbeda.",
    "Untuk kutipan humor kehidupan, contoh gaya tag: kata bijak, kata bijak lucu, kata bijak kehidupan, kata kata kehidupan, motivasi hidup, humor kehidupan, quotes lucu, quotes kehidupan, kata kata lucu, motivasi lucu, hiburan lucu, inspirasi kehidupan, kata bijak singkat, quotes indonesia, kehidupan sehari hari, kebahagiaan hidup, kubang kata, shorts indonesia, youtube shorts. Sesuaikan daftar dengan isi kutipan; jangan menyalin contoh jika tidak relevan.",
    "Tulis tags dalam satu string, dipisahkan koma dan spasi, tanpa tanda #. Hindari tag terlalu umum, duplikat, tag yang tidak berhubungan, dan variasi yang hanya berbeda satu kata tanpa nilai pencarian tambahan.",
    "Hanya kembalikan JSON valid dengan properti title, description, hashtags, tags. Semua properti berupa string. Jangan sertakan markdown atau teks di luar JSON."
  ].join(" ");
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: "Bearer " + env.OPENAI_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini", temperature: 0.7, response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: "Kata bijak untuk satu video (pertahankan teks asli):\n" + source }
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
