import { content } from "../core/content.js";
import { store } from "../core/store.js";
import { analytics } from "../services/analytics.js";
import { setTitle, emptyState, $$, pct } from "../core/ui.js";
import { escapeHTML, rich } from "../core/sanitize.js";
import { icon } from "../core/icons.js";

const INFO = {
  SAT: { cls: "sat", name: "SAT Academy", lead: "Reading and Writing preparation organized around the four official SAT domains. Each available skill includes instruction, written expert modeling and a 30-question practice bank at three difficulty levels.", icon: "book" },
  GAT: { cls: "gat", name: "GAT Academy", lead: "The verbal section of the English-language GAT, organized by the four official ETEC verbal domains — Verbal Analogies, Sentence Completion, Contextual Error and Reading Comprehension — with Odd One Out taught as an additional practice format. Questions follow GAT formats rather than repeating SAT items.", icon: "compass" },
};

export function render(el, { params, query }) {
  const exam = params.exam.toUpperCase();
  if (params.moduleId) return moduleView(el, exam, params.moduleId);
  if (params.week) return skillModule(el, exam, Number(params.week));
  const I = INFO[exam];
  setTitle(I.name);
  const tax = content.taxonomy()[exam];
  const view = query.view === "week" ? "week" : "domain";
  const weeks = content.curriculum();

  const skillRow = (domain, skill) => {
    const wk = content.weekForSkill(exam, skill);
    const ready = wk && content.weekIsReady(wk);
    // every independent question tagged with this skill, in any ready week (e.g. Week 4 analogies + Week 7 review)
    const all = content.questions({ exam, skill, bank: "independent" }).filter((q) => q.week && content.weekIsReady(q.week));
    const weeksOf = [...new Set(all.map((q) => q.week))].sort((a, b) => a - b);
    const attempted = all.filter((q) => store.qstate(q.id)).length;
    const modAny = content.moduleForSkill(exam, skill);
    const mod = !ready ? modAny : null;
    if (mod && mod.type === "essentials") return essentialsRow(mod);
    if (mod) return `<div class="skill-row available"><div><h3 class="h4">${escapeHTML(skill)}</h3><div class="skill-meta">Instruction module available · practice questions planned for Week ${mod.plannedWeek}</div></div>
      <div class="row"><span class="badge warn">Instruction ready</span><a class="btn btn-sm btn-outline" href="#/${exam.toLowerCase()}/module/${mod.id}">Open instruction ${icon("arrowRight", "icon-sm")}</a></div></div>`;
    if (ready && !all.length) return `<div class="skill-row available"><div><h3 class="h4">${escapeHTML(skill)}</h3><div class="skill-meta">Week ${wk} cumulative review · each question is recorded under its own domain and skill</div></div>
      <div class="row"><span class="badge ok">Available</span><a class="btn btn-sm btn-${I.cls}" href="#/${exam.toLowerCase()}/week/${wk}">Open Week ${wk} ${icon("arrowRight", "icon-sm")}</a></div></div>`;
    if (ready) return `<div class="skill-row available"><div><h3 class="h4">${escapeHTML(skill)}</h3><div class="skill-meta">${weeksOf.length > 1 ? `Weeks ${weeksOf.join(" and ")}` : `Week ${wk}`} · ${all.length} practice questions · ${attempted} attempted</div></div>
      <div class="row"><span class="badge ok">Available</span>${modAny ? `<a class="btn btn-sm btn-ghost" href="#/${exam.toLowerCase()}/module/${modAny.id}">Instruction module</a>` : ""}${weeksOf.length > 1 ? `<a class="btn btn-sm btn-outline" href="#/practice-set?exam=${exam}&skill=${encodeURIComponent(skill)}&from=academy">Practice all</a>` : ""}<a class="btn btn-sm btn-${I.cls}" href="#/${exam.toLowerCase()}/week/${wk}">Open skill ${icon("arrowRight", "icon-sm")}</a></div></div>`;
    return `<div class="skill-row planned"><div><h3 class="h4" style="color:var(--ink-3)">${escapeHTML(skill)}</h3><div class="skill-meta">${wk ? `Scheduled for Week ${wk} · content in development` : "Not covered in the seven-week program"}</div></div>
      <span class="badge planned">${wk ? `Week ${wk} — in development` : "Not in the 7-week program"}</span></div>`;
  };

  const ess = exam === "SAT" ? content.modulesOf("essentials").filter((m) => m.exam === "SAT") : [];
  const essSection = ess.length ? `<section class="domain-block essentials-block" id="strategy-essentials"><h2 class="h3">${icon("lightbulb", "icon-sm")} ${escapeHTML(ess[0].collection || "SAT Strategy Essentials")}</h2>
      <p class="small muted" style="margin:-4px 0 10px">${escapeHTML(ess[0].collectionSubtitle || "")} Self-paced supplementary modules, separate from the seven-week program: each has a strategy guide, two expert models and ten practice questions.</p>
      ${ess.map(essentialsRow).join("")}</section>` : "";
  el.innerHTML = `<div class="container page">
    <div class="page-head"><span class="eyebrow">${icon(I.icon, "icon-sm")} ${exam}</span><h1>${I.name}</h1><p class="lead">${I.lead}</p></div>
    <div class="tabs" role="tablist" aria-label="View by">
      <a role="tab" href="#/${exam.toLowerCase()}" aria-selected="${view === "domain"}">By domain &amp; skill</a>
      <a role="tab" href="#/${exam.toLowerCase()}?view=week" aria-selected="${view === "week"}">By instructional week</a>
    </div>
    ${view === "domain"
      ? tax.domains.map((d) => `<section class="domain-block"><h2 class="h3"><span class="badge ${I.cls}">${escapeHTML(d.name)}</span>
          ${exam === "GAT" ? (d.official ? `<span class="badge gold domain-badge">Official ETEC verbal domain · ${d.weight}% of the full GAT</span>` : `<span class="badge planned domain-badge">Practice format · not separately weighted by ETEC</span>`) : ""}</h2>
          ${d.note ? `<p class="small muted" style="margin:-4px 0 10px">${escapeHTML(d.note)}</p>` : ""}${d.skills.map((s) => skillRow(d.name, s)).join("")}</section>`).join("")
      : weeks.map((w) => {
          const f = w[exam.toLowerCase()];
          const ready = w.status === "ready" && content.lesson(w.week);
          return `<div class="skill-row ${ready ? "available" : "planned"}"><div><h3 class="h4">Week ${w.week}: ${escapeHTML(f.focus || f.skill)}</h3><div class="skill-meta">${escapeHTML(f.domain)}</div></div>
            ${ready ? `<a class="btn btn-sm btn-${I.cls}" href="#/${exam.toLowerCase()}/week/${w.week}">Open week ${icon("arrowRight", "icon-sm")}</a>` : `<span class="badge planned">Content in development</span>`}</div>`;
        }).join("")}
    ${essSection}
    <p class="disclaimer">${exam === "GAT" ? `Domain names and weightings follow the ${escapeHTML(tax.source || "official ETEC guide")} Weightings are percentages of the full GAT; the four verbal domains total ${tax.verbalWeightTotal || 55}%. The quantitative section is outside the scope of this English Department platform. This is an independent resource, not endorsed by ETEC. ` : ""}Skills marked “in development” or “planned” contain no practice content yet; they will open automatically when their content batch is published.</p>
  </div>`;
}

