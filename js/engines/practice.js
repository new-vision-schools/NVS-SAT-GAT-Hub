/**
 * Interactive practice engine — one question at a time with immediate feedback.
 * Used by the Question Bank (sessions) and the Error Notebook (single retries).
 */
import { store } from "../core/store.js";
import { analytics } from "../services/analytics.js";
import { $, $$, toast, LETTERS } from "../core/ui.js";
import { icon } from "../core/icons.js";
import { questionBlockHTML, feedbackHTML } from "./question-render.js";

/**
 * Mount a single interactive question.
 * @param {HTMLElement} host
 * @param {object} q
 * @param {object} opts { context, prior: {selected} | null, onAnswered(result), actionsHTML(answered) }
 */
export function mountQuestion(host, q, opts = {}) {
  const ctx = opts.context || "practice";
  let selected = opts.prior?.selected ?? null;
  let answered = !!opts.prior;
  let submitting = false;
  const shownAt = performance.now();

  const bookmarkBtn = () => {
    const on = store.isBookmarked(q.id);
    return `<button type="button" class="btn btn-sm btn-ghost" data-act="bookmark" aria-pressed="${on}" title="${on ? "Remove bookmark" : "Bookmark this question"}">
      ${icon("bookmark", "icon-sm")}<span>${on ? "Bookmarked" : "Bookmark"}</span></button>`;
  };

  const draw = () => {
    const after = `
      <div class="practice-actions">
        ${answered ? "" : `<button type="button" class="btn btn-primary" data-act="submit" ${selected == null ? "disabled" : ""}>Submit answer</button>`}
        ${bookmarkBtn()}
        ${opts.actionsHTML ? opts.actionsHTML(answered) : ""}
      </div>
      ${answered ? feedbackHTML(q, selected) : `<p class="tiny muted" style="margin-top:10px">Tip: press A–D to choose and Enter to submit.</p>`}`;
    host.innerHTML = questionBlockHTML(q, { selected, locked: answered, reveal: answered, after });
  };

  const choose = (i) => {
    if (answered) return;
    selected = i;
    $$(".choice", host).forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.choice) === i)));
    const sb = $('[data-act="submit"]', host);
    if (sb) sb.disabled = false;
  };

  const submit = () => {
    if (answered || submitting || selected == null) return;   // duplicate-submission guard
    submitting = true;
    const res = store.recordAttempt(q, selected, ctx);
    analytics.questionAttempt(q, res.correct, res.firstAttempt, ctx, performance.now() - shownAt);
    answered = true;
    draw();
    $(".feedback", host)?.focus({ preventScroll: false });
    opts.onAnswered?.({ selected, ...res });
    submitting = false;
  };

  const onClick = (e) => {
    const c = e.target.closest("[data-choice]");
    if (c && host.contains(c)) return choose(Number(c.dataset.choice));
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "submit") submit();
    if (a === "bookmark") {
      const on = store.toggleBookmark(q.id);
      toast(on ? "Question bookmarked" : "Bookmark removed");
      const b = $('[data-act="bookmark"]', host);
      if (b) b.outerHTML = bookmarkBtn();
    }
  };
  const onKey = (e) => {
    if (e.target.closest("input,select,textarea") || document.querySelector(".modal-backdrop")) return;
    const k = e.key.toUpperCase();
    const idx = LETTERS.indexOf(k) > -1 && LETTERS.indexOf(k) < 4 ? LETTERS.indexOf(k) : ["1", "2", "3", "4"].indexOf(k);
    if (!answered && idx >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) { choose(idx); $(`[data-choice="${idx}"]`, host)?.focus(); }
    // Enter submits. On a choice button it selects that choice first; other buttons/links keep native behaviour.
    if (e.key === "Enter" && !answered && !e.target.closest("a")) {
      const cb = e.target.closest("[data-choice]");
      if (cb && host.contains(cb)) { e.preventDefault(); choose(Number(cb.dataset.choice)); submit(); return; }
      if (!e.target.closest("button") && selected != null) { e.preventDefault(); submit(); }
    }
  };
  host.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  draw();
  return {
    destroy() { host.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); },
    isAnswered: () => answered,
  };
}
