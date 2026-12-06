import { content, orderForPractice } from "../core/content.js";
import { store } from "../core/store.js";
import { setTitle, emptyState, confirmDialog, toast, examBadge, diffBadge, pct, $, fmtDateTime } from "../core/ui.js";
import { escapeHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { mountQuestion } from "../engines/practice.js";

const BANK_OPTS = [
  { v: "independent", label: "Independent practice bank" },
  { v: "guided", label: "Guided practice questions" },
  { v: "essentials", label: "SAT Strategy Essentials practice" },
  { v: "all", label: "All practice questions" },
];

export function render(el, ctx) {
  return ctx.mode === "practice" ? practice(el) : setup(el, ctx.query);
}

/* ---------------- Session setup ---------------- */
function matching(f) {
  const banks = f.bank === "all" ? ["independent", "guided", "essentials"] : [f.bank || "independent"];
  let list = content.questions({ exam: f.exam || undefined, week: f.week || undefined, module: f.module || undefined, domain: f.domain || undefined, skill: f.skill || undefined, difficulty: f.difficulty || undefined, bank: banks });
  if (f.show === "unattempted") list = list.filter((q) => !store.qstate(q.id));
  if (f.show === "incorrect") list = list.filter((q) => { const s = store.qstate(q.id); return s && s.everWrong && !s.corrected; });
  if (f.show === "bookmarked") list = list.filter((q) => store.isBookmarked(q.id));
  return orderForPractice(list);
}

function shuffleGroups(list) {
  // keep GAT passage sets together, shuffle groups
  const groups = new Map();
  list.forEach((q) => { const k = q.passageId || q.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); });
  const arr = [...groups.values()];
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr.flat();
}

function startSession(f, list) {
  const ids = (f.order === "shuffle" ? shuffleGroups(list) : list).map((q) => q.id);
  const parts = [f.exam || "SAT & GAT", f.module ? (content.module(f.module)?.title ? `Strategy Essentials: ${content.module(f.module).title}` : "Strategy Essentials") : f.bank === "essentials" ? "SAT Strategy Essentials" : f.week ? `Week ${f.week}` : "All weeks", f.skill || "", f.difficulty || "All levels", f.show && f.show !== "all" ? { unattempted: "Unattempted", incorrect: "Previously incorrect", bookmarked: "Bookmarked" }[f.show] : ""].filter(Boolean);
  store.saveSession({ id: Date.now().toString(36), createdAt: Date.now(), label: parts.join(" · "), ids, index: 0, answers: {} });
  location.hash = "#/practice";
}

