/**
 * Admin Analytics Dashboard — live data from Supabase (administrators only).
 * Every number comes from real analytics_events records via admin_analytics_summary().
 * No sample or placeholder data is ever displayed.
 */
import { adminGate, adminHeader } from "./common.js";
import { $, toast, downloadFile, toCSV, pct, barRow } from "../core/ui.js";
import { escapeHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";

adminHeader("Admin Analytics");
const main = $("#main");

const SKILLS = {
  SAT: ["Central Ideas and Details", "Command of Evidence: Textual", "Command of Evidence: Quantitative", "Inferences", "Words in Context", "Text Structure and Purpose", "Cross-Text Connections", "Rhetorical Synthesis", "Transitions", "Boundaries", "Form, Structure, and Sense"],
  GAT: ["Verbal Analogy", "Sentence Completion", "Contextual Errors", "Reading Comprehension", "Main Ideas and Supporting Details", "Inference", "Odd One Out", "Mixed Verbal Reasoning"],
};
const iso = (d) => d.toISOString().slice(0, 10);

function trendSVG(daily) {
  if (!daily.length) return `<p class="muted small">No activity in this period.</p>`;
  const W = 640, H = 180, max = Math.max(5, ...daily.map((d) => d.attempts));
  const bw = W / daily.length;
  return `<svg viewBox="0 0 ${W} ${H + 26}" class="line-chart" role="img" aria-label="Daily question attempts">
    ${daily.map((d, i) => { const h = Math.round((d.attempts / max) * H); return `<g><title>${d.day}: ${d.attempts} attempts · ${d.browsers} browsers · ${d.active_minutes} active minutes</title>
      <rect x="${i * bw + 2}" y="${H - h}" width="${Math.max(bw - 4, 2)}" height="${h}" rx="2" fill="#142139"></rect>
      ${daily.length <= 16 || i % Math.ceil(daily.length / 12) === 0 ? `<text x="${i * bw + bw / 2}" y="${H + 16}" font-size="10" text-anchor="middle" fill="#6a7489">${d.day.slice(5)}</text>` : ""}</g>`; }).join("")}
    <line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="#e1e4ea"></line></svg>`;
}

const MODULE_TITLES = { "sat-inferences": "Inferences", "sat-words-in-context": "Words in Context", "sat-cross-text": "Cross-Text Connections", "sat-transitions": "Transitions" };
const fmt = (v, suf = "") => (v == null ? "—" : `${v}${suf}`);

/** Exam Simulator section (requires migration 07; hidden gracefully if the database has not been migrated). */
function simulatorHTML(sim) {
  if (!sim) return `<div class="notice info" style="margin-bottom:18px">Detailed simulator and Strategy Essentials analytics need the complete database scripts: run supabase/00_fresh_install.sql (or 07_phase5_simulator_essentials.sql) in the Supabase SQL Editor.</div>`;
  if (!sim.starts && !sim.completions) return `<div class="card" style="margin-bottom:18px"><h3>Exam Simulator</h3><p class="muted small">No mini-mock activity in this period.</p></div>`;
  const rows = sim.by_assessment || [];
  return `<div class="card" style="margin-bottom:18px"><h3>Exam Simulator</h3>
    <p class="tiny muted">Raw practice results from unofficial mini-mocks. Simulator answers are excluded from all practice and weekly figures above. Completion counts are not deduplicated by browser.</p>
    <div class="grid grid-4" style="margin:10px 0 14px">
      <div class="stat"><div class="stat-label">Starts</div><div class="stat-value">${sim.starts}</div><div class="stat-sub">${sim.timed_starts} timed · ${sim.untimed_starts} untimed</div></div>
      <div class="stat"><div class="stat-label">Completions</div><div class="stat-value">${sim.completions}</div><div class="stat-sub">${sim.auto_submitted} auto-submitted at time expiry</div></div>
      <div class="stat"><div class="stat-label">Abandoned</div><div class="stat-value">${sim.abandons}</div><div class="stat-sub">replaced by another mini-mock before submitting</div></div>
      <div class="stat"><div class="stat-label">Average raw accuracy</div><div class="stat-value">${fmt(sim.avg_pct, "%")}</div><div class="stat-sub">first attempts ${fmt(sim.first_avg_pct, "%")} · retakes ${fmt(sim.retake_avg_pct, "%")}</div></div>
    </div>
    <div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>Assessment</th><th>Browsers</th><th>Starts (timed/untimed)</th><th>Completions (first/retake)</th><th>Abandoned</th><th>Avg raw %</th><th>First-attempt avg %</th><th>Avg unanswered</th><th>Avg minutes</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${escapeHTML(r.assessment_id)}</td><td>${r.browsers}</td><td>${r.starts} (${r.timed_starts}/${r.untimed_starts})</td><td>${r.completions} (${r.first_completions}/${r.retake_completions})</td><td>${r.abandons}</td><td>${fmt(r.avg_pct)}</td><td>${fmt(r.first_avg_pct)}</td><td>${fmt(r.avg_unanswered)}</td><td>${fmt(r.avg_minutes)}</td></tr>`).join("")}</tbody></table></div>
    <div class="grid grid-2" style="margin-top:14px">
      <div><h4>Simulator accuracy by domain</h4>${(sim.by_domain || []).map((x) => barRow(`${x.exam} · ${x.domain} (${x.correct}/${x.answered})`, x.correct, x.answered, x.exam.toLowerCase())).join("") || `<p class="muted small">No answered questions.</p>`}</div>
      <div><h4>Simulator accuracy by skill</h4>${(sim.by_skill || []).map((x) => barRow(`${x.exam} · ${x.skill} (${x.correct}/${x.answered})`, x.correct, x.answered, x.exam.toLowerCase())).join("") || `<p class="muted small">No answered questions.</p>`}</div>
    </div><p class="tiny muted">Domain and skill accuracy counts answered questions only; unanswered questions are not counted as incorrect attempts.</p></div>`;
}

function essentialsHTML(ess) {
  if (!ess) return "";
  return `<div class="card" style="margin-bottom:18px"><h3>SAT Strategy Essentials</h3>
    <p class="tiny muted">Supplementary self-paced modules, measured separately from the seven-week program.</p>
    ${ess.module_views || ess.attempts ? `<p class="small">${ess.module_views} module views · ${ess.attempts} practice answers · ${ess.browsers} browsers · first-attempt accuracy ${pct(ess.first_correct, ess.first_attempts)}%</p>
    <div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>Module</th><th>Views</th><th>Browsers</th><th>Practice answers</th><th>Distinct questions answered (of 12)</th><th>First-attempt accuracy</th></tr></thead><tbody>
      ${(ess.by_module || []).map((m) => `<tr><td>${escapeHTML(MODULE_TITLES[m.module_id] || m.module_id)}</td><td>${m.views}</td><td>${m.browsers}</td><td>${m.attempts}</td><td>${m.distinct_questions}</td><td>${m.first_attempts ? `${pct(m.first_correct, m.first_attempts)}%` : "—"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted small">No Strategy Essentials activity in this period.</p>`}</div>`;
}

function app({ sb, signOut }) {
  const so = $("#signout"); so?.classList.remove("hidden"); so?.addEventListener("click", (e) => { e.preventDefault(); signOut(); });
  const to = new Date(); const from = new Date(); from.setDate(to.getDate() - 29);
  const f = { from: iso(from), to: iso(to), grade: "", section: "", exam: "", skill: "" };
  let last = null;

  main.innerHTML = `<div class="container page">
    <div class="page-head"><span class="eyebrow">${icon("chart", "icon-sm")} Live analytics</span><h1>Learning Hub analytics</h1>
      <p class="lead">Anonymous engagement data from student practice. Classroom Mode projection is excluded. “Browsers” are anonymous browser identifiers — not verified individual students.</p></div>
    <div class="card" style="margin-bottom:20px"><div class="filters">
      <div><label for="a-from">From</label><input type="date" id="a-from" data-f="from" value="${f.from}"></div>
      <div><label for="a-to">To</label><input type="date" id="a-to" data-f="to" value="${f.to}"></div>
      <div><label for="a-grade">Grade</label><select id="a-grade" data-f="grade"><option value="">All grades</option><option value="10">Grade 10</option><option value="11">Grade 11</option><option value="12">Grade 12</option></select></div>
      <div><label for="a-sec">Section</label><select id="a-sec" data-f="section"><option value="">All sections</option><option value="boys">Boys</option><option value="girls">Girls</option></select></div>
      <div><label for="a-exam">Exam</label><select id="a-exam" data-f="exam"><option value="">SAT and GAT</option><option>SAT</option><option>GAT</option></select></div>
      <div><label for="a-skill">Skill</label><select id="a-skill" data-f="skill"><option value="">All skills</option></select></div>
      <div><label>&nbsp;</label><button class="btn btn-primary" id="apply" style="width:100%">Apply filters</button></div></div>
      <div class="row" style="margin-top:14px"><button class="btn btn-sm btn-outline" id="csv-sum">${icon("download", "icon-sm")} Summary CSV</button><button class="btn btn-sm btn-outline" id="csv-raw">${icon("download", "icon-sm")} Raw events CSV</button><span class="tiny muted">Grade and section are optional self-reported selections; many records will be “not stated”.</span></div></div>
    <div id="dash"></div></div>`;
  const root = main.firstElementChild;
  const fillSkills = () => { const list = f.exam ? SKILLS[f.exam] : [...SKILLS.SAT, ...SKILLS.GAT]; $("#a-skill", root).innerHTML = `<option value="">All skills</option>${list.map((s) => `<option ${f.skill === s ? "selected" : ""}>${escapeHTML(s)}</option>`).join("")}`; };
  fillSkills();
  root.addEventListener("change", (e) => { const k = e.target.dataset.f; if (k) { f[k] = e.target.value; if (k === "exam") { f.skill = ""; fillSkills(); } } });

  const params = () => ({ p_from: new Date(f.from + "T00:00:00").toISOString(), p_to: new Date(new Date(f.to + "T00:00:00").getTime() + 86400000).toISOString(), p_grade: f.grade || null, p_section: f.section || null, p_exam: f.exam || null, p_skill: f.skill || null });

  async function load() {
    $("#dash", root).innerHTML = `<div class="loading"><span class="spinner"></span><span>Loading live data…</span></div>`;
    const { data, error } = await sb.rpc("admin_analytics_summary", params());
    if (error) { $("#dash", root).innerHTML = `<div class="notice bad"><strong>Could not load analytics.</strong> ${escapeHTML(error.message)}</div>`; return; }
    last = data;
    draw(data);
  }

  function draw(d) {
    if (!d.unique_browsers) {
      $("#dash", root).innerHTML = `<div class="empty"><div class="icon-tile">${icon("chart")}</div><h2 style="font-size:1.2rem">No analytics records for this selection</h2><p class="muted">Data appears here once students practise on the live site with Supabase configured. Nothing is shown until real activity is recorded.</p></div>`;
      return;
    }
    const acc = (x) => pct(x.first_correct, x.first_attempts);
    const skills = d.by_skill || [];
    const most = [...skills].sort((a, b) => b.attempts - a.attempts).slice(0, 6);
    const lowest = skills.filter((s) => s.first_attempts >= 10).sort((a, b) => acc(a) - acc(b)).slice(0, 6);
    const diffOrder = ["Foundation", "Intermediate", "Advanced"];
    $("#dash", root).innerHTML = `
      <div class="grid grid-4" style="margin-bottom:18px">
        <div class="stat"><div class="stat-label">Anonymous browsers</div><div class="stat-value">${d.unique_browsers}</div><div class="stat-sub">not a verified student count</div></div>
        <div class="stat"><div class="stat-label">Learning sessions</div><div class="stat-value">${d.sessions}</div><div class="stat-sub">30-minute inactivity gap</div></div>
        <div class="stat"><div class="stat-label">Practice question attempts</div><div class="stat-value">${d.attempts}</div><div class="stat-sub">${pct(d.correct, d.attempts)}% correct overall</div></div>
        <div class="stat"><div class="stat-label">First-attempt accuracy</div><div class="stat-value">${pct(d.first_correct, d.first_attempts)}%</div><div class="stat-sub">${d.first_correct} of ${d.first_attempts}</div></div>
        <div class="stat"><div class="stat-label">Estimated active time</div><div class="stat-value">${(d.active_minutes / 60).toFixed(1)} h</div><div class="stat-sub">${d.active_minutes} minutes of active use</div></div>
        <div class="stat"><div class="stat-label">Simulator</div><div class="stat-value">${d.assessment_completions}/${d.assessment_starts}</div><div class="stat-sub">completed / started${d.assessment_avg_pct != null ? ` · avg raw ${d.assessment_avg_pct}%` : ""}</div></div>
        <div class="stat"><div class="stat-label">Attempts per browser</div><div class="stat-value">${(d.attempts / d.unique_browsers).toFixed(1)}</div><div class="stat-sub">average</div></div>
        <div class="stat"><div class="stat-label">Active minutes per browser</div><div class="stat-value">${(d.active_minutes / d.unique_browsers).toFixed(1)}</div><div class="stat-sub">average</div></div>
      </div>
      <div class="card" style="margin-bottom:18px"><h3>Daily activity</h3>${trendSVG(d.daily || [])}</div>
      <div class="grid grid-2" style="margin-bottom:18px">
        <div class="card"><h3>SAT and GAT engagement</h3>${(d.by_exam || []).map((x) => `<p class="small" style="margin:6px 0 2px"><strong>${x.exam}</strong>: ${x.attempts} attempts · ${x.browsers} browsers</p>${barRow("First-attempt accuracy", x.first_correct, x.first_attempts, x.exam.toLowerCase())}`).join("") || `<p class="muted small">No question attempts.</p>`}
          <h3 style="margin-top:18px">Difficulty performance</h3>${diffOrder.map((df) => { const x = (d.by_difficulty || []).find((y) => y.difficulty === df); return x ? barRow(`${df} (${x.attempts} attempts)`, x.first_correct, x.first_attempts, "gold") : ""; }).join("") || `<p class="muted small">No data.</p>`}</div>
        <div class="card"><h3>Weekly module engagement</h3><p class="tiny muted">Seven-week program practice only; Strategy Essentials and Exam Simulator activity is reported separately below.</p>${(d.by_week || []).length ? `<div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>Week</th><th>Attempts</th><th>Browsers</th><th>First-attempt accuracy</th></tr></thead><tbody>${d.by_week.map((w) => `<tr><td>Week ${w.week}</td><td>${w.attempts}</td><td>${w.browsers}</td><td>${acc(w)}%</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted small">No data.</p>`}
          <h3 style="margin-top:18px">Weekly trend</h3>${(d.weekly || []).length ? `<div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>Week starting</th><th>Attempts</th><th>Browsers</th></tr></thead><tbody>${d.weekly.map((w) => `<tr><td>${w.week_start}</td><td>${w.attempts}</td><td>${w.browsers}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>
      </div>
      <div class="grid grid-2" style="margin-bottom:18px">
        <div class="card"><h3>Most frequently practised skills</h3>${most.map((s) => `<div class="skill-row"><div><h4 style="font-size:.92rem">${escapeHTML(s.exam)} · ${escapeHTML(s.skill)}</h4><div class="skill-meta">${s.browsers} browsers · ${acc(s)}% first-attempt accuracy</div></div><strong>${s.attempts}</strong></div>`).join("") || `<p class="muted small">No data.</p>`}</div>
        <div class="card"><h3>Skills with the lowest accuracy</h3><p class="tiny muted">Skills with at least 10 first attempts.</p>${lowest.map((s) => barRow(`${s.exam} · ${s.skill} (${s.first_attempts})`, s.first_correct, s.first_attempts, s.exam.toLowerCase())).join("") || `<p class="muted small">Not enough data yet.</p>`}</div>
      </div>
      ${simulatorHTML(d.simulator)}
      ${essentialsHTML(d.essentials)}
      <div class="grid grid-2">
        <div class="card"><h3>By grade (self-reported)</h3><div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>Grade</th><th>Browsers</th><th>Events</th></tr></thead><tbody>${(d.by_grade || []).map((g) => `<tr><td>${escapeHTML(g.grade)}</td><td>${g.browsers}</td><td>${g.events}</td></tr>`).join("")}</tbody></table></div></div>
        <div class="card"><h3>By section (self-reported)</h3><div class="table-wrap" style="border:0"><table class="table"><thead><tr><th>Section</th><th>Browsers</th><th>Events</th></tr></thead><tbody>${(d.by_section || []).map((g) => `<tr><td>${escapeHTML(g.section)}</td><td>${g.browsers}</td><td>${g.events}</td></tr>`).join("")}</tbody></table></div></div>
      </div>`;
  }

  $("#apply", root).onclick = () => { if (f.from > f.to) return toast("The start date must be before the end date."); load(); };
  $("#csv-sum", root).onclick = () => {
    if (!last) return toast("Load data first.");
    const rows = [["Section", "Key", "Attempts", "Browsers", "First attempts", "First correct", "First-attempt accuracy %"]];
    rows.push(["Totals", `${f.from} to ${f.to}`, last.attempts, last.unique_browsers, last.first_attempts, last.first_correct, pct(last.first_correct, last.first_attempts)]);
    (last.by_exam || []).forEach((x) => rows.push(["Exam", x.exam, x.attempts, x.browsers, x.first_attempts, x.first_correct, pct(x.first_correct, x.first_attempts)]));
    (last.by_week || []).forEach((x) => rows.push(["Week", x.week, x.attempts, x.browsers, x.first_attempts, x.first_correct, pct(x.first_correct, x.first_attempts)]));
    (last.by_skill || []).forEach((x) => rows.push(["Skill", `${x.exam} · ${x.skill}`, x.attempts, x.browsers, x.first_attempts, x.first_correct, pct(x.first_correct, x.first_attempts)]));
    (last.by_difficulty || []).forEach((x) => rows.push(["Difficulty", x.difficulty, x.attempts, "", x.first_attempts, x.first_correct, pct(x.first_correct, x.first_attempts)]));
    (last.daily || []).forEach((x) => rows.push(["Day", x.day, x.attempts, x.browsers, "", "", `active minutes: ${x.active_minutes}`]));
    const sim = last.simulator;
    if (sim) {
      rows.push([], ["Simulator assessment", "Exam", "Browsers", "Starts", "Timed starts", "Untimed starts", "Completions", "First-attempt completions", "Retake completions", "Abandoned", "Avg raw %", "First-attempt avg %", "Avg raw score", "Avg unanswered", "Avg minutes"]);
      (sim.by_assessment || []).forEach((r) => rows.push([r.assessment_id, r.exam, r.browsers, r.starts, r.timed_starts, r.untimed_starts, r.completions, r.first_completions, r.retake_completions, r.abandons, r.avg_pct, r.first_avg_pct, r.avg_score, r.avg_unanswered, r.avg_minutes]));
      rows.push([], ["Simulator domain/skill", "Exam", "Name", "Answered", "Correct", "Accuracy %"]);
      (sim.by_domain || []).forEach((x) => rows.push(["Domain", x.exam, x.domain, x.answered, x.correct, pct(x.correct, x.answered)]));
      (sim.by_skill || []).forEach((x) => rows.push(["Skill", x.exam, x.skill, x.answered, x.correct, pct(x.correct, x.answered)]));
    }
    const ess = last.essentials;
    if (ess) {
      rows.push([], ["Strategy Essentials module", "Views", "Browsers", "Practice answers", "Distinct questions", "First attempts", "First correct", "First-attempt accuracy %"]);
      (ess.by_module || []).forEach((m) => rows.push([MODULE_TITLES[m.module_id] || m.module_id, m.views, m.browsers, m.attempts, m.distinct_questions, m.first_attempts, m.first_correct, pct(m.first_correct, m.first_attempts)]));
    }
    downloadFile(`nvs-analytics-summary-${f.from}-to-${f.to}.csv`, toCSV(rows), "text/csv");
  };
  $("#csv-raw", root).onclick = async () => {
    const p = params();
    const base = "created_at,browser_id,session_id,event_type,exam,week,skill,difficulty,question_id,is_correct,is_first_attempt,value_int,context,grade,section";
    const cols = last?.simulator ? `${base},assessment_id,module_id,domain,is_timed,score,total,unanswered,duration_s,auto_submitted` : base; // extra columns only after migration 07
    const out = []; let fromRow = 0;
    toast("Preparing export…");
    for (;;) {
      let q = sb.from("analytics_events").select(cols).gte("created_at", p.p_from).lt("created_at", p.p_to).order("created_at").range(fromRow, fromRow + 999);
      if (f.grade) q = q.eq("grade", f.grade);
      if (f.section) q = q.eq("section", f.section);
      if (f.exam) q = q.eq("exam", f.exam);
      if (f.skill) q = q.eq("skill", f.skill);
      const { data, error } = await q;
      if (error) return toast(`Export failed: ${error.message}`, 5000);
      out.push(...data);
      if (data.length < 1000 || out.length >= 100000) break;
      fromRow += 1000;
    }
    if (!out.length) return toast("No records for this selection.");
    const head = cols.split(",");
    downloadFile(`nvs-analytics-events-${f.from}-to-${f.to}.csv`, toCSV([head, ...out.map((r) => head.map((h) => r[h]))]), "text/csv");
  };
  load();
}

adminGate(main, { title: "Admin Analytics", onReady: app });
