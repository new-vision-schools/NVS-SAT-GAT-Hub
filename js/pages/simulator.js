/**
 * Exam Simulator: six unofficial, domain-balanced mini-mocks (3 SAT, 3 GAT).
 *  - State of an active attempt is saved locally after every action; the deadline
 *    (endsAt) is persisted, so refreshing never restarts the countdown.
 *  - No correctness, explanations, hints or difficulty labels are shown until submission.
 *  - Submission is guarded against duplicates (in-page flag + attemptId check in history).
 * This is a client-side practice tool; it is not a secure high-stakes testing system.
 */
import { content } from "../core/content.js";
import { store } from "../core/store.js";
import { analytics } from "../services/analytics.js";
import { setTitle, emptyState, confirmDialog, examBadge, pct, $, $$, LETTERS, fmtDateTime, barRow, toast } from "../core/ui.js";
import { escapeHTML, rich } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { questionBlockHTML, feedbackHTML, passageFor } from "../engines/question-render.js";

const UNOFFICIAL = `<div class="notice warn" style="margin-bottom:18px"><strong>Unofficial practice simulation.</strong> These mini-mocks are original, domain-balanced practice assessments written for New Vision Schools. They are not full-length official examinations, they are not adaptive, and results are raw practice scores only. No official SAT or GAT score is calculated or predicted.</div>`;
const RELIABLE_MIN = 3; // questions per skill needed before using stronger recommendation language

const minutesOf = (a) => a.defaultMinutes || (a.exam === "SAT" ? 24 : 20);
const questionsOf = (a) => (a.questionIds || []).map((id) => content.question(id)).filter(Boolean);
const historyOf = (id) => store.get().assessments.map((h, i) => ({ ...h, i })).filter((h) => h.id === id);
const fmtDur = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); const m = Math.floor(s / 60); return m ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`; };
const groupLabel = (q) => (q.exam === "GAT" ? (q.format === "odd-one-out" ? "Odd One Out" : q.domain) : q.domain);

/** Academy destination for a skill: its instructional week, or a Strategy Essentials / instruction module. */
export function academyLink(exam, skill) {
  const ex = exam.toLowerCase();
  const wk = content.weekForSkill(exam, skill);
  if (wk && content.weekIsReady(wk)) return { href: `#/${ex}/week/${wk}`, label: `Week ${wk} ${exam} module` };
  const mod = content.moduleForSkill(exam, skill);
  if (mod) return { href: `#/${ex}/module/${mod.id}`, label: mod.type === "essentials" ? `SAT Strategy Essentials: ${mod.title}` : `${mod.title} instruction` };
  return { href: `#/${ex}`, label: `${exam} Academy` };
}

export function render(el, { params, query }) {
  if (!params.id) return list(el);
  const a = content.assessment(params.id);
  if (!a) { setTitle("Assessment not found"); el.innerHTML = `<div class="container page">${emptyState({ title: "Assessment not found", action: `<a class="btn btn-primary" href="#/simulator">Back to the simulator</a>` })}</div>`; return; }
  if (query.result != null) return results(el, a, Number(query.result));
  if (a.retired) { location.hash = "#/simulator"; return; }
  const active = store.getActiveSim();
  if (active && active.id === a.id) return run(el, a);
  return intro(el, a);
}

