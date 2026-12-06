# NVS SAT & GAT Learning Hub

**New Vision Schools · English Department · Grades 10–12**
*Prepare. Practice. Excel.*

A static web application for SAT Reading and Writing and GAT Verbal Reasoning preparation. It provides ready-to-teach smartboard lessons (Classroom Mode) and self-paced student practice with no student accounts.

> **Production release 1.1.0 (December 2026).** Live usability corrections after hands-on testing of the deployed site: larger school logo and a responsive header, Question Bank removed from the main navigation (the engine and `#/bank` route remain), interactive answer selection in Classroom Mode and Expert Modeling, and dedicated weekly and skill practice sets opened directly from lessons, the Academies and Strategy Essentials. See [`docs/UPDATE-NOTES-1.1.md`](docs/UPDATE-NOTES-1.1.md). For a first installation follow **[`docs/DEPLOYMENT-FRESH-INSTALL.md`](docs/DEPLOYMENT-FRESH-INSTALL.md)**. The seven-week program, four supplementary SAT Strategy Essentials modules and six unofficial mini-mock assessments are included. Every week has a ready-to-teach Classroom Mode lesson and full SAT and GAT practice:
> - **Week 1:** SAT Central Ideas and Details · GAT Main Ideas and Supporting Details
> - **Week 2:** SAT Command of Evidence: Textual · GAT Reading Inference
> - **Week 3:** SAT Command of Evidence: Quantitative (tables, bar charts and line graphs) · GAT Advanced Reading Comprehension
> - **Week 4:** SAT Text Structure and Purpose · GAT Advanced Verbal Analogies
> - **Week 5:** SAT Rhetorical Synthesis · GAT Advanced Sentence Completion
> - **Week 6:** SAT Boundaries · GAT Contextual Error
> - **Week 7:** SAT Form, Structure, and Sense · GAT Odd One Out and Mixed Verbal Reasoning (cumulative review of all five GAT formats)
>
> - **SAT Strategy Essentials** (self-paced, supplementary, not part of the weekly roadmap): Inferences · Words in Context · Cross-Text Connections · Transitions
> - **Exam Simulator:** SAT Mini-Mocks 1–3 and GAT Mini-Mocks 1–3, 20 unseen questions each, timed by default with an untimed option
>
> All 11 official SAT Reading and Writing skills are now taught and sampled in every SAT mini-mock. The GAT Academy follows the four official ETEC verbal domains (see [GAT academic alignment](docs/GAT-ACADEMIC-ALIGNMENT.md)). See the [coverage matrix](docs/AUDIT-PHASE5.md).

---

## Start here

| You are… | Read |
|---|---|
| The administrator installing the Hub for the first time | [`docs/DEPLOYMENT-FRESH-INSTALL.md`](docs/DEPLOYMENT-FRESH-INSTALL.md): one sequential guide covering GitHub, Pages, Supabase, SQL, admin sign-in, `js/config.js`, content upload and live checks |
| The administrator after installation | [`docs/ADMIN-USER-GUIDE.md`](docs/ADMIN-USER-GUIDE.md) |
| A teacher | [`docs/TEACHER-QUICK-START.md`](docs/TEACHER-QUICK-START.md) |
| Reviewing quality | [`docs/FINAL-RELEASE-REPORT.md`](docs/FINAL-RELEASE-REPORT.md), [`docs/ACADEMIC-REVIEW-FINAL.md`](docs/ACADEMIC-REVIEW-FINAL.md), [`docs/TECHNICAL-TEST-REPORT-FINAL.md`](docs/TECHNICAL-TEST-REPORT-FINAL.md) |

**The only file you edit to connect Supabase is `js/config.js`**, and only two values: `SUPABASE_URL` (your Project URL) and `SUPABASE_ANON_KEY` (your **Publishable key**, `sb_publishable_…`, or the legacy anon public key). Never a Secret or service_role key.

---

## What is included

