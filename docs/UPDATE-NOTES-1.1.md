# Update 1.1.0 — Live user experience corrections

**Date:** December 2026
**Applies to:** the deployed site at `https://new-vision-schools.github.io/NVS-SAT-GAT-Hub/` (release 1.0.0)
**Scope:** usability corrections only. **No academic content, question, lesson, module, assessment, database script or analytics change.** All 714 active questions, 7 lessons, 18 instructional modules and 6 mini-mocks are unchanged. Supabase does not need to be configured for these corrections; nothing in this update requires a database change.

---

## 1. How to apply the update

**Option A — patch (recommended):** unzip `nvs-sat-gat-hub-patch.zip`. In the GitHub repository, choose **Add file → Upload files** and drag in the **contents** of the `nvs-sat-gat-hub-patch` folder (the folders `assets`, `docs`, `js` and the files `index.html`, `README.md`, `package.json`). GitHub replaces files with the same path and adds the two new files. Click **Commit changes**.

**Option B — full site:** replace the repository contents with the contents of `nvs-sat-gat-hub-updated.zip`. **If you have since put Supabase values into `js/config.js`, keep your own copy of that file**: the full package ships with empty values. The patch does **not** contain `js/config.js`, so Option A never touches it.

After committing, wait 1–2 minutes, then press **Ctrl + Shift + R** (Windows) or **Cmd + Shift + R** (Mac) on the site. GitHub Pages lets browsers keep old files for up to 10 minutes, so students may see the previous version briefly.

**Files to delete:** none.

---

## 2. Files

### Modified (12)
| File | Change |
|---|---|
| `index.html` | Header uses the enlarged logo; **Question Bank removed from the main navigation**; accessible menu button |
| `assets/css/main.css` | New header layout (72 px logo tile, title 1.32 rem, compact menu panel); sticky offsets follow the header height; focused practice and prediction styles |
| `assets/css/classroom.css` | Selectable answer choices (selected, correct, class-choice-wrong states and labels); control bar fits at 1366 × 768; lesson cards no longer overflow on 320 px phones |
| `js/app.js` | Header fit check (switches to the menu whenever the full navigation would touch the title); menu closes on Esc or outside click; new `#/practice-set` route; navigation highlight follows the practice context; fix for a navigation race that could leave two lesson overlays open |
| `js/engines/classroom.js` | Answer selection by mouse, touch, smartboard and keyboard on every question slide; Reveal answer, Show explanation, Reset selection, Hide; SAT/GAT path cards open the week's practice set; lesson can start at a given slide |
| `js/pages/classroom.js` | `#/classroom/N?slide=S` reopens a lesson at the slide the teacher left (used by *Return to the lesson*) |
| `js/pages/modeling.js` | Students select and change a predicted answer; steps, reveal, explanation and distractor analysis unchanged; links back to the module and to practice of the same skill |
| `js/pages/academy.js` | Week, skill and Strategy Essentials practice buttons open focused practice sets instead of the Question Bank |
| `js/pages/bank.js` | Practice sessions opened from a lesson, Academy or module show *Return to …* and *Choose another level*; the Question Bank itself is unchanged |
| `docs/TEACHER-QUICK-START.md` | Selecting answers, new buttons, independent-practice flow |
| `docs/CLASSROOM-MODE-GUIDE.md` | Same, plus a section on interactive answer selection |
| `README.md`, `package.json` | Version 1.1.0 and release notes |

### New (3)
| File | Purpose |
|---|---|
| `js/pages/focus.js` | Dedicated practice-set screen (`#/practice-set`): one week, skill or Strategy Essentials module, with Foundation / Intermediate / Advanced options, progress, printable worksheet and a return control |
| `assets/img/nvs-logo-header.jpg` | The school logo with its built-in white margin trimmed, so the artwork fills the larger header tile. The artwork, colours and proportions are unchanged; the original `nvs-logo.jpg` is kept and still used elsewhere |
| `docs/UPDATE-NOTES-1.1.md` | This document |

---

## 3. Verified corrections

