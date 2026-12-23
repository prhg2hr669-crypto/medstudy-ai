# API documentation

HTTP endpoints (`/api/v1/...`, Next.js route handlers in `apps/web/src/app/api/v1`) and the typed contracts between modules. Every request body is validated with a Zod schema on the server, so the same contracts serve the web app, the future mobile app and the tests.

This file is updated whenever an endpoint is added or changed. Endpoints not listed here do not exist.

## Conventions

- JSON in and out, except document upload (`multipart/form-data`), the data export (a JSON file download) and the review to-do list (a Markdown file download).
- **Errors:** `{ "error": string, ...extra }` with a matching HTTP status. The message is Italian and can be shown to the student as is. Validation errors (`400`) add `issues: [{ path, message }]`; rate limits (`429`) add `retryAfter` in seconds and the same value in the `Retry-After` header. Unexpected errors return `500` with a generic message and are logged on the server only.
- **Authentication:** `ms_session` cookie (HttpOnly, SameSite=Lax, Secure in production, 30 days), holding an opaque token that is stored hashed (D-011). Endpoints marked *student* return `401` without a session; *admin* returns `403` for non-admins (the first account to enter the code of the server becomes the admin, D-051); *reviewer* is open to medical reviewers and admins, and *signer* to reviewers only (`403` otherwise, D-034).
- **Same-origin check:** every `POST`, `PUT`, `PATCH` and `DELETE` must come from the app's own origin (`Origin` header, or `Sec-Fetch-Site` when there is none), otherwise `403`. This sits on top of SameSite cookies.
- **IDs:** user-owned records use UUIDs (an invalid UUID in the path returns `404`). Curriculum items use stable string IDs from `@medstudy/content`: topics (for example `cv.physio.cardiac_cycle`), questions, structures, experiments, scenarios.
- **Ownership:** every query on user data is filtered by the session's user; another student's record returns `404`, never `403`.
- **AI replies** carry the provider that answered (`local` or `anthropic`, with a label shown to the student), citations as IDs of retrieved items only, an uncertainty level and, when a cheaper path was used, a `notice` explaining why (consent, kill switch, quota, budget).

## Endpoints

### Health and session

| Method and path | Access | Body | Response |
|---|---|---|---|
| `GET /health` | public | | `{ status: 'ok', contentVersion, ai: { mode: 'local' \| 'paid', killSwitch } }`; no secrets, no user data |
| `POST /auth/register` | public, 10 per network, then one every 6 minutes | `{ email, password (≥10), displayName, acceptTerms: true, acceptEducational: true, aiProcessing? }` | `201 { ok, next: '/benvenuto' }` and a session cookie; `409` if the email exists |
| `POST /auth/login` | public; three token buckets (D-033): one email from one network 8 then one every ~2 min, one account from any network 20 then 20 per hour, one network 60 then 60 per 15 min | `{ email, password }` | `{ ok, next: '/oggi' }` and a session cookie; `401` on wrong credentials, `429` with the wait when a bucket is empty; success clears the email-and-network bucket |
| `POST /auth/logout` | public | | `{ ok }`, session deleted |
| `GET /me` | student | | `{ user, usage }` (profile, plan, role, AI usage this month) |

### Profile and plan

