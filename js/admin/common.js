/**
 * Shared admin utilities: authentication gate and page shell.
 * Security note: hiding the interface is NOT the protection. Every read/write of
 * unpublished content or analytics is enforced by Row Level Security and the
 * is_admin() database function. This gate only decides what to display.
 */
import { getClient, isSupabaseConfigured } from "../services/supabase.js";
import { CONFIG, isPrivilegedKey } from "../config.js";
import { escapeHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { $ } from "../core/ui.js";

export async function adminGate(root, { title, onReady }) {
  if (!isSupabaseConfigured()) {
    root.innerHTML = `<div class="container page" style="max-width:760px">
      <h1>${escapeHTML(title)}</h1>
      <div class="notice warn"><strong>Supabase is not configured yet.</strong> Add your Project URL and your public key (Publishable key, or legacy anon public key) to <code>js/config.js</code>, then run <code>supabase/00_fresh_install.sql</code>. Full instructions: <code>docs/DEPLOYMENT-FRESH-INSTALL.md</code>.${isPrivilegedKey(CONFIG.SUPABASE_ANON_KEY) ? `<br><strong>The key in js/config.js is a secret (service-role) key and was ignored.</strong> Replace it with the Publishable key, and rotate the exposed secret key in Supabase.` : ""}</div>
      <p class="muted small" style="margin-top:14px">The public learning site works without Supabase using the bundled content in <code>/content</code>.</p>
      <div id="offline"></div></div>`;
    return { offline: true, mount: $("#offline", root) };
  }
  root.innerHTML = `<div class="loading"><span class="spinner"></span><span>Connecting to Supabase…</span></div>`;
  const sb = await getClient();
  if (!sb) {
    root.innerHTML = `<div class="container page"><div class="notice bad"><strong>Could not load the Supabase client.</strong> Check your internet connection and try again.</div></div>`;
    return { offline: true };
  }
  const showLogin = (msg = "") => {
    root.innerHTML = `<div class="container page" style="max-width:440px">
      <div class="card"><div class="icon-tile">${icon("lock")}</div><h1 style="font-size:1.6rem">${escapeHTML(title)}</h1>
      <p class="muted small">Administrator sign-in. Access is verified by the database on every request.</p>
      ${msg ? `<div class="notice bad" style="margin-bottom:12px">${escapeHTML(msg)}</div>` : ""}
      <form id="login" autocomplete="on">
        <div class="field"><label for="em">Email</label><input id="em" type="email" required autocomplete="username"></div>
        <div class="field"><label for="pw">Password</label><input id="pw" type="password" required autocomplete="current-password" minlength="8"></div>
        <button class="btn btn-primary" style="width:100%" type="submit">Sign in</button>
      </form></div>
      <p class="tiny muted center" style="margin-top:12px"><a href="../index.html">Return to the Learning Hub</a></p></div>`;
    $("#login", root).addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Signing in…";
      const { error } = await sb.auth.signInWithPassword({ email: $("#em", root).value.trim(), password: $("#pw", root).value });
      if (error) return showLogin("Sign-in failed. Check your email and password.");
      check();
    });
  };
  const check = async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showLogin();
    const { data: isAdmin, error } = await sb.rpc("is_admin");
    if (error || !isAdmin) {
      root.innerHTML = `<div class="container page" style="max-width:520px"><div class="notice bad"><strong>This account is not an administrator.</strong> Ask the platform administrator to add your user ID to the <code>admins</code> table (see docs/ADMIN-AUTH-SETUP.md).</div>
        <button class="btn btn-outline" style="margin-top:12px" id="so">Sign out</button></div>`;
      $("#so", root).onclick = async () => { await sb.auth.signOut(); showLogin(); };
      return;
    }
    onReady({ sb, user: session.user, signOut: async () => { await sb.auth.signOut(); showLogin(); } });
  };
  check();
  return { offline: false };
}

export function adminHeader(label) {
  const h = document.querySelector(".site-header .header-inner");
  if (!h) return;
  h.innerHTML = `<a class="brand" href="../index.html"><img class="brand-mark" src="../assets/img/nvs-logo.jpg" alt="" width="42" height="42"><span class="brand-text"><strong>${escapeHTML(label)}</strong><span>NVS SAT &amp; GAT Learning Hub</span></span></a>
    <nav class="main-nav" style="display:block;position:static;background:none;border:0" aria-label="Admin"><ul style="flex-direction:row;padding:0">
      <li><a href="index.html">Content Portal</a></li><li><a href="analytics.html">Analytics</a></li><li><a href="../index.html">View site</a></li><li><a href="#" id="signout" class="hidden">Sign out</a></li></ul></nav>`;
}