### 3.1 School branding and header
- Logo tile enlarged from 42 px to **72 px** on laptops and desktops (54 px on phones), framed in gold. Together with the trimmed image, the logo artwork is about **2.6 times larger** than before.
- The complete title **"SAT & GAT Learning Hub"** and **"NEW VISION SCHOOLS"** beneath it are always visible and never truncated. The brand block can no longer be squeezed.
- At **1366 × 768** the full six-item navigation sits beside the title with clear space; nothing overlaps.
- Whenever the navigation would not fit (below about 1245 px wide, or when the browser text size is enlarged), the header switches to a **Menu** button with a drop-down panel instead of squeezing or overlapping. The menu closes with Esc, an outside click or after choosing a page.
- Navy-and-gold branding unchanged.

### 3.2 Main navigation
Classroom Mode · SAT Academy · GAT Academy · Expert Modeling · Exam Simulator · My Performance.
The Question Bank page, `#/bank` route, filters, resume, Error Notebook links, performance recommendations, footer link and Content Portal tools all still work, so existing bookmarks and links are unaffected.

### 3.3 Classroom Mode: interactive answers
- Every Diagnostic Challenge, Expert Modeling, Guided Practice and Exit Challenge slide in all 7 lessons: choices are real buttons, selectable by **mouse, touch, smartboard pen, A–D keys, or Tab + Enter/Space**.
- The selection is outlined in gold and labelled **Selected**. It can be changed freely before the reveal. Selecting never reveals correctness and never changes the slide.
- Controls: **Show evidence · Reveal answer · Show explanation · Reset selection · Hide** (modeling slides: Previous step · Start walkthrough / Next step · Reveal answer / Show explanation · Reset · Restart).
- After **Reveal answer**, the correct choice turns green; a different class choice is marked in red as *Class choice ✗*; the explanation appears. **Show explanation** adds why each distractor is wrong and the strategy. The selection is locked until **Reset selection**.
- The progressive modeling sequence is unchanged; the selection stays visible as steps eliminate choices.
- All existing shortcuts (→ ← PageUp/PageDown, Space, R, E, H, T, F, 1–5, Home/End, ↓/↑, Esc) still work. A–D and Backspace are new and conflict with none of them. Space and Enter on a focused choice select it rather than advancing.
- Classroom selections are **never saved, scored or sent to analytics** (verified: no attempts, no notebook entries, no analytics events).

### 3.4 Standalone Expert Modeling
All 36 walkthroughs (28 weekly + 8 Strategy Essentials): read the stimulus → consider the question → **select a predicted answer** (mouse, touch or A–D) → change it or clear it → step through the reasoning → reveal → full explanation and distractor analysis. After the reveal a neutral line compares the prediction with the expert's answer; it is not scored and does not affect practice accuracy. Each walkthrough ends with **Practice this skill** and **Return to the module**.

### 3.5 Classroom Mode: Independent Practice
The *Choose your path* slide keeps its two cards. **Open SAT practice / Open GAT practice** now opens a dedicated practice screen for **that week's skill**, for example Week 4 SAT → Text Structure and Purpose, Week 4 GAT → Verbal Analogies, Week 6 GAT → Contextual Errors. It shows Foundation, Intermediate and Advanced (10 questions each) plus *Practice all 30*, progress and the printable worksheet. Students choose nothing else. **Return to the lesson** reopens the lesson at the same slide (press F for full screen again).

### 3.6 SAT Academy, GAT Academy and Strategy Essentials
- Journey: choose skill → strategy → expert modeling (with prediction) → **Practice this skill**.
- Level buttons start that skill and level at once; *Practice all* opens the practice screen for the skill (skills taught in more than one week, such as GAT Verbal Analogy, include every week).
- Sessions show **Return to the skill module / Return to the module** and **Choose another level**; the navigation keeps the SAT or GAT Academy tab highlighted; the session summary never sends students to the generic Question Bank.
- Questions are read from the same shared bank; no question data was copied.

### 3.7 Other fix found during testing
A navigation race (leaving a lesson and opening another one immediately) could leave two lesson overlays on screen. This existed in 1.0.0; it is now fixed.

---

## 4. Browser interaction tests performed

Real Chrome, driven by Playwright, clicking, tapping and typing as a teacher or student would.

