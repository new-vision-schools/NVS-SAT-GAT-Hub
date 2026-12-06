/**
 * Classroom presentation engine.
 * Builds a five-stage slide deck from a lesson record and presents it full-screen.
 * Student-facing slides never show timings or answers until the teacher reveals them.
 * Teacher-only material lives in the Teacher Panel or a separate presenter window.
 */
import { content } from "../core/content.js";
import { escapeHTML, rich, passageHTML } from "../core/sanitize.js";
import { LETTERS, $, $$ } from "../core/ui.js";
import { icon } from "../core/icons.js";
import { passageFor, stimulusInner, hasStimulus, promptHTML } from "./question-render.js";
import { analytics } from "../services/analytics.js";

const STAGES = ["Diagnostic", "Modeling", "Guided", "Independent", "Review"];

export function buildDeck(lesson, guidedSelection) {
  const W = lesson.week;
  const s = [];
  const q = (id) => content.question(id);
  s.push({ stage: 0, type: "title" });
  if (q(lesson.diagnostic?.sat)) s.push({ stage: 0, type: "question", role: "Diagnostic Challenge", qid: lesson.diagnostic.sat });
  if (q(lesson.diagnostic?.gat)) s.push({ stage: 0, type: "question", role: "Diagnostic Challenge", qid: lesson.diagnostic.gat });
  s.push({ stage: 0, type: "objectives" });
  s.push({ stage: 1, type: "instruction", exam: "SAT" });
  (lesson.modeled?.sat || []).filter(q).forEach((id) => s.push({ stage: 1, type: "modeled", qid: id }));
  s.push({ stage: 1, type: "instruction", exam: "GAT" });
  (lesson.modeled?.gat || []).filter(q).forEach((id) => s.push({ stage: 1, type: "modeled", qid: id }));
  s.push({ stage: 2, type: "section", title: "Guided Practice", body: "Work with a partner. Find the evidence before you choose an answer." });
  const allGuided = [...(lesson.guided?.sat || []), ...(lesson.guided?.gat || [])];
  allGuided.filter((id) => guidedSelection.has(id) && q(id)).forEach((id) => s.push({ stage: 2, type: "question", role: "Guided Practice", qid: id }));
  s.push({ stage: 3, type: "path" });
  s.push({ stage: 4, type: "recap" });
  s.push({ stage: 4, type: "misconceptions" });
  if (q(lesson.review?.exit?.sat)) s.push({ stage: 4, type: "question", role: "Exit Challenge", qid: lesson.review.exit.sat });
  if (q(lesson.review?.exit?.gat)) s.push({ stage: 4, type: "question", role: "Exit Challenge", qid: lesson.review.exit.gat });
  s.push({ stage: 4, type: "closing" });
  return s.map((x, i) => ({ ...x, i, week: W }));
}

function tag(exam) { return `<span class="s-tag ${exam === "SAT" ? "sat" : "gat"}">${exam}</span>`; }