| Method and path | Access | Body | Response |
|---|---|---|---|
| `PATCH /profile` | student | any of `universityId`, `universityName`, `degreeProgramId`, `academicYear (1–6)`, `teachingStrategy`, `dailyMinutes (15–600)`, `completeOnboarding` | `{ ok }`; regenerates the plan when onboarding completes or minutes change |
| `DELETE /profile` | student | `{ password, confirm: 'ELIMINA' }` | `{ ok }`; deletes the account and everything that belongs to it (GDPR art. 17) |
| `POST /profile/consent` | student | `{ aiProcessing: boolean }` | `{ ok, aiProcessing }`; without consent the paid model is never called |
| `GET /profile/export` | student | | JSON file `medstudy-ai-dati-YYYY-MM-DD.json` with all stored data (GDPR art. 20) |
| `GET /subscription` | student | | `{ plan, plans, usage, documents, paymentsActive: false, switchAllowed }` |
| `POST /subscription` | student (admin or development only) | `{ plan: 'free' \| 'premium' \| 'pro' }` | `{ ok, plan }`; `403` while payments are not active (D-024) |
| `GET /admin/ai` | admin | | `{ status, overview }`: AI mode, models, budget, kill switch, usage and cost |
| `POST /admin/ai` | admin | `{ killSwitch: boolean }` | `{ status }`; with the switch on every answer comes from the local professor |
| `POST /admin/claim` | signed in | `{ code }` | `{ ok }`: the account becomes the admin; `403` when the code is not `MEDSTUDY_ADMIN_CODE`, `429` after 5 tries, `404` when no code is set or there is an admin already |
| `GET /admin/reviewers` | admin | | `{ reviewers: [{ id, email, displayName, decisions }] }` |
| `POST /admin/reviewers` | admin | `{ email, reviewer: boolean }` | `{ id, displayName, role }`; names an existing account as medical reviewer or takes the role back (decisions already signed stay); `404` when no account has that email, `409` for an admin account; audited |

### Curriculum, plan and progress

| Method and path | Access | Body | Response |
|---|---|---|---|
| `GET /topics` | student | | `{ topics: [{ id, parentId, title, kind, discipline, state }], edges }`: the knowledge graph with the student's state on every topic |
| `GET /exams` | student | | `{ exams }` |
| `POST /exams` | student | `{ subjectId \| null, name, date (YYYY-MM-DD, not past), format: 'oral' \| 'written' \| 'mixed' }` | `201 { id }`; regenerates the plan |
| `DELETE /exams/{id}` | student | | `{ ok }`; regenerates the plan |
| `GET /plan?from=&to=` | student | | `{ items }` (default: today and the next 13 days) |
| `POST /plan` | student | | the regenerated plan |
| `PATCH /plan/{id}` | student | `{ done: boolean }` | `{ ok }` |
| `GET /progress` | student | | state and evidence of every topic |
| `GET /diagnostic` | student | | `{ questions }` of the initial check, each with its `review` mark (see *Medical review*) |
| `POST /diagnostic` | student | `{ answers: [{ questionId, response }] }`, response `mcq`/`clinical` (`optionId`), `true_false` (`value`), `completion` (`text`) or `skip` | the starting topic states |

### Professor and documents

| Method and path | Access | Body | Response |
|---|---|---|---|
| `POST /professor` | student, rate-limited | `{ message (≤4000), task?, strategy?, context?: { environment, topicId?, selection? }, history?: [{ role, text }] (≤40), state?: { pending? }, useDocuments? (default true) }` | `TutorReply`: `{ text, citations, actions, uncertainty, followUp, state, provider, notice?, refused?, evaluation? }`; `429` with `retryAfter` when rate-limited |
| `GET /documents` | student | | `{ documents, quota: { used, limit, maxPages } }` |
| `POST /documents` | student | `multipart/form-data` with `file`: PDF, `.txt` or `.md`, ≤20 MB; optionally `ocr`, a JSON string `{ engine, pages: [{ pageNumber, text (≤20,000 characters), confidence (0–100) }] }` with the text the browser recognised on the scanned pages (D-035) | `201 { id }`; the recognised text is used only for pages without text of their own; `413` if too large, `400` if `ocr` is malformed, `422` for a scan without usable text (the message says whether recognition was missing or found nothing readable), quota and format errors with their status |
| `GET /documents/{id}` | student | | the document with its stored analysis (syllabus links, suggested cards, and `ocr: { engine, pages: [{ pageNumber, confidence }] }` when pages were recognised) |
| `DELETE /documents/{id}` | student | | `{ ok }` |
| `GET /documents/{id}/pages/{page}` | student | | `{ title, pageNumber, pageCount, text, ocr }`; `ocr` is `{ confidence }` for a recognised page, otherwise `null` |
| `POST /documents/{id}/cards` | student | `{ indices: number[] \| null }` (null = all suggestions) | `{ created }` |

### Practice

