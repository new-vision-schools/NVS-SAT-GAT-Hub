/**
 * Accessible SVG charts for quantitative-evidence questions (Week 3+).
 *
 * Question field:
 *   chart: {
 *     type: "bar" | "line",
 *     title: "…",                 // shown as caption above the chart
 *     categories: ["2019", …],    // x-axis labels
 *     series: [{ name: "…", values: [n, …] }, …],   // 1–4 series
 *     xLabel, yLabel,             // axis titles (optional)
 *     unit: "%",                  // appended to value labels (optional)
 *     yMin: 0, yMax: 100, yStep: 20,  // axis scale (optional; computed if absent)
 *     showValues: true,           // value labels (default true)
 *     note: "Illustrative data"   // source line under the chart
 *   }
 *   chartHighlight: ["Social media"]  // categories emphasized when evidence is revealed
 *
 * Every chart is followed by an equivalent data table (screen readers, small screens).
 * All text is escaped; nothing from content is inserted as raw HTML.
 */
import { escapeHTML } from "../core/sanitize.js";

const W = 680, PAD_R = 24, PAD_T = 22, PLOT_H = 280;
const COLORS = ["#142139", "#B8964A", "#0D6B63", "#7a2e62"];
const MARKERS = ["circle", "square", "triangle", "diamond"];

export const fmtNum = (n, unit = "") =>
  n == null || Number.isNaN(n) ? "—" : `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}${unit}`;

function niceStep(range) {
  const raw = range / 5;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  const m = raw / pow;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * pow;
}

function scale(chart) {
  const vals = chart.series.flatMap((s) => s.values).filter((v) => typeof v === "number");
  const max = Math.max(...vals), min = Math.min(...vals);
  const yMin = chart.yMin ?? (chart.type === "bar" ? 0 : Math.max(0, min - (max - min) * 0.25));
  const step = chart.yStep ?? niceStep((chart.yMax ?? max) - yMin);
  const yMax = chart.yMax ?? Math.ceil(max / step) * step;
  const lo = chart.yMin ?? Math.floor(yMin / step) * step;
  return { yMin: lo, yMax, step };
}

/** Split a category label into at most two lines. */
function wrap(label, max = 11) {
  const s = String(label);
  if (s.length <= max || !s.includes(" ")) return [s];
  const words = s.split(" ");
  let a = "";
  while (words.length && (a + " " + words[0]).trim().length <= Math.max(max, Math.ceil(s.length / 2))) a = (a + " " + words.shift()).trim();
  return [a || words.shift(), words.join(" ")].filter(Boolean);
}

