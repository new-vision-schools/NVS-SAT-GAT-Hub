/**
 * Shared question rendering (Question Bank, Modeling, Simulator, Notebook, Print).
 * All content passes through sanitize.js helpers.
 */
import { escapeHTML, rich, passageHTML, highlight } from "../core/sanitize.js";
import { content } from "../core/content.js";
import { LETTERS, examBadge, diffBadge } from "../core/ui.js";
import { icon } from "../core/icons.js";
import { chartHTML } from "./chart.js";
export { chartHTML };

export function passageFor(q) {
  if (q.passageId) {
    const p = content.passage(q.passageId);
    return p ? { title: p.title || "", text: p.text || "" } : null;
  }
  if (q.passage) return { title: q.passageTitle || "", text: q.passage };
  return null;
}

export function tableHTML(t) {
  if (!t) return "";
  return `<div class="table-scroll"><table class="data-table">${t.caption ? `<caption>${rich(t.caption)}</caption>` : ""}
    <thead><tr>${(t.headers || []).map((h) => `<th scope="col">${rich(h)}</th>`).join("")}</tr></thead>
    <tbody>${(t.rows || []).map((r) => `<tr>${r.map((c) => `<td>${rich(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

export function hasStimulus(q) { return !!(passageFor(q) || q.table || q.chart || (Array.isArray(q.notes) && q.notes.length)); }

/** Structured research notes (SAT Rhetorical Synthesis) and the writing goal. */
export function notesHTML(q, phrases = []) {
  if (!Array.isArray(q.notes) || !q.notes.length) return "";
  return `<ul class="research-notes">${q.notes.map((n) => `<li>${highlight(n, phrases)}</li>`).join("")}</ul>
    ${q.goal ? `<p class="rs-goal"><span class="rs-goal-label">Goal</span> ${highlight(q.goal, phrases)}</p>` : ""}`;
}

/** Inner stimulus content shared by every view (practice, modeling, classroom, print, CMS). */
export function stimulusInner(q, { highlights = [], chartHighlight = [], large = false } = {}) {
  const p = passageFor(q);
  return `${p?.title ? `<div class="passage-title">${escapeHTML(p.title)}</div>` : ""}
    ${p ? passageHTML(p.text, highlights) : ""}
    ${notesHTML(q, highlights)}
    ${tableHTML(q.table)}${chartHTML(q.chart, { highlight: chartHighlight, large })}`;
}

/** The prompt: an analogy word pair (if any) followed by the question stem. */
export function promptHTML(q, { stemClass = "q-stem" } = {}) {
  const pair = Array.isArray(q.pair) && q.pair.length === 2
    ? `<div class="analogy-pair" role="group" aria-label="Given pair: ${escapeHTML(q.pair[0])} is to ${escapeHTML(q.pair[1])}"><span>${escapeHTML(q.pair[0])}</span><span class="colon" aria-hidden="true">:</span><span>${escapeHTML(q.pair[1])}</span></div>`
    : "";
  return `<div class="${stemClass}" id="stem-${escapeHTML(q.id)}">${rich(q.stem)}</div>${pair}`;
}

export function stimulusHTML(q, { highlights = [], chartHighlight = [], cls = "stimulus" } = {}) {
  if (!hasStimulus(q)) return "";
  return `<div class="${cls} ${q.notes ? "has-notes" : ""}" role="region" tabindex="0" aria-label="Question stimulus">${stimulusInner(q, { highlights, chartHighlight })}</div>`;
}

export function metaHTML(q, { showBank = false } = {}) {
  return `<div class="q-head">${examBadge(q.exam)}${q.week ? `<span class="badge">Week ${q.week}</span>` : ""}
    <span class="badge">${escapeHTML(q.skill)}</span>${diffBadge(q.difficulty)}
    ${showBank ? `<span class="badge gold">${escapeHTML(q.bank)}</span>` : ""}</div>`;
}

/**
 * @param {object} o
 *   selected   index chosen by the learner
 *   locked     choices disabled
 *   reveal     show correct/incorrect colouring
 *   eliminated array of indices (modeling)
 *   highlighted array of indices (modeling)
 */
export function choicesHTML(q, o = {}) {
  const { selected = null, locked = false, reveal = false, eliminated = [], highlighted = [], name = "q" } = o;
  const fmt = q.format ? ` fmt-${escapeHTML(q.format)}` : "";
  return `<div class="choices${fmt}" role="radiogroup" aria-label="Answer choices">${q.choices.map((c, i) => {
    const cls = ["choice"];
    if (reveal && i === q.answer) cls.push("correct");
    else if (reveal && i === selected && selected !== q.answer) cls.push("incorrect");
    if (eliminated.includes(i)) cls.push("eliminated");
    if (highlighted.includes(i)) cls.push("highlighted");
    const checked = selected === i;
    return `<button type="button" class="${cls.join(" ")}" role="radio" aria-checked="${checked}" data-choice="${i}" data-name="${escapeHTML(name)}" ${locked ? "disabled" : ""}>
      <span class="letter" aria-hidden="true">${LETTERS[i]}</span><span class="choice-text"><span class="sr-only">Choice ${LETTERS[i]}: </span>${rich(c)}</span>
      ${reveal && i === q.answer ? `<span class="sr-only"> (correct answer)</span>` : ""}</button>`;
  }).join("")}</div>`;
}

export function distractorListHTML(q, selected = null) {
  const items = LETTERS.slice(0, 4).map((L, i) => {
    if (i === q.answer) return "";
    const text = q.distractors?.[L];
    if (!text) return "";
    return `<li><strong>${L}${i === selected ? " (your answer)" : ""}:</strong> ${rich(text)}</li>`;
  }).join("");
  return items ? `<h3 class="h4" style="margin-top:14px">Why the other choices are incorrect</h3><ul class="distractors">${items}</ul>` : "";
}

export function feedbackHTML(q, selected, { title } = {}) {
  const correct = selected === q.answer;
  const head = title ?? (selected == null ? `Correct answer: ${LETTERS[q.answer]}` : correct ? "Correct" : `Not quite — the correct answer is ${LETTERS[q.answer]}`);
  return `<div class="feedback ${selected == null ? "" : correct ? "is-correct" : "is-incorrect"}" role="status" aria-live="polite" tabindex="-1">
    <h3 class="h4">${icon(selected == null ? "info" : correct ? "check" : "x", "icon-sm")} ${escapeHTML(head)}</h3>
    <p>${rich(q.explanation)}</p>
    ${distractorListHTML(q, selected)}
    ${q.strategy ? `<div class="strategy-line"><strong>Strategy:</strong> ${rich(q.strategy)}</div>` : ""}
  </div>`;
}

/** Full question card (stimulus + stem + choices). */
export function questionBlockHTML(q, o = {}) {
  const stim = stimulusHTML(q, { highlights: o.highlights || [], chartHighlight: o.chartHighlight || [] });
  return `<div class="q-layout ${stim ? "" : "single"}">
    ${stim}
    <div class="q-panel">
      ${o.meta !== false ? metaHTML(q, o) : ""}
      ${promptHTML(q)}
      ${choicesHTML(q, o)}
      <div class="q-after">${o.after || ""}</div>
    </div></div>`;
}
