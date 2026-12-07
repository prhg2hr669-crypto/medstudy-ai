# Testing strategy

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

## Testing strategy

| Layer | Tests |
|---|---|
| Physiology model | Unit tests against reference values (normal adult EDV, ESV, stroke volume, aortic pressures) and stability tests across parameter ranges |
| Scenario engine | Deterministic replay tests; property tests that every state is reachable and every path ends |
| AI | Golden-set evaluation in CI; schema validation of every structured output |
| UI | Vitest and Testing Library; Playwright end-to-end for J1 to J5; visual regression for design system components |
| 3D | Frame-time budgets in CI with headless Chromium; asset size budgets |

## Implementation notes (updated 2026-12-07)

What runs today, all free and all in CI (`.github/workflows/ci.yml`, GitHub Actions, on every pull request and on `main`, about 3 minutes):

| Layer | What is tested | Where | Count |
|---|---|---|---|
| Physiology model | Adult reference ranges at rest, steady state, the seven phases in textbook order, valve and heart-sound timing, volume conservation, determinism, numerical stability across the experiment ranges, the four BioLab experiments and five pathology presets moving in the stated direction, synthetic lead II | `packages/physio/src/model.test.ts` | 42 |
| AI gateway and local professor | Free local professor without key or budget, consent, real-patient refusal, kill switch, quotas, worst-case cost against the budgets, budget alerts, cache, rate limits (in memory and through an injected shared limiter), fallback on provider errors, citations and actions only from what was provided, the four teaching strategies, instructions hidden in documents neutralised, document analysis with page-exact chunks | `packages/ai/src/*.test.ts` | 48 |
| Learning engine | Topic states from events, FSRS scheduling, grading, oral evaluation by rubric, planner, recommendations | `packages/learning/src/learning.test.ts` | 22 |
| Scenario engine | Pure and reproducible engine, patient answers only from the fact sheet, clock and delayed results, results keep the rhythm they were recorded in, authored timed events, treatment prerequisites, time limit, debrief line by line, 12-lead generator (Einthoven and Goldberger consistency, anterior STEMI with reciprocal changes, left ventricular hypertrophy with strain); for the pulmonary oedema case: good management with delayed treatment effects, deterioration that ends the case, nitrates at low pressure, delayed effects dropped when the case ends, poor management, milestones and outcomes, and the two physiology states differing only in the treatment's parameters; every scenario file's references, topics, milestone and outcome keys | `packages/sim/src/sim.test.ts` | 24 |
| Content | Schema, IDs, references and cycles; every item marked draft until reviewed; only bibliography sources; every multiple-choice option has a rationale and exactly one key; prerequisite order; Italian text matching | `packages/content/src/content.test.ts` | 14 |
| Database | Migrations apply once on PGlite, case-insensitive unique emails, Italian full-text search, cascade of account deletion, idempotent seed; rate-limit buckets: burst then refusal with the exact wait, refill capped at capacity, concurrent requests never over-allowed, a slow clock never adds tokens, reset and pruning; review decisions append-only (no update or delete, the signature kept when the reviewer's account is deleted) | `packages/db/src/db.test.ts` | 12 |
| Web | Content security policy: nonce and 'strict-dynamic' for scripts, no eval in production, no frames or plugins, development and HTTPS variants, fresh 128-bit nonces. Medical review: only the exact reviewed version counts as approved, what students are told, every check for an approval and a note for a request, stable JSON, field-by-field differences; on the database: every kind of content covered with its hash recomputed, the authoring status left out, refusals (unknown item, version changed meanwhile, missing check, missing note), approval with its audit entry, changed items with their differences, queue order and export, reviewers named and revoked (never an admin account). OCR: recognised text tidied (hyphenated words joined, blank lines, a per-page cap), the empty-page rule, the self-hosted engine versions matching the installed packages; uploads of a scanned PDF: refused without recognised text or with nothing readable, the text kept only on pages without their own, marked with its confidence, and no flashcards or questions from an uncertain page | `apps/web/src/lib/*.test.ts`, `apps/web/src/server/*.test.ts` | 28 |
| End to end | 28 Playwright scenarios in Chromium against the production build, including both hospital cases played to their debrief, the content security policy (nonce on every script, an injected inline handler refused by the browser), the sign-in limit, the review console (an admin names a reviewer, who requests changes and then approves a card that a student then sees as reviewed, while students cannot open the console and admins cannot sign), and a scanned PDF read by OCR in the browser with no request to another origin | `apps/web/e2e` | 28 |

**End-to-end design.** `e2e/serve.mjs` starts `next start` on port 3100 (or `next dev` when there is no build) with a fresh PGlite directory, so every run begins from an empty database. A setup project signs a new student up through the UI, completes onboarding and the initial check, and saves the session for the other projects. Projects: `public` (landing, sign-in redirect, wrong password, manifest and service worker, real 404, offline page, content security policy, sign-in limit), `desktop` at 1440×900 (every study feature and every environment, including the 3D ones, the review console with three accounts in separate browser contexts, and the OCR of a one-page scan generated by `e2e/files/make-scan.py`), `phone` on a Pixel 7 (no sideways scroll on the main screens, the case room tabs, the universe card). An automatic fixture fails any test whose page logs a console error or throws, so silent breakage does not pass.

**Commands.**

```bash
pnpm lint && pnpm typecheck && pnpm test                 # unit and static checks
pnpm --filter @medstudy/web build                        # production build used by the e2e suite
pnpm e2e                                                 # end to end (Chromium, no traces)
```

**Not yet covered.** Golden-set evaluation of the paid model (no key yet), visual regression, frame-time budgets for the 3D scenes, accessibility audits beyond the roles and names the e2e tests query.
