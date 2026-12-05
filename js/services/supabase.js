/**
 * Supabase access layer.
 *  - Public pages use lightweight REST calls (no external library needed).
 *  - Admin pages load the official supabase-js client for authentication.
 * Every call fails gracefully: errors are returned, never thrown at students.
 */
import { CONFIG, isSupabaseConfigured } from "../config.js";

export { isSupabaseConfigured };

const base = () => CONFIG.SUPABASE_URL.replace(/\/+$/, "");
// New publishable keys (sb_publishable_...) are not JWTs: send them only in the apikey header.
// Legacy anon keys (JWTs) are also sent as the bearer token, as Supabase expects.
const headers = (extra = {}) => {
  const key = CONFIG.SUPABASE_ANON_KEY.trim();
  return { apikey: key, ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }), "Content-Type": "application/json", ...extra };
};

async function withTimeout(promise, ms) {
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error("timeout")), ms); });
  try { return await Promise.race([promise, timeout]); } finally { clearTimeout(t); }
}

/** Public, read-only REST select (RLS returns published rows only). */
export async function publicSelect(table, query = "select=*", ms = CONFIG.CONTENT_TIMEOUT_MS) {
  if (!isSupabaseConfigured()) return { data: null, error: "not-configured" };
  try {
    const res = await withTimeout(fetch(`${base()}/rest/v1/${table}?${query}`, { headers: headers() }), ms);
    if (!res.ok) return { data: null, error: `HTTP ${res.status}` };
    return { data: await res.json(), error: null };
  } catch (e) {
    return { data: null, error: e.message || "network" };
  }
}

/** Public RPC call (used for anonymous analytics submission). */
export async function publicRpc(fn, body, { keepalive = false } = {}) {
  if (!isSupabaseConfigured()) return { ok: false, error: "not-configured" };
  try {
    const res = await fetch(`${base()}/rest/v1/rpc/${fn}`, {
      method: "POST", headers: headers(), body: JSON.stringify(body), keepalive,
    });
    return { ok: res.ok, status: res.status };
  } catch (e) {
    return { ok: false, error: e.message || "network" };
  }
}

let clientPromise = null;
/** Full supabase-js client (admin portal and analytics dashboard only). */
export function getClient() {
  if (!isSupabaseConfigured()) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import(CONFIG.SUPABASE_JS_CDN)
      .then(({ createClient }) => createClient(CONFIG.SUPABASE_URL.trim(), CONFIG.SUPABASE_ANON_KEY.trim(), {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: "nvs-hub-admin-auth" },
      }))
      .catch(() => { clientPromise = null; return null; });
  }
  return clientPromise;
}
