import { setTitle } from "../core/ui.js";
import { icon } from "../core/icons.js";

export function render(el) {
  setTitle("Privacy & Disclaimer");
  el.innerHTML = `<div class="container page" style="max-width:860px">
    <div class="page-head"><span class="eyebrow">${icon("shield", "icon-sm")} Privacy &amp; Disclaimer</span><h1>Privacy notice</h1>
      <p class="lead">The Learning Hub is designed to work without accounts and to collect as little information as possible.</p></div>
    <div class="card stack">
      <section><h2 class="h3">Your progress stays on your browser</h2><p>Your answers, Error Notebook, bookmarks and simulator results are saved in your browser’s local storage on this device. They are not uploaded and do not synchronize to other devices. You can delete them at any time from <a href="#/performance">My Performance → Reset local progress</a>, or by clearing your browser data.</p></section>
      <section><h2 class="h3">Anonymous usage statistics</h2><p>To help the English Department improve the Hub, the site may send anonymous engagement records to the school’s database: which questions were attempted, whether they were answered correctly, the exam, week, skill and difficulty, simulator completions, and an estimate of active learning time (counted only while you are actively using the page).</p>
        <p>These records are linked to a random identifier created by your browser — not to your name. Because one student may use several browsers, and one browser may be shared, these identifiers are never treated as verified student counts.</p>
        <p>You may optionally choose your grade (10, 11 or 12) and section (Boys or Girls). This is entirely optional and can be left blank.</p></section>
      <section><h2 class="h3">What we never collect</h2><p>No names, email addresses, telephone numbers, passwords, free-text answers, location, camera or microphone data. There is no login for students, no advertising and no third-party tracking.</p></section>
      <section><h2 class="h3">Classroom Mode</h2><p>Lessons projected in Classroom Mode are excluded from all usage statistics.</p></section>
    </div>
    <h2 style="margin-top:36px">Independent educational resource</h2>
    <div class="card"><p>The NVS SAT &amp; GAT Learning Hub is produced by the New Vision Schools English Department for its students. All passages and questions are original SAT-style and GAT-style practice materials. They are not official examination materials and are not affiliated with, endorsed by, or produced by College Board (owner of the SAT®), Qiyas, or the Education and Training Evaluation Commission (ETEC). SAT® is a trademark registered by College Board, which is not affiliated with this resource.</p>
      <p style="margin:0">Exam Simulator results are raw practice scores only and are never presented as official or scaled SAT or GAT scores. Factual statements in practice passages are simplified for educational purposes.</p></div>
  </div>`;
}