function questionSlide(q, { role, reveal = 0, step = -1, sel = null }) {
  // reveal: 0 hidden · 1 evidence · 2 answer · 3 explanation   (diagnostic / guided / exit)
  // step:  -1 question only … steps.length-1  (modeled)
  const p = passageFor(q);
  const isModel = Array.isArray(q.steps) && role === "Expert Modeling";
  let phrases = [], elim = [], hiChoices = [], hiCats = [];
  if (isModel) {
    for (let k = 0; k <= step; k++) {
      const st = q.steps[k];
      phrases = st.highlight?.length ? st.highlight : phrases;
      if (st.chartHighlight) hiCats = st.chartHighlight;
      elim = [...new Set([...elim, ...(st.eliminate || [])])];
      if (st.highlightChoices) hiChoices = st.highlightChoices;
    }
  } else if (reveal >= 1) { phrases = q.evidence || []; hiCats = q.chartHighlight || []; }
  const showAnswer = reveal >= 2;
  const stim = hasStimulus(q) ? `<div class="s-passage ${q.chart ? "has-chart" : ""} ${q.notes ? "has-notes" : ""}" role="region" tabindex="0" aria-label="Passage">${stimulusInner(q, { highlights: phrases, chartHighlight: hiCats, large: true })}</div>` : "";
  // Choices are real buttons: mouse, touch, smartboard pen, Tab + Enter/Space, or the A–D keys.
  // A selection is a class prediction only: it is never scored or recorded.
  const choices = q.choices.map((c, i) => {
    const cls = ["s-choice"];
    const picked = sel === i;
    if (showAnswer && i === q.answer) cls.push("correct");
    else if (showAnswer && picked) cls.push("wrong");
    else if (showAnswer) cls.push("dim");
    if (elim.includes(i)) cls.push("eliminated", "dim");
    if (hiChoices.includes(i) && !showAnswer) cls.push("highlighted");
    if (picked) cls.push("selected");
    const chip = picked ? `<span class="s-sel-chip">${showAnswer ? (i === q.answer ? "Class choice ✓" : "Class choice ✗") : "Selected"}</span>` : (showAnswer && i === q.answer ? `<span class="s-sel-chip ok">Correct</span>` : "");
    return `<li class="${cls.join(" ")}"><button type="button" class="s-pick" data-pick="${i}" aria-pressed="${picked}" ${showAnswer ? 'aria-disabled="true"' : ""} aria-label="Choice ${LETTERS[i]}${picked ? ", selected" : ""}${showAnswer && i === q.answer ? ", correct answer" : ""}"><span class="letter">${LETTERS[i]}</span><span class="ctext">${rich(c)}</span>${chip}</button></li>`;
  }).join("");

  let below = "", stepBox = "";
  if (isModel && step >= 0) {
    const st = q.steps[step];
    stepBox = `<div class="s-step"><b>Step ${step + 1} of ${q.steps.length}</b>${escapeHTML(st.title)} — ${rich(st.text)}</div>`;
  }
  if (showAnswer) {
    const verdict = sel == null ? "" : sel === q.answer ? ` <span class="s-verdict ok">— the class chose ${LETTERS[sel]}: correct</span>` : ` <span class="s-verdict bad">— the class chose ${LETTERS[sel]}</span>`;
    below += `<div class="s-reveal"><h3>Correct answer: ${LETTERS[q.answer]}${verdict}</h3><p style="margin:0">${rich(q.explanation)}</p>
      ${reveal >= 3 ? `<h4 class="s-dist-h">Why the other choices are wrong</h4><ul>${LETTERS.slice(0, 4).map((L, i) => i !== q.answer && q.distractors?.[L] ? `<li><strong>${L}:</strong> ${rich(q.distractors[L])}</li>` : "").join("")}</ul>${q.strategy ? `<p style="margin:.4em 0 0"><strong>Strategy:</strong> ${rich(q.strategy)}</p>` : ""}` : ""}</div>`;
  }
  return `<div class="slide">
    <div class="s-eyebrow">${tag(q.exam)} ${escapeHTML(role)} · ${escapeHTML(q.skill)}</div>
    <div class="s-q ${stim ? "" : "no-passage"}">
      ${stim}
      <div class="s-panel" tabindex="0" role="group" aria-label="Question">${promptHTML(q, { stemClass: "s-stem" })}${stepBox}<ol class="s-choices fmt-${q.format || "standard"}">${choices}</ol>${below}</div>
    </div></div>`;
}