| Area | Current state |
|---|---|
| Homepage, navigation, visual identity | Complete |
| Classroom Mode (5-stage full-screen lessons, selectable answers, teacher panel, presenter window) | Complete · all 7 weeks populated |
| SAT Academy / GAT Academy (by domain, skill and week) | Complete · all 7 weeks; skills list their questions across weeks (e.g. Verbal Analogy: Weeks 4 and 7); GAT organized by the four official ETEC domains with weights |
| SAT Strategy Essentials (supplementary) | Complete · 4 self-paced modules, each with a strategy guide, 2 interactive expert models, 10 practice questions (3F/4I/3A), recap and traps; separate completion tracking |
| Expert Modeling library (predict an answer, then progressive walkthroughs with highlighting) | Complete · 36 walkthroughs (28 weekly + 8 Strategy Essentials) |
| Question Bank (filters, feedback, bookmarks, resume) | Complete · 210 SAT + 210 GAT independent, 35 + 35 guided |
| Quantitative charts (bar and line graphs, accessible data tables) | Complete · added in Phase 2 |
| Question formats: standard, word-pair analogy, single/double-blank completion, research notes, underlined portions, Odd One Out, four-bold contextual error, SAT conventions (blank with replacement segments) | Complete · all formats in use; tested in Classroom, practice, modeling, notebook, simulator, print and the Content Portal |
| Smart Error Notebook + Bookmarks | Complete |
| Exam Simulator | Complete · 6 unofficial mini-mocks (3 SAT, 3 GAT × 20 questions); persisted deadline, untimed option, flags, navigator, split-pane passages, auto-submit; report by domain, skill and difficulty with first-attempt/retake distinction, recommendations and full answer review |
| My Performance dashboard (local storage) | Complete · seven-week, Strategy Essentials and simulator results kept separate |
| Printable worksheets and answer keys (A4) | Complete · weeks, Essentials modules and mini-mock booklets/keys |
| Content Management Portal (`/admin/`) | Complete · needs Supabase; assessment editor (reorder, duration, publish, preview, distribution check, export) and module editor |
| Admin Analytics dashboard (`/admin/analytics.html`) | Complete · needs Supabase |
| Supabase SQL, RLS policies, validated analytics intake | Complete |

### Academic content: 714 active questions

| Component | Count |
|---|---|
| Diagnostic (1 per week per pathway) | 14 |
| Expert-modeled, weekly (2 per week per pathway) | 28 |
| Guided practice | 70 |
| Independent practice (30 per week per pathway, 10 F / 10 I / 10 A) | 420 |
| Exit challenge | 14 |
| SAT Strategy Essentials expert models (2 × 4 modules) | 8 |
| SAT Strategy Essentials practice (10 × 4 modules) | 40 |
| SAT simulator (3 mini-mocks × 20) | 60 |
| GAT simulator (3 mini-mocks × 20) | 60 |
| **Total active questions** | **714** |

The 12 Phase 1 demonstration questions and their two demonstration assessments were retired in Phase 5. They are kept in `content/retired/` so earlier results and notebook entries still display; they are not in the active bank and do not appear in the simulator.

**Mini-mock distribution (platform rules, not official allocations).** SAT: Information and Ideas 5, Craft and Structure 6, Expression of Ideas 4, Standard English Conventions 5; all 11 skills in every mock; order Craft and Structure → Information and Ideas → Conventions → Expression of Ideas; 24 minutes default. GAT: Reading Comprehension 8 (one long and three short passages), Verbal Analogies 4, Contextual Error 4, Sentence Completion 2 (one single, one double blank), Odd One Out 2; order Analogies → Odd One Out → Completion → Contextual Error → Reading; 20 minutes default (a platform choice, not an ETEC timing). Each mock has 5 Foundation, 10 Intermediate and 5 Advanced questions and five of each answer letter. Results are raw scores; no scaled score is calculated or predicted.

- **Week 6 SAT** uses the authentic Digital SAT conventions format: one blank in the text, choices are complete replacement segments, and the validator rejects any choice that repeats the word before or after the blank or doubles punctuation. **Week 6 GAT** has exactly four bold candidates per sentence; every item names a replacement word and covers all 12 ETEC contextual-error concepts.
- **Week 7 SAT** spreads Form, Structure, and Sense across nine concept groups (subject–verb agreement is 8 of 39). **Week 7 GAT** teaches Odd One Out (14 items, each with a recorded ambiguity review) and reviews all five GAT formats: 10 Odd One Out, 8 Reading Comprehension, 4 Analogy, 4 Completion and 4 Contextual Error. Every review question keeps its real domain and skill, so analytics and My Performance report by skill. The eight reading questions target the gaps found in Phase 3: opposite meaning, pronoun/demonstrative reference, vocabulary in context, relationships and attitude.
- Earlier weeks: Week 3 SAT has 21 charts from fictional, labelled datasets (verified by `tools/verify-quantitative.js`); Week 4 SAT underlines exactly one portion in every function question; Week 5 SAT labels its fictional research scenarios.