/** Progress row for one SAT Strategy Essentials module (counts Essentials practice only). */
function essentialsRow(m) {
  const qs = content.questions({ module: m.id, bank: "essentials" });
  const done = qs.filter((q) => store.qstate(q.id)).length;
  const right = qs.filter((q) => store.qstate(q.id)?.firstCorrect).length;
  return `<div class="skill-row available"><div><h3 class="h4">${escapeHTML(m.skill)}</h3><div class="skill-meta">SAT Strategy Essentials · ${escapeHTML(m.domain)} · ${qs.length} practice questions · ${done} attempted${done ? ` · ${pct(right, done)}% first-attempt accuracy` : ""}</div></div>
    <div class="row"><span class="badge gold">Strategy Essentials</span><a class="btn btn-sm btn-sat" href="#/sat/module/${escapeHTML(m.id)}">Open module ${icon("arrowRight", "icon-sm")}</a></div></div>`;
}

function skillModule(el, exam, week) {
  const I = INFO[exam];
  const w = content.week(week);
  const lesson = content.lesson(week);
  const ex = exam.toLowerCase();
  if (!w || !lesson || w.status !== "ready") {
    setTitle(`${exam} Week ${week}`);
    el.innerHTML = `<div class="container page">${emptyState({ iconName: "edit", title: `${exam} Week ${week} is in development`, body: w ? `${escapeHTML(w[ex].focus || w[ex].skill)} will be available once its content batch has been written and verified.` : "This week is not part of the curriculum.", action: `<a class="btn btn-primary" href="#/${ex}">Back to ${I.name}</a>` })}</div>`;
    return;
  }
  const d = lesson.instruction[ex];
  setTitle(`${d.title} · ${exam}`);
  store.markModuleOpened(`${exam}-${week}`);
  analytics.moduleView(exam, week, w[ex].skill);
  const bank = content.questions({ exam, week, bank: "independent" });
  const byDiff = ["Foundation", "Intermediate", "Advanced"].map((df) => {
    const list = bank.filter((q) => q.difficulty === df);
    const done = list.filter((q) => store.qstate(q.id)).length;
    const right = list.filter((q) => store.qstate(q.id)?.firstCorrect).length;
    return { df, n: list.length, done, acc: pct(right, done) };
  });
  const modeled = (lesson.modeled?.[ex] || []).map((id) => content.question(id)).filter(Boolean);

  el.innerHTML = `<div class="container page">
    <p class="small"><a href="#/${ex}">${I.name}</a> / Week ${week}</p>
    <div class="page-head"><span class="eyebrow"><span class="badge ${I.cls}">${exam}</span> Week ${week} · ${escapeHTML(w[ex].domain)}</span>
      <h1>${escapeHTML(d.title)}</h1><p class="lead">${rich(d.summary)}</p></div>
    <div class="grid" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:22px" data-two>
      <div class="stack">
        <div class="card instruction"><h2 class="h3">How these questions are asked</h2><ul>${d.stems.map((s) => `<li>${rich(s)}</li>`).join("")}</ul>
          <h3 class="h4">Common traps</h3><ul>${d.traps.map((t) => `<li><strong>${escapeHTML(t.name)}:</strong> ${rich(t.desc)}</li>`).join("")}</ul></div>
        <div class="strategy-box"><h3 class="h4">Examination strategy</h3><ol>${d.strategy.map((s) => `<li><strong>${escapeHTML(s.step)}.</strong> ${rich(s.detail)}</li>`).join("")}</ol></div>
        <div class="card"><h2 class="h3">Expert modeling</h2><p class="muted small">Watch the strategy in action, one step at a time.</p>
          ${modeled.map((q, i) => `<a class="skill-row available" style="text-decoration:none;color:inherit" href="#/modeling/${q.id}"><div><h3 class="h4">Modeled question ${i + 1}</h3><div class="skill-meta">${escapeHTML(q.stem.slice(0, 90))}${q.stem.length > 90 ? "…" : ""}</div></div>${icon("arrowRight", "icon-sm")}</a>`).join("")}</div>
      </div>
      <div class="stack">
        <div class="card ${I.cls}"><h2 class="h3">Practice bank</h2><p class="muted small">${bank.length} questions. Choose any level — you can switch at any time.</p>
          ${byDiff.map((b) => `<div class="skill-row" style="margin-bottom:8px"><div><h3 class="h4">${b.df}</h3><div class="skill-meta">${b.done}/${b.n} attempted${b.done ? ` · ${b.acc}% first-attempt accuracy` : ""}</div></div>
            <a class="btn btn-sm btn-${I.cls}" href="#/practice-set?exam=${exam}&week=${week}&from=academy&level=${b.df}" ${b.n ? "" : 'aria-disabled="true"'}>Practice</a></div>`).join("")}
          <a class="btn btn-outline" style="width:100%;margin-top:6px" href="#/practice-set?exam=${exam}&week=${week}&from=academy&level=all">Practice all ${bank.length}</a></div>
        <div class="card"><h2 class="h3">For teachers</h2>
          <div class="stack"><a class="btn btn-primary" style="width:100%" href="#/classroom/${week}">${icon("presentation", "icon-sm")} Launch Week ${week} lesson</a>
          <a class="btn btn-outline" style="width:100%" href="#/print?week=${week}&exam=${exam}">${icon("printer", "icon-sm")} Printable worksheet</a></div></div>
      </div>
    </div></div>`;
  const two = el.querySelector("[data-two]");
  const mq = window.matchMedia("(max-width: 900px)");
  const fit = () => { two.style.gridTemplateColumns = mq.matches ? "minmax(0,1fr)" : "minmax(0,1.4fr) minmax(0,1fr)"; };
  fit(); mq.addEventListener("change", fit);
  return () => mq.removeEventListener("change", fit);
}