export function renderSlide(slide, lesson, state) {
  const wk = content.week(lesson.week) || {};
  switch (slide.type) {
    case "title":
      return `<div class="slide s-title"><span class="s-week">WEEK ${lesson.week}</span><h1>${escapeHTML(lesson.title)}</h1>
        <p class="muted">New Vision Schools · SAT &amp; GAT Learning Hub</p>
        <div class="s-pair"><div class="s-pill sat"><div class="lbl">SAT focus</div><div class="val">${escapeHTML(wk.sat?.focus || lesson.sat.skill)}</div></div>
        <div class="s-pill gat"><div class="lbl">GAT focus</div><div class="val">${escapeHTML(wk.gat?.focus || lesson.gat.skill)}</div></div></div></div>`;
    case "objectives":
      return `<div class="slide s-objectives"><div class="s-eyebrow">Learning Objectives</div><h2>By the end of this lesson, I can…</h2>
        <ol>${lesson.objectives.map((o) => `<li>${rich(o)}</li>`).join("")}</ol></div>`;
    case "instruction": {
      const d = lesson.instruction[slide.exam.toLowerCase()];
      return `<div class="slide"><div class="s-eyebrow">${tag(slide.exam)} Skill Instruction</div><h2>${escapeHTML(d.title)}</h2>
        <p>${rich(d.summary)}</p>
        <div class="s-columns">
          <div class="s-box navy"><h3>Strategy</h3><ol>${d.strategy.map((x) => `<li><strong>${escapeHTML(x.step)}.</strong> ${rich(x.detail)}</li>`).join("")}</ol></div>
          <div class="s-box"><h3>Watch for these traps</h3><ul>${d.traps.map((t) => `<li><strong>${escapeHTML(t.name)}:</strong> ${rich(t.desc)}</li>`).join("")}</ul></div>
        </div></div>`;
    }
    case "modeled":
      return questionSlide(content.question(slide.qid), { role: "Expert Modeling", reveal: state.reveal, step: state.step, sel: state.sel });
    case "question":
      return questionSlide(content.question(slide.qid), { role: slide.role, reveal: state.reveal, sel: state.sel });
    case "section":
      return `<div class="slide s-title"><span class="s-week">STAGE ${slide.stage + 1}</span><h1>${escapeHTML(slide.title)}</h1><p class="muted">${escapeHTML(slide.body)}</p></div>`;
    case "path": {
      // Each path opens the week's own independent practice (no re-selection); "Return to the lesson" comes back to this slide.
      const pathHref = (exam) => `#/practice-set?exam=${exam}&week=${lesson.week}&from=classroom&slide=${slide.i}`;
      const academy = (exam) => `${exam} Academy → Week ${lesson.week} → Practice`;
      return `<div class="slide"><div class="s-eyebrow">Independent Practice</div><h1 style="text-align:center">CHOOSE YOUR PATH</h1>
        <div class="s-path">
          <div class="path-card sat"><h2>SAT Path</h2><p>${escapeHTML(wk.sat?.focus || lesson.sat.skill)} · 30 questions · Foundation, Intermediate, Advanced</p>
            <div class="path-actions"><a href="${pathHref("SAT")}" data-path="SAT">Open SAT practice</a><a href="#/print?exam=SAT&week=${lesson.week}" target="_blank" rel="noopener">Print worksheet</a></div></div>
          <div class="path-card gat"><h2>GAT Path</h2><p>${escapeHTML(wk.gat?.focus || lesson.gat.skill)} · 30 questions · Foundation, Intermediate, Advanced</p>
            <div class="path-actions"><a href="${pathHref("GAT")}" data-path="GAT">Open GAT practice</a><a href="#/print?exam=GAT&week=${lesson.week}" target="_blank" rel="noopener">Print worksheet</a></div></div>
        </div>
        <p class="s-path-steps">On your device: open the Learning Hub → <code>${academy("SAT")}</code> or <code>${academy("GAT")}</code>. Choose any level. Complete what you can now and continue at home — your progress is saved on your browser.<br><strong>No device?</strong> Work on the printed worksheet for your path; your teacher has the answer key.</p></div>`;
    }
    case "recap":
      return `<div class="slide"><div class="s-eyebrow">Performance Review</div><h2>Key strategy recap</h2>
        <div class="s-objectives"><ol>${lesson.review.recap.map((r) => `<li>${rich(r)}</li>`).join("")}</ol></div></div>`;
    case "misconceptions": {
      const shown = state.reveal;
      return `<div class="slide"><div class="s-eyebrow">Performance Review</div><h2>Common misconceptions</h2>
        <div class="s-columns">${lesson.review.misconceptions.map((m, i) => `<div class="s-box"><p style="margin:0 0 .3em"><strong>Myth:</strong> ${rich(m.myth)}</p>
          ${shown > i ? `<p style="margin:0;color:var(--ok)"><strong>Reality:</strong> ${rich(m.fix)}</p>` : `<p class="muted" style="margin:0;font-size:.8em">Reality hidden — press Reveal</p>`}</div>`).join("")}</div></div>`;
    }
    case "closing":
      return `<div class="slide s-title"><span class="s-week">KEEP PRACTICING</span><h1>Continue independently</h1>
        <p>Finish your 30-question Week ${lesson.week} bank, retry your mistakes in the Error Notebook, and check My Performance to choose your next level.</p>
        <p class="muted">Question Bank · Error Notebook · My Performance</p></div>`;
    default: return `<div class="slide"></div>`;
  }
}

