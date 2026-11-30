# MedStudy AI — Master Blueprint

> The founder's vision, condensed from Antonio Perna's "Ultimate Master Blueprint" (29 Nov 2026) and his "Autonomous Execution Mode" brief (30 Nov 2026). Every requirement of the original is kept; wording is shortened. This file states **what we are building and why**. How and when live in PRODUCT_REQUIREMENTS.md, TECH_ARCHITECTURE.md and ROADMAP.md; what exists today lives in IMPLEMENTATION_STATUS.md.

**Statement:** *Beyond studying. Experience medicine.* · Alternative: *A New Dimension of Medical Education.*
**Market:** Italian university medical students first, then global (dentistry, healthcare professions, biological sciences).
**Platforms:** web first; iOS, Android and VR later.

## Part I — Vision

- Not another study app, not another PDF chatbot. A new technological environment combining an AI system, a virtual medical university, a scientific visualisation lab, an interactive anatomy platform and a clinical simulator.
- Principle: **don't just study medicine, experience it.** Students explore the body in 3D, watch processes in motion, run virtual experiments, explore histology, investigate cases, decide in a virtual hospital, connect disciplines, prepare every exam, and get a personalised path.
- **Everything is interconnected.** Example: from myocardial infarction a student moves through cardiac anatomy, coronary circulation, cellular damage, pathophysiology, ECG, pharmacology and clinical reasoning without leaving the environment.
- Never claim something is unprecedented without competitive research; look for combinations competitors have not delivered.

## Part II — The seven environments (one ecosystem)

### 01 Medical AI Core
The intelligence connecting every environment. Understands the student's context, curriculum, documents, history and current activity. Capabilities: complex questions, multi-level explanations, cross-discipline links, 3D-session context, simulation support, performance analysis, personalised activities, error explanation, gap detection, interactive experiences.
- Modular orchestration, **no single-provider dependency**, model chosen by task, quality, latency and cost.
- A **context system**: selected mitral valve → questions are about it; in a simulation → the AI knows the patient state; oral prep → it behaves as an examiner.
- Modes: teaching, explaining, questioning, examining, visualising, simulating, correcting, connecting knowledge.

### 02 Anatomy Universe
The most visually impressive environment. Systems: whole body, skeletal, muscular, nervous, cardiovascular, respiratory, digestive, endocrine, urinary, reproductive, lymphatic, organs.
- Rotate, zoom, select, hide/reveal layers, relations, isolate, switch systems, macro↔micro, labels and descriptions, ask the AI about the selection.
- Advanced visualisation: physiological animation, circulation, cardiac cycle, muscle contraction, neural transmission, respiratory mechanics, hormonal signalling, cellular processes.
- Contextual AI: select the left ventricle, ask "what happens in systole", get an explanation that can trigger the matching animation.
- Tech to investigate: three.js, React Three Fiber, WebGL, glTF/GLB, model licensing, scientific pipelines, performance, LOD.
- **Never** static images pretending to be 3D; **never** inaccurate assets without stated limits. Start with a detailed, reviewed **heart** before the whole body.

### 03 Virtual Hospital / Medical Simulator
Potentially the most distinctive feature: the student enters a virtual hospital and a patient arrives (identifier, age, history, symptoms, vitals, background, risk factors, findings).
- Actions: history, questions, physical exam, labs, ECG, imaging, interpretation, differential, further tests, educational management plan.
- **Dynamic but deterministic engine:** explicit states, clinical events, decision points, validated findings, time progression, conditional outcomes, assessment criteria, explanations. The LLM handles conversation only; reviewed logic decides transitions and outcomes.
- Departments: emergency, cardiology, internal medicine, neurology, pulmonology, gastroenterology, paediatrics, surgery, infectious diseases, intensive care.
- Voice patients and optional avatars later; reliability before avatars.
- Debrief: decision analysis, missed findings, reasoning, test interpretation, alternatives, objectives, references, follow-up study. Never presented as real clinical decision support.

### 04 AI Medical Professor
A multimodal personal teacher, not a chat window: teaches whole subjects, adapts level, connects disciplines, analogies, structured lessons, step-by-step mechanisms, detects misunderstandings, follow-ups, oral exams, answer analysis.
- Modes: text, voice, interactive visual, contextual 3D, document-based, oral exam.
- Teaching strategies (real strategies, not costumes): patient professor, strict examiner, Socratic tutor, clinical reasoning instructor, concise revision assistant.
- Advanced: build visual explanations while teaching (e.g. RAAS as interactive steps), always real interaction, never a static generated image posing as a model.

