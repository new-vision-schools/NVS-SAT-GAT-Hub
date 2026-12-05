import { content, orderForPractice } from "../core/content.js";
import { setTitle, emptyState, LETTERS, $ } from "../core/ui.js";
import { escapeHTML, rich, passageHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { passageFor, tableHTML, chartHTML, notesHTML, promptHTML } from "../engines/question-render.js";

export function render(el, { query }) {
  setTitle("Printable Worksheets");
  const ready = content.curriculum().filter((w) => w.status === "ready");
  const f = {
    week: query.week || String(ready[0]?.week || 1), exam: query.exam || "SAT", difficulty: query.difficulty || "",
    bank: query.bank || "independent", n: query.n || "10", type: query.key === "1" ? "key" : "worksheet",
    src: query.assessment ? "assessment" : query.module ? "module" : "week",
    module: query.module || content.modulesOf("essentials")[0]?.id || "", assessment: query.assessment || content.assessments()[0]?.id || "",
  };
  el.innerHTML = `<div class="container page">
    <div class="no-print">
      <div class="page-head"><span class="eyebrow">${icon("printer", "icon-sm")} Printable resources</span><h1>Worksheets and answer keys</h1>
        <p class="lead">Print-ready A4 practice for classrooms without student devices. Worksheets never include answers; answer keys are printed separately. Content is identical to the interactive Question Bank.</p></div>
      <div class="card" style="margin-bottom:20px"><div class="filters" id="pf"></div>
        <div class="row" style="margin-top:16px"><button class="btn btn-primary" data-act="print">${icon("printer", "icon-sm")} Print / save as PDF</button>
        <span class="small muted">Tip: in the print dialog choose A4 paper and turn off “Headers and footers”.</span></div></div>
    </div>
    <div id="sheet"></div></div>`;
  const root = el.firstElementChild;

  const draw = () => {
    const srcSel = `<div><label for="p-src">Source</label><select id="p-src" data-f="src"><option value="week" ${f.src === "week" ? "selected" : ""}>Seven-week program</option><option value="module" ${f.src === "module" ? "selected" : ""}>SAT Strategy Essentials module</option><option value="assessment" ${f.src === "assessment" ? "selected" : ""}>Exam Simulator mini-mock</option></select></div>`;
    const typeSel = `<div><label for="p-type">Document</label><select id="p-type" data-f="type"><option value="worksheet" ${f.type === "worksheet" ? "selected" : ""}>${f.src === "assessment" ? "Student test booklet" : "Student worksheet"}</option><option value="key" ${f.type === "key" ? "selected" : ""}>Teacher answer key</option></select></div>`;
    const diffSel = `<div><label for="p-diff">Difficulty</label><select id="p-diff" data-f="difficulty"><option value="">All levels</option>${["Foundation", "Intermediate", "Advanced"].map((d) => `<option ${f.difficulty === d ? "selected" : ""}>${d}</option>`).join("")}</select></div>`;
    let qs = [], heading = "", sub = "";
    if (f.src === "module") {
      const m = content.module(f.module);
      $("#pf", root).innerHTML = srcSel + `<div><label for="p-mod">Module</label><select id="p-mod" data-f="module">${content.modulesOf("essentials").map((x) => `<option value="${escapeHTML(x.id)}" ${f.module === x.id ? "selected" : ""}>${escapeHTML(x.title)}</option>`).join("")}</select></div>` + diffSel + typeSel;
      qs = orderForPractice(content.questions({ module: f.module, bank: "essentials", difficulty: f.difficulty || undefined }));
      heading = `SAT Strategy Essentials · ${m?.title || ""}`; sub = `${m?.domain || ""} · Supplementary practice · ${f.difficulty || "All levels"}`;
    } else if (f.src === "assessment") {
      const a = content.assessment(f.assessment);
      $("#pf", root).innerHTML = srcSel + `<div><label for="p-as">Mini-mock</label><select id="p-as" data-f="assessment">${content.assessments().map((x) => `<option value="${escapeHTML(x.id)}" ${f.assessment === x.id ? "selected" : ""}>${escapeHTML(x.title)}</option>`).join("")}</select></div>` + typeSel;
      qs = (a?.questionIds || []).map((id) => content.question(id)).filter(Boolean);
      heading = a?.title || ""; sub = `Unofficial practice simulation · ${a?.defaultMinutes || ""} minutes suggested · not an official examination`;
    } else {
      $("#pf", root).innerHTML = srcSel + `
      <div><label for="p-week">Week</label><select id="p-week" data-f="week">${content.curriculum().map((w) => `<option value="${w.week}" ${f.week === String(w.week) ? "selected" : ""} ${w.status === "ready" ? "" : "disabled"}>Week ${w.week}${w.status === "ready" ? "" : " — in development"}</option>`).join("")}</select></div>
      <div><label for="p-exam">Exam pathway</label><select id="p-exam" data-f="exam">${["SAT", "GAT"].map((e) => `<option ${f.exam === e ? "selected" : ""}>${e}</option>`).join("")}</select></div>
      <div><label for="p-bank">Question set</label><select id="p-bank" data-f="bank"><option value="independent" ${f.bank === "independent" ? "selected" : ""}>Independent practice</option><option value="guided" ${f.bank === "guided" ? "selected" : ""}>Guided practice</option></select></div>
      ${diffSel}
      <div><label for="p-n">Number of questions</label><select id="p-n" data-f="n">${["5", "10", "15", "20", "30"].map((n) => `<option ${f.n === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>` + typeSel;
      const all = orderForPractice(content.questions({ exam: f.exam, week: Number(f.week), bank: f.bank, difficulty: f.difficulty || undefined }));
      qs = all.slice(0, Number(f.n));
      const wk = content.week(f.week);
      heading = `Week ${f.week} · ${f.exam}`; sub = `${wk?.[f.exam.toLowerCase()]?.focus || ""} · ${f.bank === "guided" ? "Guided practice" : "Independent practice"} · ${f.difficulty || "All levels"}`;
    }
    if (!qs.length) { $("#sheet", root).innerHTML = emptyState({ iconName: "printer", title: "No questions for this selection", body: "Choose a different source, set or difficulty." }); return; }
    const titleType = f.type === "key" ? "Teacher Answer Key" : f.src === "assessment" ? "Student Test Booklet" : "Student Worksheet";
    const header = `<div class="ps-head"><div><div class="ps-meta">New Vision Schools · English Department · SAT &amp; GAT Learning Hub</div>
        <h1>${escapeHTML(heading)} — ${titleType}</h1>
        <div class="ps-meta">${escapeHTML(sub)} · ${qs.length} questions</div></div>
        <img src="assets/img/nvs-logo.jpg" alt="New Vision Schools logo"></div>`;
    let body = "";
    if (f.type === "worksheet") {
      body = `<div class="ps-fields"><span>Name:</span><span>Class:</span><span>Date:</span></div>
        <p class="ps-meta" style="margin:0 0 12px">Choose the best answer for each question and circle the letter. ${qs.some((q) => q.passageId) ? "Some passages are followed by several questions." : qs.some((q) => q.passage) ? "Each question is based on its own short text." : ""}</p>`;
      let lastPassage = null;
      qs.forEach((q, i) => {
        const p = passageFor(q);
        if (q.passageId && q.passageId !== lastPassage) {
          body += `<div class="ps-passage-block">${p.title ? `<strong style="font-family:var(--sans);font-size:9.5pt">${escapeHTML(p.title)}</strong>` : ""}${passageHTML(p.text)}</div>`;
          lastPassage = q.passageId;
        }
        body += `<div class="ps-q"><span class="ps-num">${i + 1}.</span>
          ${!q.passageId && p ? `<div class="ps-passage">${p.title ? `<em>${escapeHTML(p.title)}</em>` : ""}${passageHTML(p.text)}</div>` : ""}${notesHTML(q)}${tableHTML(q.table)}${chartHTML(q.chart)}
          ${promptHTML(q, { stemClass: "ps-stem" })}
          <ol>${q.choices.map((c) => `<li>${rich(c)}</li>`).join("")}</ol></div>`;
      });
    } else {
      body = `<table class="data-table ps-key"><thead><tr><th style="width:36px">#</th><th style="width:56px">Answer</th><th style="width:110px">Level</th>${f.src === "assessment" ? `<th style="width:150px">Skill</th>` : ""}<th>Explanation</th></tr></thead><tbody>
        ${qs.map((q, i) => `<tr><td>${i + 1}</td><td class="ans">${LETTERS[q.answer]}</td><td>${escapeHTML(q.difficulty)}</td>${f.src === "assessment" ? `<td>${escapeHTML(q.skill)}</td>` : ""}<td>${rich(q.explanation)}</td></tr>`).join("")}</tbody></table>
        <p class="ps-meta" style="margin-top:10px">Answer pattern check: ${["A", "B", "C", "D"].map((L, k) => `${L} × ${qs.filter((q) => q.answer === k).length}`).join(" · ")}</p>`;
    }
    $("#sheet", root).innerHTML = `<div class="print-sheet">${header}${body}<div class="ps-foot">Original practice material — New Vision Schools English Department. Not official College Board, Qiyas or ETEC material. Question IDs: ${qs.map((q) => escapeHTML(q.id)).join(", ")}</div></div>`;
  };
  root.addEventListener("change", (e) => { const k = e.target.dataset.f; if (k) { f[k] = e.target.value; if (k === "src") f.difficulty = ""; draw(); } });
  root.addEventListener("click", (e) => { if (e.target.closest('[data-act="print"]')) window.print(); });
  draw();
}
