# Product requirements (D2)

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

The first version (V1, end of Phase 3) is the cardiovascular system lived through four lenses, plus a document workspace and an oral exam simulator that work for any subject. Everything is tagged to one topic graph, so every environment feeds the same learning profile.

## Product principles

1. **Topic first, lens second.** Every screen is "a topic seen through a lens": Anatomy, Physiology, Clinic, Exam. Switching lens keeps the topic.
2. **The AI shows its work.** Sources with page numbers, an uncertainty flag, and a visible difference between reviewed content and generated explanation.
3. **Simulation logic is authored, not improvised.** The LLM talks; reviewed state machines and models decide clinical and physiological outcomes.
4. **Nothing fake.** Every visible control works; demo data is labelled; progress is shown as learning states, never invented percentages.
5. **Educational only.** Clear separation from clinical practice on every simulation and in the terms.

## Personas

| Persona | Context | Main jobs |
|---|---|---|
| Giulia, year 2 | Anatomia and Fisiologia, mostly oral exams, dense textbooks, uses Anki, YouTube, ChatGPT | Understand mechanisms; rehearse orals; plan the exam session |
| Marco, year 4 to 5 | Patologia, Cardiologia, clinical rotations | Connect basic science to clinical reasoning; practise cases |
| Sara, filter semester (later) | Chemistry, physics, biology under time pressure | Pass three national exams; free funnel, not V1 target |
| Prof. Rossi, tutor (later) | Teaches a course, wants engaged students | Assign HeartLab and cases; see class gaps (institutional plan) |

## Environment scope

| Environment | V1 (Phases 1 to 3) | Later |
|---|---|---|
| 01 Medical AI Core | Context bus, model router, cited answers, uncertainty, quotas | More providers, evaluation dashboards |
| 02 Anatomy Universe | HeartLab: heart, great vessels, coronary circulation, conduction system | Thorax, then systems one by one |
| 03 Virtual Hospital | One flagship case: chest pain, anterior STEMI | 10 cardiology and emergency cases; voice patients |
| 04 AI Professor | Text; four teaching strategies; oral exam mode (text) | Voice professor; dynamic visual lessons |
| 05 BioLab | Cardiac physiology lab: four experiments on a live model | Cardiac histology, cell biology, biochemistry |
| 06 Knowledge Universe | Cardiovascular subgraph (about 150 topics), prerequisite paths | Full curriculum graph |
| 07 Exam Intelligence | Curriculum setup, document workspace, quizzes, FSRS flashcards, oral simulator | Exam simulations per university format |
| Home and Performance | "Oggi" command centre; learning states per topic | Cohort benchmarks (opt-in) |

## Teaching strategies (not cosmetic personalities)

| Strategy | Behaviour |
|---|---|
| Professore paziente | Explains step by step, checks understanding every 2 to 3 steps, uses analogies |
| Tutor socratico | Answers with questions; reveals only after two attempts |
| Esaminatore severo | Oral exam rules: asks, follows up on gaps, no hints, scores at the end |
| Ripasso rapido | Bullet-dense recap, then 5 rapid questions |

## Key user journeys

**J1 · Onboarding (target under 3 minutes)**

1. Choose university, degree, year and current exams with dates.
2. Optionally upload the syllabus; the AI maps it to topics for review by the student.
3. Take a 6-question cardiovascular check.
4. Land on "Oggi" with one recommended first action: open HeartLab on the cardiac cycle.

**J2 · Understand the cardiac cycle**

1. In HeartLab, click the left ventricle; label and info card appear.
2. Ask "Cosa succede a questa struttura in sistole?".
3. The professor answers with sources and offers action chips: "Mostra contrazione isovolumetrica", "Apri diagramma di Wiggers".
4. The chip plays the phase on the 3D heart and the diagram together.
5. Three check questions; wrong answers create flashcards.

**J3 · Oral exam in 10 days**

1. Exam Intelligence, oral simulator, "Esaminatore severo", topic "Ciclo cardiaco".
2. Five to eight questions with follow-ups; the student types (V1) or speaks (Phase 7).
3. Report: correct points, missing points, inaccuracies, reasoning quality, each linked to a lesson, HeartLab moment or flashcard. Clearly marked as not an official grade.
4. Study plan for the remaining days updates.

**J4 · Clinical case: chest pain**

1. A patient arrives in the emergency department; vitals on the monitor.
2. History by conversation, exam findings, ECG, troponin.
3. Differential and management decisions at authored decision points; delays change the scenario.
4. Debrief: decisions, missed findings, references, links to LAD anatomy in 3D and to the ECG lab.

**J5 · "I uploaded my professor's slides"**