function setup(el, query) {
  setTitle("Question Bank");
  const tax = content.taxonomy();
  const weeks = content.curriculum();
  const f = { exam: query.exam || "", week: query.week || "", domain: query.domain || "", skill: query.skill || "", difficulty: query.difficulty || "", bank: query.bank || (query.module ? "essentials" : "independent"), module: query.module || "", show: query.show || "all", order: "standard" };
  if (query.start === "1") {
    const list = matching(f);
    if (list.length) { startSession(f, list); return; }
  }
  const session = store.getSession();
  const profile = store.get().profile;

  el.innerHTML = `<div class="container page">
    <div class="page-head"><span class="eyebrow">${icon("layers", "icon-sm")} Question Bank</span><h1>Practice with instant feedback</h1>
      <p class="lead">Build a practice set by exam, week, skill and difficulty. After each answer you will see the correct choice, a full explanation and why each distractor is wrong.</p></div>
    ${session && session.ids.length && Object.keys(session.answers).length < session.ids.length ? `<div class="notice gold" style="margin-bottom:18px"><div class="row-between"><div><strong>Resume your practice session?</strong><br><span class="small">${escapeHTML(session.label)} · ${Object.keys(session.answers).length} of ${session.ids.length} answered · started ${fmtDateTime(session.createdAt)}</span></div>
      <div class="row"><a class="btn btn-primary btn-sm" href="#/practice">Resume</a><button class="btn btn-outline btn-sm" data-act="discard">Discard</button></div></div></div>` : ""}
    <div class="card" style="margin-bottom:18px">
      <div class="filters" id="qb-filters"></div>
      <div class="row-between" style="margin-top:18px;border-top:1px solid var(--line);padding-top:16px">
        <div id="qb-count" class="muted" aria-live="polite"></div>
        <div class="row"><label class="check"><input type="checkbox" id="qb-shuffle"> Shuffle order</label>
          <button class="btn btn-primary" data-act="start">${icon("play", "icon-sm")} Start practice</button></div>
      </div>
    </div>
    ${!profile.answered ? `<div class="card" id="qb-profile" style="margin-bottom:18px"><div class="row-between"><div><h2 class="h3" style="font-size:1rem;margin:0">Optional: help your teachers understand Hub usage</h2>
      <p class="small muted" style="margin:4px 0 0">Choose your grade and section to add them to anonymous usage statistics. No names or personal details are collected. <a href="#/privacy">Learn more</a>.</p></div>
      <div class="row"><select id="pf-grade" aria-label="Grade" style="width:auto"><option value="">Grade…</option><option>10</option><option>11</option><option>12</option></select>
      <select id="pf-section" aria-label="Section" style="width:auto"><option value="">Section…</option><option value="boys">Boys</option><option value="girls">Girls</option></select>
      <button class="btn btn-sm btn-outline" data-act="profile-save">Save</button><button class="btn btn-sm btn-ghost" data-act="profile-skip">Skip</button></div></div></div>` : ""}
    <div id="qb-preview"></div>
  </div>`;
  const root = el.firstElementChild;

  const drawFilters = () => {
    const exams = f.exam ? [f.exam] : ["SAT", "GAT"];
    const domains = [...new Set(exams.flatMap((e) => tax[e].domains.map((d) => d.name)))];
    const skills = [...new Set(exams.flatMap((e) => tax[e].domains.filter((d) => !f.domain || d.name === f.domain).flatMap((d) => d.skills)))];
    $("#qb-filters", root).innerHTML = `
      <div><label for="q-exam">Exam</label><select id="q-exam" data-f="exam"><option value="">SAT and GAT</option>${["SAT", "GAT"].map((e) => `<option ${f.exam === e ? "selected" : ""}>${e}</option>`).join("")}</select></div>
      <div><label for="q-week">Week</label><select id="q-week" data-f="week"><option value="">All weeks</option>${weeks.map((w) => `<option value="${w.week}" ${String(f.week) === String(w.week) ? "selected" : ""}>Week ${w.week}${w.status === "ready" ? "" : " (in development)"}</option>`).join("")}</select></div>
      <div><label for="q-domain">Domain</label><select id="q-domain" data-f="domain"><option value="">All domains</option>${domains.map((d) => `<option ${f.domain === d ? "selected" : ""}>${escapeHTML(d)}</option>`).join("")}</select></div>
      <div><label for="q-skill">Skill</label><select id="q-skill" data-f="skill"><option value="">All skills</option>${skills.map((s) => `<option ${f.skill === s ? "selected" : ""}>${escapeHTML(s)}</option>`).join("")}</select></div>
      <div><label for="q-diff">Difficulty</label><select id="q-diff" data-f="difficulty"><option value="">All levels</option>${["Foundation", "Intermediate", "Advanced"].map((d) => `<option ${f.difficulty === d ? "selected" : ""}>${d}</option>`).join("")}</select></div>
      <div><label for="q-bank">Question set</label><select id="q-bank" data-f="bank">${BANK_OPTS.map((b) => `<option value="${b.v}" ${f.bank === b.v ? "selected" : ""}>${b.label}</option>`).join("")}</select></div>
      ${(!f.exam || f.exam === "SAT") && content.modulesOf("essentials").length ? `<div><label for="q-module">Strategy Essentials module</label><select id="q-module" data-f="module"><option value="">Any (no module filter)</option>${content.modulesOf("essentials").map((m) => `<option value="${escapeHTML(m.id)}" ${f.module === m.id ? "selected" : ""}>${escapeHTML(m.title)}</option>`).join("")}</select></div>` : ""}
      <div><label for="q-show">Show</label><select id="q-show" data-f="show">
        <option value="all" ${f.show === "all" ? "selected" : ""}>All questions</option>
        <option value="unattempted" ${f.show === "unattempted" ? "selected" : ""}>Unattempted only</option>
        <option value="incorrect" ${f.show === "incorrect" ? "selected" : ""}>Previously incorrect</option>
        <option value="bookmarked" ${f.show === "bookmarked" ? "selected" : ""}>Bookmarked</option></select></div>`;
    const list = matching(f);
    $("#qb-count", root).innerHTML = `<strong style="color:var(--navy)">${list.length}</strong> question${list.length === 1 ? "" : "s"} match your filters`;
    $('[data-act="start"]', root).disabled = !list.length;
    const sat = list.filter((q) => q.exam === "SAT").length, gat = list.length - sat;
    $("#qb-preview", root).innerHTML = list.length
      ? `<div class="grid grid-4">${["Foundation", "Intermediate", "Advanced"].map((d) => { const n = list.filter((q) => q.difficulty === d).length; const done = list.filter((q) => q.difficulty === d && store.qstate(q.id)).length; return `<div class="stat"><div class="stat-label">${d}</div><div class="stat-value">${n}</div><div class="stat-sub">${done} attempted</div></div>`; }).join("")}
         <div class="stat"><div class="stat-label">By exam</div><div class="stat-value" style="font-size:1.3rem;margin-top:10px">${sat} SAT · ${gat} GAT</div></div></div>`
      : emptyState({ iconName: "layers", title: "No questions match these filters", body: f.skill === "Mixed Verbal Reasoning" ? `Mixed Verbal Reasoning is the Week 7 review label; each review question is recorded under its own domain and skill. <a href="#/bank?exam=GAT&week=7">Open Week 7 practice</a>.` : f.skill && content.moduleForSkill(f.exam || "GAT", f.skill) ? `${escapeHTML(content.moduleForSkill(f.exam || "GAT", f.skill).practiceStatus)} <a href="#/gat/module/${content.moduleForSkill(f.exam || "GAT", f.skill).id}">Read the instruction module</a>.` : f.show === "incorrect" ? "You have no uncorrected mistakes for this selection — well done." : f.show === "bookmarked" ? "You have not bookmarked any questions in this selection yet." : f.week && !content.weekIsReady(f.week) ? `Week ${escapeHTML(f.week)} is still in content development.` : "Try widening your selection.", action: `<button class="btn btn-outline" data-act="reset">Reset filters</button>` });
  };

  root.addEventListener("change", (e) => {
    const k = e.target.dataset.f;
    if (k) { f[k] = e.target.value; if (k === "exam") { f.domain = ""; f.skill = ""; if (f.exam === "GAT") f.module = ""; } if (k === "module" && f.module) { f.bank = "essentials"; f.week = ""; } if (k === "week" && f.week && f.bank === "essentials") f.bank = "independent"; if (k === "domain") f.skill = ""; drawFilters(); }
  });
  root.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "start") { f.order = $("#qb-shuffle", root).checked ? "shuffle" : "standard"; const list = matching(f); if (list.length) startSession(f, list); }
    if (a === "reset") { Object.assign(f, { exam: "", week: "", module: "", domain: "", skill: "", difficulty: "", bank: "independent", show: "all" }); drawFilters(); }
    if (a === "discard" && await confirmDialog({ title: "Discard this session?", body: "Answers you already submitted stay in your performance record. Only the unfinished session is removed.", confirmLabel: "Discard", danger: true })) { store.clearSession(); setup(el, {}); }
    if (a === "profile-save") { const g = $("#pf-grade", root).value || null, s = $("#pf-section", root).value || null; store.setProfile({ grade: g, section: s }); $("#qb-profile", root)?.remove(); toast("Thank you — saved on this browser only."); }
    if (a === "profile-skip") { store.setProfile({ grade: null, section: null }); $("#qb-profile", root)?.remove(); }
  });
  drawFilters();
}