| Method and path | Access | Body | Response |
|---|---|---|---|
| `POST /quiz` | student | `{ mode: 'practice' \| 'exam' \| 'check', topicIds?, count (1–40), examId? }` | `201` with the quiz; every curated question carries its `review` mark, questions drawn from the student's own documents carry `review: null`; `404` if no question matches |
| `POST /quiz/{id}/answer` | student | `{ questionId, response, timeMs? }`, response `mcq`, `clinical`, `true_false`, `completion` or `open` | feedback with the correct answer, explanation and sources |
| `POST /quiz/{id}/finish` | student | | the summary |
| `GET /flashcards` | student | `?view=all` for the deck | `{ queue }` of due cards, or `{ cards }` |
| `POST /flashcards` | student | `{ cards: [{ front, back, topicId? }] (1–20), origin: 'manual' \| 'professor' }` | `201 { created }`; `409` on a duplicate front |
| `PATCH /flashcards/{id}` | student | any of `front`, `back`, `suspended` | `{ ok }` |
| `DELETE /flashcards/{id}` | student | | `{ ok }` |
| `POST /flashcards/{id}/review` | student | `{ rating: 1–4, durationMs? }` | `{ due, state }` from FSRS |
| `GET /oral` | student | | `{ rubrics, recent }`; each rubric carries its `review` mark or `null` |
| `POST /oral` | student | `{ rubricId }` | `201` with the first question |
| `GET /oral/{id}` | student | | the session |
| `POST /oral/{id}/answer` | student | `{ text (≤4000) }` | the next question or follow-up |
| `POST /oral/{id}/finish` | student | | the report: covered and missing points |

### Environments

