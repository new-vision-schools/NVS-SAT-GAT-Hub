/**
 * Academic content validation — shared by the Content Management Portal,
 * bulk import, and the offline `npm run validate` tool.
 */
export const EXAMS = ["SAT", "GAT"];
export const DIFFICULTIES = ["Foundation", "Intermediate", "Advanced"];
export const BANKS = ["diagnostic", "modeled", "guided", "independent", "exit", "simulator", "essentials"];
export const STATUSES = ["draft", "published", "archived"];
import { chartErrors } from "../engines/chart.js";
import { markupInfo } from "./sanitize.js";
export const FORMATS = ["standard", "analogy", "completion", "odd-one-out", "contextual-error", "research-notes", "conventions"];
export const CONVENTIONS_STEM = "Which choice completes the text so that it conforms to the conventions of Standard English?";
const ID_RE = /^[A-Za-z0-9_.\-]{3,64}$/;
const LET = ["A", "B", "C", "D"];

export function skillsFor(taxonomy, exam) {
  const t = taxonomy?.[exam];
  if (!t) return [];
  return t.domains.flatMap((d) => d.skills.map((s) => ({ domain: d.name, skill: s })));
}

/** Convert a CSV row object (template columns) to the canonical question shape. */
export function csvRowToQuestion(r) {
  const val = (k) => (r[k] ?? "").toString().trim();
  const ans = val("answer").toUpperCase();
  const distractors = {};
  LET.forEach((L) => { const d = val(`distractor_${L.toLowerCase()}`); if (d) distractors[L] = d; });
  const q = {
    id: val("id"),
    exam: val("exam").toUpperCase(),
    week: val("week") === "" ? null : Number(val("week")),
    bank: val("bank").toLowerCase(),
    domain: val("domain"),
    skill: val("skill"),
    difficulty: val("difficulty"),
    stem: val("stem"),
    choices: LET.map((L) => val(`choice_${L.toLowerCase()}`)),
    answer: LET.includes(ans) ? LET.indexOf(ans) : (ans === "" ? null : Number.NaN),
    explanation: val("explanation"),
    distractors,
    strategy: val("strategy"),
    status: (val("status") || "draft").toLowerCase(),
  };
  if (val("passage_id")) q.passageId = val("passage_id");
  if (val("passage")) q.passage = r.passage.toString();
  if (val("evidence")) q.evidence = val("evidence").split("|").map((s) => s.trim()).filter(Boolean);
  if (val("format")) q.format = val("format").toLowerCase();
  if (val("pair_left") || val("pair_right")) q.pair = [val("pair_left"), val("pair_right")];
  if (val("notes")) q.notes = val("notes").split("|").map((s) => s.trim()).filter(Boolean);
  if (val("goal")) q.goal = val("goal");
  if (val("blanks")) q.blanks = Number(val("blanks"));
  if (val("relationship")) q.relationship = val("relationship");
  if (val("concept")) q.concept = val("concept");
  if (val("replacement")) q.replacement = val("replacement");
  if (val("module")) q.module = val("module");
  if (val("assessment")) q.assessment = val("assessment");
  return q;
}

/**
 * Validate a list of questions.
 * @returns {{ ok: object[], errors: {ref:string,msg:string}[], warnings: {ref:string,msg:string}[] }}
 */
