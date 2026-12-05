/**
 * Text safety utilities.
 * All academic content is treated as untrusted text. Strings are PARSED into plain
 * text plus a small set of style ranges, then rendered with escaping — no content is
 * ever inserted as raw HTML.
 *
 * Supported markers inside content strings:
 *   **bold**        boldfaced words (e.g. GAT contextual-error candidates)
 *   *italic*        titles, emphasis
 *   __underline__   SAT “underlined portion” questions
 *   ______          (4+ underscores) a sentence-completion blank — never treated as underline
 *   blank lines separate paragraphs; a single newline is a line break (poems)
 *   a paragraph that starts with "Text 1:" / "Text 2:" / "Passage 1:" / "Note:" gets a label
 */

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHTML = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
export const attr = escapeHTML;

/**
 * Parse markers into { text, styles: [{start,end,type}] } where type is
 * "b" | "i" | "u" | "blank". Positions refer to the returned plain text.
 */
export function parseMarkup(src) {
  const s = String(src ?? "");
  let text = "";
  const styles = [];
  let i = 0;
  const isWord = (c) => !!c && /[A-Za-z0-9]/.test(c);
  while (i < s.length) {
    // blank: 4 or more underscores
    const blank = /^_{4,}/.exec(s.slice(i));
    if (blank) {
      styles.push({ start: text.length, end: text.length + 6, type: "blank" });
      text += "______";
      i += blank[0].length;
      continue;
    }
    // **bold**
    if (s.startsWith("**", i)) {
      const j = s.indexOf("**", i + 2);
      if (j > i + 2 && !s.slice(i + 2, j).includes("\n\n")) {
        const inner = parseMarkup(s.slice(i + 2, j));
        const start = text.length;
        inner.styles.forEach((st) => styles.push({ ...st, start: st.start + start, end: st.end + start }));
        text += inner.text;
        styles.push({ start, end: text.length, type: "b" });
        i = j + 2;
        continue;
      }
    }
    // __underline__ (exactly two underscores, content without underscores)
    if (s.startsWith("__", i) && s[i + 2] !== "_") {
      const m = /^__([^_\n]+?)__(?!_)/.exec(s.slice(i));
      if (m) {
        const inner = parseMarkup(m[1]);
        const start = text.length;
        inner.styles.forEach((st) => styles.push({ ...st, start: st.start + start, end: st.end + start }));
        text += inner.text;
        styles.push({ start, end: text.length, type: "u" });
        i += m[0].length;
        continue;
      }
    }
    // *italic*
    if (s[i] === "*" && s[i + 1] !== "*" && s[i + 1] !== " " && !isWord(s[i - 1]) && s[i - 1] !== "*") {
      const m = /^\*([^*\n]+?)\*(?![A-Za-z0-9*])/.exec(s.slice(i));
      if (m) {
        const start = text.length;
        text += m[1];
        styles.push({ start, end: text.length, type: "i" });
        i += m[0].length;
        continue;
      }
    }
    text += s[i];
    i++;
  }
  return { text, styles };
}

/** Plain text with all markers removed (blanks kept as "______"). */
export const stripMarkup = (s) => parseMarkup(s).text;
export const plain = stripMarkup;

/** Structural facts used by validation (bold candidates, underlined portions, blanks). */
export function markupInfo(s) {
  const { text, styles } = parseMarkup(s);
  const seg = (t) => styles.filter((x) => x.type === t).sort((a, b) => a.start - b.start).map((x) => text.slice(x.start, x.end));
  return { text, bold: seg("b"), underline: seg("u"), blanks: styles.filter((x) => x.type === "blank").length };
}

function render(text, styles, marks) {
  const cuts = new Set([0, text.length]);
  [...styles, ...marks].forEach((r) => { cuts.add(r.start); cuts.add(r.end); });
  const pts = [...cuts].filter((p) => p >= 0 && p <= text.length).sort((a, b) => a - b);
  let out = "";
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    if (a === b) continue;
    const on = (t) => styles.some((r) => r.type === t && r.start <= a && r.end >= b);
    const cover = marks.filter((r) => r.start <= a && r.end >= b).sort((x, y) => (x.end - x.start) - (y.end - y.start));
    const marked = cover.length > 0;
    const mk = cover[0];
    let seg;
    if (on("blank")) {
      // render each blank once (it may be split by a highlight boundary)
      const r = styles.find((x) => x.type === "blank" && x.start <= a && x.end >= b);
      seg = r.start === a ? `<span class="blank"><span class="sr-only">blank</span></span>` : "";
    } else {
      seg = escapeHTML(text.slice(a, b)).replace(/\n/g, "<br>");
      if (on("u")) seg = `<u>${seg}</u>`;
      if (on("i")) seg = `<em>${seg}</em>`;
      if (on("b")) seg = `<strong>${seg}</strong>`;
    }
    if (marked && seg && mk.kind) {
      const tag = mk.start === a && mk.label ? `<span class="ann-tag">${escapeHTML(mk.label)}</span>` : "";
      out += `<mark class="ann ann-${mk.kind}">${tag}${seg}</mark>`;
    } else out += marked && seg ? `<mark>${seg}</mark>` : seg;
  }
  return out;
}

/** Escape + markup for a single string (stems, choices, explanations). */
export function rich(textWithMarkers) {
  const { text, styles } = parseMarkup(textWithMarkers);
  return render(text, styles, []);
}

/**
 * Highlight the first occurrence of each phrase. Phrases are matched against the
 * PLAIN text (write them without markers), so highlighting never breaks underline,
 * bold, italic or blank formatting.
 */
export function highlight(textWithMarkers, phrases = []) {
  const { text, styles } = parseMarkup(textWithMarkers);
  const marks = [];
  for (const raw of phrases || []) {
    const ph = phraseText(raw);
    if (!ph) continue;
    const at = text.indexOf(ph);
    if (at < 0) continue;
    const m = { start: at, end: at + ph.length };
    if (raw && typeof raw === "object" && ANN_KINDS.includes(raw.kind)) { m.kind = raw.kind; m.label = String(raw.label ?? ANN_LABELS[raw.kind] ?? ""); }
    marks.push(m);
  }
  return render(text, styles, marks);
}

/**
 * Annotation kinds for modeling steps. A highlight entry may be a plain phrase or
 * { text, kind: "ind" | "dep" | "key", label? } to show a coloured, labelled annotation
 * (independent clause, dependent element, key word such as a subject or antecedent).
 */
export const ANN_KINDS = ["ind", "dep", "key"];
const ANN_LABELS = { ind: "independent clause", dep: "dependent", key: "" };
export const phraseText = (p) => (p && typeof p === "object" ? String(p.text ?? "") : String(p ?? ""));

/** Render a passage as paragraphs, with optional highlighted phrases. */
export function passageHTML(text, phrases = []) {
  const paras = String(text ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return paras
    .map((p) => {
      let label = "";
      const m = p.match(/^(Text \d|Passage \d|Note):\s*/);
      if (m) {
        label = `<span class="text-label">${escapeHTML(m[1])}</span>`;
        p = p.slice(m[0].length);
      }
      return `<p>${label}${highlight(p, phrases)}</p>`;
    })
    .join("");
}

/** Allow only safe slugs/ids. */
export const safeId = (v) => String(v ?? "").replace(/[^A-Za-z0-9_\-.]/g, "");
