# Implementation status

> **Resume here.** This file says what exists, what has been verified, what is missing, and the exact next step. It is updated at the end of every work block. Statuses: **verified** (implemented and covered by passing tests or a recorded manual check), **implemented** (code exists, verification incomplete), **in progress**, **planned**, **blocked** (needs Antonio or an external dependency).

Last update: 2026-12-22 — phase 1 of the quality roadmap (D-042): the safety net is in place (reference pictures of the 3D heart, HeartLab and Anatomia tested by touch on a phone), the pressures have the shape of a healthy heart (D-043), the heart scene is split into modules, and coronary vessels, veins and conduction system lie where they belong and move with the chambers (D-044). The other five corrections follow, one pull request each; see *Next step*.

## Current phase

**Quality roadmap (D-042), phase 1 of 6.** After the audit of 22 Dec 2026 the work is on raising what exists, not on new environments. The state before phase 1 is commit `0584976`.

Build order D-007, steps 1 to 10 done (architecture → design system → core study features → AI and documents → adaptive learning → 3D/HeartLab → simulations → BioLab and Knowledge Universe → mobile as an installable web app → VR and AR as a WebXR prototype, D-041). Step 10 is verified on a screen and against an emulated headset, not yet on a real device; native apps (Expo) stay planned.

- PR #1 (foundations, study features, AI professor, documents, adaptive learning) is merged into `main`.
- PR #2 (HeartLab, 3D anatomy, Virtual Hospital, BioLab, Knowledge Universe, installable app, end-to-end tests, CI, this documentation) is merged into `main` (1 Dec 2026).
- PR #3 (second clinical case, engine extensions D-028 to D-031, 2026 ESC heart-failure update) is merged into `main` (6 Dec 2026).
- PR #4 (security hardening, D-032 and D-033) is merged into `main` (6 Dec 2026).
- PR #5 (medical review console, D-034) is merged into `main` (6 Dec 2026).
- PR #6 (OCR of scanned PDFs in the browser, D-035) is merged into `main` (7 Dec 2026).
- PR #7 (the HeartLab ECG lab, D-036) is merged into `main` (7 Dec 2026).
- PR #8 (HeartLab echo section planes, D-037) is merged into `main` (12 Dec 2026).
- PR #9 (third clinical case, atrial fibrillation with a rapid ventricular response, D-038 and D-039) is merged into `main` (12 Dec 2026).
- PR #10 (BioLab cardiomyocyte, the cardiac action potential and the drugs that change it, D-040) is merged into `main` (14 Dec 2026).
- PR #11 (WebXR for HeartLab, the heart in the room, D-041) is merged into `main` (17 Dec 2026).
- From 6 Dec 2026 Antonio has authorised merging each work block as soon as CI is green; the blocks planned are listed under *Next step*.

Everything runs locally at zero cost: Postgres in WebAssembly (PGlite, D-010), own authentication (D-011), the free offline professor (D-012). Nothing has been bought or activated.

## How it is verified

| Check | Result on 2026-12-22 | Command |
|---|---|---|
| Unit tests | 388 passing: physio 90, ai 48, learning 23, sim 56, content 14, db 12, web 145 | `pnpm test` |
| End-to-end | 50 passing in Chromium against the production build: 7 that compare the 3D heart with 22 reference pictures, 9 on a Pixel 7 (four of them known layout faults, marked as expected failures), 8 public (including the content security policy and the sign-in limit), 25 on desktop 1440×900 (including the review console with an admin, a reviewer and a student, a scanned PDF read by OCR, the ECG lab with a guided reading graded again by the server, the echo planes with "Riconosci la vista", the atrial fibrillation case played to its debrief, the cell laboratory with a prediction graded by the server and a current blocked until the cell stops, and the immersive heart on a screen and in a session against an emulated Meta Quest 3), plus sign-up and onboarding | `pnpm e2e` (after `pnpm --filter @medstudy/web build`) |
| Lint and types | 0 errors, strict TypeScript in all 7 workspaces | `pnpm lint`, `pnpm typecheck` |
| CI | GitHub Actions on every pull request and on `main`: lint, typecheck, unit, build, end-to-end; green before every merge | `.github/workflows/ci.yml` |
| Manual | Every environment screenshotted at 1440 px and 390 px, no console errors; the review console (queue, every kind of item, the differences of a changed item, the admin panel, the badges students see) on 6 Dec 2026; the OCR uploader at 1440 px and 390 px (scan notice, progress per page, cancel, a second document read in about 2 s once the model is cached) on 7 Dec 2026; the ECG lab at 1440 px and 390 px (explore, guided reading with feedback, the outcome with the ladder diagram and the conduction map, the review console page of a pattern) on 7 Dec 2026; the echo planes at 1440 px and 412 px (the image of every window next to the cut heart, aligned and anatomical, the sliders and the nearest view, "Riconosci la vista" before and after checking) on 7 Dec 2026; the cell laboratory at 1440 px (ventricular and nodal preset, the phases over the trace, the six current panels, the measurements against the normal cell, the sliders) on 14 Dec 2026, which is how three display faults were found and fixed: the plateau band was labelled as the notch, the node's repolarisation band was placed before its upstroke, and the columns of the measurement table ran into each other; the immersive heart at 1440 px and 390 px (the room on a screen, the probe placed by a click and aligned to a standard view, the session and probe panels, the controls right under the scene on a phone) and a session in the emulator (the left controller as the probe, a two-handed grab) on 16 and 17 Dec 2026, which is how four faults were found and fixed: the cut made by the probe in the hand was displaced by the offset of the model's centre, the probe on a screen could not reach the parasternal window (it now lands where the student clicks), the controller layouts were fetched from a CDN that the content security policy blocks (they are now served by the app), and a second copy of three.js was loaded through a dependency that did not declare it | |

