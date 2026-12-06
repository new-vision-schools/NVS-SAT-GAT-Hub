/**
 * NVS SAT & GAT Learning Hub — application shell and hash router.
 * Each page module exports `render(el, ctx)` and may return a cleanup function.
 */
import { loadContent, content } from "./core/content.js";
import { analytics } from "./services/analytics.js";
import { $, $$, setTitle, loadingHTML } from "./core/ui.js";
import { escapeHTML } from "./core/sanitize.js";
import { store } from "./core/store.js";

/** Highlight the navigation item of the context a focused practice set belongs to. */
function practiceNav(q = {}) {
  if (q.from === "classroom") return "classroom";
  if (q.module) return "sat";
  return String(q.exam || "").toLowerCase();
}

const routes = [
  { re: /^\/?$/, page: () => import("./pages/home.js"), nav: "" },
  { re: /^\/classroom\/?$/, page: () => import("./pages/classroom.js"), nav: "classroom" },
  { re: /^\/classroom\/(\d+)$/, page: () => import("./pages/classroom.js"), nav: "classroom", keys: ["week"] },
  { re: /^\/(sat|gat)\/?$/, page: () => import("./pages/academy.js"), nav: (m) => m[1], keys: ["exam"] },
  { re: /^\/(sat|gat)\/week\/(\d+)$/, page: () => import("./pages/academy.js"), nav: (m) => m[1], keys: ["exam", "week"] },
  { re: /^\/(sat|gat)\/module\/([\w-]+)$/, page: () => import("./pages/academy.js"), nav: (m) => m[1], keys: ["exam", "moduleId"] },
  { re: /^\/modeling\/?$/, page: () => import("./pages/modeling.js"), nav: "modeling" },
  { re: /^\/modeling\/([\w.\-]+)$/, page: () => import("./pages/modeling.js"), nav: "modeling", keys: ["id"] },
  { re: /^\/bank\/?$/, page: () => import("./pages/bank.js"), nav: "bank" },
  { re: /^\/practice\/?$/, page: () => import("./pages/bank.js"), nav: () => store.getSession()?.ctx?.nav || "", keys: [], mode: "practice" },
  { re: /^\/practice-set\/?$/, page: () => import("./pages/focus.js"), nav: (m, q) => practiceNav(q) },
  { re: /^\/notebook\/?$/, page: () => import("./pages/notebook.js"), nav: "performance" },
  { re: /^\/simulator\/?$/, page: () => import("./pages/simulator.js"), nav: "simulator" },
  { re: /^\/simulator\/([\w.\-]+)$/, page: () => import("./pages/simulator.js"), nav: "simulator", keys: ["id"] },
  { re: /^\/performance\/?$/, page: () => import("./pages/performance.js"), nav: "performance" },
  { re: /^\/print\/?$/, page: () => import("./pages/print.js"), nav: "" },
  { re: /^\/privacy\/?$/, page: () => import("./pages/privacy.js"), nav: "" },
];

let cleanup = null;
let routeToken = 0;
const main = () => $("#main");

