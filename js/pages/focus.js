/**
 * Focused practice set: a dedicated practice screen for one context, opened from
 * Classroom Mode (a week's SAT or GAT path), an Academy week or skill, or a
 * SAT Strategy Essentials module. Filters are applied automatically; students never
 * re-select the week, exam or skill. Sessions reuse the shared Question Bank engine
 * (#/practice) and carry a return-to-context link. No question data is duplicated.
 *
 * Query: exam=SAT|GAT and one of week=N · skill=Name · module=id
 *        from=classroom|academy|essentials · slide=N (classroom return) · level=Foundation|Intermediate|Advanced|all (start at once)
 */
import { content, orderForPractice } from "../core/content.js";
import { store } from "../core/store.js";
import { setTitle, emptyState, pct, $ } from "../core/ui.js";
import { escapeHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";

const LEVELS = ["Foundation", "Intermediate", "Advanced"];
const LEVEL_HINT = {
  Foundation: "Build accuracy with the core strategy.",
  Intermediate: "Closer distractors and longer texts.",
  Advanced: "Exam-level challenge.",
};

/** Resolve the practice context from the query. Returns null if it is not valid. */
export function practiceContext(query) {
  const exam = String(query.exam || "").toUpperCase();
  const from = query.from || "";
  const qs = new URLSearchParams();
  for (const k of ["exam", "week", "skill", "module", "from", "slide"]) if (query[k]) qs.set(k, query[k]);
  const setHref = `#/practice-set?${qs.toString()}`;

  if (query.module) {
    const m = content.module(query.module);
    if (!m || m.type !== "essentials") return null;
    const list = content.questions({ module: m.id, bank: "essentials" });
    return {
      exam: "SAT", kind: "essentials", nav: "sat", list, setHref,
      eyebrow: "SAT Strategy Essentials", title: m.title, sub: `${m.domain} · ${m.skill}`,
      back: { href: `#/sat/module/${encodeURIComponent(m.id)}`, label: "Return to the module" },
      crumbs: [["SAT Academy", "#/sat"], [m.title, `#/sat/module/${encodeURIComponent(m.id)}`]],
      print: `#/print?module=${encodeURIComponent(m.id)}`,
      label: `SAT · Strategy Essentials: ${m.title}`,
    };
  }
  if (exam !== "SAT" && exam !== "GAT") return null;
  const ex = exam.toLowerCase();
  const academy = exam === "SAT" ? "SAT Academy" : "GAT Academy";

  if (query.week) {
    const week = Number(query.week);
    const w = content.week(week);
    if (!w || !content.weekIsReady(week)) return null;
    const f = w[ex] || {};
    const list = content.questions({ exam, week, bank: "independent" });
    const focus = f.focus || f.skill || "";
    if (from === "classroom") {
      const slide = Number(query.slide);
      return {
        exam, kind: "classroom", nav: "classroom", list, setHref,
        eyebrow: `Week ${week} · ${exam} Path`, title: `${focus}`, sub: `${f.domain || ""} · Independent practice for the Week ${week} lesson`,
        back: { href: `#/classroom/${week}${Number.isFinite(slide) && slide >= 0 ? `?slide=${slide}` : ""}`, label: "Return to the lesson" },
        crumbs: [["Classroom Mode", "#/classroom"], [`Week ${week} lesson`, `#/classroom/${week}${Number.isFinite(slide) && slide >= 0 ? `?slide=${slide}` : ""}`]],
        print: `#/print?exam=${exam}&week=${week}`,
        label: `Week ${week} · ${exam} Path · ${focus}`,
      };
    }
    return {
      exam, kind: "week", nav: ex, list, setHref,
      eyebrow: `${exam} · Week ${week}`, title: focus, sub: f.domain || "",
      back: { href: `#/${ex}/week/${week}`, label: "Return to the skill module" },
      crumbs: [[academy, `#/${ex}`], [`Week ${week}: ${focus}`, `#/${ex}/week/${week}`]],
      print: `#/print?exam=${exam}&week=${week}`,
      label: `${exam} · Week ${week} · ${focus}`,
    };
  }
  if (query.skill) {
    const skill = query.skill;
    const list = content.questions({ exam, skill, bank: "independent" }).filter((q) => q.week && content.weekIsReady(q.week));
    const weeks = [...new Set(list.map((q) => q.week))].sort((a, b) => a - b);
    const wk = content.weekForSkill(exam, skill);
    return {
      exam, kind: "skill", nav: ex, list, setHref,
      eyebrow: `${exam} · ${weeks.length > 1 ? `Weeks ${weeks.join(" and ")}` : weeks.length ? `Week ${weeks[0]}` : "Skill practice"}`, title: skill, sub: "All practice questions for this skill",
      back: wk && content.weekIsReady(wk) ? { href: `#/${ex}/week/${wk}`, label: "Return to the skill module" } : { href: `#/${ex}`, label: `Return to the ${academy}` },
      crumbs: [[academy, `#/${ex}`], [skill, wk && content.weekIsReady(wk) ? `#/${ex}/week/${wk}` : `#/${ex}`]],
      print: wk ? `#/print?exam=${exam}&week=${wk}` : "",
      label: `${exam} · ${skill}`,
    };
  }
  return null;
}

/** Save a practice session that remembers where it came from, then open it. */
export function startContextSession(ctx, level) {
  let list = level && level !== "all" ? ctx.list.filter((q) => q.difficulty === level) : ctx.list;
  list = orderForPractice(list);
  if (!list.length) return false;
  store.saveSession({
    id: Date.now().toString(36), createdAt: Date.now(),
    label: `${ctx.label}${level && level !== "all" ? ` · ${level}` : " · All levels"}`,
    ids: list.map((q) => q.id), index: 0, answers: {},
    ctx: { nav: ctx.nav, back: ctx.back, set: { href: ctx.setHref, label: "Choose another level" }, title: ctx.title, eyebrow: ctx.eyebrow },
  });
  location.hash = `#/practice?s=${Date.now().toString(36)}`;
  return true;
}

export function render(el, { query }) {
  const ctx = practiceContext(query);
  if (!ctx) {
    setTitle("Practice not found");
    el.innerHTML = `<div class="container page">${emptyState({ title: "This practice set is not available", body: "The week, skill or module could not be found, or its content is not published yet.", action: `<a class="btn btn-primary" href="#/">Return to the homepage</a>` })}</div>`;
    return;
  }
  if (query.level && startContextSession(ctx, query.level)) return;

  setTitle(`${ctx.title} · Practice`);
  const cls = ctx.exam === "SAT" ? "sat" : "gat";
  const session = store.getSession();
  const resumable = session && session.ctx?.set?.href === ctx.setHref && session.ids?.length && Object.keys(session.answers || {}).length < session.ids.length && !session.completed;

  const levelCard = (lv) => {
    const qs = ctx.list.filter((q) => q.difficulty === lv);
    const done = qs.filter((q) => store.qstate(q.id)).length;
    const right = qs.filter((q) => store.qstate(q.id)?.firstCorrect).length;
    return `<div class="level-card ${cls}">
      <div class="level-name">${lv}</div>
      <p class="small muted" style="margin:2px 0 10px">${LEVEL_HINT[lv]}</p>
      <div class="level-meta"><strong>${qs.length}</strong> question${qs.length === 1 ? "" : "s"} · ${done} attempted${done ? ` · ${pct(right, done)}% first-attempt accuracy` : ""}</div>
      <div class="progress" aria-hidden="true" style="margin:10px 0 14px"><span style="width:${qs.length ? (done / qs.length) * 100 : 0}%"></span></div>
      <button class="btn btn-${cls}" data-level="${lv}" ${qs.length ? "" : "disabled"}>${icon("play", "icon-sm")} Start ${lv}</button>
    </div>`;
  };

  el.innerHTML = `<div class="container page focus-page">
    <div class="focus-bar">
      <a class="btn btn-outline" href="${escapeHTML(ctx.back.href)}" data-back>${icon("arrowLeft", "icon-sm")} ${escapeHTML(ctx.back.label)}</a>
      <nav class="small muted" aria-label="Breadcrumb">${ctx.crumbs.map(([t, h]) => `<a href="${escapeHTML(h)}">${escapeHTML(t)}</a>`).join(" / ")} / Practice</nav>
    </div>
    <div class="page-head"><span class="eyebrow"><span class="badge ${cls}">${ctx.exam}</span> ${escapeHTML(ctx.eyebrow)}</span>
      <h1>${escapeHTML(ctx.title)}</h1>
      <p class="lead">${escapeHTML(ctx.sub)}${ctx.sub ? ". " : ""}Choose a level. After each answer you will see the correct choice, the explanation and why each distractor is wrong.</p></div>
    ${resumable ? `<div class="notice gold" style="margin-bottom:18px"><div class="row-between"><div><strong>Continue where you stopped?</strong><br><span class="small">${escapeHTML(session.label)} · ${Object.keys(session.answers).length} of ${session.ids.length} answered</span></div>
      <a class="btn btn-primary btn-sm" href="#/practice">Continue</a></div></div>` : ""}
    ${ctx.list.length ? `<div class="level-grid">${LEVELS.map(levelCard).join("")}</div>
      <div class="row" style="margin-top:18px">
        <button class="btn btn-outline" data-level="all">${icon("layers", "icon-sm")} Practice all ${ctx.list.length} (Foundation → Advanced)</button>
        ${ctx.print ? `<a class="btn btn-ghost" href="${escapeHTML(ctx.print)}">${icon("printer", "icon-sm")} Printable worksheet${ctx.kind === "classroom" ? " (no device)" : ""}</a>` : ""}
      </div>` : emptyState({ iconName: "layers", title: "No practice questions yet", body: "Practice for this selection has not been published." })}
  </div>`;

  const root = el.firstElementChild;
  const onClick = (e) => {
    const b = e.target.closest("[data-level]");
    if (b && root.contains(b)) startContextSession(ctx, b.dataset.level);
  };
  root.addEventListener("click", onClick);
}