1. Upload PDF; processing shows progress and estimated time.
2. Ask questions; answers cite page numbers and link to the page.
3. Generate summary, quiz or flashcards; each item keeps its page reference and topic tags.

## Functional requirements (V1)

- **Accounts:** email and Google sign-in, GDPR consent, data export and deletion.
- **Curriculum:** universities, degrees, years, exams and dates as configurable data, never hard-coded.
- **Documents:** PDF up to 300 pages and 50 MB; text extraction with page map; Italian full-text and vector search; per-user isolation.
- **AI Professor:** four strategies, context from current environment, citations, uncertainty flag, refusal of real-patient advice, per-user quotas.
- **Quizzes:** multiple choice, true/false, open, completion, clinical reasoning; every item has answer, explanation, reasoning, source and distractor rationale.
- **Flashcards:** auto and manual, editing, tags, FSRS scheduling, difficult-card priority.
- **HeartLab, BioLab, Virtual Hospital:** see D5.
- **Learning profile:** per-topic states (not studied, introduced, practised, weak, developing, consolidated, needs review) with a visible explanation of how each state was reached.
- **Recommendations:** daily next best actions with the reason shown.
- **Payments (Phase 2):** Free, Premium, Pro; monthly, annual and exam-session pass (to test).

## Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | HeartLab at 60 fps on an M1 or recent integrated GPU at 1080p; 30 fps on mid-range phones; initial 3D payload under 8 MB |
| AI latency | First token under 1.5 s for tutor chat (p50) |
| Accessibility | WCAG 2.2 AA for 2D UI; every 3D structure reachable from a searchable list; captions for audio |
| Language | Italian first; all strings externalised for English in Phase 9 |
| Privacy | EU data region; no training on user data; documents private by default |
| Reliability | Graceful degradation: 3D falls back to a lighter tier; AI outage shows cached content and a clear state |

## Out of scope for V1

Voice, avatars, mobile native apps, VR, organs other than the heart, more than one clinical case, histology, institutional dashboards, English.

## Success metrics

| Type | Metric | V1 target (hypothesis) |
|---|---|---|
| Activation | Completes a HeartLab interaction and a check quiz in session 1 | 40% of sign-ups |
| Retention | Week-4 retention | 20% |
| Engagement | Learning sessions per active user per week | 3 |
| Monetisation | Free to paid within 60 days | 4% |
| Cost | AI cost per paying user per month | Under €1.50 |
| Learning outcome | Score change on matched pre/post topic quizzes | Positive and measured per topic; reported separately from engagement |

## Validation interview script (Phase 0)

1. Walk me through how you prepared your last exam, from the first day to the oral.
2. Which part took most time? Which part felt least effective?
3. Which tools did you use, and which did you pay for? How much?
4. Show me a topic you found hard to understand from the book. How did you finally get it?
5. How do you rehearse for an oral exam today?
6. (After the HeartLab prototype) What would you use this for? What is missing? What would you pay?

## Implementation notes (2026-12-01)

How the V1 journeys and requirements stand in the code today (details in `IMPLEMENTATION_STATUS.md`). All five journeys run end to end in the automated tests, with the offline professor.

| Journey | Status | Difference from the spec |
|---|---|---|
| J1 Onboarding | Built: university, degree, year, strategy, daily minutes and the next exam, then the six-question check and "Oggi" with reasons | No syllabus upload during onboarding (documents are mapped to topics after upload instead) |
| J2 Cardiac cycle | Built: structure card in HeartLab, the professor with the environment's context, action chips that open HeartLab on the structure, view, phase or diagram, check questions | Free-form answers need the paid model; the offline professor explains from the curated cards |
| J3 Oral exam | Built: five rubrics, examiner strategy, follow-ups on missing points, report of covered and missing points and misconceptions, marked as not an official grade, typed or spoken (browser dictation) | Evaluation is by rubric; the model's evaluation needs the AI key |
| J4 Chest pain | Built as specified, with a synthetic ECG (D-015) and troponin, authored delays and a line-by-line debrief linking to topics | The patient answers from the fact sheet, not a model |
| J5 Slides | Built for PDF, text and Markdown: page map, page-cited answers, extractive summary, cloze flashcards from the student's own sentences, quiz on the topics found | Up to 20 MB and the plan's page limit (not 50 MB); no OCR; keyword search, not vector search (D-023) |

Requirements not met yet: Google sign-in, vector search, editing tags on flashcards (stored, not yet shown), payments (architecture and quotas exist, no checkout), the HeartLab frame-rate and payload budgets are not measured in CI (the 3D payload is about 0.5 MB), strings are not yet externalised for English, and WCAG 2.2 AA has not been audited beyond what the end-to-end tests check. Knowledge Universe covers 89 cardiovascular topics, not 150.