export function validateQuestions(list, { taxonomy, passages = {}, existingIds = new Set() } = {}) {
  const errors = [], warnings = [], ok = [];
  const seen = new Set();
  if (!Array.isArray(list)) return { ok, errors: [{ ref: "file", msg: "Expected an array of questions." }], warnings };
  list.forEach((q, i) => {
    const ref = `Item ${i + 1}${q && q.id ? ` (${q.id})` : ""}`;
    const errs = [];
    if (!q || typeof q !== "object" || Array.isArray(q)) { errors.push({ ref, msg: "Malformed record: not an object." }); return; }
    if (!q.id || !ID_RE.test(q.id)) errs.push("Missing or invalid id (3–64 characters: letters, numbers, - _ .).");
    else if (seen.has(q.id)) errs.push(`Duplicate question identifier "${q.id}" in this file.`);
    else if (existingIds.has(q.id)) warnings.push({ ref, msg: `Id "${q.id}" already exists and will be overwritten.` });
    if (q.id) seen.add(q.id);
    if (!EXAMS.includes(q.exam)) errs.push(`Invalid exam "${q.exam ?? ""}" (use SAT or GAT).`);
    if (!BANKS.includes(q.bank)) errs.push(`Invalid bank "${q.bank ?? ""}" (use ${BANKS.join(", ")}).`);
    // Weekly questions need a week; simulator questions and SAT Strategy Essentials questions (module set) are not tied to a week.
    const weekless = q.bank === "simulator" || q.bank === "essentials" || (q.bank === "modeled" && q.module);
    if (!weekless && !(Number.isInteger(q.week) && q.week >= 1 && q.week <= 60)) errs.push("Week must be a whole number from 1 to 60.");
    if (weekless && q.week != null && q.week !== "") errs.push("Simulator and Strategy Essentials questions must not be assigned to an instructional week.");
    if (q.bank === "essentials" && !q.module) errs.push("Strategy Essentials questions need a module id (module: \"sat-…\").");
    if (!DIFFICULTIES.includes(q.difficulty)) errs.push(`Invalid difficulty "${q.difficulty ?? ""}" (use ${DIFFICULTIES.join(", ")}).`);
    if (EXAMS.includes(q.exam) && taxonomy) {
      const match = skillsFor(taxonomy, q.exam).find((s) => s.skill === q.skill);
      if (!match) errs.push(`Invalid skill category "${q.skill ?? ""}" for ${q.exam}.`);
      else if (q.domain && q.domain !== match.domain) errs.push(`Domain "${q.domain}" does not match skill "${q.skill}" (expected "${match.domain}").`);
      else if (!q.domain) q.domain = match.domain;
    }
    if (!q.stem || !String(q.stem).trim()) errs.push("Missing question stem.");
    if (!Array.isArray(q.choices) || q.choices.length !== 4) errs.push("Exactly four answer choices are required.");
    else q.choices.forEach((c, ci) => { if (!c || !String(c).trim()) errs.push(`Missing answer choice ${LET[ci]}.`); });
    if (Array.isArray(q.choices)) {
      const norm = q.choices.map((c) => (q.format === "conventions" ? String(c || "").trim() : String(c || "").trim().toLowerCase()));
      if (new Set(norm).size !== norm.length) errs.push("Two or more answer choices are identical.");
    }
    if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3)) errs.push("Invalid correct-answer reference (must be A, B, C or D).");
    if (!q.explanation || !String(q.explanation).trim()) errs.push("Missing explanation.");
    if (q.passageId && !passages[q.passageId]) errs.push(`Unknown passage_id "${q.passageId}".`);
    if (!STATUSES.includes(q.status || "draft")) errs.push(`Invalid status "${q.status}".`);
    if (q.table && (!Array.isArray(q.table.headers) || !Array.isArray(q.table.rows))) errs.push("Table must have headers[] and rows[].");
    formatErrors(q).forEach((m) => errs.push(m));
    if (q.chart) chartErrors(q.chart).forEach((m) => errs.push(m));
    const cats = new Set((q.chart?.categories || []).map(String));
    [...(q.chartHighlight || []), ...((Array.isArray(q.steps) ? q.steps : []).flatMap((s) => s?.chartHighlight || []))].forEach((c) => { if (!cats.has(String(c))) errs.push(`Chart highlight "${c}" is not a chart category.`); });
    if (q.steps && !Array.isArray(q.steps)) errs.push("Modeling steps must be an array.");
    if (Array.isArray(q.steps)) q.steps.forEach((s, si) => { if (!s?.title || !s?.text) errs.push(`Modeling step ${si + 1} needs a title and text.`); });
    // Warnings (do not block saving)
    if (Number.isInteger(q.answer)) {
      const missing = LET.filter((L, li) => li !== q.answer && !(q.distractors && q.distractors[L]));
      if (missing.length) warnings.push({ ref, msg: `No distractor analysis for choice(s) ${missing.join(", ")}.` });
    }
    if (q.bank === "modeled" && !Array.isArray(q.steps)) warnings.push({ ref, msg: "Modeled question has no walkthrough steps." });
    if (errs.length) errs.forEach((m) => errors.push({ ref, msg: m }));
    else ok.push(q);
  });
  return { ok, errors, warnings };
}