The end-to-end suite fails a test on any browser console error or uncaught page error, so a scenario that "works" while logging errors does not pass.

## Environments and modules

| Area | Status | What exists today | Main gaps |
|---|---|---|---|
| Documentation (section-17 files) | verified | Kept current with the code; *Implementation notes* in each file | |
| Monorepo, CI | verified | pnpm + Turborepo, 6 packages (`ai`, `content`, `db`, `learning`, `physio`, `sim`) and `apps/web`; CI on GitHub Actions (free on a public repository) | No worker app yet (jobs run in the request) |
| Design system (Lumen) | verified | Tailwind 4 tokens, Instrument Serif + Geist, AI output in violet, status pages, review badges (draft, in correction, reviewed by a named physician) | Not a separate `packages/ui` yet |
| Authentication, profile | verified | Email + password (scrypt), hashed session tokens in an HttpOnly cookie, sign-in and sign-up rate limits kept in the database (per email and network, per account, per network), a nonce-based content security policy on every page, onboarding (university, year, strategy, daily minutes), AI-processing consent, GDPR export and account deletion | Password reset needs an email provider and Google sign-in an OAuth client (both need approval) |
| Medical review console | verified | Reviewer role named by an admin among existing accounts; `/revisione` with the queue (items changed since their review first, then those never reviewed), search and filters; every item laid out field by field in Italian with sources shown as citations; a checklist per kind of content; approve or request changes with a note; history; field-by-field differences since the last decision; Markdown to-do list for the content team; append-only decisions with an audit entry. Students see «Rivisto da …» with the date on topics, cards, questions, cases, structures, experiments, rubrics and the model, and «Bozza» otherwise | No reviewer named yet (paid, needs approval) |
| Curriculum configuration | verified | 43 Italian universities, 2 degree programmes, 15 subjects, exams with date and format that drive the plan | Programme-specific syllabi |
| Medical AI Core | verified | One gateway: rate limit, real-patient refusal, deterministic grading, kill switch, plan quotas, per-user and global monthly budget checked against the worst-case cost, answer cache, fallback to the local professor; usage ledger and admin page | Paid provider off until Antonio approves a key and a cap |
| AI Professor | verified | Offline professor grounded in 57 curated cards and the student's documents, 4 teaching strategies, citations, uncertainty, scene actions, dictation via the browser | Free-form explanations need the paid model |
| Document Intelligence | verified | PDF (pdf.js), text and Markdown up to 20 MB; scanned pages read by OCR in the browser (Tesseract, Italian model, progress and cancel, labelled with their confidence, D-035); pages, Italian full-text search, links to the syllabus, suggested flashcards | No vector search (D-023); handwriting, tables and two-column layouts come out poorly from OCR |
| Quiz engine | verified | 89 questions (multiple choice, true/false, completion, clinical, open), practice, exam and check modes, explanations with sources | Bank covers the cardiovascular core only |
| Smart flashcards (FSRS) | verified | 57 curated cards plus the student's own, FSRS scheduling (ts-fsrs, MIT), review queue, search | |
| Oral exam simulator | verified | 5 rubrics, spoken or typed answers, follow-ups, report of covered and missing points | Evaluation by the paid model is off (rubric matching only) |
| Adaptive learning engine | verified | Append-only learning events from every environment, 7 topic states with the evidence behind each | |
| Study planner | verified | Daily plan from exams, available minutes and topic states; "Oggi" explains why each item is there | |
| Learning analytics | verified | Progress page: state and evidence of every topic | Cohort analytics |
| HeartLab | verified | HRA heart (CC BY 4.0) with labelled schematics, driven by the 0D model: Wiggers diagram, PV loop, synthetic lead II, S1/S2, blood as drops of about 1 mL placed by the model (D-045), speeds 0.1× to 1×, 7 pathology presets. ECG lab (`/heartlab/ecg`, D-036): 16 synthetic teaching patterns (sinus rhythms, atrial fibrillation and flutter, five AV blocks, bundle branch blocks, extrasystoles, ventricular tachycardia, anterior STEMI, left ventricular hypertrophy with strain) with adjustable rate, PR and conduction; 12-lead on paper, rhythm strip with calipers, ladder diagram and the conduction system lit by each impulse; measurements, mechanism and cited criteria; guided reading in eight steps graded on the drawing, saved to the learner model, linked from the topics and proposed by the daily plan. Echo planes (`/heartlab/eco`, D-037): 11 standard views of the ASE 2019 guideline computed by cutting the 3D heart with the plane of a virtual probe; synthetic B-mode image with labels, rotation, tilt and depth, the cut heart with fan and transducer, the nearest view recognised within 8°; "Riconosci la vista" graded again by the server and saved | Inside view; the ECG tracings are synthetic (real recordings wait for the PTB-XL decision); the echo image is one static synthetic frame (no Doppler, M-mode or motion) |
| Anatomy Universe | verified | 31 structures (14 from the HRA mesh, 17 labelled schematics) with Italian, English and Latin names, layers, isolate, transparency, 6 standard views, search, "find the structure" quiz | 45-structure target, anatomist review |
| Virtual Hospital | verified | Two cases: anterior STEMI and acute pulmonary oedema from hypertensive heart failure. Bedside monitor, patient dialogue from the fact sheet, examination, orders, synthetic 12-lead ECG on paper (normal, STEMI, left ventricular hypertrophy with strain), treatments whose effect arrives later on the case clock, deterioration that can end the case, debrief against the rubric with case time targets drawn on the timeline and, for the oedema case, the treatment explained on the 0D model (pressure–volume loops before and after nitrates) | Two scenarios; clinician review |
| BioLab | verified | 4 experiments (Frank–Starling, afterload, contractility, heart rate): predict, run, compare, explain; 7 pathology presets to explore; the cell laboratory `/biolab/cellula` with the ventricular and the sinoatrial cell, 13 presets, nine currents, the phases marked on the trace and live sliders for rate, potassium, autonomic tone and the block of each current (D-040) | No intracellular calcium, so no excitation–contraction coupling; the limits are listed on the page |
| Knowledge Universe | verified | 99 topics and 108 links as a 3D sky lit by the student's states, search, prerequisite path, filters, deep links, list fallback without WebGL | |
| Subscription architecture | verified | Free, Premium and Pro plans with quotas enforced by the gateway; plan page shows usage | No payment provider (needs approval); plan switch only for admin and development |
| Mobile experience | verified | Responsive at 390 px, installable web app (manifest, icons, service worker), offline page | Native app (Expo) planned |
| VR and AR (WebXR) | implemented | `/heartlab/vr` (D-041), «Cuore immersivo» in the dock: the HRA heart beating with the 0D model in a VR session, an AR session or on a screen. One squeezed controller holds and turns it, two move and scale it from a third to six times life size; the left controller is the echo probe, which cuts the heart and draws the synthetic B-mode image on a panel beside it, with the nearest standard view named; a second panel shows the card of the selected structure. On a screen the probe lands where the student clicks and can be aligned to the guideline pose. Controllers drawn by the app and controller layouts served by it, so nothing is fetched from another origin. Unit tests for the grab, the room and the probe geometry; end-to-end on a screen and in a session against iwer's emulated Meta Quest 3 | Never tried on a real headset or AR phone (Antonio has none, 14 Dec 2026): comfort, frame rate and the feel of the grab are unverified. Without controllers (hand tracking, Vision Pro) the hands are pointers only; in AR the heart is not anchored to a surface; the echo image is the same static frame as the echo planes |