function parseHash() {
  const raw = decodeURIComponent(location.hash.replace(/^#/, "")) || "/";
  const [path, qs = ""] = raw.split("?");
  return { path, query: Object.fromEntries(new URLSearchParams(qs)) };
}

async function route() {
  const token = ++routeToken;   // a newer navigation makes any pending render stale
  const { path, query } = parseHash();
  if (typeof cleanup === "function") { try { cleanup(); } catch {} }
  cleanup = null;
  const el = main();
  let match = null, r = null;
  for (const x of routes) { const m = path.match(x.re); if (m) { match = m; r = x; break; } }
  const navKey = r ? (typeof r.nav === "function" ? r.nav(match, query) : r.nav) : "";
  $$(".main-nav a").forEach((a) => (a.dataset.nav === navKey ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  closeNav();
  if (!r) {
    setTitle("Page not found");
    el.innerHTML = `<div class="container page"><div class="empty"><h2>Page not found</h2><p class="muted">The page “${escapeHTML(path)}” does not exist.</p><a class="btn btn-primary" href="#/">Return to the homepage</a></div></div>`;
    return;
  }
  const params = {};
  (r.keys || []).forEach((k, i) => (params[k] = match[i + 1]));
  el.innerHTML = loadingHTML();
  try {
    const mod = await r.page();
    if (token !== routeToken) return;
    const c = await mod.render(el, { params, query, mode: r.mode, path });
    if (token !== routeToken) { if (typeof c === "function") { try { c(); } catch {} } return; }
    cleanup = c;
    const scrollTarget = query.scroll ? null : 0;
    if (scrollTarget === 0) window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    if (document.activeElement === document.body || !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  } catch (err) {
    console.error(err);
    el.innerHTML = `<div class="container page"><div class="empty"><h2>Something went wrong</h2><p class="muted">This page could not be displayed. Please refresh and try again.</p><a class="btn btn-primary" href="#/">Return to the homepage</a></div></div>`;
  }
}

/* Chart data-table toggles (charts are rendered as strings, so use delegation). */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-chart-toggle]");
  if (!b) return;
  const fig = b.closest(".q-chart");
  const open = fig.classList.toggle("show-data");
  b.setAttribute("aria-expanded", String(open));
  b.textContent = open ? "Hide data table" : "Show data table";
});

function closeNav() {
  $("#main-nav")?.classList.remove("open");
  $(".nav-toggle")?.setAttribute("aria-expanded", "false");
}

/* Header fit: show the full navigation only when it fits beside the logo and the
   complete title; otherwise switch to the menu button (never squeeze or overlap). */
function fitHeader() {
  const header = $(".site-header"), inner = $(".header-inner"), brand = $(".site-header .brand"), nav = $("#main-nav");
  if (!header || !inner || !brand || !nav) return;
  header.classList.remove("nav-compact");
  if (window.innerWidth < 1100) { header.classList.add("nav-compact"); return; }
  const ul = nav.querySelector("ul");
  const cs = getComputedStyle(inner);
  const room = inner.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const need = brand.getBoundingClientRect().width + parseFloat(cs.columnGap || cs.gap || 0) + ul.scrollWidth + 8;
  if (need > room) header.classList.add("nav-compact");
}

function initShell() {
  const t = $(".nav-toggle");
  t?.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = $("#main-nav").classList.toggle("open");
    t.setAttribute("aria-expanded", String(open));
    if (open) $("#main-nav a")?.focus();
  });
  document.addEventListener("click", (e) => { if ($("#main-nav")?.classList.contains("open") && !e.target.closest(".site-header")) closeNav(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#main-nav")?.classList.contains("open")) { closeNav(); t?.focus(); } });
  fitHeader();
  let raf = 0;
  window.addEventListener("resize", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fitHeader); });
  document.fonts?.ready?.then(fitHeader);
  $$("[data-year]").forEach((e) => (e.textContent = new Date().getFullYear()));
}

(async function boot() {
  initShell();
  try {
    await loadContent();
  } catch (e) {
    console.error(e);
    main().innerHTML = `<div class="container page"><div class="notice warn"><strong>The learning content could not be loaded.</strong> Please check your connection and refresh the page. If you opened the file directly from your computer, run it through a local web server (see README).</div></div>`;
    return;
  }
  if (content.db.preview) {
    const b = document.createElement("div");
    b.className = "notice gold no-print";
    b.style.cssText = "border-radius:0;margin:0;text-align:center";
    b.innerHTML = "<strong>Preview mode:</strong> unpublished drafts from the Content Portal are visible on this browser only. Students do not see them.";
    document.querySelector(".site-header")?.after(b);
  }
  analytics.start();
  window.addEventListener("hashchange", route);
  route();
})();
