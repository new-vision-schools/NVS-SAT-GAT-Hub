import { content } from "../core/content.js";
import { store } from "../core/store.js";
import { setTitle, emptyState, examBadge, diffBadge, LETTERS, $, fmtDateTime, toast } from "../core/ui.js";
import { escapeHTML, rich } from "../core/sanitize.js";
import { icon } from "../core/icons.js";
import { mountQuestion } from "../engines/practice.js";
import { stimulusHTML, feedbackHTML, promptHTML } from "../engines/question-render.js";

export function render(el, { query }) {
  setTitle("Error Notebook");
  const f = { tab: query.tab || "mistakes", exam: query.exam || "", skill: query.skill || "" };
  let retry = null;

  el.innerHTML = `<div class="container page">
    <div class="page-head"><span class="eyebrow">${icon("notebook", "icon-sm")} Smart Error Notebook</span><h1>Learn from every mistake</h1>
      <p class="lead">Questions you answer incorrectly are collected here automatically. Retry them when you are ready: a correct retry marks the question as corrected, and your original attempt is always kept in its history.</p></div>
    <div class="tabs" role="tablist" id="nb-tabs"></div>
    <div class="filters" id="nb-filters" style="margin-bottom:18px"></div>
    <div id="nb-list"></div></div>`;
  const root = el.firstElementChild;

  const all = () => {
    const st = store.get();
    const items = Object.entries(st.qstate).map(([id, s]) => ({ q: content.question(id), s })).filter((x) => x.q);
    return {
      mistakes: items.filter((x) => x.s.everWrong && !x.s.corrected).sort((a, b) => b.s.lastTs - a.s.lastTs),
      corrected: items.filter((x) => x.s.everWrong && x.s.corrected).sort((a, b) => b.s.lastTs - a.s.lastTs),
      bookmarks: Object.entries(st.bookmarks).sort((a, b) => b[1] - a[1]).map(([id]) => ({ q: content.question(id), s: st.qstate[id] || null })).filter((x) => x.q),
    };
  };

  const history = (qid) => store.get().attempts.filter((a) => a.qid === qid);

  const card = (x, tab) => {
    const q = x.q, s = x.s;
    const hist = history(q.id);
    const firstWrong = hist.find((h) => !h.correct);
    return `<article class="card" style="margin-bottom:14px" data-qid="${escapeHTML(q.id)}">
      <div class="row-between"><div class="q-head" style="margin:0">${examBadge(q.exam)}${q.week ? `<span class="badge">Week ${q.week}</span>` : q.bank === "simulator" ? `<span class="badge">${escapeHTML(content.assessment(q.assessment)?.title || "Exam Simulator")}</span>` : q.module ? `<span class="badge gold">Strategy Essentials</span>` : ""}${content.isRetired(q.id) ? `<span class="badge">Retired demonstration item</span>` : ""}<span class="badge">${escapeHTML(q.skill)}</span>${diffBadge(q.difficulty)}
        ${tab === "corrected" ? `<span class="badge ok">${icon("check", "icon-sm")} Corrected</span>` : ""}</div>
        <span class="tiny muted">${s?.attempts || 0} attempt${s?.attempts === 1 ? "" : "s"}</span></div>
      <div style="margin:12px 0 8px">${promptHTML(q)}</div>
      ${s?.everWrong ? `<p class="small" style="margin:0 0 10px">Your original answer: <strong style="color:var(--bad)">${LETTERS[firstWrong?.selected ?? s.firstWrongSelected] ?? "—"}. ${rich(q.choices[firstWrong?.selected ?? s.firstWrongSelected] || "")}</strong></p>` : ""}
      <div class="row">
        <button class="btn btn-sm btn-primary" data-act="retry">${icon("refresh", "icon-sm")} Retry question</button>
        <button class="btn btn-sm btn-outline" data-act="show" aria-expanded="false">${icon("eye", "icon-sm")} Show question, answer &amp; explanation</button>
        ${tab === "bookmarks" ? `<button class="btn btn-sm btn-ghost" data-act="unbookmark">Remove bookmark</button>` : ""}
      </div>
      <div class="nb-detail hidden" style="margin-top:14px"></div>
      ${hist.length ? `<details style="margin-top:12px"><summary class="small muted" style="cursor:pointer">Attempt history</summary><ul class="small" style="margin:8px 0 0">${hist.map((h) => `<li>${fmtDateTime(h.ts)} — chose ${LETTERS[h.selected]} · ${h.correct ? "correct" : "incorrect"} · ${escapeHTML(h.context)}</li>`).join("")}</ul></details>` : ""}
    </article>`;
  };

  const draw = () => {
    retry?.destroy(); retry = null;
    const data = all();
    $("#nb-tabs", root).innerHTML = [["mistakes", "Mistakes to review", data.mistakes.length], ["corrected", "Corrected", data.corrected.length], ["bookmarks", "Bookmarked", data.bookmarks.length]]
      .map(([k, l, n]) => `<button role="tab" aria-selected="${f.tab === k}" data-tab="${k}">${l} (${n})</button>`).join("");
    let list = data[f.tab];
    const skills = [...new Set(list.map((x) => x.q.skill))];
    if (f.exam) list = list.filter((x) => x.q.exam === f.exam);
    if (f.skill) list = list.filter((x) => x.q.skill === f.skill);
    $("#nb-filters", root).innerHTML = `
      <div><label for="nb-exam">Exam pathway</label><select id="nb-exam" data-f="exam"><option value="">SAT and GAT</option>${["SAT", "GAT"].map((e) => `<option ${f.exam === e ? "selected" : ""}>${e}</option>`).join("")}</select></div>
      <div><label for="nb-skill">Skill</label><select id="nb-skill" data-f="skill"><option value="">All skills</option>${skills.map((s) => `<option ${f.skill === s ? "selected" : ""}>${escapeHTML(s)}</option>`).join("")}</select></div>
      ${f.tab === "mistakes" && list.length ? `<div><label>&nbsp;</label><a class="btn btn-outline" href="#/bank?show=incorrect&start=1${f.exam ? `&exam=${f.exam}` : ""}&bank=all">Practice all as a set</a></div>` : ""}`;
    const empty = {
      mistakes: ["No mistakes to review", "Questions you answer incorrectly in the Question Bank or Exam Simulator will appear here automatically."],
      corrected: ["Nothing corrected yet", "When you retry a question from your mistakes and answer it correctly, it moves here."],
      bookmarks: ["No bookmarked questions", "Use the Bookmark button on any practice question to save it here."],
    }[f.tab];
    $("#nb-list", root).innerHTML = list.length ? list.map((x) => card(x, f.tab)).join("") : emptyState({ iconName: f.tab === "bookmarks" ? "bookmark" : "notebook", title: empty[0], body: empty[1], action: `<a class="btn btn-primary" href="#/bank">Go to the Question Bank</a>` });
  };

  root.addEventListener("change", (e) => { const k = e.target.dataset.f; if (k) { f[k] = e.target.value; draw(); } });
  root.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]")?.dataset.tab;
    if (tab) { f.tab = tab; f.skill = ""; return draw(); }
    const btn = e.target.closest("[data-act]");
    const art = e.target.closest("[data-qid]");
    if (!btn || !art) return;
    const q = content.question(art.dataset.qid);
    const detail = $(".nb-detail", art);
    const a = btn.dataset.act;
    if (a === "show") {
      const open = detail.classList.toggle("hidden") === false;
      btn.setAttribute("aria-expanded", String(open));
      if (open) { retry?.destroy(); retry = null; detail.innerHTML = `${stimulusHTML(q)}<div class="q-panel" style="margin-top:12px"><ol type="A" style="margin:0 0 6px">${q.choices.map((c) => `<li>${rich(c)}</li>`).join("")}</ol></div>${feedbackHTML(q, null)}`; }
    }
    if (a === "retry") {
      retry?.destroy();
      detail.classList.remove("hidden");
      retry = mountQuestion(detail, q, {
        context: "retry",
        onAnswered: ({ correct }) => toast(correct ? "Correct — marked as corrected." : "Not yet — review the explanation and try again later."),
        actionsHTML: (answered) => answered ? `<button class="btn btn-outline btn-sm" data-act="refresh" style="margin-left:auto">Update notebook</button>` : "",
      });
      detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (a === "refresh") draw();
    if (a === "unbookmark") { store.toggleBookmark(q.id); draw(); }
  });
  draw();
  return () => retry?.destroy();
}