### 05 Virtual Medical Laboratory (BioLab)
Labs: histology, cell biology, biochemistry, molecular biology, microbiology, immunology, physiology, pathology.
- Histology explorer: microscopy images, zoom, identify and select components, AI explanations, identification tests. Licensed datasets only.
- Cell biology: cell, organelles, mitochondria, nucleus, ribosomes, ER, Golgi, membranes.
- Biochemistry: glycolysis, Krebs, oxidative phosphorylation, protein synthesis, pathways, enzymes, hormonal regulation.
- Virtual experiments with editable parameters on simplified models that **state assumptions and limits**. No decorative animation in place of mechanisms.

### 06 Knowledge Universe
An interactive representation of medical knowledge (e.g. cardiovascular: anatomy, histology, physiology, electrophysiology, haemodynamics, biochemistry, pathophysiology, pathology, pharmacology, clinic).
- A node shows definition, related concepts, objectives, prerequisites, disciplines, documents, lessons, quizzes, clinical applications.
- Adaptive navigation: repeated errors in cardiac physiology → suspect a conduction gap → recommend that prerequisite first.
- A **genuine knowledge graph**, not decorative; graph DB or relational graph chosen by need.

### 07 Ultimate Exam Intelligence
Useful across the whole degree.
- Configurable curriculum (anatomy … gynaecology and obstetrics), **never hard-coded**: university, programme, year, subjects, exam structure, syllabus, materials, dates.
- Study workspace: upload PDFs, notes, lecture material, text; get summaries, explanations, guides, quizzes, flashcards, concept maps, oral questions, revision plans, **with sources and page numbers**.
- Quiz engine: multiple choice, true/false, open, completion, clinical reasoning, progressive difficulty; every item has answer, explanation, reasoning, source, distractor rationale.
- Flashcards: auto generation, editing, categories, spaced repetition (FSRS), tracking, difficult-card priority.
- Exam simulations: subject, topics, count, difficulty, time, types, format; never claim to reproduce official exams without authorisation.
- Oral exams: ask, listen/read, find gaps, follow up, judge accuracy, completeness, reasoning, detailed feedback; **never an official grade**.

## Part III — Adaptive Learning Engine (the core advantage)
- Collects subjects, topics, quiz answers, repeated mistakes, flashcards, orals, simulations, revision history, objectives, deadlines.
- Topic-level states: not yet studied, introduced, practised, weak, developing, consolidated, requires revision. **No misleading percentages;** explain how estimates are made and how reliable they are.
- Recommends what to study, revise, which quiz, concept, simulation, missing prerequisite — every time the app opens.
- **Cross-environment:** a simulation error → targeted recommendation; an anatomy mistake → 3D exploration; a weak physiology topic → flashcards and quizzes. One learning profile.

## Part IV — Experience and design
- New-generation feel; inspiration from Apple, Linear, Stripe, scientific visualisation, 3D apps, AI interfaces — **without copying**.
- Palette: Obsidian Black #080D16, Midnight Navy #152337, Electric Ice #58D5E8, Neural Violet #9D8CFF, Pearl White #EAF3FA. No excessive neon or generic gradients.
- Sophisticated typography, spacing, deep surfaces, subtle transparency, depth, beautiful data-vis, smooth transitions, quality icons, interactive 3D, precise micro-interactions.
- Avoid generic AI dashboards, card grids, glassmorphism excess, decoration, weak hierarchy, default component looks, inconsistent spacing, fake functionality.
- Motion for navigation, environment transitions, progress, 3D, feedback, simulation states; always performant.
- Home = personal learning command centre: objectives, today's priorities, exams, progress, weak topics, recommendations, recent documents, simulations, quick professor access.
- Navigation: Home, AI Professor, Anatomy Universe, Virtual Hospital, BioLab, Knowledge Universe, Exam Intelligence, Study Workspace, Performance, Profile — **not** forced into a conventional sidebar.
- Desktop first, mobile from day one (MacBook, Windows, tablets, iPhone, Android); heavy 3D degrades gracefully.

## Part V — Technology
- Candidate stack (to be validated): Next.js, React, TypeScript, Tailwind, custom design system, Motion/GSAP; three.js, R3F, WebGL, glTF; Node, Python where useful; PostgreSQL/Supabase; multi-provider LLM orchestration, RAG, vector search, document processing, evaluations, cost monitoring; OHIF/Cornerstone3D for imaging; React Native/Expo; WebXR.
- No unnecessary microservices; modular first.
- Modules with APIs and data contracts: auth, curriculum, AI orchestration, documents, knowledge graph, 3D, simulation, analytics, exam engine, subscriptions, content management, mobile. **One source of truth for topic IDs and objectives.**
- Data model: users, profiles, universities, programmes, years, subjects, topics, objectives, documents, chunks, sources, questions, attempts, flashcards, schedules, scenarios, sessions, findings, decisions, assessments, relationships, AI usage, subscriptions; migrations; row-level access; nobody reads another user's data.