## Content status

All medical content (topics, cards, questions, rubrics, anatomy descriptions, the cases, the experiments, the ECG tracings and the patterns of the ECG lab, the echo views, the cells of the cell laboratory, the physiology model: 365 items) is an **educational draft** shown with a "Bozza" badge until a physician reviewer signs it off in the review console (D-034). A signed item shows the reviewer's name and date, and becomes a draft again as soon as its file changes. No reviewer has been named yet, so today everything is a draft. Sources are listed per item (28 references); nothing is presented as clinical guidance. The 12-lead ECG and the monitor traces are synthetic and labelled as such (D-015).

## Known limits

- Two clinical scenarios (anterior STEMI, acute pulmonary oedema) and the cardiovascular syllabus only.
- The acute heart-failure treatment recommendations in the oedema case cite the 2021 ESC guidelines, superseded by the 2026 edition (published 28 Aug 2026): the classification (HFrEF < 50%, HFpEF ≥ 50%) already follows 2026, and the reviewer checks each acute recommendation against it (D-030).
- The physiology model has no neural or hormonal regulation; each limit is stated next to the experiment.
- The cell model is tuned to textbook measurements, not taken from a published ionic model: no pumps or exchangers (so the resting potential tracks the potassium equilibrium), no intracellular calcium and therefore no contraction, no T-type calcium current (the node's autonomic tone is usable between about 0.5 and 1.7), no ATP-sensitive potassium channel, drug block is a constant fraction with no use- or voltage-dependence, and currents are in relative units, not picoamperes. All of it is listed on the page beside the result.
- The ECG lab draws clean synthetic tracings: no noise, artefacts or beat-to-beat variability of real recordings, and 16 patterns (no pre-excitation, junctional rhythms, electrolyte disorders or pacemakers yet).
- The echo planes are one static synthetic frame of the HRA heart, whose small cavities and thick walls look contracted: no Doppler, M-mode or motion, no liver or chest wall, schematic great vessels, and no measurements to be taken from them.
- Vessels and conduction system are plausible courses computed on one heart, not segmented anatomy, and no anatomist has checked them (D-044). There are no diagonal, septal or marginal branches, the coronary sinus begins without the great cardiac vein, and at the end of systole a gap opens between right atrium and right ventricle, because each chamber moves on its own: the continuous surface of phase 2 closes it.
- The immersive heart has been tested on a screen and against an emulated headset (iwer, Meta Quest 3) only: nobody has worn a headset or held an AR phone for it, so comfort, frame rate and how closely the heart and the probe follow the hand are unknown. Holding the heart and the probe need controllers (hand tracking gives pointers only), the AR heart floats in front of the viewer instead of resting on a detected surface, and the room shows the same static echo frame as the echo planes.
- OCR reads printed Italian well; handwriting, tables and multi-column pages come out poorly, and a PDF whose own text layer is garbled is not re-read. Search is keyword-based, not semantic.

## Blocked on Antonio / external

| Item | Why it matters | Cost |
|---|---|---|
| AI API key with a hard monthly cap | Free-form answers, oral evaluation and debrief by the paid model; until then the offline professor runs | Usage-based, capped (needs approval) |
| Physician, clinician and anatomist reviewers | Medical sign-off before students see content as final; the review console is ready for them (D-034) | Paid (needs approval) |
| PTB-XL real ECG traces | Real tracings next to the synthetic ones, in the cases and the ECG lab (CC BY 4.0, attribution) | Free, licensing decision |
| Hosting, cloud database and email (Vercel, Supabase, an email provider) | Public beta, password reset, Google sign-in | Free tiers first (needs approval to publish) |
| Payment provider (Stripe) | Paid plans | Per-transaction fees (needs approval) |
| 20 interviews + survey (≥150 students) | Validate H1–H5 | Antonio's time |

## Next step

Phase 1 of the quality roadmap (D-042), one pull request per line, each with the pictures of the heart before and after:

1. **Safety net**: reference pictures of the heart, HeartLab and Anatomia on a phone (done).
2. **Pressures**: one ejection peak in the healthy heart, with a test on the shape of the curve and the seven pathologies compared before and after (done, D-043).
3. **Heart scene in modules**: `HeartScene.tsx` went from 1,325 lines to 324 and eleven modules in `scene/`, each with one responsibility (done). The new scene was compared with the old one node by node at twelve instants of the beat: identical, except for one fault it exposed. The mitral jet overwrote the vector the aortic and pulmonary jets were aimed with, so those two pointed the wrong way.
4. **Anatomy**: coronary arteries in their grooves and moving with the chambers, veins on their openings, conduction system inside the wall with a Purkinje network on both sides (done, D-044).
5. **Flow**: every drop is about 1 mL of the model's blood and runs from the veins to the arteries through the open valves, instead of the white cones (done, D-045).
6. **Texts**: structure cards describe only what the model shows, or say what is missing.
7. **Phone and graphic faults**: no sideways scroll, the credit of the atlas readable, logo, landing labels, framing.
8. **Account roles**: hardening of how they are assigned.
9. **Drawing only when needed**: the 3D stops when paused or off screen.

On 22 Dec 2026 Antonio asked for the heart, the organs and the body to look as real as the trial of the audit, before anything else. So the new heart (continuous surface, branching vessels, tissue materials, the first part of phase 2) comes right after point 5, then the organs and the body; points 6 to 9 are done along the way. The body needs a second atlas, which goes into the repository only once Antonio has approved it.

The blocks of the plan of 6 Dec 2026 (D-032 to D-041) are all done. What remains of the blueprint needs Antonio (an AI key with a cap, reviewers, a closed beta on free hosting, native apps with store fees) or comes later in the roadmap.
