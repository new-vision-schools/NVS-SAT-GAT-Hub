/**
 * Academic content loader.
 * 1. Loads bundled JSON content listed in /content/manifest.json (always works).
 * 2. If Supabase is configured, fetches PUBLISHED content and merges it:
 *      content_mode "merge"    (default) database records override bundled ones by id
 *      content_mode "database" only database records are used (after seeding)
 *    If Supabase is slow or unavailable, bundled content is used silently.
 */
import { publicSelect, isSupabaseConfigured } from "../services/supabase.js";

const db = {
  ready: false, source: "bundled", contentVersion: "",
  taxonomy: null, curriculum: null,
  lessons: new Map(), passages: new Map(), questions: new Map(), assessments: new Map(), modules: new Map(),
  retiredQuestions: new Map(), retiredAssessments: new Map(),   // kept only for history/notebook lookups
};
let loading = null;

async function getJSON(path) {
  const res = await fetch(new URL(`../../content/${path}`, import.meta.url), { cache: "no-cache" });
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

function addBundle(bundle) {
  (bundle.passages || []).forEach((p) => db.passages.set(p.id, p));
  (bundle.questions || []).forEach((q) => db.questions.set(q.id, normalizeQ(q)));
  (bundle.assessments || []).forEach((a) => db.assessments.set(a.id, a));
}

export function normalizeQ(q) {
  return { status: "published", distractors: {}, evidence: [], ...q };
}

async function loadBundled() {
  const m = await getJSON("manifest.json");
  db.contentVersion = m.contentVersion;
  const [tax, cur, lessons, qfiles, sims, mods, retired] = await Promise.all([
    getJSON(m.taxonomy), getJSON(m.curriculum),
    Promise.all((m.lessons || []).map(getJSON)),
    Promise.all((m.questions || []).map(getJSON)),
    Promise.all((m.simulator || []).map(getJSON)),
    Promise.all((m.modules || []).map(getJSON)),
    Promise.all((m.retired || []).map((p) => getJSON(p).catch(() => null))),
  ]);
  retired.filter(Boolean).forEach((b) => {
    (b.questions || []).forEach((q) => db.retiredQuestions.set(q.id, normalizeQ({ ...q, status: "archived", retired: true })));
    (b.assessments || []).forEach((a) => db.retiredAssessments.set(a.id, { ...a, status: "archived", retired: true }));
    (b.passages || []).forEach((p) => { if (!db.passages.has(p.id)) db.passages.set(p.id, p); });
  });
  mods.forEach((x) => db.modules.set(x.id, x));
  db.taxonomy = tax;
  db.curriculum = cur;
  lessons.forEach((l) => db.lessons.set(Number(l.week), l));
  qfiles.forEach(addBundle);
  sims.forEach(addBundle);
}

async function loadRemote() {
  if (!isSupabaseConfigured()) return;
  const [settings, cur, lessons, passages, questions, assessments, modules] = await Promise.all([
    publicSelect("site_settings", "select=key,value"),
    publicSelect("curriculum_weeks", "select=week,data&order=week"),
    publicSelect("lessons", "select=week,data"),
    publicSelect("passages", "select=id,data"),
    publicSelect("questions", "select=id,data"),
    publicSelect("assessments", "select=id,data,status"),
    publicSelect("modules", "select=id,data"),
  ]);
  if (questions.error) return; // unreachable or not set up — keep bundled content
  const mode = (settings.data || []).find((s) => s.key === "content_mode")?.value || "merge";
  if (mode === "database") {
    db.passages.clear(); db.questions.clear(); db.assessments.clear(); db.lessons.clear();
  }
  (passages.data || []).forEach((r) => db.passages.set(r.id, { ...r.data, id: r.id }));
  // Retired items (the Phase 1 demonstration) stay retired even if an older database upload still publishes them.
  (questions.data || []).forEach((r) => { if (!db.retiredQuestions.has(r.id)) db.questions.set(r.id, normalizeQ({ ...r.data, id: r.id })); });
  (assessments.data || []).forEach((r) => { if (!db.retiredAssessments.has(r.id)) db.assessments.set(r.id, { ...r.data, id: r.id, status: r.status || r.data.status }); });
  (lessons.data || []).forEach((r) => db.lessons.set(Number(r.week), { ...r.data, week: Number(r.week) }));
  if (!modules.error) (modules.data || []).forEach((r) => db.modules.set(r.id, { ...r.data, id: r.id }));
  if (cur.data && cur.data.length) {
    const weeks = cur.data.map((r) => ({ ...r.data, week: Number(r.week) }));
    db.curriculum = { ...db.curriculum, weeks };
  }
  db.source = mode === "database" ? "database" : "bundled+database";
}

/**
 * Admin preview: the Content Portal stores unpublished drafts in this browser's
 * localStorage and opens the site with ?preview=1. Drafts are shown ONLY on
 * that browser, only for that visit, and are never sent anywhere.
 */
export const PREVIEW_KEY = "nvs-hub-admin-preview";
function applyPreview() {
  if (!/[?&]preview=1/.test(location.hash)) return;
  try {
    const b = JSON.parse(localStorage.getItem(PREVIEW_KEY) || "null");
    if (!b) return;
    (b.passages || []).forEach((p) => db.passages.set(p.id, p));
    (b.questions || []).forEach((q) => db.questions.set(q.id, normalizeQ({ ...q, status: "published" })));
    (b.lessons || []).forEach((l) => db.lessons.set(Number(l.week), l));
    (b.assessments || []).forEach((a) => db.assessments.set(a.id, { ...a, status: "published" }));
    (b.modules || []).forEach((m) => db.modules.set(m.id, m));
    if (b.curriculumWeek) {
      const weeks = (db.curriculum?.weeks || []).filter((w) => w.week !== b.curriculumWeek.week);
      db.curriculum = { ...db.curriculum, weeks: [...weeks, b.curriculumWeek].sort((x, y) => x.week - y.week) };
    }
    db.preview = true;
  } catch { /* ignore malformed preview */ }
}

export function loadContent() {
  if (!loading) {
    loading = (async () => {
      await loadBundled();
      try { await loadRemote(); } catch { /* fall back silently */ }
      applyPreview();
      db.ready = true;
      return db;
    })();
  }
  return loading;
}

/* ---------------- Queries ---------------- */
export const content = {
  db,
  taxonomy: () => db.taxonomy,
  curriculum: () => db.curriculum?.weeks || [],
  week: (n) => (db.curriculum?.weeks || []).find((w) => w.week === Number(n)),
  lesson: (n) => db.lessons.get(Number(n)) || null,
  passage: (id) => db.passages.get(id) || null,
  /** Active question by id; falls back to retired demonstration questions so old history still renders. */
  question: (id) => db.questions.get(id) || db.retiredQuestions.get(id) || null,
  isRetired: (id) => !db.questions.has(id) && db.retiredQuestions.has(id),
  assessments: () => Array.from(db.assessments.values()).filter((a) => a.status !== "archived" && a.status !== "draft"),
  assessment: (id) => db.assessments.get(id) || db.retiredAssessments.get(id) || null,
  modulesOf: (type) => Array.from(db.modules.values()).filter((x) => x.type === type).sort((a, b) => (a.order || 0) - (b.order || 0)),
  module: (id) => db.modules.get(id) || null,
  moduleForSkill: (exam, skill) => Array.from(db.modules.values()).find((x) => x.exam === exam && x.skill === skill) || null,
  /** Domain record (with official flag and weight) for a skill. */
  domainOf(exam, skill) { return (db.taxonomy?.[exam]?.domains || []).find((d) => d.skills.includes(skill)) || null; },

  /** Published questions matching a filter. */
  questions(f = {}) {
    let list = Array.from(db.questions.values()).filter((q) => (q.status || "published") === "published");
    if (f.exam) list = list.filter((q) => q.exam === f.exam);
    if (f.week) list = list.filter((q) => q.week === Number(f.week));
    if (f.domain) list = list.filter((q) => q.domain === f.domain);
    if (f.skill) list = list.filter((q) => q.skill === f.skill);
    if (f.difficulty) list = list.filter((q) => q.difficulty === f.difficulty);
    if (f.module) list = list.filter((q) => q.module === f.module);
    if (f.bank) list = list.filter((q) => (Array.isArray(f.bank) ? f.bank.includes(q.bank) : q.bank === f.bank));
    return list;
  },

  /** Week number where a skill is taught (or null if planned). */
  weekForSkill(exam, skill) {
    const w = (db.curriculum?.weeks || []).find((x) => x[exam.toLowerCase()]?.skill === skill || (x[exam.toLowerCase()]?.alsoSkills || []).includes(skill));
    return w ? w.week : null;
  },
  weekIsReady: (n) => ((db.curriculum?.weeks || []).find((w) => w.week === Number(n))?.status === "ready"),
};

/** Stable ordering helper: keeps file order but groups passage sets together. */
export function orderForPractice(list) {
  const diffRank = { Foundation: 0, Intermediate: 1, Advanced: 2 };
  return [...list].sort((a, b) =>
    (a.week ?? 99) - (b.week ?? 99) || (diffRank[a.difficulty] ?? 3) - (diffRank[b.difficulty] ?? 3) ||
    String(a.passageId || a.id).localeCompare(String(b.passageId || b.id)) || String(a.id).localeCompare(String(b.id)));
}