/** Number of progressive reveal levels a slide supports. */
export function revealMax(slide, lesson) {
  if (slide.type === "question") return 3;
  if (slide.type === "modeled") return 3;
  if (slide.type === "misconceptions") return lesson.review.misconceptions.length;
  return 0;
}

/* ------------------------------------------------------------------ */
/* Presenter                                                           */
/* ------------------------------------------------------------------ */
export function present(lesson, { onExit, startAt = 0 }) {
  analytics.suspend();
  const selKey = `nvs-hub-guided-sel-w${lesson.week}`;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(selKey) || "null"); } catch {}
  const selection = new Set(saved || lesson.guided?.defaultSelection || [...(lesson.guided?.sat || []).slice(0, 2), ...(lesson.guided?.gat || []).slice(0, 2)]);
  let deck = buildDeck(lesson, selection);
  const st = { i: Math.max(0, Math.min(deck.length - 1, Number(startAt) || 0)), reveal: 0, step: -1, sel: null, teacher: false };
  const chan = "BroadcastChannel" in window ? new BroadcastChannel(`nvs-classroom-w${lesson.week}`) : null;

  const root = document.createElement("div");
  root.className = "cr-root";
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", `Classroom Mode — Week ${lesson.week}`);
  root.innerHTML = `
    <div class="cr-top">
      <div class="cr-brand"><img src="assets/img/nvs-logo.jpg" alt=""><span title="Week ${lesson.week} · ${escapeHTML(lesson.title)}">Week ${lesson.week} · ${escapeHTML(lesson.title)}</span></div>
      <nav class="cr-stage-nav" aria-label="Lesson stages">${STAGES.map((n, k) => `<button type="button" data-stage="${k}">${k + 1}. ${n}</button>`).join("")}</nav>
      <div class="cr-tools">
        <button type="button" data-act="teacher" aria-pressed="false" title="Teacher panel (T)">${icon("teacher", "icon-sm")}<span class="lbl">Teacher</span></button>
        <button type="button" data-act="fs" title="Full screen (F)">${icon("maximize", "icon-sm")}<span class="lbl">Full screen</span></button>
        <button type="button" data-act="exit" title="Exit lesson (Esc)">${icon("x", "icon-sm")}<span class="lbl">Exit</span></button>
      </div>
    </div>
    <div class="cr-viewport" aria-live="polite"></div>
    <div class="cr-bottom">
      <button class="cr-btn secondary" type="button" data-act="prev" aria-label="Previous slide">${icon("arrowLeft", "icon-sm")} Previous</button>
      <div class="cr-progress" aria-hidden="true"><span></span></div>
      <span class="cr-count" aria-live="polite"></span>
      <div class="cr-reveal-btns"></div>
      <button class="cr-btn" type="button" data-act="next" aria-label="Next slide">Next ${icon("arrowRight", "icon-sm")}</button>
    </div>`;
  document.body.appendChild(root);
  document.body.style.overflow = "hidden";
  const vp = $(".cr-viewport", root);

  const slide = () => deck[st.i];
  const q = () => (slide().qid ? content.question(slide().qid) : null);

  function revealButtons() {
    const s = slide();
    if (s.type === "modeled") {
      const n = q().steps?.length || 0;
      return `<button class="cr-btn secondary" data-act="stepPrev" ${st.step < 0 ? "disabled" : ""}>Previous step</button>
        <button class="cr-btn gold" data-act="stepNext" ${st.step >= n - 1 ? "disabled" : ""}>${st.step < 0 ? "Start walkthrough" : "Next step"}</button>
        <button class="cr-btn secondary" data-act="answer" ${st.reveal >= 3 ? "disabled" : ""}>${st.reveal >= 2 ? "Show explanation" : "Reveal answer"}</button>
        <button class="cr-btn secondary" data-act="reset" ${st.sel == null && st.reveal === 0 ? "disabled" : ""} title="Reset selection (Backspace)">Reset</button>
        <button class="cr-btn secondary" data-act="restart" title="Restart walkthrough" aria-label="Restart walkthrough">${icon("refresh", "icon-sm")}</button>`;
    }
    if (s.type === "question") {
      return `<button class="cr-btn secondary" data-act="evidence" ${st.reveal >= 1 ? "disabled" : ""}>Show evidence</button>
        <button class="cr-btn gold" data-act="answer" ${st.reveal >= 2 ? "disabled" : ""}>Reveal answer</button>
        <button class="cr-btn secondary" data-act="explain" ${st.reveal >= 3 ? "disabled" : ""}>Show explanation</button>
        <button class="cr-btn secondary" data-act="reset" ${st.sel == null && st.reveal === 0 ? "disabled" : ""} title="Reset selection (Backspace)">Reset selection</button>
        <button class="cr-btn secondary" data-act="hide" ${st.reveal === 0 ? "disabled" : ""} title="Hide the answer again (H)">Hide</button>`;
    }
    if (s.type === "misconceptions") {
      return `<button class="cr-btn gold" data-act="answer" ${st.reveal >= revealMax(s, lesson) ? "disabled" : ""}>Reveal next</button>`;
    }
    return "";
  }

  function draw(focusVp = false) {
    const s = slide();
    vp.innerHTML = renderSlide(s, lesson, st);
    vp.scrollTop = 0;
    const lastStep = vp.querySelectorAll('.s-reveal'); if (lastStep.length) lastStep[lastStep.length - 1].scrollIntoView({ block: 'nearest' });
    else vp.querySelector('.s-step')?.scrollIntoView({ block: 'nearest' });   // keep the current walkthrough step in view
    $(".cr-reveal-btns", root).innerHTML = revealButtons();
    $(".cr-count", root).textContent = `${st.i + 1} / ${deck.length}`;
    $(".cr-progress span", root).style.width = `${((st.i + 1) / deck.length) * 100}%`;
    $$("[data-stage]", root).forEach((b) => b.setAttribute("aria-current", String(Number(b.dataset.stage) === s.stage)));
    $('[data-act="prev"]', root).disabled = st.i === 0;
    $('[data-act="next"]', root).disabled = st.i === deck.length - 1;
    if (st.teacher) drawTeacher();
    chan?.postMessage({ type: "state", i: st.i, reveal: st.reveal, step: st.step, sel: st.sel, selection: [...selection] });
    if (focusVp) vp.focus?.();
  }

  function go(i) {
    st.i = Math.max(0, Math.min(deck.length - 1, i));
    st.reveal = 0; st.step = -1; st.sel = null;
    draw();
  }

  function act(a) {
    const s = slide();
    switch (a) {
      case "next": return go(st.i + 1);
      case "prev": return go(st.i - 1);
      case "evidence": st.reveal = Math.max(st.reveal, 1); break;
      case "answer": st.reveal = Math.min(revealMax(s, lesson), st.reveal + (s.type === "question" && st.reveal === 0 ? 2 : 1)); if (s.type === "modeled" && st.reveal < 2) st.reveal = 2; break;
      case "explain": if (s.type === "question" || s.type === "modeled") st.reveal = 3; break;
      case "hide": st.reveal = 0; break;
      case "reset": st.sel = null; st.reveal = 0; break;
      case "pick": break;
      case "stepNext": if (q()?.steps && st.step < q().steps.length - 1) st.step++; break;
      case "stepPrev": if (st.step >= 0) st.step--; break;
      case "restart": st.step = -1; st.reveal = 0; st.sel = null; break;
      case "teacher": st.teacher = !st.teacher; $('[data-act="teacher"]', root).setAttribute("aria-pressed", String(st.teacher)); if (!st.teacher) $(".cr-teacher", root)?.remove(); break;
      case "fs": toggleFS(); return;
      case "exit": return exit();
      default: return;
    }
    draw();
  }

  /** Space / Enter advance the current slide's progressive reveal, then the slide. */
  function advance() {
    const s = slide();
    if (s.type === "modeled") { if (st.step < (q().steps?.length || 0) - 1) return act("stepNext"); if (st.reveal < 2) return act("answer"); }
    else if (s.type === "question" && st.reveal < 3) return act("answer");
    else if (s.type === "misconceptions" && st.reveal < revealMax(s, lesson)) return act("answer");
    act("next");
  }

  function toggleFS() {
    if (!document.fullscreenElement) root.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  }
  function onFS() {
    const b = $('[data-act="fs"]', root);
    if (b) b.innerHTML = document.fullscreenElement ? `${icon("minimize", "icon-sm")}<span class="lbl">Exit full screen</span>` : `${icon("maximize", "icon-sm")}<span class="lbl">Full screen</span>`;
  }

  function drawTeacher() {
    let panel = $(".cr-teacher", root);
    if (!panel) {
      panel = document.createElement("aside"); panel.className = "cr-teacher"; panel.setAttribute("aria-label", "Teacher panel");
      root.appendChild(panel);
      panel.addEventListener("change", onSelChange);
    }
    const scroll = panel.scrollTop;
    panel.innerHTML = teacherPanelHTML(lesson, deck, st, selection);
    panel.scrollTop = scroll;
  }

  function onSelChange(e) {
    const cb = e.target.closest("input[data-guided]");
    if (!cb) return;
    cb.checked ? selection.add(cb.dataset.guided) : selection.delete(cb.dataset.guided);
    try { localStorage.setItem(selKey, JSON.stringify([...selection])); } catch {}
    const curId = slide().qid, curType = slide().type, curStage = slide().stage;
    deck = buildDeck(lesson, selection);
    const keep = deck.findIndex((x) => x.type === curType && x.qid === curId && x.stage === curStage);
    st.i = keep >= 0 ? keep : Math.min(st.i, deck.length - 1);
    draw();
  }

  /** Select (or change) the class's predicted answer. Locked once the answer is revealed. */
  function pick(i) {
    const s = slide(), qq = q();
    if (!qq || (s.type !== "question" && s.type !== "modeled")) return;
    if (st.reveal >= 2 || i < 0 || i >= qq.choices.length) return;
    st.sel = st.sel === i ? null : i;
    draw();
    vp.querySelector(`[data-pick="${i}"]`)?.focus({ preventScroll: true });
  }

  function onClick(e) {
    const pb = e.target.closest("[data-pick]");
    if (pb && root.contains(pb)) return pick(Number(pb.dataset.pick));
    const b = e.target.closest("[data-act],[data-stage],[data-goto]");
    if (!b || !root.contains(b)) return;
    if (b.dataset.stage != null) return go(deck.findIndex((x) => x.stage === Number(b.dataset.stage)));
    if (b.dataset.goto != null) return go(Number(b.dataset.goto));
    if (b.dataset.act === "presenter") return openPresenter();
    act(b.dataset.act);
  }

  function onKey(e) {
    if (e.target.closest?.("input,textarea,select")) return;
    if (document.querySelector(".modal-backdrop")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    // A focused answer choice handles Enter / Space itself (select), so they do not advance the slide.
    if ((k === " " || k === "Enter") && e.target.closest?.("[data-pick]")) return;
    if (k === "ArrowRight" || k === "PageDown") { e.preventDefault(); act("next"); }
    else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); act("prev"); }
    else if (k === "ArrowDown" || k === "ArrowUp") {
      // Scroll long content: the focused passage/question panel, else the slide, else a long passage panel.
      e.preventDefault();
      const can = (el) => el && el.scrollHeight - el.clientHeight > 4;
      const focused = document.activeElement?.closest?.(".s-passage, .s-panel");
      const target = [focused, vp, vp.querySelector(".s-q > .s-passage"), vp.querySelector(".s-q > .s-panel")].find(can);
      target?.scrollBy({ top: (k === "ArrowDown" ? 1 : -1) * target.clientHeight * 0.4, behavior: "smooth" });
    }
    else if (k === " " || (k === "Enter" && !e.target.closest("button,a"))) { e.preventDefault(); advance(); }
    else if (/^[a-d]$/i.test(k) && (slide().type === "question" || slide().type === "modeled")) { e.preventDefault(); pick(k.toUpperCase().charCodeAt(0) - 65); }
    else if (k === "Backspace" || k === "Delete") { if (st.sel != null || st.reveal) { e.preventDefault(); act("reset"); } }
    else if (k === "r" || k === "R") act("answer");
    else if (k === "e" || k === "E") act("evidence");
    else if (k === "h" || k === "H") act("hide");
    else if (k === "t" || k === "T") act("teacher");
    else if (k === "f" || k === "F") act("fs");
    else if (k === "Home") go(0);
    else if (k === "End") go(deck.length - 1);
    else if (/^[1-5]$/.test(k)) go(deck.findIndex((x) => x.stage === Number(k) - 1));
    else if (k === "Escape" && !document.fullscreenElement) exit();
  }

  function openPresenter() {
    const url = `${location.pathname}#/classroom/${lesson.week}?presenter=1`;
    window.open(url, `nvs-presenter-${lesson.week}`, "width=520,height=760");
  }

  if (chan) chan.onmessage = (m) => {
    const d = m.data || {};
    if (d.type === "cmd") { if (d.goto != null) go(d.goto); else act(d.act); }
    if (d.type === "hello") draw();
  };

  function exit() {
    cleanup();
    onExit?.();
  }
  function cleanup() {
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("fullscreenchange", onFS);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    chan?.close();
    root.remove();
    document.body.style.overflow = "";
    analytics.resume();
  }

  root.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  document.addEventListener("fullscreenchange", onFS);
  draw();
  $('[data-act="next"]', root).focus();
  return cleanup;
}