/* ------------------------------------------------------------------ landing page */
function list(el) {
  setTitle("Exam Simulator");
  const as = content.assessments();
  const active = store.getActiveSim();
  const card = (a) => {
    const qs = questionsOf(a), hist = historyOf(a.id);
    const best = hist.length ? Math.max(...hist.map((h) => pct(h.score, h.total))) : null;
    const groups = [...new Set(qs.map((q) => a.exam === "SAT" ? q.skill : groupLabel(q)))];
    const isActive = active?.id === a.id;
    return `<article class="card sim-card ${a.exam === "SAT" ? "sat" : "gat"}" data-aid="${escapeHTML(a.id)}">
      <div class="q-head">${examBadge(a.exam)}<span class="badge">${qs.length} questions</span><span class="badge">${a.defaultMinutes || minutesOf(a)} min default</span></div>
      <h3 class="h3">${escapeHTML(a.title)}</h3>
      <p class="small muted">${escapeHTML(a.description || "")}</p>
      <details class="small"><summary>${a.exam === "SAT" ? `Skills covered (${groups.length})` : `Formats covered (${groups.length})`}</summary><p class="tiny muted" style="margin:6px 0 0">${groups.map(escapeHTML).join(" · ")}</p></details>
      <p class="small" style="margin:10px 0">${hist.length ? `${hist.length} completed attempt${hist.length === 1 ? "" : "s"} · last ${fmtDateTime(hist[hist.length - 1].submittedAt)}<br>Best raw accuracy: <strong>${best}%</strong>` : "Not attempted yet"}${isActive ? `<br><span class="badge gold">In progress</span>` : ""}</p>
      <div class="row">${isActive ? `<a class="btn btn-gold" href="#/simulator/${escapeHTML(a.id)}" data-act="resume">${icon("play", "icon-sm")} Resume Assessment</a>` : `<a class="btn btn-${a.exam === "SAT" ? "sat" : "gat"}" href="#/simulator/${escapeHTML(a.id)}" data-act="start">Start Assessment ${icon("arrowRight", "icon-sm")}</a>`}</div>
    </article>`;
  };
  const hist = store.get().assessments.map((h, i) => ({ ...h, i })).reverse();
  const section = (exam, note) => { const xs = as.filter((a) => a.exam === exam); return `<section class="sim-section"><div class="section-title"><h2>${exam} mini-mocks</h2></div><p class="small muted" style="margin-top:-6px">${note}</p>
    <div class="grid grid-3">${xs.map(card).join("") || emptyState({ title: `No ${exam} assessments published yet` })}</div></section>`; };
  el.innerHTML = `<div class="container page">
    <div class="page-head"><span class="eyebrow">${icon("clock", "icon-sm")} Exam Simulator</span><h1>Timed mini-mock assessments</h1>
      <p class="lead">Six 20-question practice assessments, each balanced across the official domains. No feedback is shown until you submit; then you receive a full performance report and can review every question.</p></div>
    ${UNOFFICIAL}
    ${section("SAT", "Each SAT mini-mock samples all eleven official Reading and Writing skills (Information and Ideas 5, Craft and Structure 6, Expression of Ideas 4, Standard English Conventions 5). Default time: 24 minutes, which approximates Digital SAT Reading and Writing pacing.")}
    ${section("GAT", "Each GAT mini-mock follows the platform’s simulation distribution: Reading Comprehension 8, Verbal Analogies 4, Contextual Error 4, Sentence Completion 2 and Odd One Out 2. This is not an official ETEC allocation, and the 20-minute default is a platform-selected practice duration, not an official ETEC timing.")}
    <div class="section-title"><h2>Your assessment history</h2></div>
    ${hist.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Assessment</th><th>Attempt</th><th>Score</th><th>Time used</th><th></th></tr></thead><tbody>
      ${hist.map((h) => { const a = content.assessment(h.id); return `<tr><td>${fmtDateTime(h.submittedAt)}</td><td>${examBadge(h.exam)} ${escapeHTML(h.title)}${a?.retired ? ` <span class="badge">Retired demonstration</span>` : ""}${h.auto ? ` <span class="badge warn">Time expired</span>` : ""}${h.timed === false ? ` <span class="badge">Untimed</span>` : ""}</td><td>${h.first === false ? "Retake" : h.first ? "First attempt" : "—"}</td><td><strong>${h.score}/${h.total}</strong> (${pct(h.score, h.total)}%)</td><td>${fmtDur(h.submittedAt - h.startedAt)}</td><td>${a ? `<a class="btn btn-sm btn-ghost" href="#/simulator/${escapeHTML(h.id)}?result=${h.i}">Review</a>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`
      : emptyState({ iconName: "clock", title: "No assessments completed yet", body: "Your results will appear here after you submit your first mini-mock. Nothing is shown until you have real results." })}
  </div>`;
}

/* ------------------------------------------------------------------ before starting */
function intro(el, a) {
  setTitle(a.title);
  const qs = questionsOf(a);
  const def = minutesOf(a);
  const prev = historyOf(a.id);
  const other = store.getActiveSim();
  const dist = Object.entries(qs.reduce((m, q) => { const k = groupLabel(q); m[k] = (m[k] || 0) + 1; return m; }, {}));
  el.innerHTML = `<div class="container page" style="max-width:860px">
    <p class="small"><a href="#/simulator">Exam Simulator</a> / ${escapeHTML(a.title)}</p>
    <h1>${escapeHTML(a.title)}</h1>${UNOFFICIAL}
    ${other && other.id !== a.id ? `<div class="notice gold" style="margin-bottom:16px">You have another assessment in progress (${escapeHTML(content.assessment(other.id)?.title || other.id)}). Starting this one will abandon it. <a href="#/simulator/${escapeHTML(other.id)}">Resume it instead</a>.</div>` : ""}
    <div class="card"><h2 class="h3">Instructions</h2>
      <ul><li>This assessment has <strong>${qs.length} questions</strong>, each with four choices and exactly one correct answer.</li>
        <li><strong>Scope:</strong> ${dist.map(([k, n]) => `${escapeHTML(k)} ${n}`).join(" · ")}.</li>
        <li><strong>Time limit:</strong> ${def} minutes by default. In timed mode, your answers are submitted automatically when time runs out.</li>
        <li>Move freely between questions, change or clear answers, and flag questions to revisit. Unanswered questions score zero.</li>
        <li><strong>Feedback is provided only after you submit:</strong> you will not see correct answers, explanations or hints during the assessment.</li>
        <li>Your progress and deadline are saved on this browser, so an accidental refresh will not erase your work. The timer keeps running while the page is closed.</li></ul>
      ${prev.length ? `<p class="small muted">You have completed this assessment ${prev.length} time${prev.length === 1 ? "" : "s"}. A retake uses the same questions, so a higher score partly reflects familiarity.</p>` : ""}
      <fieldset class="sim-mode"><legend class="small" style="font-weight:650">Timing</legend>
        <label class="check"><input type="radio" name="mode" value="timed" checked> Timed: ${def} minutes (recommended)</label>
        <label class="check"><input type="radio" name="mode" value="untimed"> Untimed (accessibility setting: no time limit; elapsed time is still recorded)</label></fieldset>
      <div class="row" style="margin-top:14px"><button class="btn btn-primary btn-lg" data-act="begin">${icon("play", "icon-sm")} Start Assessment</button><a class="btn btn-outline" href="#/simulator">Cancel</a></div>
    </div></div>`;
  el.firstElementChild.addEventListener("click", (e) => {
    if (!e.target.closest('[data-act="begin"]')) return;
    const timed = $('input[name="mode"]:checked', el).value === "timed";
    const cur = store.getActiveSim();
    if (cur && cur.id !== a.id) { const ca = content.assessment(cur.id); if (ca) analytics.assessmentAbandon(ca, { answered: Object.keys(cur.answers || {}).length, timed: cur.timed !== false }); }
    const now = Date.now();
    const first = historyOf(a.id).length === 0;
    store.saveActiveSim({ id: a.id, attemptId: `${a.id}-${now.toString(36)}`, startedAt: now, minutes: timed ? def : 0, timed, endsAt: timed ? now + def * 60000 : null,
      answers: {}, flags: {}, time: {}, current: 0, first });
    analytics.assessmentStart(a, { timed, first });
    location.hash = `#/simulator/${a.id}?s=${now.toString(36)}`;
  });
}

