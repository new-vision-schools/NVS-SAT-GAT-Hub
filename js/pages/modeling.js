import { content } from "../core/content.js";
import { setTitle, emptyState, examBadge, diffBadge, $, LETTERS } from "../core/ui.js";
import { escapeHTML, rich } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { stimulusHTML, choicesHTML, feedbackHTML, metaHTML, promptHTML } from "../engines/question-render.js";

export function render(el, { params, query }) {
  if (params.id) return viewer(el, params.id);
  setTitle("Expert Modeling");
  const all = content.questions({ bank: "modeled" });
  const tax = content.taxonomy();
  const f = { exam: query.exam || "", week: query.week || "", domain: query.domain || "", skill: query.skill || "" };
  const weeks = content.curriculum();

  const draw = () => {
    let list = all;
    if (f.exam) list = list.filter((q) => q.exam === f.exam);
    if (f.week === "essentials") list = list.filter((q) => q.module && q.week == null);
    else if (f.week) list = list.filter((q) => q.week === Number(f.week));
    if (f.domain) list = list.filter((q) => q.domain === f.domain);
    if (f.skill) list = list.filter((q) => q.skill === f.skill);
    const exams = f.exam ? [f.exam] : ["SAT", "GAT"];
    const domains = exams.flatMap((e) => tax[e].domains.map((d) => d.name));
    const skills = exams.flatMap((e) => tax[e].domains.filter((d) => !f.domain || d.name === f.domain).flatMap((d) => d.skills));
    el.querySelector("#ml-filters").innerHTML = `
      <div><label for="f-exam">Exam</label><select id="f-exam" data-f="exam"><option value="">SAT and GAT</option>${["SAT", "GAT"].map((e) => `<option ${f.exam === e ? "selected" : ""}>${e}</option>`).join("")}</select></div>
      <div><label for="f-week">Week</label><select id="f-week" data-f="week"><option value="">All weeks</option>${weeks.map((w) => `<option value="${w.week}" ${String(f.week) === String(w.week) ? "selected" : ""}>Week ${w.week}</option>`).join("")}<option value="essentials" ${f.week === "essentials" ? "selected" : ""}>SAT Strategy Essentials</option></select></div>
      <div><label for="f-domain">Domain</label><select id="f-domain" data-f="domain"><option value="">All domains</option>${[...new Set(domains)].map((d) => `<option ${f.domain === d ? "selected" : ""}>${escapeHTML(d)}</option>`).join("")}</select></div>
      <div><label for="f-skill">Skill</label><select id="f-skill" data-f="skill"><option value="">All skills</option>${[...new Set(skills)].map((s) => `<option ${f.skill === s ? "selected" : ""}>${escapeHTML(s)}</option>`).join("")}</select></div>`;
    el.querySelector("#ml-list").innerHTML = list.length
      ? `<div class="grid grid-2">${list.map((q) => `<a class="card card-link ${q.exam === "SAT" ? "sat" : "gat"}" href="#/modeling/${q.id}">
          <div class="q-head">${examBadge(q.exam)}${q.week != null ? `<span class="badge">Week ${q.week}</span>` : q.module ? `<span class="badge gold">Strategy Essentials</span>` : ""}${diffBadge(q.difficulty)}</div>
          <h2 class="h3" style="font-size:1.05rem">${escapeHTML(q.skill)}</h2><p class="muted small" style="margin:0">${escapeHTML(q.stem.replace(/\n[\s\S]*/, ""))}</p>
          <span class="card-cta">${q.steps?.length || 0}-step walkthrough ${icon("arrowRight", "icon-sm")}</span></a>`).join("")}</div>`
      : emptyState({ title: "No modeled questions match these filters", body: "Try widening your selection.", action: `<button class="btn btn-outline" data-reset>Clear filters</button>` });
  };

  el.innerHTML = `<div class="container page">
    <div class="page-head"><span class="eyebrow">${icon("steps", "icon-sm")} Expert Modeling Library</span><h1>See how an expert thinks</h1>
      <p class="lead">Each walkthrough keeps the question on screen while the reasoning unfolds one step at a time — identifying the question type, finding the evidence, predicting, eliminating and confirming. Relevant text and choices are highlighted as you go.</p></div>
    <div class="card" style="margin-bottom:20px"><div class="filters" id="ml-filters"></div></div>
    <div id="ml-list"></div></div>`;
  const root = el.firstElementChild; // listeners live on page content, discarded on navigation
  root.addEventListener("change", (e) => {
    const k = e.target.dataset.f; if (!k) return;
    f[k] = e.target.value;
    if (k === "exam") { f.domain = ""; f.skill = ""; }
    if (k === "domain") f.skill = "";
    draw();
  });
  root.addEventListener("click", (e) => { if (e.target.closest("[data-reset]")) { Object.keys(f).forEach((k) => (f[k] = "")); draw(); } });
  draw();
}

