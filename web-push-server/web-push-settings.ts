import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const allowedOrigin = "https://kagetora0812.github.io";
const base = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const headers = { "access-control-allow-origin": allowedOrigin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type", "vary": "Origin", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...headers, "content-type": "application/json; charset=utf-8" } });
const valid = (s: unknown, max: number) => typeof s === "string" && s.length > 0 && s.length <= max;
const dbHeaders = () => ({ "apikey": serviceKey!, "authorization": "Bearer " + serviceKey, "content-type": "application/json" });
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.headers.get("origin") !== allowedOrigin) return answer(403, { error: "ORIGIN_DENIED" });
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname.endsWith("/health")) return answer(200, { ready: true, mode: "REGISTRATION_API", expiry: "NOT_YET_ENABLED" });
  if (request.method !== "POST" || !url.pathname.endsWith("/settings")) return answer(404, { error: "NOT_FOUND" });
  if (!base || !serviceKey) return answer(503, { error: "SERVER_NOT_CONFIGURED" });
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return answer(415, { error: "JSON_REQUIRED" });
  if (Number(request.headers.get("content-length") || 0) > 12000) return answer(413, { error: "TOO_LARGE" });
  let payload: any;
  try { const raw = await request.text(); if (raw.length > 12000) return answer(413, { error: "TOO_LARGE" }); payload = JSON.parse(raw); } catch { return answer(400, { error: "BAD_JSON" }); }
  const sub = payload?.subscription;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!valid(endpoint, 2048) || !endpoint.startsWith("https://") || !valid(p256dh, 300) || !valid(auth, 300)) return answer(400, { error: "INVALID_SUBSCRIPTION" });
  let endpointURL: URL;
  try { endpointURL = new URL(endpoint); } catch { return answer(400, { error: "INVALID_ENDPOINT" }); }
  if (endpointURL.protocol !== "https:" || endpointURL.username || endpointURL.password) return answer(400, { error: "INVALID_ENDPOINT" });
  const action = payload?.action === "disable" ? "disable" : payload?.action === "save" ? "save" : payload?.action === "get" ? "get" : null;
  if (!action) return answer(400, { error: "INVALID_ACTION" });
  if (action === "save" && payload.notify_x_union !== undefined && typeof payload.notify_x_union !== "boolean") return answer(400, { error: "INVALID_UNION_SETTING" });
  if (action === "save" && payload.notify_expiry === true) return answer(409, { error: "EXPIRY_REQUIRES_PASS_VERIFICATION" });
  const endpointQuery = base + "/rest/v1/web_push_subscriptions?endpoint=eq." + encodeURIComponent(endpoint);
  const query = endpointQuery + "&select=id,p256dh,auth_secret,enabled,notify_x,notify_x_union,notify_x_union_since,notify_site,notify_expiry";
  try {
    const existingReq = await fetch(query, { headers: dbHeaders(), signal: AbortSignal.timeout(8000) });
    if (!existingReq.ok) return answer(502, { error: "DATABASE_READ_FAILED" });
    const rows = await existingReq.json();
    const existing = rows[0];
    if (existing && (existing.p256dh !== p256dh || existing.auth_secret !== auth)) return answer(403, { error: "SUBSCRIPTION_OWNERSHIP_MISMATCH" });
    if (action === "get") return answer(200, { found: !!existing, enabled: existing?.enabled === true, notify_x: existing?.enabled === true && existing?.notify_x === true, notify_x_union: existing?.enabled === true && existing?.notify_x_union === true, notify_site: existing?.enabled === true && existing?.notify_site === true, notify_expiry: existing?.enabled === true && existing?.notify_expiry === true });
    if (action === "disable" && !existing) return answer(200, { saved: true, enabled: false });
    // A fully disabled device is deleted, including its sessions and delivery
    // history (the existing FKs cascade). Ownership was checked above.
    if (action === "disable") {
      const del = await fetch(base + "/rest/v1/web_push_subscriptions?id=eq." + encodeURIComponent(existing.id), {
        method: "DELETE", headers: { ...dbHeaders(), "prefer": "return=minimal" },
        signal: AbortSignal.timeout(8000)
      });
      if (!del.ok) return answer(502, { error: "SUBSCRIPTION_DELETE_FAILED" });
      return answer(200, { saved: true, enabled: false });
    }
    const now = new Date().toISOString();
    // Older cached pages omit the new setting: leave the stored choice intact.
    const unionChoice = typeof payload.notify_x_union === "boolean" ? payload.notify_x_union : undefined;
    const unionChanges = unionChoice === undefined ? {} : {
      notify_x_union: unionChoice,
      notify_x_union_since: unionChoice ? (existing?.enabled && existing?.notify_x_union ? existing.notify_x_union_since || now : now) : null
    };
    const changes = { enabled: true, notify_x: payload.notify_x === true, notify_site: payload.notify_site === true, ...unionChanges, updated_at: now };
    const method = existing ? "PATCH" : "POST";
    const dest = existing ? endpointQuery : base + "/rest/v1/web_push_subscriptions";
    const body = existing ? changes : { ...changes, endpoint, p256dh, auth_secret: auth };
    const saved = await fetch(dest, { method, headers: { ...dbHeaders(), "prefer": "return=minimal" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    if (!saved.ok) return answer(502, { error: "DATABASE_WRITE_FAILED" });
    return answer(200, { saved: true, enabled: action === "save", notify_x: action === "save" && changes.notify_x, notify_x_union: unionChoice ?? (existing?.notify_x_union === true), notify_site: action === "save" && changes.notify_site, notify_expiry: action === "save" && existing?.notify_expiry === true });
  } catch { return answer(502, { error: "DATABASE_UNAVAILABLE" }); }
});