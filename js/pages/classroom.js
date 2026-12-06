import { content } from "../core/content.js";
import { setTitle, emptyState } from "../core/ui.js";
import { escapeHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { present, buildDeck, teacherPanelHTML } from "../engines/classroom.js";

export function render(el, { params, query }) {
  if (params.week) return query.presenter ? presenterView(el, Number(params.week)) : launch(el, Number(params.week), Number(query.slide) || 0);
  setTitle("Classroom Mode");
  const weeks = content.curriculum();
  el.innerHTML = `<div class="container page">
    <div class="page-head"><span class="eyebrow">${icon("presentation", "icon-sm")} Classroom Mode</span>
      <h1>Ready-to-teach weekly lessons</h1>
      <p class="lead">Each lesson runs full-screen on the smartboard through five stages, about 40–45 minutes in total. Students need no devices or logins. Answers stay hidden until you reveal them; stage timings and notes appear only in the Teacher Panel.</p></div>
    <div class="notice info" style="margin-bottom:22px"><strong>Tips for the smartboard:</strong> press <strong>F</strong> for full screen, use <strong>→ / ←</strong> or a presentation clicker to move between slides, and <strong>Space</strong> to reveal the next step. Press <strong>T</strong> for the Teacher Panel, or open it in a separate window on your laptop screen.</div>
    ${weeks.map((w) => {
      const lesson = content.lesson(w.week);
      const ready = w.status === "ready" && lesson;
      return `<div class="lesson-card ${ready ? "ready" : "dev"}">
        <div class="wk"><small>Week</small>${w.week}</div>
        <div><h2 class="h3" style="margin:0 0 4px">${escapeHTML(w.title)}</h2>
          <div class="row" style="gap:6px"><span class="badge sat">SAT · ${escapeHTML(w.sat.focus || w.sat.skill)}</span><span class="badge gat">GAT · ${escapeHTML(w.gat.focus || w.gat.skill)}</span>
          ${ready ? `<span class="badge ok">Ready to teach</span>` : `<span class="badge planned">Content in development</span>`}</div></div>
        <div class="row">${ready
          ? `<a class="btn btn-primary" href="#/classroom/${w.week}">${icon("play", "icon-sm")} Launch lesson</a><a class="btn btn-outline btn-sm" href="#/print?week=${w.week}">${icon("printer", "icon-sm")} Print</a>`
          : `<a class="btn btn-outline" href="#/classroom/${w.week}">View status</a>`}</div>
      </div>`;
    }).join("")}
  </div>`;
}

function launch(el, week, startAt = 0) {
  const w = content.week(week);
  const lesson = content.lesson(week);
  setTitle(`Week ${week} Lesson`);
  if (!w) { el.innerHTML = `<div class="container page">${emptyState({ title: "Week not found", body: "This week is not part of the current curriculum.", action: `<a class="btn btn-primary" href="#/classroom">Back to Classroom Mode</a>` })}</div>`; return; }
  if (!lesson || w.status !== "ready") {
    el.innerHTML = `<div class="container page">${emptyState({ iconName: "edit", title: `Week ${week}: content in development`,
      body: `The Week ${week} lesson (SAT: ${escapeHTML(w.sat.focus || w.sat.skill)} · GAT: ${escapeHTML(w.gat.focus || w.gat.skill)}) is scheduled for a later content batch. No lesson slides are shown until its questions and explanations have been written and verified.`,
      action: `<a class="btn btn-primary" href="#/classroom">Back to Classroom Mode</a>` })}</div>`;
    return;
  }
  el.innerHTML = `<div class="container page"><p class="muted">The Week ${week} lesson is open in Classroom Mode. <a href="#/classroom">Return to the lesson list</a>.</p></div>`;
  const cleanup = present(lesson, { startAt, onExit: () => { location.hash = "#/classroom"; } });
  return cleanup;
}

/** Separate teacher window that mirrors the projector via BroadcastChannel. */
function presenterView(el, week) {
  const lesson = content.lesson(week);
  setTitle(`Presenter · Week ${week}`);
  if (!lesson || !("BroadcastChannel" in window)) {
    el.innerHTML = `<div class="container page"><div class="notice warn">Presenter view is not available in this browser. Use the Teacher Panel inside the lesson instead.</div></div>`;
    return;
  }
  document.querySelector(".site-header")?.classList.add("no-print");
  const chan = new BroadcastChannel(`nvs-classroom-w${week}`);
  el.innerHTML = `<div class="container page" style="max-width:560px"><div class="card"><div id="pv">Waiting for the lesson window… Make sure the lesson is open in another tab or window.</div>
    <div class="row" style="margin-top:16px"><button class="btn btn-outline" data-c="prev">${icon("arrowLeft", "icon-sm")} Prev</button><button class="btn btn-gold" data-c="answer">Reveal</button><button class="btn btn-outline" data-c="stepNext">Next step</button><button class="btn btn-primary" data-c="next">Next ${icon("arrowRight", "icon-sm")}</button></div></div></div>`;
  const pv = el.querySelector("#pv");
  chan.onmessage = (m) => {
    const d = m.data;
    if (d?.type !== "state") return;
    const deck = buildDeck(lesson, new Set(d.selection));
    pv.innerHTML = teacherPanelHTML(lesson, deck, { i: d.i, reveal: d.reveal, step: d.step }, new Set(d.selection), { presenter: true });
    pv.querySelectorAll("input[data-guided]").forEach((x) => (x.disabled = true));
  };
  const onClick = (e) => {
    const c = e.target.closest("[data-c]")?.dataset.c;
    const g = e.target.closest("[data-goto]")?.dataset.goto;
    if (c) chan.postMessage({ type: "cmd", act: c });
    if (g != null) chan.postMessage({ type: "cmd", goto: Number(g) });
  };
  el.addEventListener("click", onClick);
  chan.postMessage({ type: "hello" });
  return () => { chan.close(); el.removeEventListener("click", onClick); };
}
