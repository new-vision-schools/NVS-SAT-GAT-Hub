/**
 * Content Management Portal (administrator only).
 * All writes go through Supabase with the signed-in administrator's session;
 * Row Level Security rejects any write from a non-administrator.
 */
import { adminGate, adminHeader } from "./common.js";
import { $, $$, toast, confirmDialog, downloadFile, toCSV, fmtDateTime, LETTERS, examBadge, diffBadge } from "../core/ui.js";
import { escapeHTML, rich } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { validateQuestions, validatePassages, parseCSV, csvRowToQuestion, CSV_COLUMNS, questionToCSVRow, skillsFor, BANKS, DIFFICULTIES, FORMATS, FORMAT_EXAMPLES } from "../core/validate.js";
import { PREVIEW_KEY } from "../core/content.js";
import { checkDistribution } from "../core/distribution.js";
import { stimulusHTML, choicesHTML, feedbackHTML, promptHTML } from "../engines/question-render.js";

adminHeader("Content Portal");
const main = $("#main");

/* ---------- Bundled content (for seeding, templates and offline validation) ---------- */
async function getJSON(p) { const r = await fetch(`../content/${p}`, { cache: "no-cache" }); if (!r.ok) throw new Error(p); return r.json(); }
let bundledCache = null;
async function loadBundled() {
  if (bundledCache) return bundledCache;
  const m = await getJSON("manifest.json");
  const [taxonomy, curriculum, lessons, qf, sf, mf, rf] = await Promise.all([getJSON(m.taxonomy), getJSON(m.curriculum), Promise.all(m.lessons.map(getJSON)), Promise.all(m.questions.map(getJSON)), Promise.all(m.simulator.map(getJSON)),
    Promise.all((m.modules || []).map(getJSON)), Promise.all((m.retired || []).map(getJSON))]);
  const all = [...qf, ...sf];
  bundledCache = { taxonomy, curriculum, lessons, passages: all.flatMap((b) => b.passages || []), questions: all.flatMap((b) => b.questions || []), assessments: sf.flatMap((b) => b.assessments || []),
    modules: mf, retiredQuestions: rf.flatMap((b) => b.questions || []), retiredAssessments: rf.flatMap((b) => b.assessments || []) };
  return bundledCache;
}

/* ---------- Templates ---------- */
const TEMPLATE_JSON = {
  passages: [{ id: "GAT-W2-P1", title: "Example passage title", text: "First paragraph…\n\nSecond paragraph…", status: "draft" }],
  questions: [
    { id: "SAT-W2-F01", exam: "SAT", week: 2, bank: "independent", domain: "Information and Ideas", skill: "Command of Evidence: Textual", difficulty: "Foundation",
      passage: "Short SAT-style text (25–150 words)…", stem: "Which quotation from the text most effectively illustrates the claim?",
      choices: ["Choice A", "Choice B", "Choice C", "Choice D"], answer: 2,
      explanation: "Why C is correct, citing the text.", distractors: { A: "Why A is wrong.", B: "Why B is wrong.", D: "Why D is wrong." },
      strategy: "One transferable strategy sentence.", evidence: ["exact phrase from the passage to highlight"], status: "draft" },
    { id: "GAT-W2-F01", exam: "GAT", week: 2, bank: "independent", domain: "Reading Comprehension", skill: "Inference", difficulty: "Foundation",
      passageId: "GAT-W2-P1", stem: "It can be inferred from the passage that ______.", choices: ["First option", "Second option", "Third option", "Fourth option"], answer: 0,
      explanation: "…", distractors: { B: "…", C: "…", D: "…" }, strategy: "…", status: "draft" },
    ...FORMAT_EXAMPLES,
  ],
  _notes: "answer is 0–3 (A–D). format: standard | analogy | completion | odd-one-out | contextual-error | research-notes | conventions (see docs/CONTENT-SCHEMA.md). For modeled questions add a steps array: [{title, text, highlight:[phrases], eliminate:[choice indexes], highlightChoices:[indexes]}]. Lessons and assessments may also be included as arrays named lessons and assessments.",
};
function downloadTemplates(kind) {
  if (kind === "json") downloadFile("nvs-question-template.json", JSON.stringify(TEMPLATE_JSON, null, 2), "application/json");
  else downloadFile("nvs-question-template.csv", toCSV([CSV_COLUMNS, questionToCSVRow({ ...TEMPLATE_JSON.questions[0], status: "draft" }), questionToCSVRow({ ...TEMPLATE_JSON.questions[1], status: "draft" }), ...FORMAT_EXAMPLES.map((q) => questionToCSVRow(q))]), "text/csv");
}

/* ---------- Import parsing + validation (works online and offline) ---------- */
async function parseImportFile(file) {
  const text = await file.text();
  if (/\.csv$/i.test(file.name)) return { questions: parseCSV(text).map(csvRowToQuestion), passages: [], lessons: [], assessments: [], curriculum: [] };
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error(`The file is not valid JSON: ${e.message}`); }
  if (Array.isArray(data)) return { questions: data, passages: [], lessons: [], assessments: [], curriculum: [] };
  if (!data || typeof data !== "object") throw new Error("Malformed data: expected an object or an array.");
  return { questions: data.questions || [], passages: data.passages || [], lessons: data.lessons || [], assessments: data.assessments || [], modules: data.modules || [], curriculum: data.curriculum?.weeks || data.curriculum || [] };
}

function validateBundle(b, { taxonomy, existingPassages = {}, existingQuestionIds = new Set(), existingQIdsAll = new Set() }) {
  const pv = validatePassages(b.passages);
  const passages = { ...existingPassages };
  pv.ok.forEach((p) => (passages[p.id] = p));
  const qv = validateQuestions(b.questions.map((q) => ({ ...q })), { taxonomy, passages, existingIds: existingQuestionIds });
  const errors = [...pv.errors, ...qv.errors];
  const warnings = [...qv.warnings];
  const allIds = new Set([...existingQIdsAll, ...qv.ok.map((q) => q.id)]);
  const lessons = [];
  (b.lessons || []).forEach((l, i) => {
    const ref = `Lesson ${i + 1}${l?.week ? ` (week ${l.week})` : ""}`;
    if (!l || !Number.isInteger(l.week)) return errors.push({ ref, msg: "Lesson needs an integer week." });
    if (!Array.isArray(l.objectives) || !l.instruction) return errors.push({ ref, msg: "Lesson needs objectives[] and instruction{}." });
    const refs = [l.diagnostic?.sat, l.diagnostic?.gat, ...(l.modeled?.sat || []), ...(l.modeled?.gat || []), ...(l.guided?.sat || []), ...(l.guided?.gat || []), l.review?.exit?.sat, l.review?.exit?.gat].filter(Boolean);
    refs.filter((r) => !allIds.has(r)).forEach((r) => warnings.push({ ref, msg: `References question "${r}" which is not in the database or this file.` }));
    lessons.push(l);
  });
  const assessments = [];
  (b.assessments || []).forEach((a, i) => {
    const ref = `Assessment ${i + 1}${a?.id ? ` (${a.id})` : ""}`;
    if (!a?.id || !/^[A-Za-z0-9_.\-]{3,64}$/.test(a.id) || !["SAT", "GAT"].includes(a.exam) || !Array.isArray(a.questionIds)) return errors.push({ ref, msg: "Assessment needs id, exam (SAT/GAT) and questionIds[]." });
    a.questionIds.filter((r) => !allIds.has(r)).forEach((r) => warnings.push({ ref, msg: `References missing question "${r}".` }));
    assessments.push(a);
  });
  const modules = [];
  (b.modules || []).forEach((m, i) => {
    const ref = `Module ${i + 1}${m?.id ? ` (${m.id})` : ""}`;
    const e = moduleErrors(m, allIds);
    if (e.errors.length) return e.errors.forEach((msg) => errors.push({ ref, msg }));
    e.warnings.forEach((msg) => warnings.push({ ref, msg }));
    modules.push(m);
  });
  const curriculum = [];
  (b.curriculum || []).forEach((w, i) => {
    if (!Number.isInteger(w?.week) || !w.sat?.skill || !w.gat?.skill) return errors.push({ ref: `Curriculum row ${i + 1}`, msg: "Each week needs week, sat.skill and gat.skill." });
    if (!skillsFor(taxonomy, "SAT").some((s) => s.skill === w.sat.skill)) errors.push({ ref: `Curriculum week ${w.week}`, msg: `Invalid SAT skill "${w.sat.skill}".` });
    if (!skillsFor(taxonomy, "GAT").some((s) => s.skill === w.gat.skill)) errors.push({ ref: `Curriculum week ${w.week}`, msg: `Invalid GAT skill "${w.gat.skill}".` });
    curriculum.push(w);
  });
  return { passages: pv.ok, questions: qv.ok, lessons, assessments, modules, curriculum, errors, warnings };
}

/** Structural checks for an instruction / Strategy Essentials module record. */
function moduleErrors(m, knownIds = new Set()) {
  const errors = [], warnings = [];
  if (!m || typeof m !== "object") return { errors: ["Module must be an object."], warnings };
  if (!/^[a-z0-9][a-z0-9\-]{2,63}$/.test(m.id || "")) errors.push("id must be 3–64 lowercase letters, digits or hyphens (e.g. sat-transitions).");
  if (!["SAT", "GAT"].includes(m.exam)) errors.push("exam must be SAT or GAT.");
  if (!["instruction", "essentials"].includes(m.type || "instruction")) errors.push("type must be instruction or essentials.");
  if (!m.title || !m.skill || !m.summary) errors.push("title, skill and summary are required.");
  if (!Array.isArray(m.strategy) || !m.strategy.length || m.strategy.some((x) => !x?.step || !x?.detail)) errors.push("strategy must be a list of {step, detail}.");
  if (!Array.isArray(m.traps) || m.traps.some((x) => !x?.name || !x?.desc)) errors.push("traps must be a list of {name, desc}.");
  if (m.type === "essentials") {
    if (!Array.isArray(m.recap) || !m.recap.length) errors.push("Strategy Essentials modules need a recap list.");
    if (!Array.isArray(m.modeled) || m.modeled.length !== 2) errors.push("Strategy Essentials modules need exactly two expert models (modeled: [id, id]).");
    (m.modeled || []).filter((id) => knownIds.size && !knownIds.has(id)).forEach((id) => warnings.push(`References missing model question "${id}".`));
    if (m.week != null || m.plannedWeek != null) errors.push("Strategy Essentials modules must not be assigned to an instructional week.");
  }
  return { errors, warnings };
}