| Test | Result |
|---|---|
| Header at 1920×1080, 1600×900, 1440×900, **1366×768**, 1280×720, 1024×768, 820×1180, 768×1024, 390×844, 375×667: full title, NEW VISION SCHOOLS, enlarged logo, no overlap, no clipping, no horizontal scroll | Pass |
| Phone menu opens with all six items and closes with Esc; resizing between 1180 and 1366 px switches menu ↔ full navigation | Pass |
| Primary navigation is exactly the six required tabs, in order | Pass |
| Question Bank route, filters and old direct-start links | Pass |
| **Classroom, all 7 lessons, every question slide**: select by mouse, change, select by keyboard, no auto-advance, no auto-reveal, reveal (correct green, wrong class choice red), selection locked after reveal, explanation, reset | Pass (all Diagnostic, Expert Modeling, Guided and Exit slides) |
| Classroom Expert Modeling: prediction kept while stepping through every step; steps never reveal the key; reveal | Pass |
| Classroom keyboard: Tab + Space/Enter select without advancing; E, T, Backspace, → still work; selection clears on a new slide | Pass |
| Touchscreen / smartboard taps: select, change, reveal | Pass |
| Control bar fits at 1366×768; "Selected" label readable at 1920×1080 | Pass |
| **Independent Practice: SAT and GAT paths of all 7 weeks** open that week's own 30 questions with no re-selection; *Return to the lesson* reopens the same slide | Pass (14 paths) |
| Week 4 SAT levels → 10 Text Structure and Purpose questions each; Week 6 GAT → Contextual Errors | Pass |
| Path practice: feedback after answering; summary offers *Return to the lesson* and *Choose another level*; printable worksheet available | Pass |
| **Standalone Expert Modeling, all 36 walkthroughs**: select, change, every step, reveal, explanation, distractor analysis, locked after reveal | Pass |
| Modeling: A–D keys and *Clear prediction*; Strategy Essentials links to module practice and back; predictions not recorded | Pass |
| **SAT and GAT Academy, all 7 weeks × levels**: only that skill and level, Academy tab kept, return to the skill module | Pass |
| GAT skill rows across weeks → focused set of only that skill | Pass |
| Academy pages contain no links to the generic Question Bank | Pass |
| **Strategy Essentials, 4 modules × 4 options** → only that module's questions; return to the module | Pass |
| Academy journey skill → strategy → modeling → practice → return | Pass |
| Classroom and modeling create no attempts, notebook entries or analytics events; independent practice is still recorded normally | Pass |
| No JavaScript errors | Pass |

Regression after the changes:

| Suite | Result |
|---|---|
| New usability suite (`usability_p7.py`) | 28/28 |
| Functional, Phase 2, 3, 4, 5, admin | 61/61, 44/44, 56/56, 55/55, 117/117, 28/28 |
| Classroom readiness audit (all 154 slides at 1920×1080, text ≥ 18 px, answers hidden until revealed, no student timings) | 42/42 |
| Responsive (4 viewports × 20 screens) | 16/16 |
| HTML-injection, public and admin | 21/21, 10/10 |
| Accessibility (axe-core WCAG 2 A/AA + best practice) — now including the practice-set screens, selected and revealed Classroom states, modeling prediction and the phone menu | 65 screens/states, 0 violations |
| Anonymous analytics (with a local database) | 12/12, 4/4, Week 7 pass |
| Content validation and audits | 714/714 valid; all audits pass |

---

## 5. Remaining limitations

- **Classroom selections are one shared selection** for the class (teacher-led). There is no per-student response collection in Classroom Mode, by design.
- Clicking *Open SAT/GAT practice* on the smartboard leaves full screen; press **F** again after *Return to the lesson*.
- Skill-instruction slides 5 and 8 remain taller than one screen and scroll with ↓, the mouse or touch (unchanged from 1.0.0).
- Tested in Chrome (Edge uses the same engine). Safari and Firefox, and specific smartboard models, were not tested; please check one classroom board before wider use.
- After uploading, browsers may show the previous version for up to 10 minutes because of GitHub Pages caching; a hard refresh loads the update immediately.