function viewer(el, id) {
  const q = content.question(id);
  if (!q || !Array.isArray(q.steps)) {
    setTitle("Walkthrough not found");
    el.innerHTML = `<div class="container page">${emptyState({ title: "Walkthrough not found", body: "This modeled question is not available.", action: `<a class="btn btn-primary" href="#/modeling">Back to the library</a>` })}</div>`;
    return;
  }
  setTitle(`Walkthrough · ${q.skill}`);
  const n = q.steps.length;
  let step = -1, revealed = false, pred = null;   // pred: the student's predicted answer (never scored or recorded)

  const state = () => {
    let hl = [], elim = [], hiC = [], cats = [];
    for (let k = 0; k <= step; k++) {
      const s = q.steps[k];
      if (s.highlight?.length) hl = s.highlight;
      elim = [...new Set([...elim, ...(s.eliminate || [])])];
      if (s.highlightChoices) hiC = s.highlightChoices;
      if (s.chartHighlight) cats = s.chartHighlight;
    }
    return { hl, elim, hiC, cats };
  };

  const draw = () => {
    const { hl, elim, hiC, cats } = state();
    const stim = stimulusHTML(q, { highlights: hl, chartHighlight: cats });
    el.querySelector("#mv").innerHTML = `
      <div class="q-layout ${stim ? "" : "single"}">
        <div class="stack">${stim}
          <div class="q-panel">${metaHTML(q)}${promptHTML(q)}
            ${choicesHTML(q, { locked: revealed, reveal: revealed, selected: pred, eliminated: revealed ? [] : elim, highlighted: revealed ? [] : hiC, name: "predict" })}
            <div class="predict-line" aria-live="polite">${revealed
              ? (pred == null ? `<span class="muted">You did not record a prediction.</span>` : pred === q.answer ? `${icon("check", "icon-sm")} Your prediction, <strong>${LETTERS[pred]}</strong>, matches the expert’s answer.` : `Your prediction was <strong>${LETTERS[pred]}</strong>; the expert’s answer is <strong>${LETTERS[q.answer]}</strong>. Compare the reasoning in the steps.`)
              : pred == null ? `<span class="muted">Select the answer you predict. You can change it at any time before you reveal the answer.</span>` : `Your prediction: <strong>${LETTERS[pred]}</strong> <button class="btn btn-sm btn-ghost" data-a="clear">Clear prediction</button>`}</div></div></div>
        <div class="steps-panel" aria-live="polite">
          <div class="step-track" aria-hidden="true">${q.steps.map((_, k) => `<span class="${k < step ? "done" : k === step ? "current" : ""}"></span>`).join("")}</div>
          ${step < 0 ? `<div class="step-card"><div class="step-num">Before you begin</div><h2 class="h4">Try it yourself first</h2><p>Read the stimulus and the question, then <strong>select the answer you predict</strong>. Start the walkthrough to compare your reasoning with the expert’s, step by step. Your prediction is not scored.</p></div>` : ""}
          ${q.steps.slice(0, step + 1).map((s, k) => `<div class="step-card ${k < step ? "past" : ""}"><div class="step-num">Step ${k + 1} of ${n}</div><h2 class="h4">${escapeHTML(s.title)}</h2><p>${rich(s.text)}</p></div>`).join("")}
          <div class="practice-actions">
            <button class="btn btn-outline" data-a="prev" ${step < 0 ? "disabled" : ""}>${icon("arrowLeft", "icon-sm")} Previous step</button>
            <button class="btn btn-primary" data-a="next" ${step >= n - 1 ? "disabled" : ""}>${step < 0 ? "Start walkthrough" : "Next step"} ${icon("arrowRight", "icon-sm")}</button>
            <button class="btn btn-gold" data-a="reveal" ${revealed ? "disabled" : ""}>${icon("eye", "icon-sm")} Reveal answer</button>
            <button class="btn btn-ghost" data-a="restart">${icon("refresh", "icon-sm")} Restart walkthrough</button>
          </div>
          ${revealed ? feedbackHTML(q, null, { title: `Correct answer: ${LETTERS[q.answer]}` }) : ""}
          ${practiceLink ? `<div class="model-next"><a class="btn btn-outline" href="${practiceLink.href}">${icon("layers", "icon-sm")} ${escapeHTML(practiceLink.label)}</a>${backLink ? `<a class="btn btn-ghost" href="${backLink.href}">${icon("arrowLeft", "icon-sm")} ${escapeHTML(backLink.label)}</a>` : ""}</div>` : ""}
        </div>
      </div>`;
  };

  // Keep the Academy / Strategy Essentials context: back to the module, then practise the same skill.
  const ex = String(q.exam).toLowerCase();
  const weekReady = q.week != null && content.weekIsReady(q.week);
  const backLink = q.module ? { href: `#/sat/module/${encodeURIComponent(q.module)}`, label: "Return to the module" } : weekReady ? { href: `#/${ex}/week/${q.week}`, label: `Return to the Week ${q.week} skill module` } : null;
  const practiceLink = q.module ? { href: `#/practice-set?module=${encodeURIComponent(q.module)}&from=essentials`, label: "Practice this skill" } : weekReady ? { href: `#/practice-set?exam=${q.exam}&week=${q.week}&from=academy`, label: "Practice this skill" } : null;
  const sibs = content.questions({ bank: "modeled" });
  const idx = sibs.findIndex((x) => x.id === id);
  el.innerHTML = `<div class="container page">
    <div class="row-between" style="margin-bottom:14px"><p class="small" style="margin:0"><a href="#/modeling">Expert Modeling</a> / ${escapeHTML(q.exam)} · ${q.week != null ? (weekReady ? `<a href="#/${ex}/week/${q.week}">Week ${q.week}: ${escapeHTML(q.skill)}</a>` : `Week ${q.week}`) : q.module ? `<a href="#/sat/module/${escapeHTML(q.module)}">Strategy Essentials: ${escapeHTML(content.module(q.module)?.title || q.skill)}</a>` : ""}</p>
      <div class="row">${idx > 0 ? `<a class="btn btn-sm btn-outline" href="#/modeling/${sibs[idx - 1].id}">${icon("arrowLeft", "icon-sm")} Previous question</a>` : ""}${idx < sibs.length - 1 ? `<a class="btn btn-sm btn-outline" href="#/modeling/${sibs[idx + 1].id}">Next question ${icon("arrowRight", "icon-sm")}</a>` : ""}</div></div>
    <h1 style="font-size:1.6rem">${escapeHTML(q.skill)} — modeled question</h1>
    <div id="mv"></div></div>`;
  const onClick = (e) => {
    const c = e.target.closest("[data-choice]");
    if (c && el.contains(c)) { if (!revealed) { const i = Number(c.dataset.choice); pred = pred === i ? null : i; draw(); el.querySelector(`[data-choice="${i}"]`)?.focus({ preventScroll: true }); } return; }
    const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
    if (a === "next" && step < n - 1) step++;
    if (a === "prev" && step >= 0) step--;
    if (a === "reveal") revealed = true;
    if (a === "restart") { step = -1; revealed = false; pred = null; }
    if (a === "clear") pred = null;
    draw();
    if (a === "reveal") $(".feedback", el)?.focus();
  };
  const onKey = (e) => {
    if (e.target.closest("input,select,textarea")) return;
    if (e.key === "ArrowRight" && step < n - 1) { step++; draw(); }
    if (e.key === "ArrowLeft" && step >= 0) { step--; draw(); }
    if (!revealed && !e.ctrlKey && !e.metaKey && !e.altKey && /^[a-d]$/i.test(e.key) && e.key.toUpperCase().charCodeAt(0) - 65 < q.choices.length) {
      pred = e.key.toUpperCase().charCodeAt(0) - 65; draw(); el.querySelector(`[data-choice="${pred}"]`)?.focus({ preventScroll: true });
    }
  };
  el.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  draw();
  return () => { document.removeEventListener("keydown", onKey); el.removeEventListener("click", onClick); };
}
