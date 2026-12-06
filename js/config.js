/**
 * NVS SAT & GAT Learning Hub — site configuration
 * ------------------------------------------------
 * Paste your Supabase Project URL and your PUBLIC key below:
 *   - the "Publishable key" (starts with sb_publishable_), or
 *   - the legacy "anon" "public" key (a long token starting with eyJ).
 * Public keys are designed to be visible in browsers; security is enforced by the
 * Row Level Security policies in /supabase/*.sql.
 *
 * NEVER paste a "Secret key" (sb_secret_...) or the legacy "service_role" key here.
 * The site refuses to use such keys (see isSupabaseConfigured below).
 *
 * Leave both values empty to run the site with bundled content only
 * (analytics and the admin portal will show a "not configured" state).
 */
export const CONFIG = {
  SUPABASE_URL: "https://mrdgjabiyuujwueotduw.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_epWR7IKCExx9dbBmylKSfQ_uBk9xUQ6",

  // Supabase JavaScript client, loaded only when Supabase is configured.
  SUPABASE_JS_CDN: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm",

  // Anonymous analytics (requires Supabase). Set to false to disable entirely.
  ANALYTICS_ENABLED: true,

  // Maximum time to wait for Supabase content before using bundled content.
  CONTENT_TIMEOUT_MS: 4500,

  SCHOOL_NAME: "New Vision Schools",
  DEPARTMENT: "English Department",
  SITE_NAME: "SAT & GAT Learning Hub",
  TAGLINE: "Prepare. Practice. Excel.",
};

/** True for a secret / service-role key, which must never be used in a browser. */
export function isPrivilegedKey(key) {
  const k = String(key || "").trim();
  if (k.startsWith("sb_secret_")) return true;
  if (k.startsWith("eyJ")) {
    try {
      const part = k.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(part + "===".slice((part.length + 3) % 4))).role === "service_role";
    } catch { return false; }
  }
  return false;
}
let warned = false;
export const isSupabaseConfigured = () => {
  const ok = /^https:\/\/.+/.test(CONFIG.SUPABASE_URL) && CONFIG.SUPABASE_ANON_KEY.trim().length > 20;
  if (ok && isPrivilegedKey(CONFIG.SUPABASE_ANON_KEY)) {
    if (!warned) { warned = true; console.error("NVS Hub: js/config.js contains a SECRET / service_role key. It has been ignored. Replace it with the Publishable (or anon public) key and rotate the exposed secret key in Supabase."); }
    return false;
  }
  return ok;
};
