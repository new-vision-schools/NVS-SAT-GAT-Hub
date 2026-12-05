/**
 * Local student progress storage (browser localStorage).
 * Nothing here is sent anywhere; analytics are handled separately and anonymously.
 */
const KEY = "nvs-hub-progress-v1";
let memoryFallback = null;

function uuid() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function fresh() {
  return {
    version: 1,
    createdAt: Date.now(),
    browserId: uuid(),
    profile: { grade: null, section: null, answered: false },
    attempts: [],          // every recorded answer
    qstate: {},            // per-question summary
    bookmarks: {},         // qid -> timestamp
    session: null,         // incomplete Question Bank session
    activeSim: null,       // in-progress simulator attempt
    assessments: [],       // completed simulator attempts
    days: {},              // YYYY-MM-DD -> number of answers
    modulesOpened: {},     // "SAT-1" -> timestamp (skill modules viewed)
  };
}

function read() {
  if (memoryFallback) return memoryFallback;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) { const s = fresh(); write(s); return s; }
    const s = JSON.parse(raw);
    return Object.assign(fresh(), s);
  } catch {
    memoryFallback = fresh();
    return memoryFallback;
  }
}

function write(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); }
  catch { memoryFallback = s; }
}

let state = read();
const listeners = new Set();
const commit = () => { write(state); listeners.forEach((f) => { try { f(state); } catch {} }); };

// Keep tabs consistent: when another tab saves progress (e.g. submits a mini-mock), adopt its state.
try {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY || memoryFallback) return;
    try { state = e.newValue ? Object.assign(fresh(), JSON.parse(e.newValue)) : fresh(); listeners.forEach((f) => { try { f(state); } catch {} }); } catch {}
  });
} catch {}

export const store = {
  get: () => state,
  onChange: (f) => { listeners.add(f); return () => listeners.delete(f); },
  storageAvailable: () => !memoryFallback,
  browserId: () => state.browserId,

  /** Record an answer. Returns { firstAttempt, correct }. */
  recordAttempt(q, selected, context = "practice") {
    const correct = selected === q.answer;
    const qs = state.qstate[q.id] || { attempts: 0, correctCount: 0, wrongCount: 0, firstCorrect: null, lastCorrect: null, lastSelected: null, corrected: false, everWrong: false };
    const firstAttempt = qs.attempts === 0;
    qs.attempts += 1;
    if (firstAttempt) qs.firstCorrect = correct;
    if (correct) qs.correctCount += 1; else { qs.wrongCount += 1; qs.everWrong = true; qs.firstWrongSelected ??= selected; }
    if (correct && qs.everWrong) qs.corrected = true;
    if (!correct) qs.corrected = false;
    qs.lastCorrect = correct;
    qs.lastSelected = selected;
    qs.lastTs = Date.now();
    state.qstate[q.id] = qs;
    state.attempts.push({
      qid: q.id, exam: q.exam, week: q.week, domain: q.domain, skill: q.skill,
      difficulty: q.difficulty, bank: q.bank, selected, correct, first: firstAttempt, context, ts: Date.now(),
    });
    if (state.attempts.length > 5000) state.attempts = state.attempts.slice(-5000);
    const day = new Date().toISOString().slice(0, 10);
    state.days[day] = (state.days[day] || 0) + 1;
    commit();
    return { firstAttempt, correct };
  },

  qstate: (id) => state.qstate[id] || null,

  isBookmarked: (id) => !!state.bookmarks[id],
  toggleBookmark(id) {
    if (state.bookmarks[id]) delete state.bookmarks[id]; else state.bookmarks[id] = Date.now();
    commit();
    return !!state.bookmarks[id];
  },

  getSession: () => state.session,
  saveSession(s) { state.session = s; commit(); },
  clearSession() { state.session = null; commit(); },

  getActiveSim: () => state.activeSim,
  saveActiveSim(s) { state.activeSim = s; commit(); },
  clearActiveSim() { state.activeSim = null; commit(); },
  saveAssessment(a) { state.assessments.push(a); commit(); },

  markModuleOpened(key) { state.modulesOpened[key] = Date.now(); commit(); },

  setProfile(p) { state.profile = { ...state.profile, ...p, answered: true }; commit(); },

  reset() {
    const keepId = state.browserId; // keep anonymous id so analytics do not inflate browser counts
    state = fresh();
    state.browserId = keepId;
    commit();
  },
};
