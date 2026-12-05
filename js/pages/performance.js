import { content } from "../core/content.js";
import { store } from "../core/store.js";
import { setTitle, emptyState, confirmDialog, toast, pct, barRow, examBadge, diffBadge, fmtDateTime, $, LETTERS } from "../core/ui.js";
import { escapeHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";

function dayKey(d) { return d.toISOString().slice(0, 10); }

/** Practice statistics. Exam Simulator answers are reported separately and never inflate practice or weekly figures. */
export function computeStats(st = store.get()) {
  const attempts = st.attempts.filter((a) => a.context !== "simulator" && a.bank !== "simulator");
  const qids = Object.keys(st.qstate).filter((id) => { const q = content.question(id); return q && q.bank !== "simulator"; });
  const qsAll = qids.map((id) => ({ q: content.question(id), s: st.qstate[id] }));
  const firstCorrect = qsAll.filter((x) => x.s.firstCorrect).length;
  const correctAttempts = attempts.filter((a) => a.correct).length;
  const group = (keyFn) => {
    const m = {};
    qsAll.forEach(({ q, s }) => { const k = keyFn(q); if (!k) return; m[k] ??= { n: 0, first: 0, exam: q.exam }; m[k].n++; if (s.firstCorrect) m[k].first++; });
    return m;
  };
  // streak (consecutive days with at least one answer, ending today or yesterday)
  let streak = 0;
  const d = new Date();
  if (!st.days[dayKey(d)]) d.setUTCDate(d.getUTCDate() - 1);
  while (st.days[dayKey(d)]) { streak++; d.setUTCDate(d.getUTCDate() - 1); }
  return {
    attempts: attempts.length, unique: qids.length, correctAttempts, firstCorrect,
    overallAcc: pct(correctAttempts, attempts.length), firstAcc: pct(firstCorrect, qids.length),
    byExam: group((q) => q.exam), bySkill: group((q) => `${q.exam}|${q.skill}`), byDiff: group((q) => q.difficulty),
    byExamDiff: group((q) => `${q.exam}|${q.difficulty}`),
    streak,
    mistakes: qsAll.filter((x) => x.s.everWrong && !x.s.corrected).length,
    corrected: qsAll.filter((x) => x.s.everWrong && x.s.corrected).length,
    bookmarks: Object.keys(st.bookmarks).length,
  };
}

function recommendations(S, st) {
  const recs = [];
  if (S.mistakes) recs.push({ icon: "notebook", text: `You have <strong>${S.mistakes}</strong> question${S.mistakes === 1 ? "" : "s"} waiting in your Error Notebook. Retrying them is one of the most efficient ways to improve.`, href: "#/notebook", cta: "Open Error Notebook" });
  Object.entries(S.bySkill).forEach(([k, v]) => {
    const [exam, skill] = k.split("|");
    if (v.n >= 5 && v.first / v.n < 0.6) {
      const wk = content.weekForSkill(exam, skill);
      recs.push({ icon: "steps", text: `Your first-attempt accuracy in <strong>${escapeHTML(exam)} ${escapeHTML(skill)}</strong> is ${pct(v.first, v.n)}%. Revisit the expert walkthroughs, then practice at Foundation level.`, href: wk ? `#/${exam.toLowerCase()}/week/${wk}` : "#/modeling", cta: "Review this skill" });
    }
  });
  ["SAT", "GAT"].forEach((exam) => {
    const f = S.byExamDiff[`${exam}|Foundation`], i = S.byExamDiff[`${exam}|Intermediate`], a = S.byExamDiff[`${exam}|Advanced`];
    if (f && f.n >= 6 && f.first / f.n >= 0.8 && (!i || i.n < 5)) recs.push({ icon: "target", text: `You are scoring ${pct(f.first, f.n)}% on ${exam} Foundation questions. You are ready to move up to <strong>Intermediate</strong>.`, href: `#/bank?exam=${exam}&difficulty=Intermediate&show=unattempted&start=1`, cta: `Practice ${exam} Intermediate` });
    if (i && i.n >= 6 && i.first / i.n >= 0.8 && (!a || a.n < 5)) recs.push({ icon: "target", text: `Strong work on ${exam} Intermediate (${pct(i.first, i.n)}%). Challenge yourself with <strong>Advanced</strong> questions.`, href: `#/bank?exam=${exam}&difficulty=Advanced&show=unattempted&start=1`, cta: `Practice ${exam} Advanced` });
  });
  content.curriculum().filter((w) => w.status === "ready").forEach((w) => {
    ["SAT", "GAT"].forEach((exam) => {
      const bank = content.questions({ exam, week: w.week, bank: "independent" });
      const done = bank.filter((q) => st.qstate[q.id]).length;
      if (done > 0 && done < bank.length) recs.push({ icon: "layers", text: `You have completed ${done} of ${bank.length} questions in the Week ${w.week} ${exam} bank.`, href: `#/bank?exam=${exam}&week=${w.week}&show=unattempted&start=1`, cta: "Continue" });
    });
  });
  if (!st.assessments.length && S.unique >= 10) recs.push({ icon: "clock", text: "Try a timed mini-mock in the Exam Simulator to practice working under time pressure.", href: "#/simulator", cta: "Open simulator" });
  return recs.slice(0, 5);
}

function activityChart(st) {
  const days = [];
  const d = new Date();
  for (let i = 13; i >= 0; i--) { const x = new Date(d); x.setUTCDate(d.getUTCDate() - i); days.push({ k: dayKey(x), n: st.days[dayKey(x)] || 0, label: x.toLocaleDateString(undefined, { day: "numeric", month: "short" }) }); }
  const max = Math.max(5, ...days.map((x) => x.n));
  const W = 560, H = 160, bw = W / days.length;
  return `<svg viewBox="0 0 ${W} ${H + 24}" class="line-chart" role="img" aria-label="Questions answered per day over the last 14 days">
    ${days.map((x, i) => { const h = Math.round((x.n / max) * H); return `<g><title>${x.label}: ${x.n} answers</title><rect x="${i * bw + 4}" y="${H - h}" width="${bw - 8}" height="${Math.max(h, x.n ? 2 : 0)}" rx="3" fill="#142139"></rect>
      ${i % 2 === 0 ? `<text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle" font-size="10" fill="#6a7489">${escapeHTML(x.label)}</text>` : ""}</g>`; }).join("")}
    <line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="#e1e4ea"></line></svg>`;
}

export function render(el) {
  setTitle("My Performance");
  const st = store.get();
  const S = computeStats(st);
  const storageNote = `<div class="notice info" style="margin-bottom:20px"><strong>Your progress is stored on this browser only.</strong> It does not synchronize across devices or browsers, and clearing your browser data will erase it. No account or login is used.${store.storageAvailable() ? "" : " <strong>Browser storage is currently unavailable (for example in private browsing), so progress will be lost when you close this tab.</strong>"}</div>`;
  const head = `<div class="page-head"><span class="eyebrow">${icon("chart", "icon-sm")} My Performance</span><h1>Your progress</h1><p class="lead">Built entirely from the questions you have actually answered on this browser.</p></div>`;

  if (!S.attempts && !st.assessments.length && !st.attempts.length) {
    el.innerHTML = `<div class="container page">${head}${storageNote}${emptyState({ iconName: "chart", title: "No activity yet", body: "Answer your first practice questions and your accuracy by skill, difficulty and exam will appear here — along with recommendations for what to practice next.", action: `<a class="btn btn-primary" href="#/bank">Start practicing</a>` })}${profileCard(st)}</div>`;
    bindProfile(el.firstElementChild);
    return;
  }

  const weeks = content.curriculum().filter((w) => w.status === "ready");
  const recs = recommendations(S, st);
  const skillRows = Object.entries(S.bySkill).sort((a, b) => a[0].localeCompare(b[0]));
  const recent = st.attempts.slice(-8).reverse();

  el.innerHTML = `<div class="container page">${head}${storageNote}
    <div class="grid grid-4" style="margin-bottom:20px">
      <div class="stat"><div class="stat-label">Questions attempted</div><div class="stat-value">${S.unique}</div><div class="stat-sub">${S.attempts} total answers</div></div>
      <div class="stat"><div class="stat-label">First-attempt accuracy</div><div class="stat-value">${S.firstAcc}%</div><div class="stat-sub">${S.firstCorrect} of ${S.unique} correct first time</div></div>
      <div class="stat"><div class="stat-label">Overall accuracy</div><div class="stat-value">${S.overallAcc}%</div><div class="stat-sub">${S.correctAttempts} correct · ${S.attempts - S.correctAttempts} incorrect (incl. retries)</div></div>
      <div class="stat"><div class="stat-label">Learning streak</div><div class="stat-value">${S.streak} day${S.streak === 1 ? "" : "s"}</div><div class="stat-sub">consecutive days with practice</div></div>
    </div>
    <div class="grid grid-2" style="margin-bottom:20px">
      <div class="card"><h2 class="h3">SAT and GAT</h2>${["SAT", "GAT"].map((e) => { const v = S.byExam[e]; return v ? barRow(`${e} · ${v.n} questions`, v.first, v.n, e.toLowerCase()) : `<p class="small muted">${e}: no questions attempted yet.</p>`; }).join("")}
        <h2 class="h3" style="margin-top:20px">By difficulty</h2>${["Foundation", "Intermediate", "Advanced"].map((d) => { const v = S.byDiff[d]; return v ? barRow(`${d} · ${v.n}`, v.first, v.n, "gold") : `<p class="small muted" style="margin:4px 0">${d}: not attempted yet.</p>`; }).join("")}
        <p class="tiny muted" style="margin-top:8px">Bars show first-attempt accuracy.</p></div>
      <div class="card"><h2 class="h3">Recommended next steps</h2>${recs.length ? recs.map((r) => `<div class="skill-row" style="align-items:flex-start"><div style="display:flex;gap:12px"><div class="icon-tile gold" style="margin:0;width:36px;height:36px">${icon(r.icon, "icon-sm")}</div><p class="small" style="margin:0">${r.text}</p></div><a class="btn btn-sm btn-outline" href="${r.href}">${r.cta}</a></div>`).join("") : `<p class="muted small">Keep practicing — recommendations appear once there is enough evidence about your strengths (usually after five or more questions in a skill).</p>`}</div>
    </div>
    <div class="grid grid-2" style="margin-bottom:20px">
      <div class="card"><h2 class="h3">Skill-level performance</h2><div class="bar-chart">${skillRows.map(([k, v]) => { const [e, s] = k.split("|"); return barRow(`${e} · ${s} (${v.first}/${v.n})`, v.first, v.n, e.toLowerCase()); }).join("")}</div></div>
      <div class="card"><h2 class="h3">Seven-week program completion</h2>${weeks.map((w) => ["SAT", "GAT"].map((e) => { const bank = content.questions({ exam: e, week: w.week, bank: "independent" }); const done = bank.filter((q) => st.qstate[q.id]).length; return barRow(`Week ${w.week} ${e} (${done}/${bank.length})`, done, bank.length, e.toLowerCase()); }).join("")).join("")}
        <p class="tiny muted">Share of each week’s 30-question independent bank you have attempted. Strategy Essentials and Exam Simulator questions are not counted here.</p></div>
    </div>
    <div class="grid grid-2" style="margin-bottom:20px">
      <div class="card"><h2 class="h3">SAT Strategy Essentials (supplementary)</h2>${essentialsCard(st)}</div>
      <div class="card"><h2 class="h3">Exam Simulator</h2>${simulatorCard(st)}</div>
    </div>
    <div class="grid grid-2" style="margin-bottom:20px">
      <div class="card"><h2 class="h3">Activity — last 14 days</h2>${activityChart(st)}</div>
      <div class="card"><h2 class="h3">Your review lists</h2>
        <div class="grid grid-3" style="gap:10px"><a class="stat card-link" href="#/notebook"><div class="stat-label">Mistakes</div><div class="stat-value">${S.mistakes}</div><div class="stat-sub">to review</div></a>
        <a class="stat card-link" href="#/notebook?tab=corrected"><div class="stat-label">Corrected</div><div class="stat-value">${S.corrected}</div><div class="stat-sub">after retry</div></a>
        <a class="stat card-link" href="#/notebook?tab=bookmarks"><div class="stat-label">Bookmarks</div><div class="stat-value">${S.bookmarks}</div><div class="stat-sub">saved</div></a></div>
        <h2 class="h3" style="margin-top:18px">Assessment history</h2>
        ${st.assessments.length ? `<ul class="small" style="padding-left:1.1em">${st.assessments.slice(-5).reverse().map((h) => `<li>${fmtDateTime(h.submittedAt)} — ${escapeHTML(h.title)}: <strong>${h.score}/${h.total}</strong> (${pct(h.score, h.total)}%)</li>`).join("")}</ul><a class="small" href="#/simulator">All results</a>` : `<p class="small muted">No simulator assessments yet.</p>`}</div>
    </div>
    <div class="card" style="margin-bottom:20px"><h2 class="h3">Recent activity</h2><div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>When</th><th>Exam</th><th>Skill</th><th>Level</th><th>Answer</th><th>Result</th></tr></thead><tbody>
      ${recent.map((a) => `<tr><td>${fmtDateTime(a.ts)}</td><td>${examBadge(a.exam)}</td><td>${escapeHTML(a.skill)}</td><td>${diffBadge(a.difficulty)}</td><td>${LETTERS[a.selected]}</td><td>${a.correct ? `<span class="badge ok">Correct</span>` : `<span class="badge bad">Incorrect</span>`}${a.context !== "practice" ? ` <span class="badge">${escapeHTML(a.context)}</span>` : ""}</td></tr>`).join("")}</tbody></table></div></div>
    ${profileCard(st)}
    <div class="card" style="border-color:#efc2be"><h2 class="h3">Reset my progress</h2><p class="small muted">Permanently delete all progress, mistakes, bookmarks and assessment history stored on this browser. This cannot be undone.</p><button class="btn btn-danger" data-act="reset">${icon("trash", "icon-sm")} Reset local progress</button></div>
  </div>`;
  const root = el.firstElementChild;
  bindProfile(root);
  root.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="reset"]')) {
      const ok = await confirmDialog({ title: "Reset all local progress?", body: "<p>This permanently deletes every answer, your Error Notebook, bookmarks and simulator history from this browser.</p><p><strong>This cannot be undone.</strong></p>", confirmLabel: "Yes, reset everything", danger: true });
      if (ok) { store.reset(); toast("Your local progress has been reset."); render(el); }
    }
  });
}

