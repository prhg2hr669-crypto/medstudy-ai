# Competitive analysis and strategy (D1)

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

The concept is strong where it connects things and weak where it lists things. Its real asset is one learning profile and one topic graph shared by an AI professor, a 3D organ, a physiology simulator, a clinical case and an exam engine. Building seven environments in parallel would destroy that asset; building one organ through all four lenses proves it.

## Concept evaluation

| Dimension | Assessment |
|---|---|
| User value | High where it removes the hardest work: understanding mechanisms (cardiac cycle, RAAS) and rehearsing oral exams. Low where it repeats free tools (PDF summaries). |
| Differentiation | High for the *combination*; no single feature (3D, AI tutor, virtual patient, flashcards) is new on its own. |
| Retention | Driven by exam calendars and spaced repetition, not by 3D. 3D drives acquisition and conversion. |
| Willingness to pay | Proven category: students already pay AMBOSS, Complete Anatomy, Full Code. Italian price sensitivity is unvalidated. |
| Scalability | Content is the bottleneck: every organ, case and experiment needs medical review. |
| Operating cost | Text AI is cheap; voice, 3D production and medical review are the real costs (see D7). |

## Strongest opportunities

1. **Oral exam simulator in Italian.** An examiner that asks follow-ups, scores completeness and reasoning, and links each gap to the right lesson or 3D moment. Recurs every exam session, so it supports a subscription.
2. **HeartLab.** A heart you can play: pressures, volumes, valves and ECG move together. Core to Anatomia and Fisiologia, extends naturally to Patologia and Cardiologia, and produces visuals students share.
3. **Context bus.** The AI knows what you are looking at (the selected valve, the simulation phase, the document page). This is the compounding moat: every new environment makes the professor smarter.
4. **Italian curriculum model.** University, year, exams, dates and syllabus drive a study plan. Nobody we found does this for degree exams; Italian platforms target the SSM or the semestre filtro.
5. **Institutional licensing (later).** Full Code charges organisations $120 per seat per year ([pricing](https://fullcodemedical.com/pricing/)), a useful benchmark for HeartLab and simulation seats.

## Weak or unrealistic ideas, and what to do instead

| Blueprint idea | Problem | Recommendation |
|---|---|---|
| Seven environments as the first product | Each is a company; quality would be thin everywhere | One vertical (cardiovascular) through all four lenses first |
| Phase 1 = generic study tools | Free in NotebookLM and ChatGPT study mode | Keep as utility; lead with HeartLab and oral exams |
| Whole-body anatomy at incumbent depth | Incumbents have years of assets at €23 to $75 | Organ by organ, physiology first; license only where needed |
| AI "teaches entire subjects" | Accuracy risk without curated grounding | AI teaches over a reviewed topic graph plus the student's own documents |
| AI-generated visual explanations | Free generation produces plausible but wrong visuals | AI composes a whitelist of validated visual actions and primitives |
| Ten hospital departments, eight labs | Every scenario needs clinical review | One flagship case, then ten cardiology and emergency cases; one cardiac lab |
| Avatars, VR, native apps early | Expensive, little learning value before content matures | Responsive web and PWA until Phase 8 |
| Graph database from day one | Extra operations for a few thousand nodes | Postgres tables plus recursive queries; revisit at scale |
| €9.99 / €14.99 fixed monthly | Italian willingness to pay and exam seasonality unvalidated | Test annual plans and an "exam session pass" |

## Competitor landscape

Prices verified on the linked pages on 29 Nov 2026; "not verified" means the page did not load or did not state it.

| Product | Does well | Gap we can exploit | Price |
|---|---|---|---|
| [NotebookLM](https://blog.google/technology/google-labs/notebooklm-student-features/) | Flashcards, quizzes, learning guide, audio and video overviews from your sources | Generic: no curriculum, no 3D, no simulation, no learner model across tools | Not stated on page |
| [ChatGPT study mode](https://openai.com/index/chatgpt-study-mode/) | Step-by-step Socratic tutoring | Generic; no curated medical grounding or exam calendar | Included in Free plan |
| [AMBOSS](https://www.amboss.com/int/pricing) | Medical library, USMLE Qbank, clinical tools | English, USMLE-centric, no 3D or physiology simulation | $19.99/mo; $12.50/mo yearly; Qbank bundle $448 |
| [Lecturio](https://www.lecturio.com/medical/medical-students-it/) | Videos, Qbank, AI tutor, Italian interface | "Most material is in English"; no Italian universities named | Annual plans; EUR figure unclear on page |
| [Osmosis AI](https://www.elsevier.com/about/press-releases/elsevier-launches-study-companion-osmosis-ai-to-transform-how-medical) (Elsevier) | Videos and an AI study companion | English, US curriculum | Not verified |
| [Complete Anatomy](https://store.3d4medical.com/complete-anatomy/license/student) | Best-in-class 3D, dissection, radiology, courses | Courses English only; not built around Italian exams or orals | $74.99/yr student; $29.99 first year |
| [Visible Body Atlas](https://apps.apple.com/it/app/id1117998129) | Mature 3D atlas, Italian language, 4.8 stars (4.5K ratings) | Reference tool, not adaptive, no tutoring | €22.99 one-off, add-ons €8.99 to €22.99 |
| [BioDigital Human](https://pricing.biodigital.com/) | 3D platform with SDK on School and Business plans | Platform, not a study product; possible licensor | Personal $0 (10 model views/month) |
| [Full Code](https://fullcodemedical.com/pricing/) | 300+ cases, AI patient conversations, debriefs | English, emergency focus, not linked to anatomy or physiology study | $11.99/mo; $71.99/yr; orgs $120/seat/yr |
| [Body Interact](https://www.wolterskluwer.com/en/news/medical-students-get-ready-to-diagnose-and-treat-patients-with-realistic-3d-virtual-simulation) | Institutional 3D virtual patients | Sold to institutions, not students | Not public |
| [Mood / TheFaculty](https://www.avvenire.it/attualita/il-semestre-filtro-degli-aspiranti-medici-si-prepara-con-quiz-piattaforme-e-ia_113188) | Official semestre filtro platform with AI trainer, 44 universities | Only chemistry, physics, biology of the filter semester | Not stated |
| [semestreaperto-medodovet.it](https://en.ilsole24ore.com/art/online-medicine-platform-to-help-students-prepare-for-their-term-exams-including-exam-simulations-AIKovgxD) (CRUI, CISIA) | Free official exercises and simulations | Filter semester only | Free |
| [iatroX, CTO, Peer4Med, Secret SSM, Hypocampus](https://www.iatrox.com/blog/app-studenti-medicina-italia-ssm-simulazioni) | Italian SSM question banks and courses | Target the post-degree SSM exam, not degree exams | Not stated |

*[Diagram: market map · competitors grouped by zone, from the products in the table above]* (see Phase 0 doc)

The top-right zone is empty today: immersive products ignore Italian exams, and Italian products stop at text and quizzes.

## Market gaps

- **Italian degree exams are unserved.** International tools are English and USMLE-shaped; Italian tools serve the filter semester or the SSM.
- **Nobody links the lenses.** 3D apps do not tutor; tutors do not show; simulators do not connect back to anatomy and physiology study.
- **Physiology in motion is rare.** 3D tools excel at structure; we found no student product where the cardiac cycle is a live model you change and measure.

## Unique value proposition

**For Italian medical students preparing hard, mostly oral exams, MedStudy AI is the learning environment where every topic can be explored in 3D, simulated, applied to a clinical case and rehearsed with an examiner, all connected and in Italian.** Unlike AMBOSS or Lecturio it follows the student's own university programme; unlike Complete Anatomy it explains mechanisms and examines; unlike NotebookLM it is grounded in reviewed medical content.

Positioning line: *"Beyond studying. Experience medicine."* (kept from the blueprint).

## Hypotheses to validate in Phase 0

| # | Hypothesis | How we test | Pass threshold |
|---|---|---|---|
| H1 | Oral exam rehearsal is a top-3 pain for years 2 to 5 | 20 interviews + survey | Top-3 for at least 50% of respondents |
| H2 | Visual mechanisms (cardiac cycle, RAAS) are hard to learn from books | Same | Top-3 for at least 40% |
| H3 | Students already pay for study tools | Survey | At least 30% pay for one tool today |
| H4 | Acceptable price is €6 to €12 per month or €50 to €90 per year | Van Westendorp questions | Median "acceptable" in range |
| H5 | The HeartLab prototype creates an "aha" | 10 moderated sessions | At least 7 of 10 say they would use it to study |
