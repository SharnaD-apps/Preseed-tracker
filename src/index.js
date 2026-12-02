// Cloudflare Worker: serves the tracker from ./public and syncs tracking at /api/state.
// Bindings (see wrangler.jsonc): ASSETS (static files), TRACKER_KV (KV namespace),
// SYNC_TOKEN (secret: your sync key; requests send "Authorization: Bearer <key>").

const KEY = "state";
const MAX_BYTES = 1_000_000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function authorise(request, env) {
  if (!env.TRACKER_KV || !env.SYNC_TOKEN) return json({ error: "Sync is not configured" }, 503);
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !(await safeEqual(token, env.SYNC_TOKEN))) return json({ error: "Unauthorised" }, 401);
  return null;
}

async function handleState(request, env) {
  const denied = await authorise(request, env);
  if (denied) return denied;

  if (request.method === "GET") {
    return json((await env.TRACKER_KV.get(KEY, "json")) || null);
  }

  if (request.method === "PUT") {
    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ error: "Too large" }, 413);
    let incoming;
    try { incoming = JSON.parse(text); } catch { return json({ error: "Invalid JSON" }, 400); }
    if (!incoming || typeof incoming !== "object" || typeof incoming.tracking !== "object") {
      return json({ error: "Not a tracker state" }, 400);
    }
    // Last write wins by updatedAt; if the stored copy is newer, hand it back.
    const stored = await env.TRACKER_KV.get(KEY, "json");
    if (stored && Number(stored.updatedAt) > Number(incoming.updatedAt)) return json(stored, 409);
    await env.TRACKER_KV.put(KEY, JSON.stringify(incoming));
    return json({ ok: true, updatedAt: incoming.updatedAt });
  }

  return json({ error: `Method ${request.method} not allowed` }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/state") return handleState(request, env);
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