Every question has four choices, one correct answer, an explanation, analysis of every distractor, a transferable strategy and, where relevant, evidence phrases for highlighting.

---

## Folder structure

```
index.html                 Public site (single-page app, hash routing)
admin/index.html           Content Management Portal (administrator sign-in)
admin/analytics.html       Admin Analytics dashboard
assets/css/                main.css · classroom.css · print.css
assets/fonts/              Self-hosted Inter + Source Serif 4 (OFL)
assets/img/nvs-logo.jpg    School logo
content/                   Bundled academic content (JSON)
  manifest.json            Lists every content file to load
  taxonomy.json            SAT domains/skills and GAT categories
  curriculum.json          7-week roadmap (configurable)
  lessons/week-01.json     Classroom lesson definition
  lessons/week-02.json … week-07.json
  questions/week-0N-*.json Weeks 1–7 SAT and GAT questions + passages
  questions/sat-essentials.json  SAT Strategy Essentials (8 models + 40 practice)
  modules/odd-one-out.json Odd One Out instruction module (single source for the Week 7 GAT instruction)
  modules/sat-*.json       The four SAT Strategy Essentials modules
  simulator/sat-minimocks.json, gat-minimocks.json   The six mini-mocks (questions, passages, assessments)
  retired/simulator-demo.json   Retired Phase 1 demonstration (history only)
js/
  app.js                   Shell + router
  config.js                ← the ONLY file to edit: Supabase Project URL + Publishable key
  core/                    content loader, local progress store, validation, mini-mock distribution rules, sanitizing, UI helpers
  engines/                 classroom presenter, practice engine, question rendering, chart.js (SVG charts)
  pages/                   one module per page
  services/                Supabase REST access, anonymous analytics
  admin/                   portal, analytics dashboard, auth gate
supabase/                  00_fresh_install (all-in-one) · 01_schema · 02_security_rls · 03_functions · 04_seed_reference · 05_phase3_gat_alignment · 06_phase4_weeks_6_7 · 07_phase5_simulator_essentials
templates/                 JSON + CSV import templates, lesson template
tools/                     validate-content.js, verify-quantitative.js, audit-phase3.js, audit-phase4.js, audit-phase5.js, make-templates.js
docs/                      Setup, deployment, user and testing guides
```

There is **no build step** and no framework. Plain HTML, CSS and JavaScript modules.

## Quick start (local preview)

JavaScript modules need a web server (opening `index.html` directly from disk will not work):

```bash
cd nvs-sat-gat-hub
python3 -m http.server 8080
# open http://localhost:8080
```

The site runs fully on bundled content. Analytics and the admin portal stay inactive until Supabase is configured.

The automated test suites used during development (Playwright, PostgreSQL) are not part of the production package; they are supplied separately as `nvs-sat-gat-hub-qa-tests.zip`.

## Database scripts

Run **`supabase/00_fresh_install.sql`** once in a new Supabase project (Deployment guide, Step 5), **or** the seven numbered files `01` → `07` in order; both give an identical database. All scripts are safe to re-run. The numbered files are kept for reference and for databases created from earlier development builds.

## Guides

**Setup and use**
1. [Fresh-install deployment guide](docs/DEPLOYMENT-FRESH-INSTALL.md) ← start here
2. [Administrator user guide](docs/ADMIN-USER-GUIDE.md)
3. [Teacher quick start](docs/TEACHER-QUICK-START.md) and [Classroom Mode teacher guide](docs/CLASSROOM-MODE-GUIDE.md)
4. [Content management user guide](docs/CONTENT-MANAGEMENT-GUIDE.md) (every portal field)
5. Reference: [GitHub Pages details](docs/DEPLOYMENT-GITHUB-PAGES.md), [Supabase and security model](docs/SUPABASE-SETUP.md), [Administrator authentication](docs/ADMIN-AUTH-SETUP.md)

**Content**
6. [Adding new academic content batches](docs/ADDING-CONTENT-BATCHES.md) and [content data schema](docs/CONTENT-SCHEMA.md)
7. [GAT academic alignment](docs/GAT-ACADEMIC-ALIGNMENT.md)