function essentialsCard(st) {
  const mods = content.modulesOf("essentials");
  if (!mods.length) return `<p class="small muted">No Strategy Essentials modules are published.</p>`;
  const rows = mods.map((m) => { const qs = content.questions({ module: m.id, bank: "essentials" }); const done = qs.filter((q) => st.qstate[q.id]).length; const right = qs.filter((q) => st.qstate[q.id]?.firstCorrect).length;
    return { m, n: qs.length, done, right, opened: !!st.modulesOpened?.[`ESS-${m.id}`] }; });
  const complete = rows.filter((r) => r.n && r.done === r.n).length;
  return `<p class="small" style="margin-top:0"><strong>${complete} of ${rows.length}</strong> modules completed (all practice questions attempted). This is separate from the seven-week program.</p>
    ${rows.map((r) => barRow(`${r.m.title} (${r.done}/${r.n})${r.done ? ` · ${pct(r.right, r.done)}% first-attempt` : r.opened ? " · guide opened" : ""}`, r.done, r.n, "sat")).join("")}
    <p class="tiny muted">Bars show the share of each module’s ten practice questions attempted. ${rows.map((r) => `<a href="#/sat/module/${escapeHTML(r.m.id)}">${escapeHTML(r.m.title)}</a>`).join(" · ")}</p>`;
}