export function teacherPanelHTML(lesson, deck, st, selection, { presenter = false } = {}) {
  const s = deck[st.i];
  const q = s.qid ? content.question(s.qid) : null;
  const guided = [...(lesson.guided?.sat || []), ...(lesson.guided?.gat || [])].map((id) => content.question(id)).filter(Boolean);
  const stages = lesson.teacher?.stages || [];
  return `${presenter ? "" : `<button class="btn btn-sm btn-outline t-close" data-act="teacher">Close</button>`}
    <h2 style="font-size:1.15rem;margin:0 0 4px">Teacher panel</h2>
    <p class="tiny muted" style="margin:0">Only visible to you. Close before projecting if needed${presenter ? "" : ", or "}${presenter ? "." : `<button class="btn btn-sm btn-ghost" data-act="presenter" style="padding:0 4px;min-height:0">open it in a separate window</button>.`}</p>
    <h3>Current slide</h3>
    <p style="margin:0">Slide ${st.i + 1} of ${deck.length} · Stage ${s.stage + 1}: ${STAGES[s.stage]}</p>
    ${q ? `<div class="t-key" style="margin-top:8px">Answer: <b>${LETTERS[q.answer]}</b> · ${escapeHTML(q.exam)} · ${escapeHTML(q.difficulty)}<br><span class="tiny">${rich(q.strategy || "")}</span></div>` : ""}
    <h3>Stage timing (teacher only)</h3>
    ${stages.map((x, k) => `<div class="t-stage"><span>${k + 1}. ${escapeHTML(x.stage)}</span><strong>~${x.minutes} min</strong></div>`).join("")}
    <p class="small" style="margin-top:8px">${rich(stages[s.stage]?.notes || "")}</p>
    <h3>Guided practice selection</h3>
    <div class="t-guided">${guided.map((g) => `<label><input type="checkbox" data-guided="${escapeHTML(g.id)}" ${selection.has(g.id) ? "checked" : ""}> <span><strong>${g.exam}</strong> · ${escapeHTML(g.difficulty)} — ${escapeHTML(g.stem.slice(0, 70))}${g.stem.length > 70 ? "…" : ""}</span></label>`).join("")}</div>
    <h3>Jump to slide</h3>
    <div class="row" style="gap:4px">${deck.map((d, k) => `<button class="btn btn-sm ${k === st.i ? "btn-primary" : "btn-outline"}" data-goto="${k}" style="min-width:38px;padding:4px 8px">${k + 1}</button>`).join("")}</div>
    <h3>Keyboard</h3>
    <p class="small"><kbd>→</kbd>/<kbd>←</kbd> slides · <kbd>↓</kbd>/<kbd>↑</kbd> scroll long text · <kbd>A</kbd>–<kbd>D</kbd> or click/tap select an answer · <kbd>Backspace</kbd> reset selection · <kbd>Space</kbd> next reveal step · <kbd>R</kbd> reveal · <kbd>E</kbd> evidence · <kbd>H</kbd> hide · <kbd>1</kbd>–<kbd>5</kbd> stages · <kbd>F</kbd> full screen · <kbd>T</kbd> panel · <kbd>Esc</kbd> exit</p>
    <h3>Printables</h3>
    <p class="small"><a href="#/print?week=${lesson.week}&exam=SAT" target="_blank" rel="noopener">SAT worksheet</a> · <a href="#/print?week=${lesson.week}&exam=GAT" target="_blank" rel="noopener">GAT worksheet</a> · <a href="#/print?week=${lesson.week}&exam=SAT&key=1" target="_blank" rel="noopener">SAT key</a> · <a href="#/print?week=${lesson.week}&exam=GAT&key=1" target="_blank" rel="noopener">GAT key</a></p>`;
}