function moduleView(el, exam, id) {
  const I = INFO[exam];
  const m = content.module(id);
  if (!m || m.exam !== exam) { setTitle("Module not found"); el.innerHTML = `<div class="container page">${emptyState({ title: "Instruction module not found", action: `<a class="btn btn-primary" href="#/${exam.toLowerCase()}">Back to ${I.name}</a>` })}</div>`; return; }
  if (m.type === "essentials") return essentialsView(el, m);
  setTitle(`${m.title} · ${exam}`);
  const ex = m.workedExample;
  el.innerHTML = `<div class="container page">
    <p class="small"><a href="#/${exam.toLowerCase()}">${I.name}</a> / ${escapeHTML(m.title)}</p>
    <div class="page-head"><span class="eyebrow"><span class="badge ${I.cls}">${exam}</span> ${escapeHTML(m.domain)} · Planned for Week ${m.plannedWeek}</span>
      <h1>${escapeHTML(m.title)}</h1><p class="lead">${rich(m.summary)}</p></div>
    <div class="notice gold" style="margin-bottom:18px"><strong>Status:</strong> ${escapeHTML(m.officialStatus)} ${escapeHTML(m.practiceStatus)}</div>
    <div class="grid grid-2">
      <div class="stack">
        <div class="card instruction"><h2 class="h3">Question format</h2><p>${rich(m.format)}</p><h3 class="h4">How it is asked</h3><ul>${m.stems.map((x) => `<li>${rich(x)}</li>`).join("")}</ul></div>
        <div class="strategy-box"><h2 class="h4">Strategy</h2><ol>${m.strategy.map((x) => `<li><strong>${escapeHTML(x.step)}.</strong> ${rich(x.detail)}</li>`).join("")}</ol></div>
      </div>
      <div class="stack">
        <div class="card instruction"><h2 class="h3">Common relationship types</h2><ul>${m.relationshipTypes.map((x) => `<li><strong>${escapeHTML(x.name)}:</strong> ${rich(x.desc)}</li>`).join("")}</ul>
          <h3 class="h4">Traps</h3><ul>${m.traps.map((x) => `<li><strong>${escapeHTML(x.name)}:</strong> ${rich(x.desc)}</li>`).join("")}</ul></div>
        ${ex ? `<div class="card gat"><h2 class="h3">Worked example</h2><p class="tiny muted">${escapeHTML(ex.note)}</p><p class="q-stem">${rich(ex.stem)}</p>
          <ol type="A" class="small" style="font-weight:600">${ex.choices.map((c, i) => `<li${i === ex.answer ? ' style="color:var(--ok)"' : ""}>${escapeHTML(c)}${i === ex.answer ? " ✓" : ""}</li>`).join("")}</ol>
          <ol class="small">${ex.reasoning.map((r) => `<li>${rich(r)}</li>`).join("")}</ol></div>` : ""}
      </div>
    </div></div>`;
}