**Quality reports**
8. [Final release report](docs/FINAL-RELEASE-REPORT.md)
9. [Final academic review](docs/ACADEMIC-REVIEW-FINAL.md)
10. [Final technical test report](docs/TECHNICAL-TEST-REPORT-FINAL.md) and [testing checklist](docs/TESTING-CHECKLIST.md)
11. Development history: Phase 5 [report](docs/DEVELOPMENT-REPORT-PHASE5.md) and [audit](docs/AUDIT-PHASE5.md); Phase 4 [report](docs/DEVELOPMENT-REPORT-PHASE4.md) and [audit](docs/AUDIT-PHASE4.md); Phase 3 [report](docs/DEVELOPMENT-REPORT-PHASE3.md) and [audit](docs/AUDIT-PHASE3.md)

## Validate content before publishing

```bash
node tools/validate-content.js
```

This checks schema (including chart data), unique IDs, answer keys, that every highlight phrase exists in its passage, that chart highlights name real categories, that lessons reference real questions, and that no question is duplicated. It also prints counts and the answer-position balance.

```bash
node tools/verify-quantitative.js
```

This recomputes every comparison, difference, sum and trend used in the Week 3 quantitative questions. It also confirms that each number appearing in a choice or explanation comes from that question's data.

```bash
node tools/audit-phase3.js --md docs/AUDIT-PHASE3.md
```

The Phase 3 audit runs: set structure, analogy relationships and direction, single/double-blank distribution, rhetorical-synthesis goals and answer length, underline integrity, lesson references, taxonomy alignment and the Weeks 1–3 GAT concept coverage report.

The validator also checks every question format: analogy pairs and “word : word” choices, blank counts and “first — second” double-blank choices, exactly one underline for “underlined” stems, exactly four bold words matching the choices for contextual errors, and notes plus a goal for research-notes questions. For SAT `conventions` items it checks the single blank, the authentic stem, and that no choice repeats the word next to the blank, begins with punctuation or doubles a punctuation mark.

```bash
node tools/audit-phase4.js --md docs/AUDIT-PHASE4.md
```

This runs the Phase 4 audits (SAT Boundaries, SAT Form/Structure/Sense, GAT Contextual Error, Odd One Out ambiguity review, Week 7 cumulative distribution) and the consolidated seven-week audit.

```bash
node tools/audit-phase5.js --md docs/AUDIT-PHASE5.md
```

The Phase 5 audit checks the 714 totals and 36 models, the demo retirement, the four Essentials modules (structure, difficulty, Text 1/Text 2, the nine transition relationships), each mini-mock's distribution, order, difficulty and answer balance, GAT reading coverage, originality against the weekly bank and between mocks, Contextual Error and Odd One Out rules, and recomputes the three quantitative items. It also prints every grammar option inserted into its sentence for human review and writes the coverage matrix.

## Academic integrity

All passages and questions are original SAT-style and GAT-style practice materials written for New Vision Schools. They are not official materials and are not affiliated with or endorsed by College Board, Qiyas or ETEC. The GAT domain names and weights follow the ETEC General Aptitude Test English-language guide as supplied by the platform administrator; no official sample question is reproduced. Simulator results are raw practice scores from unofficial, domain-balanced mini-mocks; they are not full-length or official examinations. No scaled score is calculated, claimed or predicted. The simulator is a client-side practice tool and is not a secure high-stakes testing system.

## Privacy summary

There are no student accounts. Progress is stored in the browser's local storage on that device only. Optional anonymous analytics use a random browser identifier, plus an optional grade and section; no names, emails or phone numbers are collected. Classroom Mode is excluded from analytics. The full notice is on the site at `#/privacy`.