function marker(type, x, y, color) {
  const r = 5.5;
  if (type === "square") return `<rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
  if (type === "triangle") return `<path d="M${x} ${y - r - 1} L${x + r + 1} ${y + r} L${x - r - 1} ${y + r} Z" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
  if (type === "diamond") return `<path d="M${x} ${y - r - 1} L${x + r + 1} ${y} L${x} ${y + r + 1} L${x - r - 1} ${y} Z" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
}

export function chartHTML(chart, { highlight = [], large = false } = {}) {
  const K = large ? 1.4 : 1;           // smartboard type scale
  const f = (n) => Math.round(n * K);
  if (!chart || !Array.isArray(chart.categories) || !Array.isArray(chart.series) || !chart.series.length) return "";
  const cats = chart.categories;
  const series = chart.series.slice(0, 4);
  const multi = series.length > 1;
  const unit = chart.unit || "";
  const showValues = chart.showValues !== false;
  const { yMin, yMax, step } = scale(chart);
  const longest = Math.max(...cats.map((c) => String(c).length));
  const twoLine = cats.length > 5 && longest > 8 || longest > 12;
  const PAD_L = f(74);
  const xLabelSpace = f(twoLine ? 44 : 26) + (chart.xLabel ? f(26) : 0);
  let legendRows = 1;
  if (multi) { let lx = f(74); series.forEach((s) => { const w = f(26 + 16 + String(s.name || "").length * 8.2 + 22); if (lx > f(74) && lx + w - f(22) > W - PAD_R) { legendRows++; lx = f(74); } lx += w; }); }
  const legendH = multi ? f(30) + (legendRows - 1) * f(24) : 0;
  const top = PAD_T + legendH;
  const H = top + PLOT_H + xLabelSpace + 10;
  const plotW = W - PAD_L - PAD_R;
  const y = (v) => top + PLOT_H - ((v - yMin) / (yMax - yMin)) * PLOT_H;
  const band = plotW / cats.length;
  const hl = new Set((highlight || []).map(String));
  const dim = (c) => hl.size && !hl.has(String(c));
  const fs = f(cats.length > 9 ? (large ? 11 : 13) : 15);

  let g = "";
  // grid + y ticks
  for (let v = yMin; v <= yMax + 1e-9; v += step) {
    const yy = y(v).toFixed(1);
    g += `<line x1="${PAD_L}" x2="${W - PAD_R}" y1="${yy}" y2="${yy}" stroke="#e1e4ea" stroke-width="1"/>`;
    g += `<text x="${PAD_L - 10}" y="${yy}" dy="5" text-anchor="end" font-size="${f(14)}" fill="#44506a">${escapeHTML(fmtNum(Math.round(v * 1000) / 1000, unit))}</text>`;
  }
  // highlight bands
  cats.forEach((c, i) => {
    if (hl.has(String(c))) g += `<rect x="${PAD_L + i * band + 2}" y="${top - 6}" width="${band - 4}" height="${PLOT_H + 6}" fill="#fbe9b7" opacity=".55" rx="6"/>`;
  });
  // axes
  g += `<line x1="${PAD_L}" x2="${W - PAD_R}" y1="${y(yMin)}" y2="${y(yMin)}" stroke="#44506a" stroke-width="1.5"/>`;
  g += `<line x1="${PAD_L}" x2="${PAD_L}" y1="${top}" y2="${y(yMin)}" stroke="#44506a" stroke-width="1.5"/>`;

  if (chart.type === "bar") {
    const groupW = band * (multi ? 0.8 : 0.62);
    const bw = groupW / series.length;
    cats.forEach((c, i) => {
      const gx = PAD_L + i * band + (band - groupW) / 2;
      series.forEach((s, k) => {
        const v = s.values[i];
        if (typeof v !== "number") return;
        const x = gx + k * bw, yy = y(v), h = y(yMin) - yy;
        const fill = k === 2 ? "url(#hatch)" : COLORS[k];
        g += `<rect x="${(x + 1.5).toFixed(1)}" y="${yy.toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${Math.max(h, 0).toFixed(1)}" fill="${fill}" ${k === 2 ? `stroke="${COLORS[2]}" stroke-width="1.5"` : ""} opacity="${dim(c) ? 0.35 : 1}" rx="2"><title>${escapeHTML(`${s.name ? s.name + " — " : ""}${c}: ${fmtNum(v, unit)}`)}</title></rect>`;
        if (showValues) g += `<text x="${(x + bw / 2).toFixed(1)}" y="${(yy - 7).toFixed(1)}" text-anchor="middle" font-size="${f(series.length > 2 || bw < 30 ? 12 : 14)}" font-weight="700" fill="#1a2233" opacity="${dim(c) ? 0.45 : 1}">${escapeHTML(fmtNum(v, unit))}</text>`;
      });
    });
  } else {
    const px = (i) => PAD_L + i * band + band / 2;
    series.forEach((s, k) => {
      const pts = s.values.map((v, i) => (typeof v === "number" ? `${px(i).toFixed(1)},${y(v).toFixed(1)}` : null)).filter(Boolean);
      g += `<polyline points="${pts.join(" ")}" fill="none" stroke="${COLORS[k]}" stroke-width="3" ${k === 1 ? 'stroke-dasharray="9 5"' : ""} stroke-linejoin="round"/>`;
    });
    series.forEach((s, k) => {
      s.values.forEach((v, i) => {
        if (typeof v !== "number") return;
        const c = cats[i];
        g += `<g opacity="${dim(c) ? 0.4 : 1}">${marker(MARKERS[k], px(i), y(v), COLORS[k])}<title>${escapeHTML(`${s.name ? s.name + " — " : ""}${c}: ${fmtNum(v, unit)}`)}</title></g>`;
        if (showValues) {
          // place the higher series' label above its point and the lower series' label below
          const others = series.filter((_, j) => j !== k).map((o) => o.values[i]).filter((x) => typeof x === "number");
          const below = multi && others.some((o) => o > v || (o === v && k > 0));
          const ty = below ? y(v) + f(24) : y(v) - f(12);
          g += `<text x="${px(i).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="${f(cats.length > 9 ? (large ? 10 : 12) : 14)}" font-weight="700" fill="${COLORS[k] === "#B8964A" ? "#75591d" : COLORS[k]}" opacity="${dim(c) ? 0.45 : 1}" paint-order="stroke" stroke="#fff" stroke-width="4">${escapeHTML(fmtNum(v, unit))}</text>`;
        }
      });
    });
  }
  // x labels
  cats.forEach((c, i) => {
    const lines = twoLine ? wrap(c) : [String(c)];
    const cx = PAD_L + i * band + band / 2;
    g += `<text x="${cx.toFixed(1)}" y="${y(yMin) + f(22)}" text-anchor="middle" font-size="${fs}" font-weight="${hl.has(String(c)) ? 700 : 500}" fill="#1a2233">${lines.map((l, j) => `<tspan x="${cx.toFixed(1)}" dy="${j ? f(17) : 0}">${escapeHTML(l)}</tspan>`).join("")}</text>`;
  });
  if (chart.xLabel) g += `<text x="${PAD_L + plotW / 2}" y="${H - 8}" text-anchor="middle" font-size="${f(14)}" font-weight="600" fill="#44506a">${escapeHTML(chart.xLabel)}</text>`;
  if (chart.yLabel) g += `<text transform="translate(${f(17)} ${top + PLOT_H / 2}) rotate(-90)" text-anchor="middle" font-size="${f(14)}" font-weight="600" fill="#44506a">${escapeHTML(chart.yLabel)}</text>`;
  // legend (wraps onto extra rows when it would overflow)
  if (multi) {
    let lx = PAD_L, ly = 0;
    series.forEach((s, k) => {
      const w = f(26 + 16 + String(s.name || "").length * 8.2 + 22);
      if (lx > PAD_L && lx + w - f(22) > W - PAD_R) { lx = PAD_L; ly += f(24); }
      const sw = chart.type === "bar"
        ? `<rect x="${lx}" y="${ly + f(6)}" width="${f(16)}" height="${f(16)}" rx="2" fill="${k === 2 ? "url(#hatch)" : COLORS[k]}" ${k === 2 ? `stroke="${COLORS[2]}" stroke-width="1.5"` : ""}/>`
        : `<line x1="${lx - 2}" x2="${lx + f(20)}" y1="${ly + f(14)}" y2="${ly + f(14)}" stroke="${COLORS[k]}" stroke-width="3" ${k === 1 ? 'stroke-dasharray="7 4"' : ""}/>${marker(MARKERS[k], lx + f(9), ly + f(14), COLORS[k])}`;
      g += `${sw}<text x="${lx + f(26)}" y="${ly + f(19)}" font-size="${f(14)}" font-weight="600" fill="#1a2233">${escapeHTML(s.name || `Series ${k + 1}`)}</text>`;
      lx += w;
    });
  }

  const label = `${chart.type === "bar" ? "Bar chart" : "Line graph"}: ${chart.title || ""}`;
  const svg = `<svg class="q-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHTML(label)}. Data values are listed in the table that follows." preserveAspectRatio="xMidYMid meet">
    <defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#e7f4f2"/><line x1="0" y1="0" x2="0" y2="7" stroke="#0D6B63" stroke-width="3"/></pattern></defs>${g}</svg>`;

  const table = `<table class="data-table chart-table-inner"><caption class="sr-only">${escapeHTML(chart.title || "Chart data")}</caption>
    <thead><tr><th scope="col">${escapeHTML(chart.xLabel || "")}</th>${series.map((s) => `<th scope="col">${escapeHTML(s.name || chart.yLabel || "Value")}</th>`).join("")}</tr></thead>
    <tbody>${cats.map((c, i) => `<tr><th scope="row">${escapeHTML(c)}</th>${series.map((s) => `<td>${escapeHTML(fmtNum(s.values[i], unit))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

  return `<figure class="q-chart">
    ${chart.title ? `<figcaption class="q-chart-title">${escapeHTML(chart.title)}</figcaption>` : ""}
    ${svg}
    ${chart.note ? `<div class="q-chart-note">${escapeHTML(chart.note)}</div>` : ""}
    <button type="button" class="chart-toggle no-print" data-chart-toggle aria-expanded="false">Show data table</button>
    <div class="chart-data">${table}</div>
  </figure>`;
}

/** Validation used by validate.js (returns list of error strings). */
export function chartErrors(chart) {
  const e = [];
  if (!chart || typeof chart !== "object") return ["Chart must be an object."];
  if (!["bar", "line"].includes(chart.type)) e.push('Chart type must be "bar" or "line".');
  if (!Array.isArray(chart.categories) || !chart.categories.length) e.push("Chart needs a non-empty categories array.");
  if (!Array.isArray(chart.series) || !chart.series.length || chart.series.length > 4) e.push("Chart needs 1–4 series.");
  (chart.series || []).forEach((s, i) => {
    if (!Array.isArray(s.values) || s.values.length !== (chart.categories || []).length) e.push(`Chart series ${i + 1} must have one value per category.`);
    else if (s.values.some((v) => v !== null && typeof v !== "number")) e.push(`Chart series ${i + 1} contains a non-numeric value.`);
    if (chart.series.length > 1 && !s.name) e.push(`Chart series ${i + 1} needs a name for the legend.`);
  });
  const vals = (chart.series || []).flatMap((s) => s.values || []).filter((v) => typeof v === "number");
  if (chart.yMax != null && vals.some((v) => v > chart.yMax)) e.push("A chart value is larger than yMax.");
  if (chart.yMin != null && vals.some((v) => v < chart.yMin)) e.push("A chart value is smaller than yMin.");
  return e;
}