/* SAT Strategy Essentials module: guide, two expert models, ten practice questions, recap and traps. */
function essentialsView(el, m) {
  setTitle(`${m.title} · SAT Strategy Essentials`);
  store.markModuleOpened(`ESS-${m.id}`);
  analytics.moduleView("SAT", null, m.skill, m.id);
  const models = (m.modeled || []).map((id) => content.question(id)).filter(Boolean);
  const practice = content.questions({ module: m.id, bank: "essentials" });
  const byDiff = ["Foundation", "Intermediate", "Advanced"].map((df) => {
    const list = practice.filter((q) => q.difficulty === df);
    const done = list.filter((q) => store.qstate(q.id)).length, right = list.filter((q) => store.qstate(q.id)?.firstCorrect).length;
    return { df, n: list.length, done, acc: pct(right, done) };
  });
  const others = content.modulesOf("essentials").filter((x) => x.id !== m.id);
  el.innerHTML = `<div class="container page">
    <p class="small"><a href="#/sat">SAT Academy</a> / <a href="#/sat">${escapeHTML(m.collection || "SAT Strategy Essentials")}</a> / ${escapeHTML(m.title)}</p>
    <div class="page-head"><span class="eyebrow"><span class="badge sat">SAT</span> <span class="badge gold">Strategy Essentials</span> ${escapeHTML(m.domain)}</span>
      <h1>${escapeHTML(m.title)}</h1><p class="lead">${rich(m.summary)}</p></div>
    <div class="notice info" style="margin-bottom:18px">${escapeHTML(m.selfPaced || "Self-paced supplementary module.")}</div>
    <div class="grid" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:22px" data-two>
      <div class="stack">
        <div class="card instruction"><h2 class="h3">How these questions are asked</h2><ul>${(m.stems || []).map((s) => `<li>${rich(s)}</li>`).join("")}</ul>
          ${m.relationships?.length ? `<h3 class="h4">Relationship types to recognize</h3><p class="small">${m.relationships.map(escapeHTML).join(" · ")}</p>` : ""}</div>
        <div class="strategy-box"><h2 class="h4">Strategy guide</h2><ol>${(m.strategy || []).map((s) => `<li><strong>${escapeHTML(s.step)}.</strong> ${rich(s.detail)}</li>`).join("")}</ol></div>
        <div class="card"><h2 class="h3">Expert modeling</h2><p class="muted small">Two interactive worked examples: reveal the expert's reasoning one step at a time.</p>
          ${models.map((q, i) => `<a class="skill-row available" style="text-decoration:none;color:inherit" href="#/modeling/${escapeHTML(q.id)}"><div><h3 class="h4">Expert model ${i + 1}</h3><div class="skill-meta">${escapeHTML(q.stem.slice(0, 90))}${q.stem.length > 90 ? "…" : ""}</div></div>${icon("arrowRight", "icon-sm")}</a>`).join("")}</div>
        <div class="card instruction"><h2 class="h3">Common traps</h2><ul>${(m.traps || []).map((t) => `<li><strong>${escapeHTML(t.name)}:</strong> ${rich(t.desc)}</li>`).join("")}</ul></div>
      </div>
      <div class="stack">
        <div class="card sat"><h2 class="h3">Practice</h2><p class="muted small">${practice.length} questions: Foundation, Intermediate and Advanced. Feedback after every answer.</p>
          ${byDiff.map((b) => `<div class="skill-row" style="margin-bottom:8px"><div><h3 class="h4">${b.df}</h3><div class="skill-meta">${b.done}/${b.n} attempted${b.done ? ` · ${b.acc}% first-attempt accuracy` : ""}</div></div>
            <a class="btn btn-sm btn-sat" href="#/practice-set?module=${encodeURIComponent(m.id)}&from=essentials&level=${b.df}">Practice</a></div>`).join("")}
          <a class="btn btn-outline" style="width:100%;margin-top:6px" href="#/practice-set?module=${encodeURIComponent(m.id)}&from=essentials&level=all">Practice all ${practice.length}</a></div>
        <div class="card"><h2 class="h3">Recap</h2><ul>${(m.recap || []).map((r) => `<li>${rich(r)}</li>`).join("")}</ul></div>
        <div class="card"><h2 class="h3">Printables</h2><a class="btn btn-outline" style="width:100%" href="#/print?module=${escapeHTML(m.id)}">${icon("printer", "icon-sm")} Printable module worksheet</a></div>
        ${others.length ? `<div class="card"><h2 class="h3">Other Strategy Essentials</h2>${others.map((o) => `<a class="skill-row available" style="text-decoration:none;color:inherit;margin-bottom:6px" href="#/sat/module/${escapeHTML(o.id)}"><div><h3 class="h4">${escapeHTML(o.title)}</h3><div class="skill-meta">${escapeHTML(o.domain)}</div></div>${icon("arrowRight", "icon-sm")}</a>`).join("")}</div>` : ""}
      </div>
    </div></div>`;
  const two = el.querySelector("[data-two]");
  const mq = window.matchMedia("(max-width: 900px)");
  const fit = () => { two.style.gridTemplateColumns = mq.matches ? "minmax(0,1fr)" : "minmax(0,1.4fr) minmax(0,1fr)"; };
  fit(); mq.addEventListener("change", fit);
  return () => mq.removeEventListener("change", fit);
}