/* ---------------- Practice session ---------------- */
function practice(el) {
  const session = store.getSession();
  setTitle("Practice session");
  if (!session || !session.ids?.length) { location.hash = "#/bank"; return; }
  session.ids = session.ids.filter((id) => content.question(id));   // content may have been unpublished
  if (!session.ids.length) { store.clearSession(); location.hash = "#/bank"; return; }
  let mounted = null;
  // Sessions opened from a lesson, Academy module or Strategy Essentials keep that context.
  const cx = session.ctx || null;
  const safeHref = (h) => (typeof h === "string" && h.startsWith("#/") ? h : "#/");
  const ctxBar = cx ? `<div class="focus-bar">
      <a class="btn btn-sm btn-outline" href="${escapeHTML(safeHref(cx.back?.href))}" data-back>${icon("arrowLeft", "icon-sm")} ${escapeHTML(cx.back?.label || "Back")}</a>
      <a class="btn btn-sm btn-ghost" href="${escapeHTML(safeHref(cx.set?.href))}">${escapeHTML(cx.set?.label || "Choose another level")}</a></div>` : "";

  el.innerHTML = `<div class="container page">${ctxBar}<div class="practice-top">
      <div><h1 class="sr-only">Practice session</h1><span class="eyebrow">${icon("layers", "icon-sm")} ${cx ? escapeHTML(cx.eyebrow || "Practice") : "Practice session"}</span><div class="small muted">${escapeHTML(session.label)}</div></div>
      <div class="row"><span id="ps-num" class="badge" aria-live="polite"></span><button class="btn btn-sm btn-outline" data-act="end">End session</button></div></div>
    <div class="progress" aria-hidden="true" style="margin-bottom:20px"><span id="ps-bar"></span></div>
    <div id="ps-q"></div></div>`;
  const root = el.firstElementChild;

  const answeredCount = () => Object.keys(session.answers).length;

  const show = () => {
    mounted?.destroy();
    const total = session.ids.length;
    if (session.index >= total) return summary();
    const q = content.question(session.ids[session.index]);
    $("#ps-num", root).textContent = `Question ${session.index + 1} of ${total}`;
    $("#ps-bar", root).style.width = `${(answeredCount() / total) * 100}%`;
    const prior = session.answers[q.id] || null;
    const isLast = session.index === total - 1;
    mounted = mountQuestion($("#ps-q", root), q, {
      context: "practice",
      prior,
      actionsHTML: (answered) => answered ? `<button class="btn btn-primary" data-act="next" style="margin-left:auto">${isLast ? "See session summary" : "Next question"} ${icon("arrowRight", "icon-sm")}</button>` : (session.index > 0 ? `<button class="btn btn-ghost" data-act="back" style="margin-left:auto">${icon("arrowLeft", "icon-sm")} Previous</button>` : ""),
      onAnswered: ({ selected, correct }) => {
        session.answers[q.id] = { selected, correct, ts: Date.now() };
        store.saveSession(session);
        $("#ps-bar", root).style.width = `${(answeredCount() / total) * 100}%`;
        $('[data-act="next"]', root)?.focus();
      },
    });
    window.scrollTo({ top: 0 });
  };

  const summary = () => {
    mounted?.destroy(); mounted = null;
    const qs = session.ids.map((id) => content.question(id)).filter(Boolean);
    const done = qs.filter((q) => session.answers[q.id]);
    const right = done.filter((q) => session.answers[q.id].correct);
    $("#ps-num", root).textContent = "Session summary";
    $("#ps-bar", root).style.width = "100%";
    $('[data-act="end"]', root).classList.add("hidden");
    const wrongIds = done.filter((q) => !session.answers[q.id].correct).map((q) => q.id);
    $("#ps-q", root).innerHTML = `
      <div class="grid grid-3" style="margin-bottom:20px">
        <div class="stat"><div class="stat-label">Score</div><div class="stat-value">${right.length} / ${done.length}</div><div class="stat-sub">${pct(right.length, done.length)}% correct</div></div>
        <div class="stat"><div class="stat-label">Answered</div><div class="stat-value">${done.length}</div><div class="stat-sub">of ${qs.length} in this set</div></div>
        <div class="stat"><div class="stat-label">To review</div><div class="stat-value">${wrongIds.length}</div><div class="stat-sub">added to your Error Notebook</div></div>
      </div>
      <div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Exam</th><th>Skill</th><th>Level</th><th>Result</th><th></th></tr></thead><tbody>
      ${qs.map((q, i) => { const a = session.answers[q.id]; return `<tr><td>${i + 1}</td><td>${examBadge(q.exam)}</td><td>${escapeHTML(q.skill)}</td><td>${diffBadge(q.difficulty)}</td>
        <td>${a ? (a.correct ? `<span class="badge ok">Correct</span>` : `<span class="badge bad">Incorrect</span>`) : `<span class="badge">Skipped</span>`}</td>
        <td><button class="btn btn-sm btn-ghost" data-goto="${i}">Review</button></td></tr>`; }).join("")}</tbody></table></div>
      <div class="practice-actions">
        ${wrongIds.length ? `<button class="btn btn-primary" data-act="retry-wrong">${icon("refresh", "icon-sm")} Retry the ${wrongIds.length} incorrect</button>` : ""}
        <a class="btn btn-outline" href="#/notebook">${icon("notebook", "icon-sm")} Error Notebook</a>
        <a class="btn btn-outline" href="#/performance">${icon("chart", "icon-sm")} My Performance</a>
        ${cx ? `<a class="btn btn-outline" href="${escapeHTML(safeHref(cx.set?.href))}">Choose another level</a><a class="btn btn-ghost" href="${escapeHTML(safeHref(cx.back?.href))}">${icon("arrowLeft", "icon-sm")} ${escapeHTML(cx.back?.label || "Back")}</a>` : `<button class="btn btn-ghost" data-act="new">Start a new set</button>`}
      </div>`;
    if (done.length === qs.length) { session.completed = true; store.saveSession(session); }
  };

  root.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-act],[data-goto]");
    if (!t) return;
    const a = t.dataset.act;
    if (t.dataset.goto != null) { session.index = Number(t.dataset.goto); $('[data-act="end"]', root).classList.remove("hidden"); return show(); }
    if (a === "next") { session.index++; store.saveSession(session); show(); }
    if (a === "back") { session.index = Math.max(0, session.index - 1); store.saveSession(session); show(); }
    if (a === "end") {
      const left = session.ids.length - answeredCount();
      if (left > 0 && !(await confirmDialog({ title: "End this session?", body: `You have ${left} unanswered question${left === 1 ? "" : "s"}. Your answers so far are saved${cx ? "." : ", and you can resume this session later from the Question Bank."}`, confirmLabel: "End and view summary" }))) return;
      session.index = session.ids.length; store.saveSession(session); summary();
    }
    if (a === "retry-wrong") {
      const ids = session.ids.filter((id) => session.answers[id] && !session.answers[id].correct);
      store.saveSession({ id: Date.now().toString(36), createdAt: Date.now(), label: "Retry: incorrect answers from previous set", ids, index: 0, answers: {}, ...(cx ? { ctx: cx } : {}) });
      location.hash = `#/practice?r=${Date.now().toString(36)}`;
    }
    if (a === "new") { store.clearSession(); location.hash = "#/bank"; }
  });

  if (session.completed || session.index >= session.ids.length) summary(); else show();
  return () => mounted?.destroy();
}
