type Env = {
  KUBANG_CHAT_TOKEN: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  KUBANG_USER_ID: string;
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

function authorized(request: Request, env: Env) {
  const header = request.headers.get("authorization") || "";
  return !!env.KUBANG_CHAT_TOKEN && header === `Bearer ${env.KUBANG_CHAT_TOKEN}`;
}

async function db(env: Env, path: string, init: RequestInit = {}) {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Database request failed (${response.status}): ${body.slice(0, 500)}`);
  return body ? JSON.parse(body) : null;
}

function cleanShort(row: Record<string, unknown>) {
  const allowed = ["title", "description", "hashtags", "tags", "stage", "scheduled_at", "notes"];
  return Object.fromEntries(allowed.filter((key) => key in row).map((key) => [key, row[key]]));
}

export async function onRequest({ request, env }: { request: Request; env: Env }) {
  if (!authorized(request, env)) return json({ error: "Unauthorized" }, 401);
  const missing = [
    !env.SUPABASE_URL ? "SUPABASE_URL" : null,
    !env.SUPABASE_SERVICE_ROLE_KEY ? "SUPABASE_SERVICE_ROLE_KEY" : null,
    !env.KUBANG_USER_ID ? "KUBANG_USER_ID" : null,
  ].filter(Boolean);
  if (missing.length) {
    return json({ error: "Konfigurasi Cloudflare belum terbaca.", missing }, 503);
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const base = `shorts?user_id=eq.${encodeURIComponent(env.KUBANG_USER_ID)}`;
  try {
    if (request.method === "GET") {
      const query = id
        ? `${base}&id=eq.${encodeURIComponent(id)}&select=id,title,description,hashtags,tags,stage,video_url,thumbnail_url,subtitle_url,scheduled_at,published_at,created_at,updated_at&limit=1`
        : `${base}&select=id,title,description,hashtags,tags,stage,video_url,thumbnail_url,subtitle_url,scheduled_at,published_at,created_at,updated_at&order=created_at.desc&limit=100`;
      const rows = await db(env, query);
      const shorts = await Promise.all((rows as Record<string, unknown>[]).map(async (row) => {
        let download_url: string | null = null;
        if (typeof row.video_url === "string" && row.video_url) {
          const signed = await fetch(`${env.SUPABASE_URL}/storage/v1/object/sign/short-videos/${row.video_url.split("/").map(encodeURIComponent).join("/")}`, {
            method: "POST",
            headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" },
            body: JSON.stringify({ expiresIn: 3600 }),
          });
          if (signed.ok) {
            const result = await signed.json() as { signedURL?: string };
            download_url = result.signedURL ? (result.signedURL.startsWith("http") ? result.signedURL : `${env.SUPABASE_URL}/storage/v1${result.signedURL}`) : null;
          }
        }
        return { ...row, download_url };
      }));
      return json(id ? shorts[0] || null : { shorts });
    }

    if (request.method === "POST") {
      const input = await request.json() as Record<string, unknown>;
      if (typeof input.title !== "string" || !input.title.trim()) return json({ error: "title wajib diisi" }, 400);
      const row = { ...cleanShort(input), user_id: env.KUBANG_USER_ID };
      const created = await db(env, "shorts?select=id,title,description,hashtags,tags,stage,created_at", {
        method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row),
      });
      return json({ short: (created as unknown[])[0] }, 201);
    }

    if (request.method === "PATCH") {
      if (!id) return json({ error: "Parameter id wajib diisi" }, 400);
      const input = await request.json() as Record<string, unknown>;
      const patch = cleanShort(input);
      if (!Object.keys(patch).length) return json({ error: "Tidak ada field yang dapat diperbarui" }, 400);
      const updated = await db(env, `${base}&id=eq.${encodeURIComponent(id)}&select=id,title,description,hashtags,tags,stage,scheduled_at,updated_at`, {
        method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
      });
      if (!(updated as unknown[]).length) return json({ error: "Short tidak ditemukan" }, 404);
      return json({ short: (updated as unknown[])[0] });
    }

    if (request.method === "DELETE") {
      if (!id) return json({ error: "Parameter id wajib diisi" }, 400);
      const input = await request.json().catch(() => ({})) as { confirm?: boolean };
      if (input.confirm !== true) return json({ error: "Penghapusan memerlukan confirm: true" }, 400);
      const rows = await db(env, `${base}&id=eq.${encodeURIComponent(id)}&select=id,video_url&limit=1`) as Record<string, unknown>[];
      if (!rows.length) return json({ error: "Short tidak ditemukan" }, 404);
      const path = rows[0].video_url;
      if (typeof path === "string" && path) {
        const removed = await fetch(`${env.SUPABASE_URL}/storage/v1/object/short-videos`, {
          method: "DELETE",
          headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" },
          body: JSON.stringify({ prefixes: [path] }),
        });
        if (!removed.ok) return json({ error: "File video gagal dihapus; data belum dihapus", detail: await removed.text() }, 502);
      }
      await db(env, `${base}&id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      return json({ deleted: true, id });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Internal error" }, 500);
  }
};