## Part VI — Scientific quality and safety
- Trusted sources: textbooks, peer-reviewed papers, guidelines, permitted university material, reputable repositories, licensed models and datasets.
- Source attribution, page references, uncertainty, retrieved facts separated from generated explanation, automated evaluation, human review for high-impact content.
- **Never invent citations or evidence; never present uncertain output as fact.**
- Cases need objectives, reviewed logic, expected findings, references, assessment criteria, documented limits. Educational only; no diagnosis, prescription or real patients; no real patient data.
- Privacy by design, GDPR, EU AI Act, copyright, licensing, medical-device rules by intended purpose (an "educational" label does not exempt automatically), security, retention, deletion.

## Part VII — Business
- Freemium hypotheses: Free (basic tools, limited AI and documents), Premium €9.99/month, Pro €14.99/month (simulations, orals, higher limits, analytics). To validate. Institutional licensing later.
- Growth: TikTok, Instagram, YouTube, ambassadors, communities, referrals, creators, partnerships; a product people want to share.
- Metrics: WAU, MAU, retention, daily sessions, completed objectives, conversion, churn, ARPU, AI cost per user, infrastructure cost, simulation engagement, learning outcomes; **engagement is not effectiveness**.

## Part VIII — Cost control (mandatory)
- Never, without explicit approval: buy API credits, subscriptions, software, paid cloud, recurring billing, paid deployments, datasets or models; never exceed free limits that could bill.
- Before any paid step explain: service, purpose, initial, monthly and usage cost, cost at different volumes, free alternatives, risks.
- Build in: per-user quotas, daily and monthly limits, token monitoring, caching, rate limiting, usage analytics, budget alerts, emergency AI shutdown, provider fallback, central provider config. **No API keys in the frontend or the repository.**

## Part IX — Phases
0 Discovery · 1 Core (landing, auth, onboarding, profile, curriculum, dashboard, professor, documents, quizzes, flashcards, analytics) · 2 Adaptive intelligence · 3 HeartLab · 4 Anatomy Universe · 5 Virtual Hospital · 6 BioLab + Knowledge Universe · 7 Multimodal AI · 8 Mobile + VR · 9 International. (Re-sequenced on 29–30 Nov 2026: see ROADMAP.md and DECISION_LOG.md.)

## Part X — Quality
- Technical: clean architecture, strong typing, secure APIs, reliable DB, errors, tests, performance, accessibility, responsive, logging, monitoring, docs.
- Product: every button works, every form validates, every interaction means something, clear states, polished loading and errors, **no fake functionality, no misleading demo data**.
- Keep the permanent docs (this folder) current; never claim something works unless implemented and tested.

## Part XI — Collaboration
Antonio is founder and final decision-maker. Be proactive, challenge assumptions, decide reversible low-risk technical matters alone. Ask before: spending, paid services, irreversible architecture, product direction changes, public deployment, external data with licensing implications. Communicate in Italian; English for code and technical docs; separate facts, assumptions and recommendations.

## Autonomous execution mode (30 Nov 2026)
- Work as a full company (CTO, CPO, architects, engineers, AI, 3D, design, medical education, QA, DevOps, security) in a continuous loop: analyse → plan → build → test → fix → regression-check → document → next task, without waiting for messages.
- Build **all** environments: Medical AI Core, AI Professor, Anatomy Universe, HeartLab, Virtual Hospital, BioLab, Knowledge Universe, Exam Intelligence, Adaptive Learning Engine, Document Intelligence, Smart Flashcards, Quiz Engine, Oral Exam Simulator, Study Planner, Learning Analytics, User Profile, Authentication, Subscription Architecture, Mobile Experience, Future VR Architecture. Do not drop core features; when something needs unavailable infrastructure, data, models or services, build everything possible and document what remains.
- Priority: 1 architecture stability, 2 design system and experience quality, 3 core features, 4 AI and documents, 5 adaptive learning, 6 3D and HeartLab, 7 clinical simulations, 8 BioLab and Knowledge Universe, 9 mobile, 10 VR prep. Reorder only with a documented reason.
- On interruption: save, update IMPLEMENTATION_STATUS.md with the exact next step, never claim unfinished work as done, never claim background work the platform cannot do.