/* ------------------------------------------------------------------ during the assessment */
function run(el, a) {
  setTitle(a.title);
  const sim = store.getActiveSim();
  sim.time ||= {};
  const qs = questionsOf(a);
  let timer = null, submitted = false, lastTick = Date.now(), lastPassage = null;

  el.innerHTML = `<div class="container page sim-run">
    <div class="sim-bar"><div><h1 class="sim-title">${escapeHTML(a.title)}</h1> <span class="tiny" style="color:#b9c1d2">· Unofficial practice${sim.timed === false ? " · Untimed" : ""}</span></div>
      <div class="sim-progress" aria-hidden="true"><span id="sim-prog-fill"></span></div>
      <div class="sim-timer" id="sim-timer" role="timer" aria-live="off">${icon("clock", "icon-sm")}<span></span></div>
      <button class="btn btn-gold btn-sm" data-act="submit">Submit assessment</button></div>
    <div class="sim-grid" id="sim-grid">
      <div id="sim-q"></div>
      <aside class="card sim-nav-card" aria-label="Question navigator"><h2 class="h3" style="font-size:.95rem">Question navigator</h2><div class="qnav" id="sim-nav"></div>
        <div class="legend"><span><i style="background:var(--navy-100);border-color:var(--navy)"></i>Answered</span><span><i style="border-style:dashed"></i>Unanswered</span><span><i style="background:#d4572a;border-radius:50%;border:0;width:8px;height:8px"></i>Flagged</span></div>
        <p class="small muted" id="sim-left" style="margin:10px 0 0"></p></aside>
    </div></div>`;
  const root = el.firstElementChild;
  // If another tab submitted, discarded or replaced this attempt, stop here instead of resurrecting it.
  const stillMine = () => store.getActiveSim()?.attemptId === sim.attemptId;
  const stale = () => {
    if (submitted) return; submitted = true; clearInterval(timer);
    const i = store.get().assessments.findIndex((h) => h.attemptId === sim.attemptId);
    toast(i >= 0 ? "This attempt was submitted in another tab." : "This attempt was closed in another tab.", 4000);
    location.hash = i >= 0 ? `#/simulator/${a.id}?result=${i}` : "#/simulator";
  };
  const save = () => { if (!stillMine()) return stale(); store.saveActiveSim(sim); };

  const track = () => {   // per-question time, counted only while the tab is visible
    const now = Date.now(), q = qs[sim.current];
    if (q && document.visibilityState === "visible") sim.time[q.id] = (sim.time[q.id] || 0) + Math.min(now - lastTick, 5000);
    lastTick = now;
  };

  const drawNav = () => {
    $("#sim-nav", root).innerHTML = qs.map((q, i) => `<button type="button" data-goto="${i}" class="${sim.answers[q.id] != null ? "answered" : ""} ${sim.flags[q.id] ? "flagged" : ""} ${i === sim.current ? "current" : ""}" aria-label="Question ${i + 1}${sim.answers[q.id] != null ? ", answered" : ", unanswered"}${sim.flags[q.id] ? ", flagged" : ""}" ${i === sim.current ? 'aria-current="true"' : ""}>${i + 1}</button>`).join("");
    const answered = qs.filter((q) => sim.answers[q.id] != null).length, flagged = qs.filter((q) => sim.flags[q.id]).length;
    $("#sim-left", root).textContent = `${answered} of ${qs.length} answered${flagged ? ` · ${flagged} flagged` : ""}`;
    $("#sim-prog-fill", root).style.width = `${pct(answered, qs.length)}%`;
  };

  const drawQ = () => {
    const q = qs[sim.current];
    const pkey = q.passageId || null;
    const oldStim = $(".stimulus", root);
    const keepScroll = pkey && pkey === lastPassage && oldStim ? oldStim.scrollTop : null;
    const after = `<div class="practice-actions">
      <button class="btn btn-outline" data-act="prev" ${sim.current === 0 ? "disabled" : ""}>${icon("arrowLeft", "icon-sm")} Previous</button>
      <button class="btn btn-ghost" data-act="flag" aria-pressed="${!!sim.flags[q.id]}">${icon("flag", "icon-sm")} ${sim.flags[q.id] ? "Flagged for review" : "Flag for review"}</button>
      ${sim.answers[q.id] != null ? `<button class="btn btn-ghost" data-act="clear">Clear answer</button>` : ""}
      <button class="btn btn-primary" data-act="next" style="margin-left:auto" ${sim.current === qs.length - 1 ? "disabled" : ""}>Next ${icon("arrowRight", "icon-sm")}</button></div>`;
    $("#sim-q", root).innerHTML = `<p class="small muted sim-qnum" style="margin:0 0 8px">Question ${sim.current + 1} of ${qs.length}${pkey ? " · this passage is shared by several questions" : ""}</p>` +
      questionBlockHTML(q, { selected: sim.answers[q.id] ?? null, meta: false, after });
    if (keepScroll != null) { const st = $(".stimulus", root); if (st) st.scrollTop = keepScroll; }
    lastPassage = pkey;
    drawNav();
  };

  const finish = (auto = false) => {
    if (submitted) return;
    if (!stillMine()) return stale();
    submitted = true;
    clearInterval(timer); track();
    if (store.get().assessments.some((h) => h.attemptId && h.attemptId === sim.attemptId)) { store.clearActiveSim(); location.hash = "#/simulator"; return; } // duplicate guard (e.g., two tabs)
    const now = Date.now();
    const submittedAt = auto && sim.endsAt ? Math.min(now, sim.endsAt) : now;
    let score = 0, unanswered = 0;
    const by = { domain: {}, skill: {}, difficulty: {} };
    const add = (k, v, ok, ans) => { by[k][v] ??= { correct: 0, total: 0, answered: 0 }; by[k][v].total++; if (ans) by[k][v].answered++; if (ok) by[k][v].correct++; };
    qs.forEach((q) => {
      const sel = sim.answers[q.id];
      const ok = sel != null && sel === q.answer;
      add("domain", groupLabel(q), ok, sel != null); add("skill", q.skill, ok, sel != null); add("difficulty", q.difficulty, ok, sel != null);
      if (sel == null) { unanswered++; return; }       // unanswered: not recorded as an incorrect attempt
      const r = store.recordAttempt(q, sel, "simulator"); // incorrect answers reach the Error Notebook through this record
      analytics.questionAttempt(q, r.correct, r.firstAttempt, "simulator", sim.time[q.id] || 0);
      if (r.correct) score++;
    });
    const rec = { id: a.id, attemptId: sim.attemptId, title: a.title, exam: a.exam, startedAt: sim.startedAt, submittedAt, minutes: sim.minutes, timed: sim.timed !== false,
      first: sim.first !== false && historyOf(a.id).length === 0, score, total: qs.length, unanswered, auto, answers: { ...sim.answers }, flags: { ...sim.flags }, time: { ...sim.time },
      byDomain: by.domain, bySkill: by.skill, byDifficulty: by.difficulty };
    store.saveAssessment(rec);
    analytics.assessmentComplete(a, { score, total: qs.length, unanswered, durationMs: submittedAt - sim.startedAt, timed: rec.timed, first: rec.first, auto, bySkill: by.skill });
    store.clearActiveSim();
    location.hash = `#/simulator/${a.id}?result=${store.get().assessments.length - 1}`;
  };

  const tick = () => {
    track();
    const span = $("#sim-timer span", root);
    if (!span) return;
    if (!sim.endsAt) { span.textContent = `${fmtDur(Date.now() - sim.startedAt)} elapsed`; return; }
    const ms = sim.endsAt - Date.now();
    if (ms <= 0) { span.textContent = "0:00"; return finish(true); }
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    span.textContent = `${m}:${String(s).padStart(2, "0")} left`;
    $("#sim-timer", root).classList.toggle("low", ms < 120000);
    if (ms < 60000 && ms > 58000) $("#sim-timer", root).setAttribute("aria-live", "assertive");
  };

  root.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-choice]");
    if (c) { track(); sim.answers[qs[sim.current].id] = Number(c.dataset.choice); save(); return drawQ(); }
    const g = e.target.closest("[data-goto]");
    if (g) { track(); sim.current = Number(g.dataset.goto); save(); return drawQ(); }
    const act = e.target.closest("[data-act]")?.dataset.act;
    const q = qs[sim.current];
    if (act === "next" && sim.current < qs.length - 1) { track(); sim.current++; save(); drawQ(); }
    if (act === "prev" && sim.current > 0) { track(); sim.current--; save(); drawQ(); }
    if (act === "flag") { sim.flags[q.id] = !sim.flags[q.id]; save(); drawQ(); }
    if (act === "clear") { delete sim.answers[q.id]; save(); drawQ(); }
    if (act === "submit") {
      const left = qs.filter((x) => sim.answers[x.id] == null).length;
      const flagged = qs.filter((x) => sim.flags[x.id]).length;
      const ok = await confirmDialog({ title: "Submit your assessment?",
        body: `${left ? `<p><strong>${left} question${left === 1 ? " is" : "s are"} unanswered.</strong> Unanswered questions score zero.</p>` : "<p>All questions are answered.</p>"}${flagged ? `<p>${flagged} question${flagged === 1 ? " is" : "s are"} flagged for review.</p>` : ""}<p>After submitting you cannot change your answers.</p>`,
        confirmLabel: "Submit now", cancelLabel: "Keep working" });
      if (ok) finish(false);
    }
  });
  const onVis = () => { if (document.visibilityState === "visible") lastTick = Date.now(); else { track(); save(); } };
  document.addEventListener("visibilitychange", onVis);

  // If the saved deadline has already passed (e.g., the page was closed), submit immediately.
  if (sim.endsAt && Date.now() >= sim.endsAt) { finish(true); return () => document.removeEventListener("visibilitychange", onVis); }
  drawQ(); tick();
  timer = setInterval(() => { tick(); if (!submitted) save(); }, 1000);
  return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVis); if (!submitted && stillMine()) { track(); store.saveActiveSim(sim); } };
}