function reportHTML(r) {
  const n = r.passages.length + r.questions.length + r.lessons.length + r.assessments.length + (r.modules || []).length + r.curriculum.length;
  return `<div class="notice ${r.errors.length ? "bad" : "ok"}" style="margin:14px 0"><strong>${r.errors.length ? `${r.errors.length} error(s) found.` : "Validation passed."}</strong>
      Valid: ${r.questions.length} questions · ${r.passages.length} passages · ${r.lessons.length} lessons · ${r.assessments.length} assessments · ${(r.modules || []).length} modules · ${r.curriculum.length} curriculum weeks${r.warnings.length ? ` · ${r.warnings.length} warning(s)` : ""}.</div>
    ${r.errors.length ? `<h4>Errors (must be fixed)</h4><ul class="err-list">${r.errors.map((e) => `<li><strong>${escapeHTML(e.ref)}:</strong> ${escapeHTML(e.msg)}</li>`).join("")}</ul>` : ""}
    ${r.warnings.length ? `<h4 style="margin-top:12px">Warnings</h4><ul class="err-list">${r.warnings.map((e) => `<li><strong>${escapeHTML(e.ref)}:</strong> ${escapeHTML(e.msg)}</li>`).join("")}</ul>` : ""}
    <span data-valid-count="${n}"></span>`;
}

/* ---------- Offline mode ---------- */
async function offlineTools(mount) {
  const B = await loadBundled();
  mount.innerHTML = `<div class="card" style="margin-top:20px"><h2 style="font-size:1.2rem">Offline import validator</h2>
    <p class="small muted">Even without Supabase you can validate a JSON or CSV question batch before adding it to <code>/content</code>.</p>
    <div class="row"><input type="file" id="of" accept=".json,.csv"><button class="btn btn-sm btn-outline" data-t="json">JSON template</button><button class="btn btn-sm btn-outline" data-t="csv">CSV template</button></div>
    <div id="orep"></div></div>`;
  mount.addEventListener("click", (e) => { const t = e.target.closest("[data-t]")?.dataset.t; if (t) downloadTemplates(t); });
  $("#of", mount).addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const b = await parseImportFile(f);
      const existingPassages = Object.fromEntries(B.passages.map((p) => [p.id, p]));
      const r = validateBundle(b, { taxonomy: B.taxonomy, existingPassages, existingQuestionIds: new Set(B.questions.map((q) => q.id)), existingQIdsAll: new Set(B.questions.map((q) => q.id)) });
      $("#orep", mount).innerHTML = reportHTML(r) + (r.errors.length ? "" : `<button class="btn btn-primary btn-sm" id="odl">Download validated bundle</button>`);
      $("#odl", mount)?.addEventListener("click", () => downloadFile(f.name.replace(/\.(csv|json)$/i, "") + "-validated.json", JSON.stringify({ passages: r.passages, questions: r.questions, lessons: r.lessons, assessments: r.assessments }, null, 2), "application/json"));
    } catch (err) { $("#orep", mount).innerHTML = `<div class="notice bad" style="margin-top:12px">${escapeHTML(err.message)}</div>`; }
  });
}

/* ====================================================================== */
/* Online application                                                     */
/* ====================================================================== */
const SECTIONS = [
  ["overview", "Overview", "database"], ["questions", "Questions", "list"], ["passages", "Passages", "book"],
  ["lessons", "Classroom lessons", "presentation"], ["curriculum", "Curriculum", "steps"], ["assessments", "Simulator assessments", "clock"], ["modules", "Modules & Essentials", "lightbulb"],
  ["import", "Import & export", "upload"], ["revisions", "Revision history", "refresh"],
];