/**
 * Format-specific rules. Formats are optional (default "standard"), so every
 * Phase 1–2 question remains valid without changes.
 */
export function formatErrors(q) {
  const e = [];
  const f = q.format || "standard";
  if (!FORMATS.includes(f)) return [`Unknown format "${f}" (use ${FORMATS.join(", ")}).`];
  const choices = Array.isArray(q.choices) ? q.choices.map((c) => String(c ?? "")) : [];
  const stemInfo = markupInfo(q.stem);
  const passInfo = markupInfo(q.passage || "");
  // SAT "underlined portion": the stimulus must actually contain exactly one underlined portion
  if (/underlined/i.test(q.stem || "")) {
    const n = stemInfo.underline.length + passInfo.underline.length;
    if (n !== 1) e.push(`The stem refers to an underlined portion, but the stimulus contains ${n} underlined portions (exactly 1 required).`);
  }
  if (f === "analogy") {
    if (!Array.isArray(q.pair) || q.pair.length !== 2 || q.pair.some((w) => !String(w || "").trim())) e.push("Analogy questions need a pair of two words (pair: [first, second]).");
    choices.forEach((c, i) => { if (c.split(" : ").length !== 2) e.push(`Analogy choice ${"ABCD"[i]} must be a word pair written as "word : word".`); });
  }
  if (f === "completion") {
    const blanks = stemInfo.blanks + passInfo.blanks;
    if (blanks < 1 || blanks > 2) e.push(`Sentence completion needs one or two blanks (______); found ${blanks}.`);
    if (q.blanks != null && q.blanks !== blanks) e.push(`"blanks" is ${q.blanks} but the sentence contains ${blanks} blank(s).`);
    choices.forEach((c, i) => {
      const parts = c.split(" — ");
      if (blanks === 2 && (parts.length !== 2 || parts.some((x) => !x.trim()))) e.push(`Double-blank choice ${"ABCD"[i]} must contain two words or phrases separated by " — ".`);
      if (blanks === 1 && parts.length !== 1) e.push(`Single-blank choice ${"ABCD"[i]} must not contain " — ".`);
    });
  }
  if (f === "odd-one-out") {
    choices.forEach((c, i) => { if (c.trim().split(/\s+/).length > 3) e.push(`Odd One Out choice ${"ABCD"[i]} should be a single word or short phrase.`); });
  }
  if (f === "contextual-error") {
    const bold = [...passInfo.bold, ...stemInfo.bold];
    if (bold.length !== 4) e.push(`Contextual-error questions need exactly four **boldfaced** candidate words; found ${bold.length}.`);
    else choices.forEach((c, i) => { if (c.trim().toLowerCase() !== bold[i].trim().toLowerCase()) e.push(`Choice ${"ABCD"[i]} ("${c}") must match boldfaced word ${i + 1} ("${bold[i]}").`); });
  }
  if (f === "research-notes") {
    if (!Array.isArray(q.notes) || q.notes.length < 3 || q.notes.some((n) => !String(n || "").trim())) e.push("Research-notes questions need at least three non-empty notes.");
    if (!q.goal || !String(q.goal).trim()) e.push("Research-notes questions need a stated goal (goal: \"The student wants to…\").");
  }
  if (f === "conventions") {
    const blanks = stemInfo.blanks + passInfo.blanks;
    if (passInfo.blanks !== 1 || stemInfo.blanks) e.push(`Conventions questions need exactly one blank (______) in the text; found ${blanks}.`);
    if (q.stem !== CONVENTIONS_STEM) e.push(`Conventions questions use the stem: "${CONVENTIONS_STEM}"`);
    if (passInfo.blanks === 1) {
      const [before, after] = passInfo.text.split(/_{4,}/);
      const wordsOf = (t) => (t.match(/[A-Za-z’']+/g) || []).map((w) => w.toLowerCase());
      const prevW = wordsOf(before).pop(), nextW = wordsOf(after)[0];
      const P = /[.,;:—]/;
      const endP = /[.,;:—]\s*$/.test(before), startP = /^\s*[.,;:—]/.test(after);
      choices.forEach((c, i) => {
        const L = "ABCD"[i], w = wordsOf(c);
        if (w.length && prevW && w[0] === prevW && !P.test(c.trim()[0] || "")) e.push(`Choice ${L} repeats “${prevW}”, the word just before the blank.`);
        if (w.length && nextW && w[w.length - 1] === nextW && !P.test(c.trim().slice(-1))) e.push(`Choice ${L} repeats “${nextW}”, the word just after the blank.`);
        if (startP && P.test(c.trim().slice(-1))) e.push(`Choice ${L} ends with punctuation and the text after the blank begins with punctuation.`);
        if (endP && P.test(c.trim()[0] || "")) e.push(`Choice ${L} begins with punctuation and the text before the blank ends with punctuation.`);
        if (/^[.,;:—]/.test(c)) e.push(`Choice ${L} begins with punctuation; include the preceding word in the choice so that no space appears before the mark.`);
      });
    }
  }
  return e;
}

export function validatePassages(list) {
  const errors = [], ok = [];
  const seen = new Set();
  (Array.isArray(list) ? list : []).forEach((p, i) => {
    const ref = `Passage ${i + 1}${p?.id ? ` (${p.id})` : ""}`;
    if (!p || typeof p !== "object") return errors.push({ ref, msg: "Malformed passage." });
    if (!p.id || !ID_RE.test(p.id)) return errors.push({ ref, msg: "Missing or invalid passage id." });
    if (seen.has(p.id)) return errors.push({ ref, msg: `Duplicate passage id "${p.id}".` });
    seen.add(p.id);
    if (!p.text || !String(p.text).trim()) return errors.push({ ref, msg: "Passage text is empty." });
    ok.push(p);
  });
  return { ok, errors };
}

/** Minimal RFC-4180 CSV parser (handles quotes, commas and newlines in cells). */
export function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  const s = String(text).replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!nonEmpty.length) return [];
  const head = nonEmpty[0].map((h) => h.trim().toLowerCase());
  return nonEmpty.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

export const CSV_COLUMNS = ["id", "exam", "week", "bank", "domain", "skill", "difficulty", "passage_id", "passage", "stem",
  "choice_a", "choice_b", "choice_c", "choice_d", "answer", "explanation",
  "distractor_a", "distractor_b", "distractor_c", "distractor_d", "strategy", "evidence", "status",
  "format", "pair_left", "pair_right", "notes", "goal", "blanks", "relationship", "concept", "replacement", "module", "assessment"];

export function questionToCSVRow(q) {
  return [q.id, q.exam, q.week ?? "", q.bank, q.domain, q.skill, q.difficulty, q.passageId || "", q.passage || "", q.stem,
    ...(q.choices || ["", "", "", ""]), LET[q.answer] ?? "", q.explanation,
    ...LET.map((L) => q.distractors?.[L] || ""), q.strategy || "", (q.evidence || []).join(" | "), q.status || "published",
    q.format || "", q.pair?.[0] || "", q.pair?.[1] || "", (q.notes || []).join(" | "), q.goal || "", q.blanks ?? "", q.relationship || "", q.concept || "", q.replacement || "", q.module || "", q.assessment || ""];
}

/** Example question of each supported format (used by the CMS and tools/make-templates.js). Not counted content. */
export const FORMAT_EXAMPLES = [
  { id: "GAT-WX-F01", exam: "GAT", week: 4, bank: "independent", domain: "Verbal Analogies", skill: "Verbal Analogy", difficulty: "Foundation", format: "analogy",
    stem: "Choose the pair of words whose relationship is most similar to that of the given pair.", pair: ["KETTLE", "BOIL"], relationship: "tool–function",
    choices: ["cup : saucer", "ladder : climb", "salt : taste", "bake : oven"], answer: 1, explanation: "A kettle is a tool used to boil; a ladder is a tool used to climb. D reverses the order.",
    distractors: { A: "…", C: "…", D: "…" }, strategy: "…", status: "draft" },
  { id: "GAT-WX-F02", exam: "GAT", week: 5, bank: "independent", domain: "Sentence Completion", skill: "Sentence Completion", difficulty: "Intermediate", format: "completion", blanks: 2,
    stem: "Although the first results were ______, the team remained ______ about the project.", choices: ["promising — hopeful", "excellent — doubtful", "disappointing — optimistic", "useful — certain"], answer: 2,
    explanation: "Evaluate both blanks: …", distractors: { A: "…", B: "…", D: "…" }, strategy: "…", status: "draft" },
  { id: "GAT-WX-F03", exam: "GAT", week: 6, bank: "independent", domain: "Contextual Error", skill: "Contextual Errors", difficulty: "Foundation", format: "contextual-error",
    stem: "Which of the four boldfaced words is inconsistent with the overall meaning?", concept: "causality", replacement: "flooded", passage: "The **heavy** rain **flooded** the streets, so the drivers moved **quickly** through the **dry** roads.",
    choices: ["heavy", "flooded", "quickly", "dry"], answer: 3, explanation: "…", distractors: { A: "…", B: "…", C: "…" }, strategy: "…", status: "draft" },
  { id: "GAT-WX-F04", exam: "GAT", week: 7, bank: "independent", domain: "Additional Practice Formats", skill: "Odd One Out", difficulty: "Foundation", format: "odd-one-out",
    stem: "Which of the following is the odd one out?", concept: "semantic classification", choices: ["carrot", "apple", "banana", "mango"], answer: 0, explanation: "…", distractors: { B: "…", C: "…", D: "…" }, strategy: "…", status: "draft" },
  { id: "SAT-WX-F01", exam: "SAT", week: 5, bank: "independent", domain: "Expression of Ideas", skill: "Rhetorical Synthesis", difficulty: "Foundation", format: "research-notes",
    passage: "While researching a topic, a student has taken the following notes:", notes: ["(Fictional example) A school garden was started in 2025.", "Students grew tomatoes and mint.", "The produce was donated to a local food bank."], goal: "The student wants to explain what happened to the garden's produce.",
    stem: "Which choice most effectively uses relevant information from the notes to accomplish this goal?", choices: ["The produce from the school garden was donated to a local food bank.", "A school garden was started in 2025.", "Students grew tomatoes and mint in the garden.", "The garden began in 2025 and grew mint."], answer: 0,
    explanation: "…", distractors: { B: "…", C: "…", D: "…" }, strategy: "…", status: "draft" },
  { id: "SAT-WX-F02", exam: "SAT", week: 4, bank: "independent", domain: "Craft and Structure", skill: "Text Structure and Purpose", difficulty: "Foundation",
    passage: "Many people think deserts are always hot. __In fact, the largest desert on Earth is Antarctica.__ A desert is defined by low precipitation, not by temperature.", stem: "Which choice best describes the function of the underlined sentence in the text as a whole?",
    choices: ["It challenges a common assumption with a counterexample.", "It describes the climate of a hot desert.", "It explains how rainfall is measured.", "It summarizes the definition given later."], answer: 0, explanation: "…", distractors: { B: "…", C: "…", D: "…" }, strategy: "…", status: "draft" },
  { id: "SAT-WX-F03", exam: "SAT", week: 6, bank: "independent", domain: "Standard English Conventions", skill: "Boundaries", difficulty: "Foundation", format: "conventions", concept: "semicolon between independent clauses",
    passage: "The school garden produced more vegetables this year than ever ______ now plan to donate the extra harvest to a local food bank.", stem: CONVENTIONS_STEM,
    choices: ["before, its volunteers", "before; its volunteers", "before its volunteers", "before and, its volunteers"], answer: 1, explanation: "Two independent clauses: a semicolon joins them.", distractors: { A: "Comma splice.", C: "Run-on sentence.", D: "Misplaced comma after the conjunction." }, strategy: "…", status: "draft" },
];
