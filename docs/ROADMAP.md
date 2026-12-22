# Roadmap (D6)

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

The roadmap is timed to the Italian academic calendar: closed beta in spring 2027, public launch before the June–July exam session, and a complete HeartLab when second-year students start Anatomia and Fisiologia in October 2027. Durations are estimates for a founder working full time with AI-assisted engineering, a part-time physician reviewer and occasional 3D freelance work.

*[Diagram: roadmap · six phase bands, four exit gates]* (see Phase 0 doc)

Dates follow the effort column below and assume Phase 0 runs in December 2026 and every gate passes at the first attempt; a failed gate moves every later date.

## Scope and exit gates

| Phase | Goal | Key features | Effort | Exit gate (acceptance criteria) |
|---|---|---|---|---|
| 0 · Discovery | Validate and de-risk | Interviews and survey; asset audit; physiology prototype; 3D spike; tokens; repo and CI | 3 to 4 weeks | H1 to H5 measured; audit lists coverage of the 45 structures; model within reviewer's reference ranges |
| 1 · Cardio Core | First useful product | Auth, onboarding, curriculum, "Oggi", AI Professor (text), document workspace, quizzes, FSRS flashcards, HeartLab v1 (explore + cardiac cycle + contextual AI), cost controls | 10 to 12 weeks | Closed beta of 50 to 100 students; 40% activation; 0 critical errors in 100 reviewed answers; 60 fps on reference laptop; AI cost within plan |
| 2 · Adaptive + Oral | Personal and paid | Learning states, recommendations, study planner, oral simulator (text), Stripe plans, public launch in Italy | 8 weeks | Week-4 retention 20%; free to paid 3% in 60 days; DPIA and terms done; payments live |
| 3 · HeartLab complete | Prove the category | Four experiments, ECG lab (PTB-XL), STEMI case on the scenario engine, assessment | 8 weeks | 60% case completion; measurable pre/post gain on cardiac cycle quizzes; reviewer sign-off on every scenario state |
| 4 · Anatomy Universe | Breadth with the same bar | Thorax (lungs, mediastinum), then one system per release | 12 to 16 weeks | Each organ passes asset audit, anatomist review and performance budget |
| 5 · Virtual Hospital | Credible case library | 10 cardiology and emergency cases, examination workflows, imaging viewer (Cornerstone3D), voice patients (beta) | 12 weeks | Every case reviewed and versioned; average debrief rating 4 of 5 |
| 6 · BioLab + Universe | Basic sciences to clinic | Cardiac histology (licensed microscopy), cell biology, full topic graph with prerequisite navigation | 12 weeks | Recommendations follow prerequisites; content licences on file |
| 7 · Multimodal AI | Voice and visual teaching | Voice professor and voice orals, visual lessons composed from validated primitives | 8 to 10 weeks | Voice cost within Pro margin; no unvalidated visual primitive reachable by the AI |
| 8 · Mobile + VR | Everywhere | Expo apps (flashcards, professor, plans, notifications); WebXR HeartLab | 12+ weeks | Store approval; crash-free sessions 99.5%; VR comfort review |
| 9 · International | Scale | English, curricula beyond Italy, institutional plans | Ongoing | First institutional contract; English content reviewed |

## Dependencies, risks and costs

| Phase | Depends on | Main risks | Costs (new, beyond earlier phases) |
|---|---|---|---|
| 0 | Antonio's approvals; access to students | Too few interviews; HRA heart lacks internal detail | €0 (free tiers, local development) |
| 1 | Asset audit; reviewer recruited | 3D quality below the bar; scope creep | Reviewer part-time; 3D freelance one-off; about $46/month infra from beta (D7) |
| 2 | Phase 1 metrics | Low conversion; Italian price sensitivity | Legal review one-off; Stripe fees per transaction |
| 3 | Physiology model validated | Clinical review bottleneck | More reviewer hours |
| 4 | Asset pipeline proven | Licensing cost for detailed organs | Possible asset licences (each needs approval) |
| 5 | Scenario engine stable | Review time per case | Reviewer hours per case |
| 6 | Topic graph mature | Microscopy licensing | Dataset licences (needs approval) |
| 7 | Pro plan margin known | Voice cost overruns | Voice usage (quota-capped) |
| 8 | Product-market fit on web | Store rules; 3D performance on phones | Apple and Google developer accounts |
| 9 | Italian traction | Localisation quality | Translation and medical review in each language |