/* ------------------------------------------------------------------ after submission */
function results(el, a, idx) {
  const h = store.get().assessments[idx];
  if (!h || h.id !== a.id) { location.hash = `#/simulator`; return; }
  setTitle(`Results · ${a.title}`);
  const qs = questionsOf(a);
  const all = historyOf(a.id);
  const firsts = all.filter((x) => x.first !== false);
  const firstRec = firsts[0] || all[0];
  const retakes = all.filter((x) => x !== firstRec && x.attemptId !== firstRec?.attemptId);
  const thisIsRetake = firstRec && firstRec.attemptId !== h.attemptId && firstRec.submittedAt !== h.submittedAt;
  const answered = h.total - (h.unanswered ?? (h.total - Object.keys(h.answers).length));
  const incorrect = answered - h.score;
  const used = h.submittedAt - h.startedAt;
  const tracked = Object.values(h.time || {}).reduce((s, v) => s + v, 0);
  const avgPerQ = answered && tracked > 0 ? tracked / Math.max(1, Object.keys(h.time || {}).length) : null;
  const practice = store.get().attempts.filter((x) => x.exam === a.exam && x.context === "practice");
  const practiceAcc = practice.length ? pct(practice.filter((x) => x.correct).length, practice.length) : null;
  const cls = a.exam === "SAT" ? "sat" : "gat";
  const bars = (obj, order) => Object.entries(obj || {}).sort((x, y) => (order ? order.indexOf(x[0]) - order.indexOf(y[0]) : 0)).map(([k, v]) => barRow(`${k} (${v.correct}/${v.total})`, v.correct, v.total, cls)).join("") || `<p class="small muted">Not recorded for this attempt.</p>`;

  // Recommendations from this attempt's actual results (lowest accuracy first)
  // Based only on answered questions: an unanswered question is not evidence about a skill.
  const skillRows = Object.entries(h.bySkill || {}).map(([skill, v]) => ({ skill, ...v, answered: v.answered ?? v.total }));
  const recs = skillRows.filter((r) => r.answered > 0 && r.correct < r.answered).map((r) => ({ ...r, acc: r.correct / r.answered }))
    .sort((x, y) => x.acc - y.acc || y.answered - x.answered).slice(0, 4);
  const skipped = skillRows.filter((r) => r.answered < r.total).length;
  const recHTML = answered === 0
    ? `<p class="small">You did not answer any questions in this attempt, so there is no evidence yet about individual skills. Try the mini-mock again, or use the untimed setting if time was the difficulty.</p>`
    : recs.length ? `<ul class="rec-list">${recs.map((r) => { const l = academyLink(a.exam, r.skill);
        const phrase = r.answered < RELIABLE_MIN ? "Consider additional practice in this skill." : r.acc < 0.5 ? "This was one of your lower-scoring skills in this attempt; review the strategy and practice more." : "Some questions in this skill were missed; a short review may help.";
        return `<li><strong>${escapeHTML(r.skill)}</strong>: ${r.correct} of ${r.answered} answered correctly${r.answered < r.total ? ` (${r.total - r.answered} unanswered)` : ""}. ${phrase} <a href="${l.href}">${escapeHTML(l.label)}</a></li>`; }).join("")}</ul>
      <p class="tiny muted">Based only on the questions you answered in this attempt. A skill with only one or two answered questions is not enough evidence to judge mastery.${skipped ? " Unanswered questions are not counted as errors." : ""}</p>`
    : `<p class="small">Every question you answered was correct${skipped ? `; ${h.total - answered} question${h.total - answered === 1 ? " was" : "s were"} left unanswered, so try answering every question next time` : ""}. To keep building, try another mini-mock or the Advanced practice sets.</p>`;

  el.innerHTML = `<div class="container page">
    <p class="small"><a href="#/simulator">Exam Simulator</a> / Results</p>
    <h1>${escapeHTML(a.title)}: performance report</h1>${UNOFFICIAL}
    ${a.retired ? `<div class="notice info" style="margin-bottom:16px">This was a demonstration assessment that has since been retired. Your result is kept for your records.</div>` : ""}
    ${h.auto ? `<div class="notice gold" style="margin-bottom:18px">Time expired. Your answers were submitted automatically.</div>` : ""}
    <div class="grid grid-4 sim-stats" style="margin-bottom:18px">
      <div class="stat"><div class="stat-label">Raw score</div><div class="stat-value">${h.score} / ${h.total}</div><div class="stat-sub">${pct(h.score, h.total)}% accuracy</div></div>
      <div class="stat"><div class="stat-label">Correct · Incorrect · Unanswered</div><div class="stat-value" style="font-size:1.5rem">${h.score} · ${incorrect} · ${h.total - answered}</div><div class="stat-sub">unanswered questions score zero</div></div>
      <div class="stat"><div class="stat-label">Time used</div><div class="stat-value" style="font-size:1.5rem">${fmtDur(used)}</div><div class="stat-sub">${h.timed === false ? "untimed attempt" : `of ${h.minutes} minutes allowed`}</div></div>
      <div class="stat"><div class="stat-label">Average time per question</div><div class="stat-value" style="font-size:1.5rem">${avgPerQ ? fmtDur(avgPerQ) : "—"}</div><div class="stat-sub">${avgPerQ ? "approximate; counted only while the page was visible" : "not measured reliably for this attempt"}</div></div>
    </div>
    <div class="grid grid-3" style="margin-bottom:18px">
      <div class="stat"><div class="stat-label">First-attempt performance</div><div class="stat-value" style="font-size:1.5rem">${firstRec ? `${firstRec.score}/${firstRec.total}` : "—"}</div><div class="stat-sub">${firstRec ? `${pct(firstRec.score, firstRec.total)}% on your first attempt of this mini-mock` : ""}</div></div>
      <div class="stat"><div class="stat-label">Retake performance</div><div class="stat-value" style="font-size:1.5rem">${retakes.length ? `${Math.max(...retakes.map((x) => pct(x.score, x.total)))}% best` : "No retakes"}</div><div class="stat-sub">${retakes.length ? `${retakes.length} retake${retakes.length === 1 ? "" : "s"}; same questions, so gains partly reflect familiarity` : "Retakes use the same 20 questions"}</div></div>
      <div class="stat"><div class="stat-label">Overall ${a.exam} practice accuracy</div><div class="stat-value" style="font-size:1.5rem">${practiceAcc == null ? "—" : `${practiceAcc}%`}</div><div class="stat-sub">${practiceAcc == null ? "no Question Bank practice recorded yet" : `${practice.length} practice answers in the Question Bank (not part of this score)`}</div></div>
    </div>
    ${thisIsRetake ? `<div class="notice info" style="margin-bottom:18px"><strong>This was a retake.</strong> Because you have seen these questions before, a higher score is not evidence of the same improvement on unseen questions. Compare first attempts across different mini-mocks for a fairer picture; note that the mini-mocks have not been statistically equated.</div>` : ""}
    <div class="grid grid-3" style="margin-bottom:18px">
      <div class="card"><h2 class="h3">${a.exam === "SAT" ? "By official domain" : "By domain / format"}</h2><div class="bar-chart">${bars(h.byDomain)}</div></div>
      <div class="card"><h2 class="h3">By skill</h2><div class="bar-chart">${bars(h.bySkill)}</div></div>
      <div class="card"><h2 class="h3">By difficulty</h2><div class="bar-chart">${bars(h.byDifficulty, ["Foundation", "Intermediate", "Advanced"])}</div></div>
    </div>
    <div class="grid grid-2" style="margin-bottom:18px">
      <div class="card"><h2 class="h3">Practice recommendations</h2>${recHTML}</div>
      <div class="card"><h2 class="h3">Your attempts at this mini-mock</h2>
        <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Attempt</th><th>Mode</th><th>Score</th></tr></thead><tbody>
        ${all.map((x) => `<tr ${x.attemptId === h.attemptId && x.submittedAt === h.submittedAt ? 'class="current"' : ""}><td>${fmtDateTime(x.submittedAt)}</td><td>${x === firstRec ? "First" : "Retake"}</td><td>${x.timed === false ? "Untimed" : "Timed"}</td><td>${x.score}/${x.total} (${pct(x.score, x.total)}%)</td></tr>`).join("")}</tbody></table></div></div>
    </div>
    <div class="card" style="margin-bottom:18px"><h2 class="h3">Review your answers</h2><p class="small muted">Select a question to see the original question, your answer, the correct answer, a full explanation and the analysis of every option. Incorrect answers have been added to your <a href="#/notebook">Error Notebook</a>; unanswered questions have not.</p>
      <div class="qnav">${qs.map((q, i) => { const s = h.answers[q.id]; return `<button data-goto="${i}" class="${s == null ? "" : s === q.answer ? "r-correct" : "r-incorrect"}" aria-label="Question ${i + 1}: ${s == null ? "unanswered" : s === q.answer ? "correct" : "incorrect"}">${i + 1}</button>`; }).join("")}</div>
      <div class="legend"><span><i style="background:var(--ok-50);border-color:var(--ok)"></i>Correct</span><span><i style="background:var(--bad-50);border-color:var(--bad)"></i>Incorrect</span><span><i style="border-style:dashed"></i>Unanswered</span></div>
      <div class="row" style="margin-top:14px">${a.retired ? "" : `<a class="btn btn-primary btn-sm" href="#/simulator/${escapeHTML(a.id)}">Retake this mini-mock</a>`}<a class="btn btn-outline btn-sm" href="#/simulator">All mini-mocks</a><a class="btn btn-outline btn-sm" href="#/notebook">Error Notebook</a><a class="btn btn-ghost btn-sm" href="#/print?assessment=${escapeHTML(a.id)}">Print questions</a></div></div>
    <div id="rv"></div></div>`;
  const root = el.firstElementChild;
  const show = (i) => {
    const q = qs[i], sel = h.answers[q.id] ?? null, l = academyLink(q.exam, q.skill), bm = store.isBookmarked(q.id);
    $("#rv", root).innerHTML = `<h2 style="font-size:1.25rem">Question ${i + 1}${sel == null ? " (unanswered)" : ""} <span class="badge">${escapeHTML(q.skill)}</span> <span class="badge diff-${escapeHTML(q.difficulty)}">${escapeHTML(q.difficulty)}</span></h2>
      <p class="small">Your answer: <strong>${sel == null ? "none" : LETTERS[sel]}</strong> · Correct answer: <strong>${LETTERS[q.answer]}</strong></p>` +
      questionBlockHTML(q, { selected: sel, locked: true, reveal: true, meta: false,
        after: feedbackHTML(q, sel, sel == null ? { title: `Unanswered. The correct answer is ${LETTERS[q.answer]}` } : {}) +
          `<div class="row" style="margin-top:12px"><a class="btn btn-sm btn-outline" href="${l.href}">${icon("book", "icon-sm")} ${escapeHTML(l.label)}</a><button class="btn btn-sm btn-ghost" data-bm="${escapeHTML(q.id)}" aria-pressed="${bm}">${icon("bookmark", "icon-sm")} ${bm ? "Bookmarked" : "Bookmark"}</button></div>` });
    $("#rv", root).scrollIntoView({ behavior: "smooth", block: "start" });
  };
  root.addEventListener("click", (e) => {
    const g = e.target.closest("[data-goto]"); if (g) return show(Number(g.dataset.goto));
    const b = e.target.closest("[data-bm]"); if (b) { const on = store.toggleBookmark(b.dataset.bm); b.setAttribute("aria-pressed", String(on)); b.innerHTML = `${icon("bookmark", "icon-sm")} ${on ? "Bookmarked" : "Bookmark"}`; toast(on ? "Bookmarked" : "Bookmark removed"); }
  });
}

export const _test = { passageFor };
