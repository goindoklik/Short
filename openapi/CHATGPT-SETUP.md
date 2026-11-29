# Kubang Short — koneksi ChatGPT

## Endpoint tahap pertama
- Base URL: https://kubangshort.pages.dev
- Endpoint: /api/shorts
- OpenAPI: https://raw.githubusercontent.com/goindoklik/Short/main/openapi/kubang-short.yaml

## Cloudflare Pages secrets
Atur di Cloudflare Dashboard → Workers & Pages → web project `kubangshort` → Settings → Variables and Secrets. Tambahkan sebagai **secrets**:
- `KUBANG_CHAT_TOKEN`: token acak panjang khusus untuk ChatGPT Actions (jangan kirim token ke chat).
- `SUPABASE_SERVICE_ROLE_KEY`: service_role key dari Supabase Project Settings → API Keys. Jangan pernah memasukkannya ke frontend.
Tambahkan sebagai variable:
- `SUPABASE_URL`: https://qkcxpcsgisfoakhdseom.supabase.co
- `KUBANG_USER_ID`: UUID akun pemilik Shorts, ambil dari Supabase Dashboard → Authentication → Users.

Setelah menyimpan, redeploy Cloudflare Pages agar Functions menerima konfigurasi.

## Cakupan API
- GET /api/shorts: daftar Shorts; mengembalikan signed download URL sementara untuk MP4.
- GET /api/shorts?id={uuid}: detail satu Short.
- POST /api/shorts: membuat metadata Short baru.
- PATCH /api/shorts?id={uuid}: mengubah judul, deskripsi, hashtag, tag, status, jadwal, dan catatan.
- DELETE /api/shorts?id={uuid}: menghapus metadata dan file MP4; wajib body {"confirm":true}.

Semua query dibatasi ke satu `KUBANG_USER_ID`. Penghapusan memerlukan konfirmasi eksplisit.

## Batasan tahap pertama
API ini belum merender video dari teks, musik, dan background. Editor yang ada masih merender di browser. Tahap render jarak jauh memerlukan penyimpanan asset cloud dan layanan worker FFmpeg terpisah. Publikasi YouTube juga memerlukan OAuth/API YouTube yang belum disambungkan.