## Roadmap rules

- A phase starts only when the previous gate passes or Antonio explicitly overrides it.
- Each phase ends with IMPLEMENTATION_STATUS.md and DECISION_LOG.md updated, and a demo of what really works.
- Content and engineering run as two tracks: the next organ or case is reviewed while the current one is being built.
- The target is the complete product in the blueprint, not HeartLab alone (Antonio, 30 Nov 2026). Inside each phase, work follows Antonio's priority list: architecture and design system first, then core features, AI and documents, adaptive learning, 3D and HeartLab, simulations, BioLab and Knowledge Universe, mobile, VR.
- Starting the build on 30 Nov 2026 counts as Antonio's override of the Phase 0 gate. Interviews, survey and asset audit still run in parallel, because they are the only evidence for H1 to H5.

## Appendix: original Phase 0 implementation plan (D8)

The build order was re-sequenced on 30 Nov 2026 (foundations first, see DECISION_LOG.md and IMPLEMENTATION_STATUS.md). The original plan is kept for reference.

We start with the hero, not the plumbing: the HeartLab viewport with a live cardiac cycle and a professor that knows what you clicked. It de-risks the two hardest pieces (3D quality and the physiology model) first, and gives us real footage for the waitlist instead of mock-ups. Accounts, documents and flashcards follow, because they are well understood.

### The golden path we build first

1. Open HeartLab: the heart beats in the dark field, Wiggers diagram below.
2. Click the mitral valve: it lights up, label and info card appear.
3. Ask "Perché si chiude qui?": the professor answers in violet with a source and two action chips.
4. Press "Mostra contrazione isovolumetrica": the scrubber jumps, the valve closes, S1 plays, the PV loop marks the phase.
5. Answer three check questions; the wrong one becomes a flashcard.

If these five steps feel exceptional, the product is real. Everything in Phase 1 serves this path or the daily study loop around it.

### Sprint plan (two-week sprints)

| Sprint | Dates | Build | Demo at the end |
|---|---|---|---|
| S0 · Foundations | 1 to 12 Dec 2026 | Monorepo, CI, design tokens, Supabase dev project (free, EU), HRA asset audit, physiology model prototype with reference tests, 3D loading spike | Heart loads at 60 fps; model curves plotted against reference values |
| S1 · HeartLab viewport | 14 to 23 Dec | Selection, labels, layer rail, structure search, Wiggers diagram fed by the model in a Web Worker | Click any structure; diagram runs live |
| Holiday pause | 24 Dec to 6 Jan | No build; survey closes; notes from the 20 interviews (run by Antonio, 1 to 23 Dec) written up | Phase 0 gate reviewed with Antonio on 7 Jan |
| S2 · Living heart + professor | 7 to 20 Jan 2027 | Cycle deformation, valve states, scrubber, heart sounds; AI gateway (Haiku 5.5), context bus, action whitelist, quotas, kill switch | The golden path end to end, on test data, labelled as prototype |
| S3 · Accounts and home | 21 Jan to 3 Feb | Auth, onboarding, curriculum setup, reviewed cardiovascular topic seed, "Oggi" v0; landing page with waitlist (public deploy only with approval) | New user reaches HeartLab in under 3 minutes |
| S4 · Documents | 4 to 17 Feb | Upload, parsing with page map, hybrid search, cited answers, quiz generation | Ask a question about real slides; answer cites page numbers |
| S5 · Memory and polish | 18 Feb to 3 Mar | FSRS flashcards, learning events and states, empty and error states, accessibility and performance pass | Full Phase 1 scope on staging |
| S6 · Closed beta | from 4 Mar | 50 to 100 students, feedback loop, medical review of 100 sampled answers | Phase 1 gate measured by mid-April |

