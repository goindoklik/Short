interface Env {
  AI_ERA_API_KEY?: string;
  KUBANG_USER_ID?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
  params: Record<string, string | string[]>;
}

const API_BASE = "https://api.ai-era.id/v1/studio";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const authorization = request.headers.get("authorization") || "";
  const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!authorization.startsWith("Bearer ") || !supabaseUrl || !anonKey) {
    return json({ error: "Silakan masuk ke Kubang Short terlebih dahulu." }, 401);
  }
  if (!env.KUBANG_USER_ID) return json({ error: "KUBANG_USER_ID belum dikonfigurasi di Cloudflare." }, 503);
  const verified = await fetch(supabaseUrl + "/auth/v1/user", { headers: { apikey: anonKey, authorization } });
  if (!verified.ok) return json({ error: "Sesi login tidak valid. Silakan masuk kembali." }, 401);
  const verifiedUser = await verified.json() as { id?: string };
  if (verifiedUser.id !== env.KUBANG_USER_ID) return json({ error: "Akses AI Era hanya tersedia untuk akun pemilik Kubang Short." }, 403);
  const key = env.AI_ERA_API_KEY;

  if (!key) {
    return json({ error: "AI Era API belum dikonfigurasi di Cloudflare Pages Secrets." }, 503);
  }

  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/aiera\/?/, "").split("/").filter(Boolean);
  const method = request.method.toUpperCase();

  let upstreamPath = "";
  let upstreamMethod = method;
  let body: string | undefined;

  if (parts.length === 1 && parts[0] === "balance" && method === "GET") {
    upstreamPath = "/balance";
  } else if (parts.length === 1 && parts[0] === "models" && method === "GET") {
    upstreamPath = "/models";
    const kind = url.searchParams.get("kind");
    if (kind === "video" || kind === "image") upstreamPath += "?kind=" + kind;
  } else if (parts.length === 1 && parts[0] === "estimate" && method === "POST") {
    upstreamPath = "/estimate";
  } else if (parts.length === 1 && parts[0] === "videos" && method === "POST") {
    upstreamPath = "/videos";
  } else if (parts.length === 2 && parts[0] === "requests" && method === "GET") {
    const requestId = parts[1];
    if (!/^req_[a-zA-Z0-9_-]+$/.test(requestId)) {
      return json({ error: "ID permintaan tidak valid." }, 400);
    }
    upstreamPath = "/requests/" + encodeURIComponent(requestId);
  } else {
    return json({ error: "Endpoint AI Era tidak dikenal." }, 404);
  }

  if (method === "POST") {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return json({ error: "Gunakan Content-Type application/json." }, 415);
    }
    const raw = await request.text();
    if (raw.length > 32_000) return json({ error: "Permintaan terlalu besar." }, 413);
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return json({ error: "Format permintaan tidak valid." }, 400);
      }
      if (typeof parsed.model !== "string" || !parsed.model.trim() ||
          typeof parsed.prompt !== "string" || !parsed.prompt.trim()) {
        return json({ error: "Model dan prompt wajib diisi." }, 400);
      }
      if (parsed.prompt.length > 5000) return json({ error: "Prompt maksimal 5.000 karakter." }, 400);
      if (parsed.duration !== undefined && (!Number.isFinite(parsed.duration) || parsed.duration < 1 || parsed.duration > 60)) {
        return json({ error: "Durasi harus antara 1 sampai 60 detik." }, 400);
      }
      body = JSON.stringify(parsed);
    } catch {
      return json({ error: "JSON permintaan tidak valid." }, 400);
    }
  }

  const headers = new Headers({
    "authorization": "Bearer " + key,
    "accept": "application/json",
  });
  if (body) headers.set("content-type", "application/json");
  const idempotencyKey = request.headers.get("idempotency-key");
  if (idempotencyKey && parts[0] === "videos" && /^[a-zA-Z0-9._:-]{1,128}$/.test(idempotencyKey)) {
    headers.set("Idempotency-Key", idempotencyKey);
  }

  try {
    const upstream = await fetch(API_BASE + upstreamPath, {
      method: upstreamMethod,
      headers,
      body,
    });
    const responseText = await upstream.text();
    let payload: unknown;
    try { payload = JSON.parse(responseText); }
    catch { payload = { error: "AI Era mengembalikan respons yang tidak dapat dibaca." }; }
    return json(payload, upstream.status);
  } catch {
    return json({ error: "Tidak dapat terhubung ke layanan AI Era. Coba lagi beberapa saat." }, 502);
  }
}