| Method and path | Access | Body | Response |
|---|---|---|---|
| `POST /anatomy` | student | `{ structureId, found: boolean, attempts (1–5) }` | `{ outcome }`: first try counts as correct, later tries as partial |
| `POST /biolab` | student | `{ experimentId, prediction, value }` | `{ correct, expected, limit }`; the model's limit is always returned with the result |
| `POST /biolab/cellula` | student | `{ presetId (≤40), prediction (≤40) }` | `{ correct, expected }`: grades the prediction of a cell preset against the model's known answer and returns the explanation the page then shows; records a learning event on the preset's topic (`biolab_cell_prediction`, weight 0.8); `404` for an unknown preset or a preset that asks no question (D-040). The simulation itself runs in the browser and is never sent to the server |
| `POST /ecg/readings` | student | `{ patternId (≤40), values: { [param]: string \| number }, seed (1–2³¹), answers: { rate?, rhythm?, p?, pr?, qrs?, axis?, st?, diagnosis? } }` (each answer a string of at most 40 characters or a number 0–1000, `null` for a skipped step) | `{ patternId, steps: [{ step, outcome, answer, expected, explanation }], score, max, facts }`: the server draws the same tracing from the seed and grades it again, so the client's score is never trusted; unknown values fall back to the pattern's defaults and numbers are snapped to the slider step and clamped to its range; records a learning event on the pattern's topic (`ecg_reading`, weight 0.8) and, for patterns outside the normal ECG, one for the systematic reading on `cv.ep.normal_ecg` (weight 0.5); `404` for an unknown pattern (D-036) |
| `POST /echo/quiz` | student | `{ seed (1–2³¹), answers: { view?, structure? } }` (each a string of at most 60 characters, or `null` when skipped) | `{ seed, viewId, target, steps: [{ step, answer, key, outcome }], score, max }`: the server rebuilds the case of "Riconosci la vista" from the seed (view and structure under the arrow) and grades it again, half a point for a view of the right window; records a learning event on `cv.clin.echocardiography` (`echo_view`, weight 0.8) and, unless the structure was skipped, one on the structure's anatomy topic (weight 0.4) (D-037) |
| `GET /sim` | student | | `{ scenarios, recent }` (public scenario data only; three cases today: anterior STEMI, acute pulmonary oedema and atrial fibrillation with a rapid ventricular response) |
| `POST /sim` | student | `{ scenarioId }` | `201` with the session and the public state |
| `GET /sim/{id}` | student | | the session; once it has ended, also the debrief and `extras` (a debrief stored before engine 0.3 is completed with its milestones and the action that ended the case when read, D-028) |
| `POST /sim/{id}/act` | student | `{ action }`: `ask { text }`, `examine { itemId }`, `order { investigationId }`, `treat { treatmentId }`, `diagnose { diagnosisId }`, `differential { diagnosisIds (1–6) }`, `wait { minutes (1–30) }` or `end` | `{ state, events, debrief, extras }`; `debrief` and `extras` are `null` until the case ends (D-017). Events include treatment effects that arrive later on the case clock and deterioration that can end the case. The debrief has `outcome` (`transferred`, `deteriorated`, `timeout` or `stopped`), `endedBy` (the action key or event id that ended the case), `milestones` (minute reached and the case's target), the rubric items and counts; `extras` has the case's own `outcome` title and text, `next` links, topic titles, the case's ECG tracings and, when the case declares it, `physiology`: two parameter sets of the 0D model that the browser computes (D-029) |

### Medical review

Curated content (365 items in 12 kinds: scenarios, cards, questions, topics, oral rubrics, anatomical structures, BioLab experiments, pathology presets, the 13 cells of the cell laboratory, synthetic ECG tracings and the 16 patterns of the ECG lab, the 11 echo views, the physiology model) is signed off version by version (D-034). An item's version is the SHA-256 of its canonical JSON; its state is `unreviewed`, `approved`, `changes_requested` or `stale` (the file changed after the last decision). Student-facing endpoints and pages show a **review mark** `{ state, reviewerName?, at? }`, with the reviewer's name and date only when the current version is approved.

| Method and path | Access | Body | Response |
|---|---|---|---|
| `GET /review` | reviewer | | `{ rows: [{ kind, id, title, topic, state, lastAt, lastBy }], byKind, totals, total }` |
| `GET /review/{kind}/{id}` | reviewer | | `{ item: { kind, id, title, topicId, hash, data, studentHref }, topic, state, changes, history }`: `changes` lists field by field what changed since the last decision when the item is `stale`; `history` lists every decision with `current` true when it was made on this version; `404` for an unknown kind or id |
| `POST /review/{kind}/{id}` | signer | `{ hash, decision: 'approved' \| 'changes_requested', checklist: { [checkId]: boolean }, notes? (≤4000) }` | `201 { id, at, state }`; `409` when `hash` is not the current version (the file changed while the reviewer was reading), `400` when an approval misses a check of the item's checklist or a request for changes has no note (≥10 characters); audited as `review.approve` or `review.request_changes` |
| `GET /review/export` | reviewer | | Markdown file `revisione-da-fare-YYYY-MM-DD.md` for the content team: requested changes with the reviewer's notes, then the items changed since their review |

## Module contracts

| Package | Exposes |
|---|---|
| `@medstudy/content` | Topics and edges, knowledge cards, questions, diagnostic set, oral rubrics, anatomy structures, sources, curriculum seeds, `CONTENT_VERSION` |
| `@medstudy/physio` | `CardioSimulation` (0D time-varying elastance + Windkessel, fixed-step RK4), `runToSteadyState`, default parameters and reference ranges, `PATHOLOGIES` presets, `EXPERIMENTS` with expected results and stated limits, synthetic lead II ECG |
| `@medstudy/sim` | Scenario schema, the pure engine `act(scenario, state, action) → { state, events }` with delayed effects and deterioration, the debrief with `milestonesOf` and `outcomeOf`, the three scenarios, 12-lead ECG generator with separate atrial and ventricular schedules (sinus rhythm with extrasystoles, atrial fibrillation and flutter, AV blocks, ventricular tachycardia; normal conduction or bundle branch block; profiles for anterior STEMI and left ventricular hypertrophy with strain) and the facts measured on a strip; `@medstudy/sim/case-ecg`: the clinical rhythm of a scenario mapped onto that generator, shared by the bedside monitor, the 12-lead tracing and the review console; `@medstudy/sim/ecg-lab`: the 16 teaching patterns, the guided-reading steps, `readingCase(seed, groups?)` and `gradeReading(patternId, values, seed, answers)` |
| `@medstudy/learning` | Topic states from learning events, FSRS scheduling, grading, oral evaluation by rubric, planner, recommendations, analytics |
| `@medstudy/ai` | `AiGateway`, local professor, Anthropic adapter (off without key and budget), plans and quotas, pricing, safety rules, document analysis |
| `@medstudy/db` | Drizzle schema, generated migrations, PGlite client with migrate and seed |