### First screens, in order

1. **HeartLab** (viewport, layer rail, info card, scrubber, Wiggers panel).
2. **Professor panel** docked in HeartLab (strategies, sources, action chips, uncertainty).
3. **Landing and waitlist** using real HeartLab footage.
4. **Sign-in and onboarding** (university, year, exams and dates, 6-question check).
5. **Oggi** (next best action, exam timeline, topic map).
6. **Documents** (viewer plus cited chat, quiz generator).
7. **Flashcard review** (FSRS, keyboard first).

### First components

Tokens and themes; Button, IconButton, Panel, Sheet, Toast; TopicChip; AIBlock; SourceCard; SceneViewport; LayerRail; StructureLabel; PhaseScrubber; WiggersDiagram; LearningStateBadge.

### Definition of done (every feature)

- Works end to end with real data, or is visibly labelled as a prototype.
- Unit and end-to-end tests pass; physiology and scenario code have reference tests.
- Loading, empty, error and quota states designed.
- Keyboard and screen reader path checked; performance budget met.
- Medical content signed off by the reviewer before it reaches students.
- IMPLEMENTATION_STATUS.md and DECISION_LOG.md updated; no claim without a test.

### Decisions already taken (reversible, low risk)

| Decision | Reason |
|---|---|
| Cardio Core: HeartLab v1 moves into Phase 1 (approved by Antonio, 29 Nov 2026) | Document study is already free elsewhere; the 3D heart with an AI professor in Italian is the strongest difference found in D1 |
| TypeScript monorepo, Next.js, R3F, Supabase EU, R2 | One language, free tiers for development, EU data |
| Postgres relational graph, no graph database | Few thousand nodes; simpler operations |
| Multi-provider AI gateway with task routing | Cost control and no lock-in |
| Physiology model written in-house | No licence risk; fully explainable for teaching |
| Design language "Lumen" with violet reserved for AI | Visible separation of AI output from reviewed content |

### What I need from Antonio

| Request | Cost | Why |
|---|---|---|
| Approve HRA heart (CC BY 4.0) as 3D base | Free, attribution required | External data with licence implications |
| Free accounts: Supabase, Cloudflare, Vercel (you create them; I configure) | Free tiers | Development environment |
| AI API key with a hard monthly cap (for example €30) | Usage-based, capped | Professor prototype in S2 |
| Help recruiting interviewees and a physician reviewer | Reviewer is paid (D7) | Validation and scientific quality |

No paid service will be activated without your explicit yes for that specific item.

### Update, 30 Nov 2026: the build has started

- Antonio started autonomous development of the complete MedStudy AI on 30 Nov 2026. The build has its own thread and the `medstudy-ai` GitHub repository; this document is its starting brief.
- Build order: foundations first, as in the roadmap rules (D6). HeartLab v1 stays in Phase 1 as approved on 29 Nov, but it is built on top of the foundations, so the build will re-sequence the sprint plan above.
- Cost rules are unchanged: anything paid needs Antonio's explicit yes. Until an AI key with a monthly cap is approved, the professor can only run in a visibly labelled test mode.

Verified facts for the build (npm registry, 30 Nov 2026):

| Item | Finding |
|---|---|
| ts-fsrs (FSRS scheduling) | MIT licence |
| PGlite (Postgres in WebAssembly, with pgvector) | Apache-2.0 |
| Drizzle ORM | Apache-2.0 |
| pdfjs-dist (PDF text extraction) | Apache-2.0 |
| Fonts | geist package: SIL Open Font License; Instrument Serif via @fontsource: OFL-1.1 |
| TypeScript | Latest is 7.0.2, but typescript-eslint 8.74 supports only TypeScript below 6.1 |
| Vitest 5.1.2 | Needs Node 22.12 or later |
| Current versions | Next.js 16.4.6, React 19.3.1, Tailwind CSS 4.3.5, Zod 4.6.7, three.js 0.187.0, React Three Fiber 9.8.2, drei 10.7.9 |

