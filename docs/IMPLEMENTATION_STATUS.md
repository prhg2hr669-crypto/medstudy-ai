# Implementation status

> **Resume here.** This file says what exists, what has been verified, what is missing, and the exact next step. It is updated at the end of every work block. Statuses: **verified** (implemented and covered by passing tests or a recorded manual check), **implemented** (code exists, verification incomplete), **in progress**, **planned**, **blocked** (needs Antonio or an external dependency).

Last update: 2026-11-30 — initial documentation import.

## Current phase

Foundations (build order D-007). Repository created; documentation imported from the Phase 0 Discovery.

## Environments and modules

| Area | Status | Notes |
|---|---|---|
| Documentation (section-17 files) | implemented | Imported from Phase 0; kept current from here |
| Monorepo, CI | planned | |
| Design system (Lumen) | planned | |
| Authentication, profile | planned | Local auth (D-011) |
| Curriculum configuration | planned | |
| Medical AI Core (gateway, router, quotas, kill switch) | planned | Local provider by default (D-012) |
| AI Professor | planned | |
| Document Intelligence | planned | |
| Quiz engine | planned | |
| Smart flashcards (FSRS) | planned | |
| Oral exam simulator | planned | |
| Adaptive learning engine | planned | |
| Study planner | planned | |
| Learning analytics | planned | |
| HeartLab / Anatomy Universe | planned | HRA heart approved (D-008) |
| Virtual Hospital | planned | |
| BioLab | planned | |
| Knowledge Universe | planned | |
| Subscription architecture | planned | No payment provider without approval |
| Mobile experience | planned | Responsive web + PWA first |
| VR architecture | planned | WebXR on the same scenes |

## Blocked on Antonio / external

| Item | Why it matters | Cost |
|---|---|---|
| AI API key with a hard monthly cap | Real LLM answers; until then the local provider runs | Usage-based, capped (needs approval) |
| Supabase / Cloudflare / Vercel free accounts | Cloud database, storage, hosting | Free tiers |
| Physician and anatomist reviewers | Medical sign-off before students see content | Paid (needs approval) |
| 20 interviews + survey (≥150 students) | Validate H1–H5 | Antonio's time |

## Next step

Scaffold the monorepo (pnpm + Turborepo, TypeScript 5.9, Vitest), then `packages/physio`.
