# Technical architecture (D3)

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

A modular monolith in TypeScript with Postgres as the single source of truth. Three runtime pieces only: a Next.js web app, a background worker, and managed Postgres (EU region). 3D rendering, the physiology model and the scenario engine run in the browser, so they cost nothing per user and work offline once loaded.

*[Diagram: system architecture · browser, server, data and AI providers]* (see Phase 0 doc)

Every AI request leaves the browser through the context bus and the AI gateway, so quotas, routing and cost logging sit in one place.

## Stack decisions

| Layer | Choice | Why | Alternatives considered |
|---|---|---|---|
| Repo | pnpm + Turborepo monorepo | Shared packages between web, worker and later mobile | Nx |
| Web | Next.js (App Router), React, TypeScript | SSR for landing and SEO, server actions as backend-for-frontend | Remix, SvelteKit |
| Styling | Tailwind with our own token layer; Radix primitives (unstyled, accessible) | Custom look without rebuilding accessibility | Component libraries (generic look) |
| Motion | Motion for UI; GSAP only for long scripted timelines | Small, declarative | Framer-only |
| 3D | three.js + React Three Fiber + drei, three-mesh-bvh for picking | Mature WebGL ecosystem, glTF native | Babylon.js |
| Data | Supabase: Postgres, Auth, Storage, Row Level Security, pgvector, queues | One managed service, EU region, free tier for development | Neon + Clerk + S3 (more vendors) |
| Assets | Cloudflare R2 behind CDN | $0.015/GB-month and free egress ([R2](https://developers.cloudflare.com/r2/pricing/index.md)) | Supabase Storage (egress billed) |
| Worker | Node worker on a Postgres-backed queue | Long jobs (PDF parsing, embeddings, batch generation) without new infrastructure | Separate Python service |
| Python | Offline only: 3D asset pipeline, content tooling, evaluations | Scientific libraries where useful, not in the request path | Python API at runtime |
| Observability | Sentry, PostHog (EU), OpenTelemetry spans on every AI call | Errors, product analytics, cost per call | Datadog (cost) |

## Frontend architecture

- **Shell:** one persistent shell with the context strip (current topic), the environment dock and the command palette; environments are route groups that keep the topic in the URL (`/t/cv.heart.left_ventricle/anatomy`).
- **State:** server data via TanStack Query; local scene and simulation state in Zustand stores per environment; the **context bus** is a small typed store every environment writes to and the professor reads.
- **Heavy work off the main thread:** physiology integration and PDF preview in Web Workers; 3D assets streamed and cached.
- **Capability tiers:** GPU and memory detection selects high, medium or low 3D tiers; the lowest tier swaps the live scene for a lighter mesh, never for a fake image.

## Backend architecture

- **Modules (in one codebase):** auth and profile, curriculum, topic graph, documents, AI orchestration, learning analytics, exam engine, simulation content, subscriptions, content management.
- **Contracts:** each module exposes typed functions and Zod schemas; the topic ID (for example `cv.heart.left_ventricle`) is the shared key across all modules.
- **API surface:** server actions for the web app; a versioned REST API (`/api/v1/...`) generated from the same schemas for the mobile app later.
- **Split rule:** a module becomes a separate service only when it needs independent scaling or a different runtime (voice is the likely first candidate).

## AI orchestration

Every AI call goes through one gateway that picks the model by task, assembles context, enforces quotas and logs cost.

| Task | Default model (price per MTok in/out) | Fallback | Why |
|---|---|---|---|
| Tutor chat, quiz and flashcard drafts, patient dialogue | Claude Haiku 5.5 ($0.10 / $0.50) | Gemini 2.5 Flash-Lite ($0.10 / $0.40) | Fast and cheap for high volume |
| Deep explanations, oral exam evaluation, case debrief | Claude Sonnet 5.5 ($2 / $10) | Gemini 3.5 Flash ($1.50 / $9.00) | Quality where it matters |
| Offline content authoring (always human-reviewed) | Claude Opus 5.5 ($4 / $20), Batch API at 50% off | Sonnet 5.5 | Best drafts for reviewers |
| Embeddings | gemini-embedding-001 ($0.15) | gemini-embedding-2 ($0.20) | Multilingual, cheap |
| Voice (Phase 7) | OpenAI GPT-Live ($0.05/min active) or gpt-realtime-2.1-mini | Speech-to-text + text model | Natural turn-taking |

Prices from [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), [Google](https://ai.google.dev/gemini-api/docs/pricing) and [OpenAI](https://developers.openai.com/api/docs/pricing), checked 29 Nov 2026. Google states that free-tier content is "used to improve our products", so user data only ever goes to paid tiers.

**Context assembly.** The gateway combines: environment context from the bus, the topic and its neighbours from the graph, reviewed knowledge cards, retrieved chunks from the student's documents (hybrid Italian full-text + vector search), and the learner's states for those topics. Example payload from HeartLab:

```json
{
  "env": "heartlab",
  "mode": "socratic",
  "topic": "cv.heart.left_ventricle",
  "selection": { "entity": "cv.heart.mitral_valve", "state": "closed" },
  "sim": { "phase": "isovolumetric_contraction", "t_ms": 140, "params": { "hr": 72, "emax": 2.5 } },
  "learner": { "cv.physio.cardiac_cycle": "developing" },
  "exam": { "name": "Fisiologia I", "date": "2027-01-20", "format": "oral" }
}
```

**Visual actions, not generated pictures.** The model can only request actions from a whitelist that the scene really supports, validated by schema before execution: `highlight`, `isolate`, `set_view`, `play_phase`, `set_param`, `open_diagram`, `create_flashcards`, `quiz_me`. This is how the professor "draws while teaching" without inventing visuals.

**Safety and reliability.** Answers separate retrieved facts (with source and page) from explanation; an uncertainty flag appears when retrieval is weak; requests about real patients get a fixed educational refusal; no fabricated citations (citations are only ever IDs of retrieved items).

**Cost controls.** Per-user ledger of tokens and euros; daily and monthly quotas per plan; rate limits; prompt caching of stable prefixes; cached answers for reviewed explanations; budget alerts at 50%, 80% and 100% of the monthly cap; a global kill switch that degrades to cached content; provider fallback on errors.

**Evaluation.** A golden set of at least 200 Italian questions per major topic, reviewed by a physician, with rubric scoring by a stronger model plus human spot checks; any prompt or model change must pass it in CI before release.

## 3D architecture

1. **Source:** HRA heart (CC BY 4.0, GLB) as base geometry (see D5).
2. **Authoring in Blender:** split and name meshes with topic IDs, add missing sub-structures (leaflets, chordae, conduction pathway as a labelled schematic), shape keys for the cardiac cycle.
3. **Optimisation:** gltf-transform with Meshopt or Draco geometry and KTX2 textures; three LODs; budget under 8 MB for the first view.
4. **Delivery:** versioned files on R2 and CDN, with a manifest that maps entities to topic IDs, names (Italian, English, Latin) and licences.
5. **Runtime:** the physiology model drives shape keys and valve states every frame; blood flow is drawn as drops of about 1 mL placed by the model's volumes and flows (D-045); picking via BVH raycasting; section planes via clipping.
6. **Future:** WebGPU renderer where available; the same scenes reused for WebXR.

## Simulation architecture

Scenarios are versioned data files validated by schema; the engine is a pure function `(state, action, clock) → (state', events)`, so every run is reproducible and testable.

```yaml
id: ed.chest_pain.stemi_anterior
version: 0.1.0
review: { clinician: TBD, date: TBD, references: [esc_acs_2023] }
states:
  arrival:   { vitals: { hr: 102, sbp: 145, dbp: 90, spo2: 95 }, next: [history] }
  ecg_done:  { reveals: [ecg.st_elevation_v1_v4] }
events:
  - when: "clock > 10min and not action.ecg"
    do: [ penalty: door_to_ecg, add_finding: worsening_pain ]
rubric:
  critical: [ecg_within_10min, recognise_stemi, consider_aortic_dissection, activate_cath_lab]
```

The LLM plays the patient only from the scenario's fact sheet: it can disclose a fact when the student's question matches that fact's intent, and it cannot add symptoms or results.

## Physiology model (HeartLab and BioLab)

A lumped-parameter (0D) model: time-varying elastance chambers plus Windkessel circulations, integrated with RK4 in a Web Worker. It is a teaching model, documented with its assumptions.

```latex
P_{LV}(t) = E(t)\,\big(V_{LV}(t) - V_0\big), \qquad E(t) = E_{min} + (E_{max} - E_{min})\, e_n(t)
```

```latex
C_{art}\,\frac{dP_{art}}{dt} = Q_{Ao}(t) - \frac{P_{art} - P_{ven}}{R_{sys}}
```

Valves are diodes with resistance (stenosis raises resistance; regurgitation adds a backward conductance). Outputs feed the Wiggers diagram, the PV loop and the 3D deformation. CircAdapt (Maastricht University) is a research-grade reference model we can use for validation once its licence is checked.

## Mobile and VR

- **Mobile (Phase 8):** Expo and React Native reusing the topic-graph, scenario engine, physiology and API client packages; flashcards, professor, plans and notifications first; 3D on mobile via R3F native after a performance spike.
- **VR (Phase 8+):** WebXR with @react-three/xr on the same scenes and entity IDs; hand selection of structures and walk-in heart; no separate content pipeline.

## Security and privacy

API keys only on the server; EU region for data; data processing agreements with each AI provider and preference for zero-retention options; DPIA before public launch; content security policy; rate limiting; audit log for admin and content changes; no real patient data in development or scenarios.

## Repository layout

```
apps/web            Next.js app (UI, server actions)
apps/worker         background jobs
packages/ui         design system
packages/topics     topic graph schema, IDs, seed
packages/physio     cardiovascular model
packages/sim        scenario engine + schemas
packages/ai         gateway, router, prompts, evals
packages/db         migrations, typed client
content/            scenarios, knowledge cards, asset manifests
docs/               the files named in this document
```

## Implementation notes (2026-12-01)

What the code does today, where it differs from the target above, and why. Everything below runs locally at zero cost.

**Stack as built.** pnpm 10 + Turborepo; Node 22; TypeScript 5.9 strict (D-013); Next.js 16 App Router and React 19; Tailwind CSS 4 with our own tokens (no Radix: the few interactive primitives are hand-written with native elements and ARIA); motion with CSS transitions and keyframes (no Motion or GSAP yet); three.js 0.187 + React Three Fiber 9 + drei 10 (picking with R3F raycasting, no three-mesh-bvh yet); Drizzle ORM on PGlite (D-010) instead of Supabase; own authentication (D-011); Zod 4 for every boundary; Vitest and Playwright. No worker app, no R2, no Sentry or PostHog: each needs an account and comes with the cloud move.

**Frontend.** Route groups `(app)` (signed-in shell with navigation), `(review)` (the medical review console at `/revisione`, with its own layout so a reviewer needs no study profile), `(auth)` and public pages (landing, privacy, terms, offline). Pages are server components that read through the server modules directly; client components call the REST API with a small `lib/api.ts` helper. Local state is React state per environment (no TanStack Query or Zustand needed so far). The topic travels in the URL as a query parameter (`/anatomia?structure=lad`, `/universo?topic=…`, `/quiz?topic=…`) rather than the `/t/{topic}/{lens}` scheme. The "context bus" is the `context` each environment sends with a professor request (`environment`, `topicId`, `selection`). 3D scenes load with `next/dynamic` (client only), detect WebGL and fall back to lists or text instead of a fake image.

**Backend.** Modules are `apps/web/src/server/*.ts` plus the packages; every mutation goes through `/api/v1` route handlers (`API_DOCUMENTATION.md`), not server actions, so the future mobile app uses the same API. A shared wrapper enforces the session, a same-origin check on every state-changing request, Zod validation and Italian error messages. Document processing (pdf.js text extraction, chunking by page, topic tagging, extractive summary and cloze cards) runs inside the upload request; a queue comes with the worker. Scanned pages are recognised before the upload, in the student's browser: pdf.js renders each page without a text layer and tesseract.js (Tesseract compiled to WebAssembly, in a web worker) reads it with the Italian model; the server accepts that text only for pages with no text of their own and labels them with their confidence (D-035). The OCR engine, the model and the pdf.js worker are copied from `node_modules` into `public/vendor` by `apps/web/scripts/vendor-assets.mjs` when the app is built or started, under versioned paths, so no CDN is involved.

**AI orchestration.** `@medstudy/ai` `AiGateway` is the only path to a model. Order of checks: per-user rate limit, real-patient refusal, deterministic grading of a pending answer, then (only if a paid provider is configured) consent, kill switch, plan quotas, the per-user and global monthly budgets checked against the worst-case cost before sending, the answer cache, and fallback to the local professor on any error or unusable output. The paid adapter uses the official Anthropic SDK with the routes Haiku 5.5 (chat) and Sonnet 5.5 (deep tasks), prompt caching of the system prompt and a JSON reply schema; it stays off unless `ANTHROPIC_API_KEY` and `AI_MONTHLY_BUDGET_EUR > 0` are set on the server (D-012). Citations and scene actions are filtered to what was provided and whitelisted. Retrieval is Italian full-text search, not vectors (D-023). Gemini, embeddings and voice providers are not implemented.

**3D.** The heart is two files in `public/models`, built once from the Human Reference Atlas (CC BY 4.0, D-008) by `apps/web/scripts/build-heart.ts` and the stages in `scripts/heart/` (D-046) and kept in the repository; the atlas files are not. `heart.glb` (1.9 MB, quantised and meshopt-compressed) holds what is drawn, `heart-solids.glb` (150 KB) the same structures as closed solids for the echo planes. Blender runs once, in the stage that traces the light (`scripts/heart/bake.py`); the app needs neither it nor the atlas. The files are loaded with Draco off and cached by the service worker. The code is in `apps/web/src/components/heart`: `HeartScene.tsx` is the React side (canvas, camera requests, labels), `HeartRoom.tsx` the same heart in the room (D-041), `SceneControls.tsx` the buttons the pages share, `blood.ts` where each millilitre is during a beat, from the model alone, and `motion/volumes.ts` the amplitudes that give the drawn chambers the volumes of the simulation. `scene/` holds what is drawn and how it moves, without React and testable in Node: `asset.ts` (reads the file), `model.ts` (structures, shapes for the pointer, seams), `movement.ts` (the displacement of the points on the graphics card, and of single points for labels and picking), `impulse.ts` (the electrical wave), `way.ts` and `flow.ts` (the lines of the blood and its drops), `frame.ts` (one instant of the beat), `signals.ts` (inflows and electrical times), `appearance.ts` (layers, shells, picking, cuts), `camera.ts`, `labels.ts`, `section.ts` (the echo cut), `light.ts`, `quality.ts` (the three levels of detail, D-047), `materials.ts` and `palette.ts`. `components/tissue` knows nothing of the heart: it is the material, the relief and the studio light that the other organs will use. Capability tiers stop at the WebGL check and the levels of detail; there are no KTX2 textures because there are no texture maps.

**Simulation.** `@medstudy/sim` implements the pure engine described above: scenarios are TypeScript data validated by a Zod schema, `act(scenario, state, action)` returns the next state and events, results keep the rhythm they were recorded in (D-016), and the debrief compares the log with the rubric. The patient answers only from the fact sheet by intent matching; no model plays the patient yet. Since engine 0.3 a treatment can carry a delayed effect (`later`), an authored event can end the case (`ends`, end reason `deteriorated`), and each scenario declares its own time milestones, debrief openings (`outcomes`) and an optional `physiology` block: two parameter sets of the 0D model that the debrief runs in the browser and compares as pressure–volume loops (D-028, D-029). Two scenarios exist (anterior STEMI, acute pulmonary oedema). The medical sign-off is not a field of the scenario file, unlike the `review:` line in the target example above: it is recorded per version in the review console (D-034), like every other curated item.

**Physiology.** `@medstudy/physio` is the 0D model above, integrated with fixed-step RK4 (0.5 ms). It runs on the main thread once per configuration to steady state and the scene replays the recorded beat (D-026). It shows the dicrotic notch and leaves diastasis to shorten first at high heart rate; its limits are listed in "About this model".

**Mobile and VR.** The web app is responsive down to phone width and installable (manifest, icons, service worker with an offline page, D-020). No Expo app yet. WebXR runs on `/heartlab/vr` (D-041): @react-three/xr on the same HRA heart, 0D beat and echo code as HeartLab, one scene for `immersive-vr`, `immersive-ar` and the screen, with the grab and the probe as pure geometry (`xr-grab.ts`, `xr-room.ts`); `Permissions-Policy` allows `xr-spatial-tracking` for the app itself, and the controller layouts are served from `/xr-profiles` so the content security policy needs no new origin. iwer, Meta's WebXR emulator, is loaded only with `?emulatore=1`, for the end-to-end tests.

**Security and privacy as built.** API keys only on the server, read from the environment; scrypt password hashes; session tokens stored as SHA-256; HttpOnly, SameSite=Lax, Secure cookies; same-origin check on mutations; rate limits on sign-in, sign-up and the professor as token buckets in Postgres (`rate_limits`), shared by every server instance and kept across restarts (D-033); a nonce-based content security policy set per request by `src/proxy.ts` (`script-src 'nonce-…' 'strict-dynamic'`, no third-party origins, `object-src`, `frame-src` and `frame-ancestors` `'none'`; D-032), plus `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin` and `Permissions-Policy`; AI usage logged without content; three roles (student, reviewer, admin): only reviewers sign medical content, admins read the review console but cannot sign, and signed decisions cannot be changed or deleted (a database trigger, D-034); audit log for admin actions and review decisions; GDPR export and deletion; no real patient data anywhere, and requests about real patients are refused.

**Repository layout as built.**

```
apps/web            Next.js app: pages, API route handlers, server modules, 3D scenes, e2e tests
packages/ai         gateway, local professor, Anthropic adapter, plans, pricing, safety, document analysis
packages/content    topics and edges, cards, questions, rubrics, anatomy structures, sources, curriculum
packages/db         Drizzle schema, migrations, PGlite client, seed
packages/learning   topic states, FSRS, grading, oral evaluation, planner, recommendations, analytics
packages/physio     cardiovascular model, experiments, pathology presets, synthetic ECG
packages/sim        scenario engine and schema, 12-lead ECG generator, scenarios
docs/               the files named in this document
```
