/**
 * Anonymous engagement analytics.
 *  - No names, emails, phone numbers or free text are ever collected.
 *  - Identifier: a random browser ID generated locally (not a verified student).
 *  - Active time counts only while the tab is visible AND the learner has
 *    interacted within the last 60 seconds.
 *  - Classroom Mode (projector) activity is excluded entirely.
 *  - Events are queued locally and sent in small batches; if Supabase is not
 *    configured or unreachable, the queue is kept (capped) and nothing breaks.
 */
import { CONFIG, isSupabaseConfigured } from "../config.js";
import { publicRpc } from "./supabase.js";
import { store } from "../core/store.js";

const QKEY = "nvs-hub-analytics-queue";
const SKEY = "nvs-hub-analytics-session";
const MAX_QUEUE = 400;
const ALLOWED = new Set(["session_start", "question_attempt", "assessment_start", "assessment_complete", "assessment_abandon", "active_time", "module_view"]);
const cap = (n) => Math.max(0, Math.min(Math.round(Number(n) || 0), 3600));

let suspended = false;          // true while Classroom Mode is open
let lastInteraction = Date.now();
let activeSeconds = 0;
let started = false;

const enabled = () => CONFIG.ANALYTICS_ENABLED && isSupabaseConfigured();

function readQueue() { try { return JSON.parse(localStorage.getItem(QKEY) || "[]"); } catch { return []; } }
function writeQueue(q) { try { localStorage.setItem(QKEY, JSON.stringify(q.slice(-MAX_QUEUE))); } catch {} }

function sessionId() {
  const now = Date.now();
  let s = null;
  try { s = JSON.parse(sessionStorage.getItem(SKEY) || "null"); } catch {}
  if (!s || now - s.last > 30 * 60 * 1000) {
    s = { id: crypto?.randomUUID ? crypto.randomUUID() : String(now) + Math.random().toString(16).slice(2), last: now, isNew: true };
  } else s.isNew = false;
  s.last = now;
  try { sessionStorage.setItem(SKEY, JSON.stringify(s)); } catch {}
  return s;
}

function push(evt) {
  if (!enabled() || suspended || !ALLOWED.has(evt.event_type)) return;
  const s = sessionId();
  if (s.isNew) queueRaw({ event_type: "session_start", session_id: s.id, ts: Date.now() });
  queueRaw({ ...evt, session_id: s.id, ts: Date.now() });
}
function queueRaw(e) { const q = readQueue(); q.push(e); writeQueue(q); }

let flushing = false;
async function flush(keepalive = false) {
  if (!enabled() || flushing) return;
  const q = readQueue();
  if (!q.length) return;
  flushing = true;
  const batch = q.slice(0, 50);
  const p = store.get().profile || {};
  const res = await publicRpc("submit_events", {
    p_browser_id: store.browserId(),
    p_grade: p.grade || null,
    p_section: p.section || null,
    p_events: batch,
  }, { keepalive });
  if (res.ok) writeQueue(readQueue().slice(batch.length));
  flushing = false;
}

function tick() {
  if (suspended || document.visibilityState !== "visible") return;
  if (Date.now() - lastInteraction < 60_000) activeSeconds += 15;
  if (activeSeconds >= 60) { push({ event_type: "active_time", value_int: activeSeconds }); activeSeconds = 0; }
}

export const analytics = {
  start() {
    if (started) return; started = true;
    ["pointerdown", "keydown", "scroll", "touchstart"].forEach((ev) =>
      window.addEventListener(ev, () => { lastInteraction = Date.now(); }, { passive: true, capture: true }));
    setInterval(tick, 15_000);
    setInterval(() => flush(), 20_000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        if (activeSeconds >= 15) { push({ event_type: "active_time", value_int: activeSeconds }); activeSeconds = 0; }
        flush(true);
      }
    });
    setTimeout(() => flush(), 3000);
  },
  /** Classroom projection must not count as student activity. */
  suspend() { suspended = true; activeSeconds = 0; },
  resume() { suspended = false; lastInteraction = Date.now(); },

  /** Strategy Essentials attempts are tagged "essentials" so they never inflate weekly practice metrics. */
  questionAttempt(q, correct, first, context, ms) {
    const ctx = q.module && (q.bank === "essentials" || q.bank === "modeled") && context !== "simulator" ? "essentials" : context;
    push({ event_type: "question_attempt", exam: q.exam, week: q.week ?? null, skill: q.skill, difficulty: q.difficulty, domain: q.domain || null,
      question_id: q.id, assessment_id: q.assessment || null, module_id: q.module || null,
      is_correct: !!correct, is_first_attempt: !!first, context: ctx, value_int: cap((ms || 0) / 1000) });
  },
  assessmentStart(a, { timed = true, first = null } = {}) {
    push({ event_type: "assessment_start", exam: a.exam, question_id: a.id, assessment_id: a.id, context: "simulator", is_timed: !!timed, is_first_attempt: first == null ? null : !!first });
  },
  /** Raw results only: score/total, unanswered count, duration (seconds, capped at 3600), timed flag, first vs retake. */
  assessmentComplete(a, { score = 0, total = 0, unanswered = 0, durationMs = 0, timed = true, first = null, auto = false } = {}) {
    push({ event_type: "assessment_complete", exam: a.exam, question_id: a.id, assessment_id: a.id, context: "simulator",
      value_int: total ? Math.round((score / total) * 100) : 0, score, total, unanswered, duration_s: cap(durationMs / 1000),
      is_timed: !!timed, is_first_attempt: first == null ? null : !!first, auto_submitted: !!auto });
  },
  assessmentAbandon(a, { answered = 0, timed = true } = {}) {
    push({ event_type: "assessment_abandon", exam: a.exam, question_id: a.id, assessment_id: a.id, context: "simulator", score: answered, is_timed: !!timed });
  },
  moduleView(exam, week, skill, moduleId = null) {
    push({ event_type: "module_view", exam, week: week ?? null, skill, module_id: moduleId, context: moduleId && week == null ? "essentials" : "practice" });
  },
  flush,
};