Recommendations (not yet tested):

- Use PGlite with Drizzle for local development and tests, so the same Postgres migrations later run on Supabase. This gives a real database before any account exists, with no Docker and no cost.
- Pin TypeScript 5.9.3 until typescript-eslint supports version 7.
- Physiology model: scale systolic timing with the square root of the RR interval, so diastasis shortens first at high heart rate, as the D5 experiment expects. Lumping systemic veins, right heart and lungs into one compliance that feeds the left atrium is a teaching simplification to state in "About this model".
- The three-element Windkessel in D3 has no inertance, so the aortic dicrotic notch that D5 lists will not appear. Either add inertance and valve dynamics (for example the valve model of Mynard et al., 2012, to verify) or state the limit in "About this model".

### Update, 1 Dec 2026: where the build stands

- The build order (D-007) is done through step 9: foundations, design system, study features, AI professor and documents, adaptive learning, HeartLab and the 3D anatomy, the Virtual Hospital, BioLab, the Knowledge Universe, and mobile as an installable web app. Each step is verified by unit and end-to-end tests that run in CI; details and gaps are in `IMPLEMENTATION_STATUS.md`.
- The recommendations above were applied and tested: PGlite with Drizzle, TypeScript 5.9, systolic timing that leaves diastasis to shorten first at high heart rate, and a model that shows the dicrotic notch.
- Still at zero cost: the offline professor answers until Antonio approves an AI key with a hard monthly cap; no hosting, payment or email provider has been activated.

Next, in order of value for cost:

| Next | Why | Cost |
|---|---|---|
| Review and merge PR #2 | Brings the environments into `main` | €0 |
| A second clinical case (for example acute heart failure or atrial fibrillation) and HeartLab section planes | The hospital is the most differentiating environment and has one case | €0 |
| AI key with a hard monthly cap | Free-form answers, oral evaluation and case debrief by the model | Usage-based, capped (needs approval) |
| Physician and anatomist review | Content moves from draft to reviewed | Paid (needs approval) |
| Private beta on free tiers (Vercel, Supabase) with 20 students | Validates retention and willingness to pay | Free tiers, publishing needs approval |
| Native mobile (Expo) and WebXR | Steps 9 and 10 of the long-term vision | €0 to build; store fees later |

### Update, 22 Dec 2026: quality before breadth

An audit of the whole app (D-042) found solid foundations and a gap in quality concentrated in the 3D heart and in how the interface presents it. Six phases, each with a gate before the next; a phase starts only when Antonio approves it:

| Phase | What | Gate |
|---|---|---|
| 1. Corrections and safety net | Pressures, coronary arteries, flow, phone, account roles; reference pictures of the heart | One-peak pressure curve, HeartLab whole on a phone, every test green |
| 2. The new heart | Continuous surface, branching vessels, complete coronary tree; materials, light, labels, quality levels | Antonio chooses side by side; frame rate measured on a real phone |
| 3. The heart at work | Walls that thicken, valves that open, electrical wave, flow, cut and inside view | Volumes and valves match the simulation; an anatomist's opinion |
| 4. The stage | Full-screen 3D, landing page, Universe, Oggi, shorter navigation, transitions | Every journey works, no serious accessibility problem |
| 5. The environments | Pathologies visible in the heart, a 3D room and patient, a more visual BioLab | Cases and pathologies reviewed by a physician |
| 6. Launch and experiments | Protections for the public, the conversational professor, thorax, Doppler echo, headset, real ECGs | Costs and publication approved by Antonio |
