import { content } from "../core/content.js";
import { setTitle } from "../core/ui.js";
import { escapeHTML } from "../core/sanitize.js";
import { icon } from "../core/icons.js";

export function render(el) {
  setTitle("");
  const weeks = content.curriculum();
  const firstReady = weeks.find((w) => w.status === "ready")?.week || 1;
  const counts = {
    sat: content.questions({ exam: "SAT", bank: "independent" }).length,
    gat: content.questions({ exam: "GAT", bank: "independent" }).length,
  };

  const sections = [
    { href: "#/sat", icon: "book", cls: "sat", title: "SAT Academy", body: "Reading and Writing skills organized by the four official SAT domains, with weekly instruction and practice." },
    { href: "#/gat", icon: "compass", cls: "gat", title: "GAT Academy", body: "A dedicated Verbal Reasoning pathway: reading comprehension, analogy, sentence completion and contextual errors." },
    { href: "#/modeling", icon: "steps", cls: "gold", title: "Expert Modeling", body: "Step-by-step written walkthroughs that show how an expert reads, predicts and eliminates." },
    { href: "#/bank", icon: "layers", cls: "", title: "Question Bank", body: "Filter by exam, week, skill and difficulty. Immediate feedback and full distractor analysis." },
    { href: "#/simulator", icon: "clock", cls: "", title: "Exam Simulator", body: "Timed, unofficial practice assessments with review flags and a skill breakdown after submission." },
    { href: "#/performance", icon: "chart", cls: "", title: "My Performance", body: "Your accuracy by skill and difficulty, your Error Notebook and your bookmarks — saved on this browser." },
  ];

  el.innerHTML = `
  <section class="hero" aria-labelledby="hero-title">
    <div class="hero-inner">
      <div>
        <div class="hero-school">New Vision Schools</div>
        <h1 id="hero-title">SAT &amp; GAT <span>Learning Hub</span></h1>
        <p class="hero-tagline">Prepare. Practice. Excel.</p>
        <p class="hero-meta">English Department &nbsp;|&nbsp; Grades 10–12</p>
        <div class="row">
          <a class="btn btn-gold btn-lg" href="#/classroom/${firstReady}">${icon("presentation")} Launch Week ${firstReady} Lesson</a>
          <a class="btn btn-lg" style="color:#fff;border-color:rgba(255,255,255,.35)" href="#/bank">${icon("layers")} Start Practicing</a>
        </div>
      </div>
      <div class="hero-panel">
        <h2>Semester 2 Roadmap</h2>
        <table class="roadmap-mini">
          <thead><tr><th scope="col">Wk</th><th scope="col">SAT</th><th scope="col">GAT</th></tr></thead>
          <tbody>${weeks.map((w) => `<tr><td>${w.week}</td><td>${escapeHTML(w.sat.focus || w.sat.skill)}</td><td>${escapeHTML(w.gat.focus || w.gat.skill)}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </div>
  </section>

  <div class="container">
    <section class="classroom-feature" aria-labelledby="cm-title">
      <div class="classroom-card">
        <div class="cc-main">
          <span class="eyebrow">${icon("teacher", "icon-sm")} For teachers</span>
          <h2 id="cm-title" style="margin-top:8px">Classroom Mode</h2>
          <p class="muted">Select a week and launch a complete, full-screen lesson built for the smartboard — no slides to prepare and no student logins needed. Answers stay hidden until you reveal them.</p>
          <ul class="week-picker" aria-label="Choose a week">
            ${weeks.map((w) => `<li><a class="week-chip ${w.status === "ready" ? "ready" : ""}" href="#/classroom/${w.week}" aria-label="Week ${w.week}: ${w.status === "ready" ? "ready to teach" : "in content development"}">W${w.week}<small>${w.status === "ready" ? "Ready" : "In dev."}</small></a></li>`).join("")}
          </ul>
          <p class="tiny muted">Weeks marked “In dev.” show their planned focus; lesson slides appear once their content has been written and verified.</p>
          <div class="row" style="margin-top:14px">
            <a class="btn btn-primary" href="#/classroom">${icon("presentation")} Open Classroom Mode</a>
            <a class="btn btn-outline" href="#/print">${icon("printer")} Printable worksheets</a>
          </div>
        </div>
        <div class="cc-side">
          <h2 class="h3" style="font-size:1rem">Every lesson follows five stages</h2>
          <ol class="stage-list">
            <li>Diagnostic challenge &amp; learning objectives</li>
            <li>Expert modeling — two SAT and two GAT questions</li>
            <li>Guided practice — choose from a five-question bank per exam</li>
            <li>Independent practice — students choose their SAT or GAT path</li>
            <li>Performance review &amp; exit challenge</li>
          </ol>
        </div>
      </div>
    </section>

    <div class="section-title"><h2>Learn and practice</h2><span class="muted small">Week 1 bank: ${counts.sat} SAT and ${counts.gat} GAT practice questions</span></div>
    <div class="grid grid-3">
      ${sections.map((s) => `<a class="card card-link ${s.cls}" href="${s.href}"><div class="icon-tile ${s.cls}">${icon(s.icon)}</div><h2 class="h3">${s.title}</h2><p class="muted small">${s.body}</p><span class="card-cta">Open ${icon("arrowRight", "icon-sm")}</span></a>`).join("")}
    </div>

    <div class="section-title"><h2>How students should use the Hub</h2></div>
    <div class="grid grid-3">
      <div class="card"><h2 class="h3">${icon("target", "icon-sm")} Choose your level</h2><p class="muted small">Every week offers Foundation, Intermediate and Advanced questions. Pick any level regardless of your grade, and move up when you are consistently accurate.</p></div>
      <div class="card"><h2 class="h3">${icon("notebook", "icon-sm")} Learn from mistakes</h2><p class="muted small">Every incorrect answer goes to your Error Notebook automatically. Retry it later — corrected questions are marked, and your original attempt is kept.</p></div>
      <div class="card"><h2 class="h3">${icon("lock", "icon-sm")} No account needed</h2><p class="muted small">Your progress is stored only on this browser. Anonymous usage statistics help the English Department improve the Hub. <a href="#/privacy">Privacy notice</a>.</p></div>
    </div>

    <p class="disclaimer">The NVS SAT &amp; GAT Learning Hub is an independent educational resource of the New Vision Schools English Department. All practice questions are original SAT-style and GAT-style items. They are not official examination materials and are not affiliated with or endorsed by College Board, Qiyas, or the Education and Training Evaluation Commission (ETEC). Simulator results are unofficial and are not scaled scores.</p>
  </div>`;
}