function simulatorCard(st) {
  const as = content.assessments();
  if (!st.assessments.length) return `<p class="small muted">No mini-mocks completed yet. Simulator results are kept separate from practice statistics.</p><a class="btn btn-sm btn-outline" href="#/simulator">Open the Exam Simulator</a>`;
  const rows = as.map((a) => { const h = st.assessments.filter((x) => x.id === a.id); if (!h.length) return `<tr><td>${examBadge(a.exam)} ${escapeHTML(a.title)}</td><td colspan="3" class="muted">Not attempted</td></tr>`;
    const first = h.find((x) => x.first !== false) || h[0]; const best = Math.max(...h.map((x) => pct(x.score, x.total)));
    return `<tr><td>${examBadge(a.exam)} ${escapeHTML(a.title)}</td><td>${first.score}/${first.total} (${pct(first.score, first.total)}%)</td><td>${h.length - 1}</td><td>${best}%</td></tr>`; }).join("");
  return `<div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>Mini-mock</th><th>First attempt</th><th>Retakes</th><th>Best</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="tiny muted">Raw practice scores only; no official score is estimated. Retakes reuse the same questions, so a higher retake score partly reflects familiarity.</p>`;
}

function profileCard(st) {
  const p = st.profile || {};
  return `<div class="card" style="margin:20px 0"><h2 class="h3">Optional anonymous profile</h2>
    <p class="small muted">Selecting your grade and section helps the English Department see how the Hub is used across year groups. It is optional, anonymous and stored with usage statistics only. <a href="#/privacy">Privacy notice</a>.</p>
    <div class="row"><select id="pp-grade" aria-label="Grade" style="width:auto"><option value="">Prefer not to say</option>${["10", "11", "12"].map((g) => `<option value="${g}" ${p.grade === g ? "selected" : ""}>Grade ${g}</option>`).join("")}</select>
      <select id="pp-section" aria-label="Section" style="width:auto"><option value="">Prefer not to say</option><option value="boys" ${p.section === "boys" ? "selected" : ""}>Boys section</option><option value="girls" ${p.section === "girls" ? "selected" : ""}>Girls section</option></select>
      <button class="btn btn-outline btn-sm" data-act="pp-save">Save</button></div></div>`;
}
function bindProfile(root) {
  root.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="pp-save"]')) {
      store.setProfile({ grade: $("#pp-grade", root).value || null, section: $("#pp-section", root).value || null });
      toast("Saved on this browser.");
    }
  });
}