function app({ sb, user, signOut }) {
  const so = $("#signout"); so?.classList.remove("hidden"); so?.addEventListener("click", (e) => { e.preventDefault(); signOut(); });
  let section = location.hash.replace("#", "") || "overview";
  const S = { questions: [], passages: [], lessons: [], curriculum: [], assessments: [], modules: [], modulesMissing: false, settings: {}, taxonomy: null };

  main.innerHTML = `<div class="admin-shell"><nav class="admin-side" aria-label="Portal sections">${SECTIONS.map(([k, l, i]) => `<button data-sec="${k}">${icon(i, "icon-sm")} ${l}</button>`).join("")}</nav><div class="admin-main" id="am"></div></div>`;
  const am = $("#am");

  async function fetchAll(table, order = "id") {
    const out = []; let from = 0;
    for (;;) {
      const { data, error } = await sb.from(table).select("*").order(order).range(from, from + 999);
      if (error) throw error;
      out.push(...data); if (data.length < 1000) break; from += 1000;
    }
    return out;
  }
  async function refresh() {
    const B = await loadBundled();
    S.taxonomy = B.taxonomy;
    const [q, p, l, c, a, s] = await Promise.all([fetchAll("questions"), fetchAll("passages"), fetchAll("lessons", "week"), fetchAll("curriculum_weeks", "week"), fetchAll("assessments"), sb.from("site_settings").select("*")]);
    S.questions = q; S.passages = p; S.lessons = l; S.curriculum = c; S.assessments = a;
    S.settings = Object.fromEntries((s.data || []).map((r) => [r.key, r.value]));
    try { S.modules = await fetchAll("modules"); S.modulesMissing = false; } catch { S.modules = []; S.modulesMissing = true; } // table added by migration 07
  }
  const fail = (err) => { console.error(err); toast(`Database error: ${err.message || err}`, 5000); };

  /* ---- upserts ---- */
  const qRow = (q, status) => ({ id: q.id, exam: q.exam, week: q.week ?? null, bank: q.bank, skill: q.skill, difficulty: q.difficulty, passage_id: q.passageId || null, data: { ...q, status: undefined }, status });
  async function upsertChunks(table, rows) {
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from(table).upsert(rows.slice(i, i + 200));
      if (error) throw error;
    }
  }
  async function importBundle(r, status) {
    await upsertChunks("passages", r.passages.map((p) => ({ id: p.id, data: { ...p, status: undefined }, status: status === "keep" ? (p.status || "draft") : status })));
    await upsertChunks("questions", r.questions.map((q) => qRow(q, status === "keep" ? (q.status || "draft") : status)));
    await upsertChunks("lessons", r.lessons.map((l) => ({ week: l.week, data: l, status: status === "keep" ? (l.publishStatus || "draft") : status })));
    await upsertChunks("assessments", r.assessments.map((a) => ({ id: a.id, exam: a.exam, data: { ...a, status: undefined }, status: status === "keep" ? (a.status || "draft") : status })));
    await upsertChunks("curriculum_weeks", r.curriculum.map((w) => ({ week: w.week, data: w, status: "published" })));
    if ((r.modules || []).length) {
      if (S.modulesMissing) throw new Error("The modules table does not exist yet. Run supabase/07_phase5_simulator_essentials.sql, then import again.");
      await upsertChunks("modules", r.modules.map((m) => ({ id: m.id, exam: m.exam, type: m.type || "instruction", data: { ...m, status: undefined }, status: status === "keep" ? (["draft", "published", "archived"].includes(m.status) ? m.status : "published") : status })));
    }
  }

  /* ---- navigation ---- */
  async function go(sec) {
    section = sec; history.replaceState(null, "", `#${sec}`);
    $$("[data-sec]").forEach((b) => b.setAttribute("aria-current", String(b.dataset.sec === sec)));
    am.innerHTML = `<div class="loading"><span class="spinner"></span><span>Loading…</span></div>`;
    try { await refresh(); ({ overview, questions, passages, lessons, curriculum, assessments, modules, importer, revisions })[sec === "import" ? "importer" : sec](); }
    catch (e) { am.innerHTML = `<div class="notice bad"><strong>Could not load data.</strong> ${escapeHTML(e.message || String(e))}. Have the SQL scripts in /supabase been run?</div>`; }
  }
  $(".admin-side").addEventListener("click", (e) => { const b = e.target.closest("[data-sec]"); if (b) go(b.dataset.sec); });

  /* ---------------- Overview ---------------- */
  function overview() {
    const cnt = (arr, st) => arr.filter((x) => x.status === st).length;
    am.innerHTML = `<h1 style="font-size:1.7rem">Content Portal</h1><p class="muted">Signed in as ${escapeHTML(user.email || user.id)} · administrator verified by the database.</p>
      <div class="grid grid-4" style="margin:18px 0">${[["Questions", S.questions], ["Passages", S.passages], ["Lessons", S.lessons], ["Assessments", S.assessments]].map(([l, a]) => `<div class="stat"><div class="stat-label">${l}</div><div class="stat-value">${a.length}</div><div class="stat-sub">${cnt(a, "published")} published · ${cnt(a, "draft")} draft · ${cnt(a, "archived")} archived</div></div>`).join("")}</div>
      ${S.questions.length === 0 ? `<div class="notice gold" style="margin-bottom:18px"><strong>The database has no academic content yet.</strong> The public site is currently using the bundled content (all seven weeks, Strategy Essentials and the mini-mocks). To manage it here, go to <a href="#import" data-go="import">Import &amp; export</a> and choose <em>Upload bundled content</em>.</div>` : ""}
      <div class="card"><h3>Content source for the public site</h3>
        <p class="small muted"><strong>Merge</strong> (default): the site uses bundled files, and published database records override them by ID. <strong>Database only</strong>: the site shows only published database records, so unpublishing or archiving takes full effect. Switch to Database only after uploading all bundled content.</p>
        <div class="row"><select id="cmode" style="width:auto"><option value="merge" ${S.settings.content_mode !== "database" ? "selected" : ""}>Merge (bundled + database)</option><option value="database" ${S.settings.content_mode === "database" ? "selected" : ""}>Database only</option></select><button class="btn btn-primary btn-sm" id="cmode-save">Save</button></div></div>`;
    $("#cmode-save", am).onclick = async () => {
      const v = $("#cmode", am).value;
      if (v === "database" && S.questions.filter((q) => q.status === "published").length === 0) { toast("Upload and publish content before switching to Database only.", 4000); return; }
      const { error } = await sb.from("site_settings").upsert({ key: "content_mode", value: v }); if (error) return fail(error);
      toast("Content source saved.");
    };
    am.querySelector("[data-go]")?.addEventListener("click", (e) => { e.preventDefault(); go("import"); });
  }

  /* ---------------- Questions ---------------- */
  const qf = { exam: "", week: "", bank: "", status: "", search: "" };
  function questions() {
    const draw = () => {
      let list = S.questions;
      if (qf.exam) list = list.filter((r) => r.exam === qf.exam);
      if (qf.week) list = list.filter((r) => String(r.week ?? "") === qf.week);
      if (qf.bank) list = list.filter((r) => r.bank === qf.bank);
      if (qf.status) list = list.filter((r) => r.status === qf.status);
      if (qf.search) { const s = qf.search.toLowerCase(); list = list.filter((r) => r.id.toLowerCase().includes(s) || (r.data.stem || "").toLowerCase().includes(s) || (r.data.passage || "").toLowerCase().includes(s)); }
      $("#qlist", am).innerHTML = list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Exam</th><th>Week</th><th>Set</th><th>Skill · level</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>
        ${list.slice(0, 1500).map((r) => `<tr><td><code>${escapeHTML(r.id)}</code></td><td>${examBadge(r.exam)}</td><td>${r.week ?? "—"}</td><td>${escapeHTML(r.bank)}</td><td>${escapeHTML(r.skill)}<br>${diffBadge(r.difficulty)}</td>
          <td><span class="status-dot ${r.status}"></span> ${r.status}</td><td class="tiny">${fmtDateTime(r.updated_at)}</td>
          <td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn btn-sm btn-outline" data-edit="${escapeHTML(r.id)}">Edit</button>
          ${r.status === "published" ? `<button class="btn btn-sm btn-ghost" data-status="draft" data-id="${escapeHTML(r.id)}">Unpublish</button>` : `<button class="btn btn-sm btn-ghost" data-status="published" data-id="${escapeHTML(r.id)}">Publish</button>`}</div></td></tr>`).join("")}</tbody></table></div>
        ${list.length > 1500 ? `<p class="small muted">Showing the first 1,500 of ${list.length}. Narrow the filters to see more.</p>` : ""}`
        : `<div class="empty">No questions match.</div>`;
    };
    am.innerHTML = `<div class="row-between"><h1 style="font-size:1.6rem;margin:0">Questions</h1><button class="btn btn-primary" id="qnew">${icon("edit", "icon-sm")} New question</button></div>
      <div class="filters" style="margin:16px 0">
        <div><label>Exam</label><select data-qf="exam"><option value="">All</option><option ${qf.exam === "SAT" ? "selected" : ""}>SAT</option><option ${qf.exam === "GAT" ? "selected" : ""}>GAT</option></select></div>
        <div><label>Week</label><select data-qf="week"><option value="">All</option>${[...new Set(S.questions.map((r) => r.week).filter((w) => w != null))].sort((a, b) => a - b).map((w) => `<option ${qf.week === String(w) ? "selected" : ""}>${w}</option>`).join("")}</select></div>
        <div><label>Set</label><select data-qf="bank"><option value="">All</option>${BANKS.map((b) => `<option ${qf.bank === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
        <div><label>Status</label><select data-qf="status"><option value="">All</option>${["published", "draft", "archived"].map((s) => `<option ${qf.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        <div><label>Search</label><input type="search" data-qf="search" value="${escapeHTML(qf.search)}" placeholder="ID or text"></div></div>
      <div id="qlist"></div>`;
    am.querySelector(".filters").addEventListener("input", (e) => { const k = e.target.dataset.qf; if (k) { qf[k] = e.target.value; draw(); } });
    $("#qnew", am).onclick = () => editQuestion(null);
    $("#qlist", am).addEventListener("click", async (e) => {
      const ed = e.target.closest("[data-edit]"); if (ed) return editQuestion(S.questions.find((r) => r.id === ed.dataset.edit));
      const st = e.target.closest("[data-status]");
      if (st) { const { error } = await sb.from("questions").update({ status: st.dataset.status }).eq("id", st.dataset.id); if (error) return fail(error); toast(`Question ${st.dataset.status === "published" ? "published" : "unpublished"}.`); await refresh(); draw(); }
    });
    draw();
  }

  function editQuestion(row) {
    const q = row ? { ...row.data, id: row.id, status: row.status } : { id: "", exam: "SAT", week: 1, bank: "independent", difficulty: "Foundation", skill: "", choices: ["", "", "", ""], answer: 0, distractors: {}, status: "draft" };
    const skillOpts = (exam) => skillsFor(S.taxonomy, exam).map((s) => `<option value="${escapeHTML(s.skill)}" ${q.skill === s.skill ? "selected" : ""}>${escapeHTML(s.domain)} — ${escapeHTML(s.skill)}</option>`).join("");
    am.innerHTML = `<p class="small"><a href="#questions" id="back">← All questions</a></p>
      <h1 style="font-size:1.5rem">${row ? `Edit ${escapeHTML(row.id)}` : "New question"} ${row ? `<span class="badge">${escapeHTML(row.status)}</span>` : ""}</h1>
      <form id="qform" class="card" novalidate>
        <div class="filters">
          <div><label for="f-id">Question ID</label><input id="f-id" name="id" value="${escapeHTML(q.id)}" ${row ? "readonly" : ""} placeholder="e.g. SAT-W2-F01" required></div>
          <div><label for="f-exam">Exam</label><select id="f-exam" name="exam"><option ${q.exam === "SAT" ? "selected" : ""}>SAT</option><option ${q.exam === "GAT" ? "selected" : ""}>GAT</option></select></div>
          <div><label for="f-week">Week</label><input id="f-week" name="week" type="number" min="1" max="60" value="${q.week ?? ""}" placeholder="blank for simulator"></div>
          <div><label for="f-bank">Set</label><select id="f-bank" name="bank">${BANKS.map((b) => `<option ${q.bank === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
          <div><label for="f-diff">Difficulty</label><select id="f-diff" name="difficulty">${DIFFICULTIES.map((d) => `<option ${q.difficulty === d ? "selected" : ""}>${d}</option>`).join("")}</select></div>
          <div style="grid-column:span 2"><label for="f-skill">Domain — skill</label><select id="f-skill" name="skill">${skillOpts(q.exam)}</select></div>
        </div>
        <div class="filters">
          <div><label for="f-fmt">Question format</label><select id="f-fmt" name="format">${FORMATS.map((f) => `<option value="${f}" ${(q.format || "standard") === f ? "selected" : ""}>${f}</option>`).join("")}</select></div>
          <div><label for="f-blanks">Blanks (completion)</label><select id="f-blanks" name="blanks"><option value="">—</option><option ${q.blanks === 1 ? "selected" : ""}>1</option><option ${q.blanks === 2 ? "selected" : ""}>2</option></select></div>
          <div><label for="f-pl">Analogy pair — left word</label><input id="f-pl" name="pairLeft" value="${escapeHTML(q.pair?.[0] || "")}" placeholder="e.g. OVEN"></div>
          <div><label for="f-pr">Analogy pair — right word</label><input id="f-pr" name="pairRight" value="${escapeHTML(q.pair?.[1] || "")}" placeholder="e.g. BAKE"></div>
          <div style="grid-column:span 2"><label for="f-rel">Relationship tag (analogies, optional)</label><input id="f-rel" name="relationship" value="${escapeHTML(q.relationship || "")}" placeholder="e.g. tool–function"></div>
          <div><label for="f-concept">Concept tag (optional)</label><input id="f-concept" name="concept" value="${escapeHTML(q.concept || "")}" placeholder="e.g. comma splice, causality, pronoun reference"></div>
          <div><label for="f-repl">Replacement word (contextual error)</label><input id="f-repl" name="replacement" value="${escapeHTML(q.replacement || "")}" placeholder="e.g. discouraging"></div>
        </div>
        <p class="tiny muted">Formats: conventions questions put one blank in the text and choices are complete replacement segments (no repeated words around the blank); analogy choices are written “word : word”; double-blank completion choices are written “first — second”; contextual-error passages bold exactly four words with **…**; research-notes questions need notes and a goal.</p>
        <div class="field"><label for="f-notes">Research notes (rhetorical synthesis, one bullet per line)</label><textarea id="f-notes" name="notes" rows="4">${escapeHTML((q.notes || []).join("\n"))}</textarea></div>
        <div class="field"><label for="f-goal">Student goal (rhetorical synthesis)</label><input id="f-goal" name="goal" value="${escapeHTML(q.goal || "")}"></div>
        <div class="field"><label for="f-pid">Shared passage (GAT passage sets)</label><select id="f-pid" name="passageId"><option value="">— None: use the text field below —</option>${S.passages.map((p) => `<option value="${escapeHTML(p.id)}" ${q.passageId === p.id ? "selected" : ""}>${escapeHTML(p.id)} · ${escapeHTML(p.data.title || "")}${p.status !== "published" ? ` (${p.status})` : ""}</option>`).join("")}</select></div>
        <div class="field"><label for="f-ptitle">Passage label (optional, e.g. “The following text is from an original poem.”)</label><input id="f-ptitle" name="passageTitle" value="${escapeHTML(q.passageTitle || "")}"></div>
        <div class="field"><label for="f-passage">Question text / stimulus (blank lines separate paragraphs; **bold**, *italic*, __underline__)</label><textarea id="f-passage" name="passage" rows="6">${escapeHTML(q.passage || "")}</textarea></div>
        <div class="field"><label for="f-table">Table (optional JSON: {"caption":"…","headers":[…],"rows":[[…]]})</label><textarea id="f-table" name="table" class="code" style="min-height:80px">${q.table ? escapeHTML(JSON.stringify(q.table, null, 1)) : ""}</textarea></div>
        <div class="field"><label for="f-chart">Chart (optional JSON — bar or line; see docs/CONTENT-SCHEMA.md)</label><textarea id="f-chart" name="chart" class="code" style="min-height:90px">${q.chart ? escapeHTML(JSON.stringify(q.chart, null, 1)) : ""}</textarea></div>
        <div class="field"><label for="f-chl">Chart categories to highlight with the evidence (one per line)</label><textarea id="f-chl" name="chartHighlight" rows="2">${escapeHTML((q.chartHighlight || []).join("\n"))}</textarea></div>
        <div class="field"><label for="f-stem">Question stem</label><textarea id="f-stem" name="stem" rows="2">${escapeHTML(q.stem || "")}</textarea></div>
        <fieldset style="border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:0 0 14px"><legend class="small" style="font-weight:600">Answer choices — select the correct answer</legend>
          ${LETTERS.slice(0, 4).map((L, i) => `<div class="row" style="margin-bottom:8px;flex-wrap:nowrap"><label class="check" style="min-width:56px"><input type="radio" name="answer" value="${i}" ${q.answer === i ? "checked" : ""}> ${L}</label><input name="choice${i}" value="${escapeHTML(q.choices?.[i] || "")}" aria-label="Choice ${L}"></div>`).join("")}
        </fieldset>
        <div class="field"><label for="f-exp">Explanation of the correct answer</label><textarea id="f-exp" name="explanation" rows="3">${escapeHTML(q.explanation || "")}</textarea></div>
        <div class="grid grid-2">${LETTERS.slice(0, 4).map((L) => `<div class="field"><label>Distractor analysis — ${L} (leave blank for the correct choice)</label><textarea name="dist${L}" rows="2">${escapeHTML(q.distractors?.[L] || "")}</textarea></div>`).join("")}</div>
        <div class="field"><label for="f-str">Transferable strategy</label><input id="f-str" name="strategy" value="${escapeHTML(q.strategy || "")}"></div>
        <div class="field"><label for="f-ev">Evidence to highlight (one exact phrase per line)</label><textarea id="f-ev" name="evidence" rows="2">${escapeHTML((q.evidence || []).join("\n"))}</textarea></div>
        <div class="field"><label for="f-steps">Expert modeling steps (JSON array, modeled questions only)</label><textarea id="f-steps" name="steps" class="code">${q.steps ? escapeHTML(JSON.stringify(q.steps, null, 2)) : ""}</textarea>
          <p class="tiny muted">Each step: {"title":"…","text":"…","highlight":["phrase"],"eliminate":[0,2],"highlightChoices":[1]}</p></div>
        <div id="ferr"></div>
        <div class="row"><button type="button" class="btn btn-outline" data-a="preview">${icon("eye", "icon-sm")} Preview</button><button type="button" class="btn btn-outline" data-a="draft">Save as draft</button><button type="button" class="btn btn-primary" data-a="published">Save &amp; publish</button>
          ${row ? `<button type="button" class="btn btn-ghost" data-a="archived">Archive</button><button type="button" class="btn btn-danger" data-a="delete">${icon("trash", "icon-sm")} Delete</button>` : ""}</div>
      </form><div id="qprev" style="margin-top:20px"></div>`;
    $("#back", am).onclick = (e) => { e.preventDefault(); questions(); };
    $("#f-exam", am).onchange = (e) => { q.exam = e.target.value; $("#f-skill", am).innerHTML = skillOpts(q.exam); };

    const collect = () => {
      const F = new FormData($("#qform", am));
      const g = (k) => (F.get(k) ?? "").toString();
      const out = { id: g("id").trim(), exam: g("exam"), week: g("week") ? Number(g("week")) : null, bank: g("bank"), difficulty: g("difficulty"), skill: g("skill"),
        stem: g("stem").trim(), choices: [0, 1, 2, 3].map((i) => g(`choice${i}`).trim()), answer: F.get("answer") == null ? null : Number(F.get("answer")),
        explanation: g("explanation").trim(), strategy: g("strategy").trim(), distractors: {} };
      out.domain = skillsFor(S.taxonomy, out.exam).find((s) => s.skill === out.skill)?.domain || "";
      LETTERS.slice(0, 4).forEach((L, i) => { const v = g(`dist${L}`).trim(); if (v && i !== out.answer) out.distractors[L] = v; });
      if (g("passageId")) out.passageId = g("passageId"); else if (g("passage").trim()) out.passage = g("passage").replace(/\r/g, "");
      if (g("passageTitle").trim()) out.passageTitle = g("passageTitle").trim();
      const ev = g("evidence").split("\n").map((s) => s.trim()).filter(Boolean); if (ev.length) out.evidence = ev;
      const parseJ = (k, label) => { const t = g(k).trim(); if (!t) return undefined; try { return JSON.parse(t); } catch { throw new Error(`${label} is not valid JSON.`); } };
      out.table = parseJ("table", "Table"); out.steps = parseJ("steps", "Modeling steps"); out.chart = parseJ("chart", "Chart");
      if (!out.table) delete out.table; if (!out.steps) delete out.steps; if (!out.chart) delete out.chart;
      const fmt = g("format"); if (fmt && fmt !== "standard") out.format = fmt;
      if (g("blanks")) out.blanks = Number(g("blanks"));
      if (g("pairLeft").trim() || g("pairRight").trim()) out.pair = [g("pairLeft").trim(), g("pairRight").trim()];
      if (g("relationship").trim()) out.relationship = g("relationship").trim();
      if (g("concept").trim()) out.concept = g("concept").trim();
      if (g("replacement").trim()) out.replacement = g("replacement").trim();
      const notes = g("notes").split("\n").map((x) => x.replace(/^[-•]\s*/, "").trim()).filter(Boolean); if (notes.length) out.notes = notes;
      if (g("goal").trim()) out.goal = g("goal").trim();
      const chl = g("chartHighlight").split("\n").map((x) => x.trim()).filter(Boolean); if (chl.length) out.chartHighlight = chl;
      return out;
    };
    const check = (status) => {
      let out;
      try { out = collect(); } catch (e) { $("#ferr", am).innerHTML = `<div class="notice bad" style="margin-bottom:12px">${escapeHTML(e.message)}</div>`; return null; }
      out.status = status;
      const passages = Object.fromEntries(S.passages.map((p) => [p.id, p.data]));
      const v = validateQuestions([out], { taxonomy: S.taxonomy, passages, existingIds: row ? new Set() : new Set(S.questions.map((r) => r.id)) });
      if (!row && S.questions.some((r) => r.id === out.id)) v.errors.push({ ref: out.id, msg: "A question with this ID already exists." });
      $("#ferr", am).innerHTML = v.errors.length || v.warnings.length ? reportHTML({ passages: [], questions: v.ok, lessons: [], assessments: [], curriculum: [], errors: v.errors, warnings: v.warnings }) : "";
      return v.errors.length ? null : out;
    };
    $("#qform", am).addEventListener("click", async (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
      if (a === "preview") {
        const out = check("draft"); if (!out) return;
        const p = out.passageId ? S.passages.find((x) => x.id === out.passageId)?.data : null;
        const pq = p ? { ...out, passageId: undefined, passage: p.text, passageTitle: p.title } : out;
        $("#qprev", am).innerHTML = `<h2 style="font-size:1.2rem">Preview — as students will see it after submitting</h2><div class="q-layout">${stimulusHTML(pq)}<div class="q-panel">${promptHTML(pq)}${choicesHTML(pq, { locked: true, reveal: true })}${feedbackHTML(pq, null)}</div></div>`;
        $("#qprev", am).scrollIntoView({ behavior: "smooth" });
        return;
      }
      if (a === "delete") {
        if (!(await confirmDialog({ title: `Delete ${row.id}?`, body: "This permanently removes the question from the database (a copy is kept in Revision history). Consider archiving instead.", confirmLabel: "Delete", danger: true }))) return;
        const { error } = await sb.from("questions").delete().eq("id", row.id); if (error) return fail(error);
        toast("Question deleted."); await refresh(); return questions();
      }
      const out = check(a); if (!out) return;
      const { error } = await sb.from("questions").upsert(qRow(out, a)); if (error) return fail(error);
      toast(a === "published" ? "Saved and published." : a === "archived" ? "Archived." : "Draft saved.");
      await refresh(); editQuestion(S.questions.find((r) => r.id === out.id));
    });
  }

  /* ---------------- Passages ---------------- */
  function passages() {
    am.innerHTML = `<div class="row-between"><h1 style="font-size:1.6rem;margin:0">Passages</h1><button class="btn btn-primary" id="pnew">New passage</button></div>
      <p class="muted small">Shared passages are used by GAT passage sets (several questions per passage).</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Title</th><th>Used by</th><th>Status</th><th></th></tr></thead><tbody>
      ${S.passages.map((p) => `<tr><td><code>${escapeHTML(p.id)}</code></td><td>${escapeHTML(p.data.title || "")}</td><td>${S.questions.filter((q) => q.passage_id === p.id).length} questions</td><td><span class="status-dot ${p.status}"></span> ${p.status}</td><td><button class="btn btn-sm btn-outline" data-p="${escapeHTML(p.id)}">Edit</button></td></tr>`).join("") || `<tr><td colspan="5" class="muted">No passages in the database yet.</td></tr>`}</tbody></table></div><div id="ped"></div>`;
    const edit = (p) => {
      const d = p ? p.data : { title: "", text: "" };
      $("#ped", am).innerHTML = `<form class="card" style="margin-top:18px" id="pf"><h2 style="font-size:1.2rem">${p ? `Edit ${escapeHTML(p.id)}` : "New passage"}</h2>
        <div class="field"><label>ID</label><input name="id" value="${escapeHTML(p?.id || "")}" ${p ? "readonly" : ""}></div>
        <div class="field"><label>Title</label><input name="title" value="${escapeHTML(d.title || "")}"></div>
        <div class="field"><label>Text (blank lines separate paragraphs)</label><textarea name="text" rows="12">${escapeHTML(d.text || "")}</textarea></div>
        <div class="row"><button type="button" class="btn btn-outline" data-s="draft">Save draft</button><button type="button" class="btn btn-primary" data-s="published">Save &amp; publish</button>${p ? `<button type="button" class="btn btn-ghost" data-s="archived">Archive</button>` : ""}</div></form>`;
      $("#pf", am).addEventListener("click", async (e) => {
        const s = e.target.closest("[data-s]")?.dataset.s; if (!s) return;
        const F = new FormData($("#pf", am));
        const rec = { id: F.get("id").trim(), title: F.get("title").trim(), text: F.get("text").replace(/\r/g, "") };
        const v = validatePassages([rec]); if (v.errors.length) return toast(v.errors[0].msg, 4000);
        if (!p && S.passages.some((x) => x.id === rec.id)) return toast("That passage ID already exists.", 4000);
        const { error } = await sb.from("passages").upsert({ id: rec.id, data: rec, status: s }); if (error) return fail(error);
        toast("Passage saved."); await refresh(); passages();
      });
      $("#ped", am).scrollIntoView({ behavior: "smooth" });
    };
    $("#pnew", am).onclick = () => edit(null);
    am.querySelector("table").addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) edit(S.passages.find((x) => x.id === b.dataset.p)); });
  }

  /* ---------------- Lessons ---------------- */
  function lessons() {
    am.innerHTML = `<h1 style="font-size:1.6rem">Classroom lessons</h1>
      <p class="muted small">Each lesson defines the five classroom stages: objectives, skill instruction, the modeled, guided, diagnostic and exit question IDs, the review content and teacher-only stage notes. Edit the structure as JSON; use <em>Preview in Classroom Mode</em> to test drafts on this browser before publishing.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Week</th><th>Title</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>
      ${S.lessons.map((l) => `<tr><td>${l.week}</td><td>${escapeHTML(l.data.title || "")}</td><td><span class="status-dot ${l.status}"></span> ${l.status}</td><td class="tiny">${fmtDateTime(l.updated_at)}</td><td><button class="btn btn-sm btn-outline" data-l="${l.week}">Edit</button></td></tr>`).join("") || `<tr><td colspan="5" class="muted">No lessons in the database yet. Upload bundled content or create one below.</td></tr>`}</tbody></table></div>
      <div class="row" style="margin-top:12px"><button class="btn btn-primary" id="lnew">New lesson from Week 1 template</button></div><div id="led"></div>`;
    const edit = async (l) => {
      const B = await loadBundled();
      const data = l ? l.data : { ...JSON.parse(JSON.stringify(B.lessons[0])), week: Math.max(1, ...S.lessons.map((x) => x.week)) + (S.lessons.length ? 1 : 0), title: "New lesson", status: "draft" };
      $("#led", am).innerHTML = `<div class="card" style="margin-top:18px"><h2 style="font-size:1.2rem">Week ${data.week} lesson</h2>
        <textarea id="ljson" class="code" style="min-height:460px">${escapeHTML(JSON.stringify(data, null, 2))}</textarea><div id="lerr"></div>
        <div class="row" style="margin-top:12px"><button class="btn btn-outline" data-l2="preview">${icon("eye", "icon-sm")} Preview in Classroom Mode</button><button class="btn btn-outline" data-l2="draft">Save draft</button><button class="btn btn-primary" data-l2="published">Save &amp; publish</button></div>
        <p class="tiny muted">Publishing a lesson does not change the curriculum status. In <em>Curriculum</em>, set the week to “ready” to make it launchable.</p></div>`;
      $("#led", am).scrollIntoView({ behavior: "smooth" });
      $("#led", am).onclick = async (e) => {
        const a = e.target.closest("[data-l2]")?.dataset.l2; if (!a) return;
        let obj; try { obj = JSON.parse($("#ljson", am).value); } catch (err) { $("#lerr", am).innerHTML = `<div class="notice bad">Invalid JSON: ${escapeHTML(err.message)}</div>`; return; }
        const r = validateBundle({ questions: [], passages: [], lessons: [obj], assessments: [], curriculum: [] }, { taxonomy: S.taxonomy, existingQIdsAll: new Set([...S.questions.map((q) => q.id), ...B.questions.map((q) => q.id)]) });
        $("#lerr", am).innerHTML = r.errors.length || r.warnings.length ? reportHTML(r) : "";
        if (r.errors.length) return;
        if (a === "preview") {
          const qs = [...B.questions, ...S.questions.map((x) => ({ ...x.data, id: x.id }))];
          const ps = [...B.passages, ...S.passages.map((x) => ({ ...x.data, id: x.id }))];
          const cw = S.curriculum.find((c) => c.week === obj.week)?.data || B.curriculum.weeks.find((w) => w.week === obj.week) || { week: obj.week, title: obj.title, sat: obj.sat, gat: obj.gat };
          try { localStorage.setItem(PREVIEW_KEY, JSON.stringify({ lessons: [obj], questions: qs, passages: ps, curriculumWeek: { ...cw, week: obj.week, status: "ready" } })); } catch { return toast("Preview is too large for this browser's storage.", 4000); }
          window.open(`../index.html#/classroom/${obj.week}?preview=1`, "_blank", "noopener");
          return;
        }
        const { error } = await sb.from("lessons").upsert({ week: obj.week, data: obj, status: a }); if (error) return fail(error);
        toast("Lesson saved."); await refresh(); lessons();
      };
    };
    $("#lnew", am).onclick = () => edit(null);
    am.querySelector("table").addEventListener("click", (e) => { const b = e.target.closest("[data-l]"); if (b) edit(S.lessons.find((x) => x.week === Number(b.dataset.l))); });
  }

  /* ---------------- Curriculum ---------------- */
  async function curriculum() {
    const B = await loadBundled();
    const rows = (S.curriculum.length ? S.curriculum.map((c) => ({ ...c.data, week: c.week })) : B.curriculum.weeks).sort((a, b) => a.week - b.week);
    const opt = (exam, sel) => skillsFor(S.taxonomy, exam).map((s) => `<option value="${escapeHTML(s.skill)}" ${s.skill === sel ? "selected" : ""}>${escapeHTML(s.skill)}</option>`).join("");
    const rowHTML = (w) => `<tr data-week="${w.week}"><td><strong>${w.week}</strong></td><td><input data-k="title" value="${escapeHTML(w.title || "")}"></td>
      <td><select data-k="satSkill">${opt("SAT", w.sat?.skill)}</select><input data-k="satFocus" value="${escapeHTML(w.sat?.focus || "")}" placeholder="Display label" style="margin-top:4px"></td>
      <td><select data-k="gatSkill">${opt("GAT", w.gat?.skill)}</select><input data-k="gatFocus" value="${escapeHTML(w.gat?.focus || "")}" placeholder="Display label" style="margin-top:4px"></td>
      <td><select data-k="status"><option value="ready" ${w.status === "ready" ? "selected" : ""}>Ready</option><option value="in-development" ${w.status !== "ready" ? "selected" : ""}>In development</option></select></td></tr>`;
    am.innerHTML = `<h1 style="font-size:1.6rem">Curriculum</h1><p class="muted small">Change skills, sequencing and week status without editing code. A week marked <strong>Ready</strong> becomes launchable in Classroom Mode and opens in the Academies (it also needs a published lesson). Add weeks to extend beyond Week 7.</p>
      ${S.curriculum.length ? "" : `<div class="notice gold" style="margin-bottom:12px">The database has no curriculum yet — showing the bundled curriculum. Saving will store it in the database.</div>`}
      <div class="table-wrap"><table class="table" id="ctab"><thead><tr><th>Week</th><th>Title</th><th>SAT skill</th><th>GAT skill</th><th>Status</th></tr></thead><tbody>${rows.map(rowHTML).join("")}</tbody></table></div>
      <div class="row" style="margin-top:12px"><button class="btn btn-outline" id="cadd">Add week</button><button class="btn btn-primary" id="csave">Save curriculum</button></div>`;
    $("#cadd", am).onclick = () => { const n = Math.max(...$$("#ctab tbody tr", am).map((t) => Number(t.dataset.week))) + 1; $("#ctab tbody", am).insertAdjacentHTML("beforeend", rowHTML({ week: n, title: `Week ${n}`, sat: { skill: "Inferences" }, gat: { skill: "Word Relationships" }, status: "in-development" })); };
    $("#csave", am).onclick = async () => {
      const out = $$("#ctab tbody tr", am).map((tr) => {
        const v = (k) => tr.querySelector(`[data-k="${k}"]`).value.trim();
        const sd = skillsFor(S.taxonomy, "SAT").find((s) => s.skill === v("satSkill")), gd = skillsFor(S.taxonomy, "GAT").find((s) => s.skill === v("gatSkill"));
        return { week: Number(tr.dataset.week), title: v("title"), status: v("status"), sat: { domain: sd.domain, skill: sd.skill, focus: v("satFocus") || sd.skill }, gat: { domain: gd.domain, skill: gd.skill, focus: v("gatFocus") || gd.skill } };
      });
      const { error } = await sb.from("curriculum_weeks").upsert(out.map((w) => ({ week: w.week, data: w, status: "published" }))); if (error) return fail(error);
      toast("Curriculum saved."); await refresh(); curriculum();
    };
  }

  /* ---------------- Assessments ---------------- */
  // Mini-mocks: create, edit, reorder, set duration, publish/unpublish, preview, validate distribution, export.
  async function questionPool() {
    const B = await loadBundled();
    return new Map([...B.questions.map((q) => [q.id, q]), ...S.questions.map((r) => [r.id, { ...r.data, id: r.id, bank: r.bank, exam: r.exam, skill: r.skill, difficulty: r.difficulty }])]);
  }
  async function assessments() {
    const B = await loadBundled();
    const dbIds = new Set(S.assessments.map((a) => a.id));
    const bundledOnly = B.assessments.filter((a) => !dbIds.has(a.id));
    const pool = await questionPool();
    const distBadge = (exam, ids) => { const r = checkDistribution(exam, ids.map((id) => pool.get(id)).filter(Boolean)); return r.errors.length ? `<span class="badge bad">${r.errors.length} issue(s)</span>` : `<span class="badge ok">Distribution OK</span>`; };
    am.innerHTML = `<div class="row-between"><h1 style="font-size:1.6rem;margin:0">Simulator assessments</h1><button class="btn btn-primary" id="anew">New assessment</button></div>
      <p class="muted small">Mini-mocks are unofficial 20-question practice assessments. Their questions must use the <code>simulator</code> set so they never appear in weekly practice, modeling or Strategy Essentials. Distribution checks use the platform rules (SAT 5/6/4/5 with all 11 skills; GAT RC 8, Analogies 4, Contextual Error 4, Completion 2, Odd One Out 2).</p>
      ${bundledOnly.length ? `<div class="notice gold" style="margin-bottom:12px">${bundledOnly.length} bundled assessment(s) are not in the database yet (${bundledOnly.map((a) => escapeHTML(a.id)).join(", ")}). Use <em>Import &amp; export → Upload bundled content</em> to manage them here.</div>` : ""}
      <div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Title</th><th>Exam</th><th>Questions</th><th>Minutes</th><th>Distribution</th><th>Status</th><th></th></tr></thead><tbody>
      ${S.assessments.map((a) => `<tr><td><code>${escapeHTML(a.id)}</code></td><td>${escapeHTML(a.data.title || "")}</td><td>${examBadge(a.exam)}</td><td>${(a.data.questionIds || []).length}</td><td>${escapeHTML(a.data.defaultMinutes ?? "")}</td><td>${distBadge(a.exam, a.data.questionIds || [])}</td><td><span class="status-dot ${a.status}"></span> ${a.status}</td>
        <td class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn btn-sm btn-outline" data-as="${escapeHTML(a.id)}">Edit</button>${a.status === "published" ? `<button class="btn btn-sm btn-ghost" data-pub="${escapeHTML(a.id)}" data-to="draft">Unpublish</button>` : `<button class="btn btn-sm btn-ghost" data-pub="${escapeHTML(a.id)}" data-to="published">Publish</button>`}<button class="btn btn-sm btn-ghost" data-exp="${escapeHTML(a.id)}">Export</button></td></tr>`).join("") || `<tr><td colspan="8" class="muted">No assessments in the database yet.</td></tr>`}</tbody></table></div><div id="aed"></div>`;

    const exportOne = (a) => {
      const qs = (a.data.questionIds || []).map((id) => pool.get(id)).filter(Boolean);
      const pids = new Set(qs.map((q) => q.passageId).filter(Boolean));
      const ps = [...B.passages, ...S.passages.map((p) => ({ ...p.data, id: p.id }))].filter((p, i, arr) => pids.has(p.id) && arr.findIndex((x) => x.id === p.id) === i);
      downloadFile(`${a.id}.json`, JSON.stringify({ assessments: [{ ...a.data, id: a.id, exam: a.exam, status: a.status }], questions: qs, passages: ps }, null, 2), "application/json");
    };

    const edit = (a) => {
      const d = a ? { ...a.data, id: a.id, exam: a.exam } : { id: "", exam: "SAT", title: "", description: "", defaultMinutes: 24, distributionNote: "", questionIds: [] };
      let ids = [...(d.questionIds || [])];
      const render = () => {
        const qs = ids.map((id) => pool.get(id));
        const known = qs.filter(Boolean);
        const exam = $("#af [name=exam]", am)?.value || d.exam;
        const r = checkDistribution(exam, known);
        $("#alist", am).innerHTML = ids.length ? `<ol class="as-list">${ids.map((id, i) => { const q = pool.get(id);
            return `<li data-i="${i}"><span class="as-num">${i + 1}</span><code>${escapeHTML(id)}</code> ${q ? `<span class="small">${escapeHTML(q.exam === "GAT" && q.format === "odd-one-out" ? "Odd One Out" : q.domain || "")} · ${escapeHTML(q.skill)} · ${escapeHTML(q.difficulty)}</span>` : `<span class="badge bad">Unknown question</span>`}
              <span class="as-actions"><button type="button" class="btn btn-sm btn-ghost" data-mv="${i}" data-d="-1" aria-label="Move ${escapeHTML(id)} up" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="btn btn-sm btn-ghost" data-mv="${i}" data-d="1" aria-label="Move ${escapeHTML(id)} down" ${i === ids.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="btn btn-sm btn-ghost" data-rm="${i}" aria-label="Remove ${escapeHTML(id)}">Remove</button></span></li>`; }).join("")}</ol>` : `<p class="muted small">No questions assigned yet.</p>`;
        $("#adist", am).innerHTML = `<div class="notice ${r.errors.length ? "bad" : "ok"}" style="margin:10px 0"><strong>${r.errors.length ? `${r.errors.length} distribution issue(s)` : "Distribution matches the platform rules."}</strong>
            <div class="tiny" style="margin-top:6px">${Object.entries(r.counts.groups).map(([g, n]) => `${escapeHTML(g)} ${n}`).join(" · ")} | ${["Foundation", "Intermediate", "Advanced"].map((x) => `${x[0]}${r.counts.difficulty[x] || 0}`).join(" ")} | answers ${"ABCD".split("").map((L) => `${L}${r.counts.answers[L] || 0}`).join(" ")}</div>
            ${r.errors.length ? `<ul class="err-list">${r.errors.map((x) => `<li>${escapeHTML(x)}</li>`).join("")}</ul>` : ""}${r.warnings.length ? `<ul class="err-list" style="color:var(--ink-3)">${r.warnings.map((x) => `<li>Advisory: ${escapeHTML(x)}</li>`).join("")}</ul>` : ""}</div>`;
        return r;
      };
      const candidates = () => { const exam = $("#af [name=exam]", am).value; return [...pool.values()].filter((q) => q.bank === "simulator" && q.exam === exam && !ids.includes(q.id) && !B.retiredQuestions.some((x) => x.id === q.id)).sort((x, y) => x.id.localeCompare(y.id)); };
      $("#aed", am).innerHTML = `<form class="card" id="af" style="margin-top:18px" onsubmit="return false"><h2 class="h3">${a ? `Edit ${escapeHTML(a.id)}` : "New assessment"}</h2><div class="filters">
        <div><label for="af-id">ID</label><input id="af-id" name="id" value="${escapeHTML(d.id)}" ${a ? "readonly" : ""}></div>
        <div><label for="af-exam">Exam</label><select id="af-exam" name="exam"><option ${d.exam === "SAT" ? "selected" : ""}>SAT</option><option ${d.exam === "GAT" ? "selected" : ""}>GAT</option></select></div>
        <div><label for="af-min">Default minutes</label><input id="af-min" name="defaultMinutes" type="number" min="5" max="180" value="${escapeHTML(d.defaultMinutes || 20)}"></div></div>
        <div class="field"><label for="af-title">Title</label><input id="af-title" name="title" value="${escapeHTML(d.title || "")}"></div>
        <div class="field"><label for="af-desc">Description (shown on the assessment card)</label><input id="af-desc" name="description" value="${escapeHTML(d.description || "")}"></div>
        <div class="field"><label for="af-note">Distribution note</label><input id="af-note" name="distributionNote" value="${escapeHTML(d.distributionNote || "")}"></div>
        <h3 class="h4">Questions, in order</h3><div id="alist"></div>
        <div class="row" style="margin:8px 0"><label for="af-add" class="sr-only">Add a simulator question</label><select id="af-add" style="width:auto;max-width:420px"></select><button type="button" class="btn btn-sm btn-outline" id="af-addbtn">Add question</button>
          <details class="small"><summary>Paste IDs instead</summary><textarea id="af-ids" class="code" style="min-height:120px">${escapeHTML(ids.join("\n"))}</textarea><button type="button" class="btn btn-sm btn-outline" id="af-apply">Use these IDs</button></details></div>
        <div id="adist"></div><div id="aerr"></div>
        <div class="row"><button type="button" class="btn btn-outline" data-s="draft">Save draft</button><button type="button" class="btn btn-primary" data-s="published">Save &amp; publish</button><button type="button" class="btn btn-ghost" data-prev="1">Preview with answers</button>${a ? `<button type="button" class="btn btn-ghost" data-s="archived">Archive</button>` : ""}</div>
        <div id="aprev"></div></form>`;
      const fillAdd = () => { $("#af-add", am).innerHTML = candidates().map((q) => `<option value="${escapeHTML(q.id)}">${escapeHTML(q.id)} · ${escapeHTML(q.skill)} · ${escapeHTML(q.difficulty)}</option>`).join("") || `<option value="">No unassigned simulator questions</option>`; };
      fillAdd(); render();
      const form = $("#af", am);
      form.addEventListener("change", (e) => { if (e.target.name === "exam") { fillAdd(); render(); } });
      form.addEventListener("click", async (e) => {
        const mv = e.target.closest("[data-mv]"); if (mv) { const i = Number(mv.dataset.mv), j = i + Number(mv.dataset.d); [ids[i], ids[j]] = [ids[j], ids[i]]; render(); return; }
        const rm = e.target.closest("[data-rm]"); if (rm) { ids.splice(Number(rm.dataset.rm), 1); fillAdd(); render(); return; }
        if (e.target.closest("#af-addbtn")) { const v = $("#af-add", am).value; if (v) { ids.push(v); fillAdd(); render(); } return; }
        if (e.target.closest("#af-apply")) { ids = $("#af-ids", am).value.split("\n").map((x) => x.trim()).filter(Boolean); fillAdd(); render(); return; }
        if (e.target.closest("[data-prev]")) {
          $("#aprev", am).innerHTML = `<h3 class="h4" style="margin-top:16px">Preview (administrator view, answers shown)</h3>` + ids.map((id, i) => { const q = pool.get(id); if (!q) return `<p class="notice bad">${escapeHTML(id)} not found.</p>`;
              const pas = q.passageId ? [...B.passages, ...S.passages.map((p) => ({ ...p.data, id: p.id }))].find((p) => p.id === q.passageId) : null;
              return `<div class="card" style="margin:10px 0"><p class="tiny muted">${i + 1}. ${escapeHTML(q.id)} · ${escapeHTML(q.skill)} · ${escapeHTML(q.difficulty)}</p>${(() => { const pq = pas ? { ...q, passageId: undefined, passage: pas.text, passageTitle: pas.title } : q; return stimulusHTML(pq) + promptHTML(pq) + choicesHTML(pq, { selected: null, locked: true, reveal: true }) + feedbackHTML(pq, pq.answer); })()}</div>`; }).join("");
          return;
        }
        const s = e.target.closest("[data-s]")?.dataset.s; if (!s) return;
        const F = new FormData(form);
        const rec = { id: String(F.get("id")).trim(), exam: F.get("exam"), title: String(F.get("title")).trim(), description: String(F.get("description")).trim(), distributionNote: String(F.get("distributionNote")).trim(),
          defaultMinutes: Math.round(Number(F.get("defaultMinutes"))) || 20, isDemo: false, questionIds: ids };
        const errs = [];
        if (!/^[A-Za-z0-9_.\-]{3,64}$/.test(rec.id)) errs.push("Invalid assessment ID (3–64 letters, digits, dot, dash or underscore).");
        if (!a && S.assessments.some((x) => x.id === rec.id)) errs.push("An assessment with this ID already exists.");
        if (B.retiredAssessments.some((x) => x.id === rec.id)) errs.push("This ID belongs to a retired demonstration assessment; choose another.");
        if (!rec.title) errs.push("Title is required.");
        if (rec.defaultMinutes < 5 || rec.defaultMinutes > 180) errs.push("Default minutes must be between 5 and 180.");
        ids.forEach((id) => { const q = pool.get(id); if (!q) return errs.push(`Unknown question ${id}.`);
          if (q.bank !== "simulator") errs.push(`${id} is in the "${q.bank}" set — simulator questions must be unique to the simulator.`);
          if (q.exam !== rec.exam) errs.push(`${id} is a ${q.exam} question.`); });
        if (new Set(ids).size !== ids.length) errs.push("Duplicate question IDs in this assessment.");
        const others = S.assessments.filter((x) => x.id !== rec.id && x.status !== "archived");
        ids.forEach((id) => { const o = others.find((x) => (x.data.questionIds || []).includes(id)); if (o) errs.push(`${id} is already used in ${o.id}; each mini-mock should contain unseen questions.`); });
        const r = render();
        if (s === "published") r.errors.forEach((x) => errs.push(`Distribution: ${x}`)); // drafts may be incomplete; publishing requires a valid distribution
        $("#aerr", am).innerHTML = errs.length ? `<div class="notice bad" style="margin-bottom:12px"><ul class="err-list">${errs.map((x) => `<li>${escapeHTML(x)}</li>`).join("")}</ul></div>` : "";
        if (errs.length) return;
        const { error } = await sb.from("assessments").upsert({ id: rec.id, exam: rec.exam, data: rec, status: s }); if (error) return fail(error);
        toast(s === "published" ? "Assessment saved and published." : s === "archived" ? "Assessment archived." : "Draft saved."); await refresh(); assessments();
      });
    };
    $("#anew", am).onclick = () => edit(null);
    am.querySelector("table").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-as]"); if (b) return edit(S.assessments.find((x) => x.id === b.dataset.as));
      const x = e.target.closest("[data-exp]"); if (x) return exportOne(S.assessments.find((y) => y.id === x.dataset.exp));
      const p = e.target.closest("[data-pub]"); if (!p) return;
      const a = S.assessments.find((y) => y.id === p.dataset.pub);
      if (p.dataset.to === "published") { const r = checkDistribution(a.exam, (a.data.questionIds || []).map((id) => pool.get(id)).filter(Boolean)); if (r.errors.length) return toast(`Cannot publish: ${r.errors[0]}`, 5000); }
      const { error } = await sb.from("assessments").update({ status: p.dataset.to }).eq("id", a.id); if (error) return fail(error);
      toast(p.dataset.to === "published" ? "Published." : "Unpublished (now a draft; hidden from students)."); await refresh(); assessments();
    });
  }

  /* ---------------- Modules & Strategy Essentials ---------------- */
  async function modules() {
    const B = await loadBundled();
    if (S.modulesMissing) { am.innerHTML = `<h1 style="font-size:1.6rem">Modules &amp; Strategy Essentials</h1><div class="notice gold">The <code>modules</code> table does not exist yet. Run <code>supabase/07_phase5_simulator_essentials.sql</code> in the Supabase SQL editor, then reload this page. Until then the site uses the bundled module files.</div>`; return; }
    const dbIds = new Set(S.modules.map((m) => m.id));
    const rows = [...S.modules.map((m) => ({ id: m.id, exam: m.exam, type: m.type, data: m.data, status: m.status, src: "database" })), ...B.modules.filter((m) => !dbIds.has(m.id)).map((m) => ({ id: m.id, exam: m.exam, type: m.type || "instruction", data: m, status: "bundled", src: "bundled" }))];
    am.innerHTML = `<div class="row-between"><h1 style="font-size:1.6rem;margin:0">Modules &amp; Strategy Essentials</h1><button class="btn btn-primary" id="mnew">New module</button></div>
      <p class="muted small">SAT Strategy Essentials are self-paced supplementary modules (strategy guide, two expert models, ten practice questions, recap and traps). They are never assigned to an instructional week. Edit the JSON below; it is validated before saving. Bundled modules can be copied into the database by saving them.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Title</th><th>Exam</th><th>Type</th><th>Source</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((m) => `<tr><td><code>${escapeHTML(m.id)}</code></td><td>${escapeHTML(m.data.title || "")}</td><td>${examBadge(m.exam)}</td><td>${m.type === "essentials" ? "Strategy Essentials" : "Instruction"}</td><td>${m.src}</td><td>${m.src === "database" ? `<span class="status-dot ${m.status}"></span> ${m.status}` : "bundled file"}</td><td><button class="btn btn-sm btn-outline" data-m="${escapeHTML(m.id)}">Edit</button></td></tr>`).join("")}</tbody></table></div><div id="med"></div>`;
    const edit = (m) => {
      const d = m ? { ...m.data, id: m.id, exam: m.exam, type: m.type } : { id: "sat-new-module", exam: "SAT", type: "essentials", order: 5, domain: "", skill: "", title: "", summary: "", stems: [], strategy: [{ step: "", detail: "" }], traps: [{ name: "", desc: "" }], recap: [""], modeled: ["", ""], collection: "SAT Strategy Essentials", collectionSubtitle: "Four essential skills for comprehensive SAT preparation." };
      delete d.status;
      $("#med", am).innerHTML = `<div class="card" style="margin-top:18px"><h2 class="h3">${m ? `Edit ${escapeHTML(m.id)}` : "New module"}</h2>
        <label for="mjson">Module JSON</label><textarea id="mjson" class="code" style="min-height:360px">${escapeHTML(JSON.stringify(d, null, 2))}</textarea><div id="merr"></div>
        <div class="row" style="margin-top:10px"><button class="btn btn-outline" data-ms="draft">Save draft</button><button class="btn btn-primary" data-ms="published">Save &amp; publish</button>${m && m.src === "database" ? `<button class="btn btn-ghost" data-ms="archived">Archive</button>` : ""}</div></div>`;
      $("#med", am).addEventListener("click", async (e) => {
        const st = e.target.closest("[data-ms]")?.dataset.ms; if (!st) return;
        let obj; try { obj = JSON.parse($("#mjson", am).value); } catch (err) { $("#merr", am).innerHTML = `<div class="notice bad">Invalid JSON: ${escapeHTML(err.message)}</div>`; return; }
        const known = new Set([...B.questions.map((q) => q.id), ...S.questions.map((q) => q.id)]);
        const r = moduleErrors(obj, known);
        if (m && obj.id !== m.id) r.errors.push("The id of an existing module cannot be changed.");
        if (!m && rows.some((x) => x.id === obj.id)) r.errors.push("A module with this id already exists.");
        $("#merr", am).innerHTML = r.errors.length || r.warnings.length ? `<div class="notice ${r.errors.length ? "bad" : "gold"}" style="margin-top:10px"><ul class="err-list">${[...r.errors, ...r.warnings.map((w) => `Warning: ${w}`)].map((x) => `<li>${escapeHTML(x)}</li>`).join("")}</ul></div>` : "";
        if (r.errors.length) return;
        const { error } = await sb.from("modules").upsert({ id: obj.id, exam: obj.exam, type: obj.type || "instruction", data: obj, status: st }); if (error) return fail(error);
        toast("Module saved."); await refresh(); modules();
      });
    };
    $("#mnew", am).onclick = () => edit(null);
    am.querySelector("table").addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (b) edit(rows.find((x) => x.id === b.dataset.m)); });
  }

  /* ---------------- Import & export ---------------- */
  function importer() {
    am.innerHTML = `<h1 style="font-size:1.6rem">Import &amp; export</h1>
      <div class="card" style="margin-bottom:18px"><h3>${icon("upload", "icon-sm")} Bulk import</h3>
        <p class="small muted">Upload a JSON bundle (questions, passages, lessons, assessments, curriculum) or a CSV of questions. Everything is validated before anything is saved: missing choices, invalid answer references, missing explanations, duplicate IDs, invalid skills or difficulty levels and malformed data are all reported.</p>
        <div class="row"><input type="file" id="imf" accept=".json,.csv"><button class="btn btn-sm btn-outline" data-t="json">${icon("download", "icon-sm")} JSON template</button><button class="btn btn-sm btn-outline" data-t="csv">${icon("download", "icon-sm")} CSV template</button></div>
        <div id="imrep"></div></div>
      <div class="card" style="margin-bottom:18px"><h3>${icon("database", "icon-sm")} Upload bundled content</h3>
        <p class="small muted">Copies the content shipped with the website (Weeks 1–7, SAT Strategy Essentials, the six Exam Simulator mini-mocks, modules, lessons and the curriculum) into the database as <strong>published</strong> records, so you can manage it here. Existing records with the same IDs are overwritten.</p>
        <button class="btn btn-primary" id="seed">Upload bundled content</button><div id="seedrep"></div></div>
      <div class="card"><h3>${icon("download", "icon-sm")} Export</h3><p class="small muted">Download all database content, including drafts and archived items.</p>
        <div class="row"><button class="btn btn-outline" id="exj">Export everything (JSON)</button><button class="btn btn-outline" id="exc">Export questions (CSV)</button></div></div>`;
    am.querySelector(".card").addEventListener("click", (e) => { const t = e.target.closest("[data-t]")?.dataset.t; if (t) downloadTemplates(t); });
    $("#imf", am).addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const B = await loadBundled();
      let r;
      try {
        const b = await parseImportFile(f);
        r = validateBundle(b, { taxonomy: S.taxonomy, existingPassages: Object.fromEntries([...B.passages.map((p) => [p.id, p]), ...S.passages.map((p) => [p.id, p.data])]), existingQuestionIds: new Set(S.questions.map((q) => q.id)), existingQIdsAll: new Set([...S.questions.map((q) => q.id), ...B.questions.map((q) => q.id)]) });
      } catch (err) { $("#imrep", am).innerHTML = `<div class="notice bad" style="margin-top:12px">${escapeHTML(err.message)}</div>`; return; }
      const n = r.questions.length + r.passages.length + r.lessons.length + r.assessments.length + r.curriculum.length;
      $("#imrep", am).innerHTML = reportHTML(r) + (n ? `<div class="row" style="margin-top:12px">
        <button class="btn btn-outline" data-imp="draft">${r.errors.length ? "Import valid items only, as drafts" : "Import as drafts"}</button>
        <button class="btn btn-primary" data-imp="published">${r.errors.length ? "Import valid items only, published" : "Import and publish"}</button>
        ${r.errors.length ? `<button class="btn btn-ghost" data-imp="report">Download error report</button>` : ""}</div>` : "");
      $("#imrep", am).onclick = async (ev) => {
        const m = ev.target.closest("[data-imp]")?.dataset.imp; if (!m) return;
        if (m === "report") return downloadFile("import-errors.csv", toCSV([["Item", "Problem"], ...r.errors.map((x) => [x.ref, x.msg]), ...r.warnings.map((x) => [x.ref, `Warning: ${x.msg}`])]), "text/csv");
        try { await importBundle(r, m); toast(`Imported ${n} item(s).`); await refresh(); } catch (err) { fail(err); }
      };
    });
    $("#seed", am).onclick = async () => {
      if (!(await confirmDialog({ title: "Upload bundled content?", body: "Bundled questions, passages, lessons, assessments and curriculum will be saved to the database as published records. Records with matching IDs will be overwritten (previous versions are kept in Revision history).", confirmLabel: "Upload" }))) return;
      const B = await loadBundled();
      const r = validateBundle({ questions: B.questions, passages: B.passages, lessons: B.lessons, assessments: B.assessments, modules: S.modulesMissing ? [] : B.modules, curriculum: B.curriculum.weeks }, { taxonomy: S.taxonomy });
      if (r.errors.length) { $("#seedrep", am).innerHTML = reportHTML(r); return; }
      try {
        await importBundle(r, "published");
        // Retired demonstration items: archive any copies an earlier upload published (history is kept; nothing is deleted).
        const retiredA = B.retiredAssessments.map((a) => a.id).filter((id) => S.assessments.some((x) => x.id === id));
        const retiredQ = B.retiredQuestions.map((q) => q.id).filter((id) => S.questions.some((x) => x.id === id));
        if (retiredA.length) { const { error } = await sb.from("assessments").update({ status: "archived" }).in("id", retiredA); if (error) throw error; }
        for (let i = 0; i < retiredQ.length; i += 100) { const { error } = await sb.from("questions").update({ status: "archived" }).in("id", retiredQ.slice(i, i + 100)); if (error) throw error; }
        $("#seedrep", am).innerHTML = `<div class="notice ok" style="margin-top:12px">Uploaded ${r.questions.length} questions, ${r.passages.length} passages, ${r.lessons.length} lessons, ${r.assessments.length} assessments, ${r.modules.length} modules and ${r.curriculum.length} curriculum weeks.${retiredA.length + retiredQ.length ? ` Archived ${retiredA.length} retired demonstration assessment(s) and ${retiredQ.length} demonstration question(s).` : ""}${S.modulesMissing ? " Modules were skipped: run migration 07 to add the modules table." : ""}</div>`; await refresh();
      }
      catch (err) { fail(err); }
    };
    $("#exj", am).onclick = () => downloadFile(`nvs-hub-content-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({
      exportedAt: new Date().toISOString(),
      curriculum: S.curriculum.map((c) => ({ ...c.data, week: c.week })),
      lessons: S.lessons.map((l) => ({ ...l.data, week: l.week, publishStatus: l.status })),
      passages: S.passages.map((p) => ({ ...p.data, id: p.id, status: p.status })),
      questions: S.questions.map((q) => ({ ...q.data, id: q.id, status: q.status })),
      assessments: S.assessments.map((a) => ({ ...a.data, id: a.id, exam: a.exam, status: a.status })),
      modules: S.modules.map((m) => ({ ...m.data, id: m.id, exam: m.exam, type: m.type, status: m.status })),
    }, null, 2), "application/json");
    $("#exc", am).onclick = () => downloadFile(`nvs-hub-questions-${new Date().toISOString().slice(0, 10)}.csv`, toCSV([CSV_COLUMNS, ...S.questions.map((q) => questionToCSVRow({ ...q.data, id: q.id, status: q.status }))]), "text/csv");
  }

  /* ---------------- Revisions ---------------- */
  async function revisions() {
    const { data, error } = await sb.from("content_revisions").select("*").order("changed_at", { ascending: false }).limit(150);
    if (error) return fail(error);
    am.innerHTML = `<h1 style="font-size:1.6rem">Revision history</h1><p class="muted small">Every update or deletion automatically keeps the previous version. Restoring writes that version back as a <strong>draft</strong>.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Table</th><th>Record</th><th>Change</th><th>Previous status</th><th></th></tr></thead><tbody>
      ${data.map((r, i) => `<tr><td class="tiny">${fmtDateTime(r.changed_at)}</td><td>${escapeHTML(r.table_name)}</td><td><code>${escapeHTML(r.record_id)}</code></td><td>${escapeHTML(r.operation)}</td><td>${escapeHTML(r.old_status || "")}</td><td><button class="btn btn-sm btn-outline" data-rv="${i}">Restore as draft</button></td></tr>`).join("") || `<tr><td colspan="6" class="muted">No revisions yet.</td></tr>`}</tbody></table></div>`;
    am.querySelector("table").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-rv]"); if (!b) return;
      const r = data[Number(b.dataset.rv)];
      if (!(await confirmDialog({ title: "Restore this version?", body: `The ${escapeHTML(r.table_name)} record <code>${escapeHTML(r.record_id)}</code> will be replaced by this earlier version and saved as a draft.`, confirmLabel: "Restore" }))) return;
      const d = r.old_data;
      let row;
      if (r.table_name === "questions") row = qRow({ ...d, id: r.record_id }, "draft");
      else if (r.table_name === "lessons") row = { week: Number(r.record_id), data: d, status: "draft" };
      else if (r.table_name === "curriculum_weeks") row = { week: Number(r.record_id), data: d, status: "published" };
      else if (r.table_name === "assessments") row = { id: r.record_id, exam: d.exam, data: d, status: "draft" };
      else if (r.table_name === "modules") row = { id: r.record_id, exam: d.exam, type: d.type || "instruction", data: d, status: "draft" };
      else row = { id: r.record_id, data: d, status: "draft" };
      const { error: e2 } = await sb.from(r.table_name).upsert(row); if (e2) return fail(e2);
      toast("Restored as draft."); revisions();
    });
  }

  go(SECTIONS.some(([k]) => k === section) ? section : "overview");
}

(async () => {
  const gate = await adminGate(main, { title: "Content Management Portal", onReady: app });
  if (gate.offline && gate.mount) offlineTools(gate.mount);
})();
