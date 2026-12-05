import { escapeHTML } from "./sanitize.js";
import { icon } from "./icons.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const LETTERS = ["A", "B", "C", "D", "E"];

export function setTitle(t) {
  document.title = t ? `${t} · NVS SAT & GAT Learning Hub` : "NVS SAT & GAT Learning Hub — New Vision Schools";
}

export function toast(msg, ms = 2600) {
  let wrap = $(".toast-wrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "toast-wrap";
    wrap.setAttribute("role", "status");
    wrap.setAttribute("aria-live", "polite");
    document.body.appendChild(wrap);
  }
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/** Accessible confirmation dialog. Resolves true/false. */
export function confirmDialog({ title, body, confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const back = document.createElement("div");
    back.className = "modal-backdrop";
    back.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <h2 id="dlg-title">${escapeHTML(title)}</h2>
        <div class="muted">${body}</div>
        <div class="row">
          <button class="btn btn-outline" data-act="cancel">${escapeHTML(cancelLabel)}</button>
          <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-act="ok">${escapeHTML(confirmLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(back);
    const close = (v) => { back.remove(); document.removeEventListener("keydown", onKey, true); prev?.focus?.(); resolve(v); };
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(false); }
      if (e.key === "Tab") {
        const f = $$("button", back); const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    back.addEventListener("click", (e) => {
      if (e.target === back) close(false);
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act) close(act === "ok");
    });
    $('[data-act="ok"]', back).focus();
  });
}

export const loadingHTML = (label = "Loading…") =>
  `<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>${escapeHTML(label)}</span></div>`;

export function emptyState({ iconName = "info", title, body = "", action = "" }) {
  return `<div class="empty"><div class="icon-tile">${icon(iconName)}</div><h2 style="font-size:1.25rem">${escapeHTML(title)}</h2><p class="muted">${body}</p>${action}</div>`;
}

export const examBadge = (exam) => `<span class="badge ${exam === "SAT" ? "sat" : "gat"}">${escapeHTML(exam)}</span>`;
export const diffBadge = (d) => d ? `<span class="badge diff-${escapeHTML(d)}">${escapeHTML(d)}</span>` : "";
export const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

export function downloadFile(filename, content, mime = "text/plain") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Simple CSV encoder with formula-injection protection for spreadsheet apps. */
export function toCSV(rows) {
  const cell = (v) => {
    let s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export function fmtDate(ts) {
  try { return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; }
}
export function fmtDateTime(ts) {
  try { return new Date(ts).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return ""; }
}

export function barRow(label, value, total, cls = "", suffix = "%") {
  const p = total ? Math.round((value / total) * 100) : 0;
  return `<div class="bar-row"><div class="bar-label">${escapeHTML(label)}</div>
    <div class="bar-track" role="img" aria-label="${escapeHTML(label)}: ${p}${suffix}"><div class="bar-fill ${cls}" style="width:${p}%"></div></div>
    <div class="bar-value">${p}${suffix}</div></div>`;
}
