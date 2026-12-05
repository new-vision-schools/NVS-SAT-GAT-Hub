/**
 * Mini-mock distribution rules (Phase 5). Shared by the Content Portal and tools/audit-phase5.js.
 * These are PLATFORM rules for the unofficial 20-question mini-mocks, not official College Board
 * or ETEC allocations.
 */
export const SAT_RULES = {
  total: 20,
  domains: { "Information and Ideas": 5, "Craft and Structure": 6, "Expression of Ideas": 4, "Standard English Conventions": 5 },
  skills: {
    "Central Ideas and Details": [1, 1], "Command of Evidence: Textual": [1, 1], "Command of Evidence: Quantitative": [1, 1], "Inferences": [2, 2],
    "Words in Context": [3, 3], "Text Structure and Purpose": [2, 2], "Cross-Text Connections": [1, 1],
    "Rhetorical Synthesis": [2, 2], "Transitions": [2, 2],
    "Boundaries": [2, 3], "Form, Structure, and Sense": [2, 3],
  },
  order: ["Craft and Structure", "Information and Ideas", "Standard English Conventions", "Expression of Ideas"],
};
export const GAT_RULES = {
  total: 20,
  formats: { "Verbal Analogies": 4, "Odd One Out": 2, "Sentence Completion": 2, "Contextual Error": 4, "Reading Comprehension": 8 },
  order: ["Verbal Analogies", "Odd One Out", "Sentence Completion", "Contextual Error", "Reading Comprehension"],
};
export const DIFFICULTY_TARGET = { Foundation: 5, Intermediate: 10, Advanced: 5 };

/** GAT format group for a question (Odd One Out lives in the "Additional Practice Formats" domain). */
export const gatGroup = (q) => (q.format === "odd-one-out" || q.skill === "Odd One Out" ? "Odd One Out" : q.domain);
const count = (arr, f) => arr.reduce((m, x) => { const k = f(x); m[k] = (m[k] || 0) + 1; return m; }, {});

/**
 * Check an ordered list of questions against the mini-mock rules.
 * Returns { errors: [], warnings: [], counts: { groups, skills, difficulty, answers } }.
 * Errors break the platform distribution; warnings are advisory (difficulty balance, answer letters).
 */
export function checkDistribution(exam, qs) {
  const errors = [], warnings = [];
  const R = exam === "SAT" ? SAT_RULES : GAT_RULES;
  if (qs.length !== R.total) errors.push(`Has ${qs.length} questions; mini-mocks have ${R.total}.`);
  const wrongExam = qs.filter((q) => q.exam !== exam).map((q) => q.id);
  if (wrongExam.length) errors.push(`Questions from the other exam: ${wrongExam.join(", ")}.`);
  const notSim = qs.filter((q) => q.bank !== "simulator").map((q) => q.id);
  if (notSim.length) errors.push(`Questions not in the simulator set (they may appear in weekly practice): ${notSim.join(", ")}.`);
  const ids = qs.map((q) => q.id);
  if (new Set(ids).size !== ids.length) errors.push("The same question appears more than once.");

  const groupOf = exam === "SAT" ? (q) => q.domain : gatGroup;
  const groups = count(qs, groupOf);
  const target = exam === "SAT" ? R.domains : R.formats;
  Object.entries(target).forEach(([g, n]) => { if ((groups[g] || 0) !== n) errors.push(`${g}: ${groups[g] || 0} (expected ${n}).`); });
  Object.keys(groups).filter((g) => !(g in target)).forEach((g) => errors.push(`Unexpected ${exam === "SAT" ? "domain" : "format"}: ${g}.`));

  const skills = count(qs, (q) => q.skill);
  if (exam === "SAT") {
    Object.entries(R.skills).forEach(([s, [lo, hi]]) => { const n = skills[s] || 0; if (n < lo || n > hi) errors.push(`${s}: ${n} (expected ${lo === hi ? lo : `${lo}–${hi}`}).`); });
    const missing = Object.keys(R.skills).filter((s) => !skills[s]);
    if (missing.length) errors.push(`Missing SAT skills: ${missing.join(", ")}.`);
  } else {
    const sc = qs.filter((q) => gatGroup(q) === "Sentence Completion");
    const blanks = (q) => q.blanks || (String(`${q.passage || ""} ${q.stem || ""}`).match(/_{4,}/g) || []).length;
    if (sc.length === 2 && !(sc.some((q) => blanks(q) === 1) && sc.some((q) => blanks(q) >= 2))) errors.push("Sentence Completion should include one single-blank and one double-blank item.");
    const ce = qs.filter((q) => gatGroup(q) === "Contextual Error");
    ce.forEach((q) => { const n = (String(q.passage || q.stem || "").match(/\*\*[^*]+\*\*/g) || []).length; if (n !== 4) errors.push(`${q.id}: Contextual Error needs exactly four bold words (found ${n}).`); });
    qs.filter((q) => gatGroup(q) === "Odd One Out" && !q.ambiguityReview).forEach((q) => warnings.push(`${q.id}: Odd One Out item has no ambiguity review note.`));
  }

  // Order: groups must appear as contiguous blocks in the specified sequence
  const seq = qs.map(groupOf).filter((g, i, a) => i === 0 || a[i - 1] !== g);
  const expected = R.order.filter((g) => groups[g]);
  if (seq.join("|") !== expected.join("|")) errors.push(`Order should be ${expected.join(" → ")} (currently ${seq.join(" → ")}).`);

  const difficulty = count(qs, (q) => q.difficulty);
  Object.entries(DIFFICULTY_TARGET).forEach(([d, n]) => { const v = difficulty[d] || 0; if (Math.abs(v - n) > 1) warnings.push(`${d}: ${v} (target about ${n}).`); });
  const answers = count(qs, (q) => "ABCD"[q.answer]);
  "ABCD".split("").forEach((L) => { const v = answers[L] || 0; if (v < 3 || v > 7) warnings.push(`Answer ${L} is correct ${v} times (aim for 4–6).`); });
  for (let i = 2; i < qs.length; i++) if (qs[i].answer === qs[i - 1].answer && qs[i].answer === qs[i - 2].answer) { warnings.push(`Three consecutive answers are ${"ABCD"[qs[i].answer]} (questions ${i - 1}–${i + 1}).`); break; }
  return { errors, warnings, counts: { groups, skills, difficulty, answers } };
}