## Release history
- **1.1.0 — Live usability corrections (Dec 2026):** school logo enlarged with a gold-framed tile and a header that switches to a menu instead of overlapping the title (tested 375–1920 px, including 1366 × 768); Question Bank removed from the primary navigation (route, filters, admin tools and links kept); Classroom Mode answers selectable by mouse, touch, smartboard and keyboard on every Diagnostic, Expert Modeling, Guided and Exit slide, with Reveal answer, Show explanation, Reset selection and Hide; standalone Expert Modeling lets students predict and change an answer before the walkthrough; Classroom paths, Academy weeks and skills, and Strategy Essentials open dedicated practice sets (`#/practice-set`) with return-to-lesson/module controls; router race that could leave two lesson overlays open fixed. No content, database or analytics changes.
- **1.0.0 — Production release (Phase 6, Dec 2026):** final academic review of all 714 questions (12 items corrected, no IDs or answer letters changed; see the academic review); classroom readiness fixes (two-panel scrolling for long passages, all slide text ≥ 18 px, slide-scaled tables, ↓/↑ scrolling, no-device note on the path slide); responsive padding and simulator-bar fixes; support for Supabase Publishable keys and refusal of secret keys; database hardening (explicit function privilege revokes); `supabase/00_fresh_install.sql`; fresh-install, administrator and teacher guides; final reports.
- **Phase 5 (Dec 2026):** SAT Strategy Essentials (4 supplementary modules: 8 expert models, 40 practice questions) and the final Exam Simulator (SAT and GAT Mini-Mocks 1–3, 120 unseen questions, 12 passages) added; 714 active questions. Demonstration items retired to `content/retired/`. Simulator rebuilt: SAT/GAT cards with real attempt history, timed/untimed start, persisted deadline, resume after refresh, cross-tab and duplicate-submission guards, split-pane passages, full report (domain, skill, difficulty, first attempt vs retake, recommendations, answer review with bookmarks). Simulator and Essentials kept out of weekly statistics. Analytics: abandon events, timed/untimed, raw score, unanswered, duration, first/retake, per-assessment, domain/skill and Essentials metrics (`07_phase5_simulator_essentials.sql`); Admin Dashboard and CSV updated. Content Portal: assessment editor (reorder, duration, publish/unpublish, preview, distribution validation, export) and module editor; CSV `module`/`assessment` columns. Academy, Question Bank, Expert Modeling, Notebook, Performance and Printables support Essentials and mini-mocks. Audit fixes: one mini-mock reading passage replaced because its topic repeated a Week 1 item; one grammar item rewritten because two options were defensible. Added `tools/audit-phase5.js`, `js/core/distribution.js`, Phase 5 browser, analytics and migration tests.
- **Phase 4 (Dec 2026):** Weeks 6 and 7 developed (156 new questions, 5 passages, 2 lessons; 558 total); all seven weeks ready. New `conventions` format for Digital SAT Standard English Conventions items, with validator checks for duplicated words, doubled punctuation and case-sensitive choices. Labelled clause annotations in modeling steps (independent clause, dependent element, subject/verb/antecedent). Contextual-error items carry `concept` and `replacement`; Odd One Out uses the official stem and the module now feeds the Week 7 instruction. Academy skill rows count questions across weeks and link to “Practice all”; SAT skills outside the program are labelled. Classroom: Odd One Out 2 × 2 grid; long lesson titles truncate. Content Portal: concept/replacement fields; question list raised from 500 to 1,500 rows. Two ambiguous Odd One Out sets and one ambiguous contextual-error item were rewritten after audit; six topics that repeated earlier weeks were replaced. Added `tools/audit-phase4.js`, `supabase/06_phase4_weeks_6_7.sql`, coverage matrix.
- **Phase 3 (Dec 2026):** Weeks 4 and 5 fully developed (156 new questions, 2 new lessons; 402 total). GAT taxonomy aligned to the four official ETEC verbal domains with full-test weights (Verbal Analogies 17%, Sentence Completion 7%, Contextual Error 10%, Reading Comprehension 21%); legacy groupings removed without changing any question ID. Odd One Out added as an unweighted practice format with a ready instruction module (practice set planned for Week 7). New safe markup parser (bold, italic, underline and blanks that never collide). New formats in every view and in print: analogy pair box, double blanks, research notes with goal box, underlined portions, Odd One Out grid, four-bold contextual error. Validator, CSV/JSON templates, Content Portal editor (format, pair, blanks, relationship, notes, goal) and Supabase migration updated. Added `tools/audit-phase3.js`.
- **Phase 2 (Dec 2026):** Weeks 2 and 3 fully developed (156 new questions, 2 new lessons). Added an accessible SVG chart engine (bar and line graphs with value labels, legends, evidence highlighting, large-type smartboard mode, data tables for screen readers and mobile, and print support). Added chart fields to the validator and the Content Portal editor. Curriculum Weeks 2–3 set to *ready*. Classroom slides now show the current walkthrough step above the answer choices. Muted (non-answer) choices on revealed slides now meet contrast requirements.
- **Phase 1 (Dec 2026):** Platform, Week 1, simulator demonstration, admin portal, analytics and Supabase security.
