# Cost tracker and financial model (D7)

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

Running costs are small: about $0.56 per monthly active user at 100 users, falling to about $0.13 to $0.18 at 10,000. Variable margin turns positive at roughly 1,000 active users with 4% paying. The money that matters in the first year is medical review and 3D work (about €15,000 to €30,000 for Phases 0 to 3, an assumption), not servers. Nothing has been bought or activated.

## Verified prices (checked 29 Nov 2026)

| Item | Price | Source |
|---|---|---|
| Claude Haiku 5.5 | $0.10 in / $0.50 out per MTok (prompts up to 100K tokens; 5x above); cache read $0.01 | [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) |
| Claude Sonnet 5.5 | $2 / $10 per MTok; cache read $0.10 | [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) |
| Claude Opus 5.5 | $4 / $20 per MTok | [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) |
| Anthropic Batch API | 50% off input and output | [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) |
| Gemini 2.5 Flash-Lite | $0.10 / $0.40 per MTok | [Google](https://ai.google.dev/gemini-api/docs/pricing) |
| gemini-embedding-001 | $0.15 per MTok | [Google](https://ai.google.dev/gemini-api/docs/pricing) |
| OpenAI GPT-Live voice | $0.05 per active minute; $0.02 standby | [OpenAI](https://developers.openai.com/api/docs/pricing) |
| OpenAI gpt-realtime-2.1-mini | Audio $10 in / $20 out per MTok | [OpenAI](https://developers.openai.com/api/docs/pricing) |
| Supabase Pro | $25/month: 100,000 MAU, 8 GB disk, 100 GB storage, 250 GB egress, daily backups; Free pauses after 1 week inactive | [Supabase](https://supabase.com/pricing.md) |
| Vercel Pro | $20 per developer seat per month | [Vercel](https://vercel.com/docs/plans/hobby) |
| Cloudflare R2 | $0.015/GB-month; 10 GB free; egress free | [Cloudflare](https://developers.cloudflare.com/r2/pricing/index.md) |
| Stripe (Italy) | 1.5% + €0.25 standard EEA cards; 2.8% + €0.25 premium; Billing 0.7% | [Stripe](https://www.stripe.com/it/pricing/) |

## Assumptions (to be replaced by measured data)

| Assumption | Value |
|---|---|
| Tutor message | 6,000 input tokens (system, retrieved chunks, history) and 600 output |
| Model routing | 90% Haiku 5.5, 10% Sonnet 5.5 for paid plans; Free uses Haiku only |
| Document | 300 pages = 150,000 tokens; embeddings + batch summary and quiz drafts |
| Oral exam (text) | 20 Haiku turns + 1 Sonnet evaluation of the transcript |
| Typical usage | 35% of plan quota |
| Quotas per month | Free: 40 messages, 3 short documents, 1 oral. Premium: 400 messages, 20 documents, 8 orals. Pro: 800 messages, 30 documents, 20 orals, 60 voice minutes |
| Prices to users | Premium €9.99, Pro €14.99 per month, VAT included (Italian standard rate 22%) |
| Exchange rate | $1 = €0.87 |
| Infrastructure | $46/month at 100 MAU, $60 at 1,000, $300 at 10,000 (Supabase and Vercel Pro, plus overage and monitoring headroom) |

## Unit costs (computed from verified prices and the assumptions)

| Action | Cost |
|---|---|
| Tutor message on Haiku 5.5 | $0.0009 |
| Tutor message on Sonnet 5.5 | $0.018 |
| Blended paid message (90/10) | $0.0026 |
| 300-page document processed | $0.04 |
| Oral exam session (text) | $0.08 |
| Voice minute | $0.05 |
| 3D asset delivery | about $0 (R2 egress is free) |

## Cost per user and revenue per paying user

| Plan | AI cost at full quota | AI cost, typical user | Net revenue per month |
|---|---|---|---|
| Free | $0.15 | $0.05 | €0 |
| Premium | $2.43 | $0.85 | €7.72 (€9.99 minus VAT €1.80 and Stripe €0.47) |
| Pro | $7.79 | $2.73 | €11.71 (€14.99 minus VAT €2.70 and Stripe €0.58) |

Voice is 39% of the Pro cost at full quota. This is why voice stays quota-capped and Pro-only.

## Scenarios at 100, 1,000 and 10,000 monthly active users

| MAU | Paying | AI cost | Infra | Total cost | Cost per MAU | Net revenue | Variable margin |
|---|---|---|---|---|---|---|---|
| 100 | 4% | $10 | $46 | $56 (€49) | $0.56 | €35 | −€14 |
| 1,000 | 4% | $103 | $60 | $163 (€142) | $0.16 | €349 | €207 |
| 10,000 | 4% | $1,032 | $300 | $1,332 (€1,159) | $0.13 | €3,487 | €2,328 |
| 100 | 8% | $15 | $46 | $61 (€53) | $0.61 | €70 | €16 |
| 1,000 | 8% | $154 | $60 | $214 (€186) | $0.21 | €697 | €511 |
| 10,000 | 8% | $1,539 | $300 | $1,839 (€1,600) | $0.18 | €6,974 | €5,374 |

Paying users split 3:1 Premium to Pro. Margin excludes people, legal and marketing.

## Initial development costs (assumptions, Phases 0 to 3, about 6 months)

| Item | Estimate | Note |
|---|---|---|
| Physician reviewer, part time (about 8 h/week) | €5,000 to €12,000 | The one essential recurring cost; an academic advisor could lower cash cost |
| Anatomist review of the 3D heart | €1,000 to €2,000 | One-off |
| 3D medical artist (HeartLab refinement) | €2,000 to €6,000 | One-off; reduced if the HRA mesh covers most structures |
| Legal: privacy, terms, DPIA, intended-purpose memo | €1,500 to €4,000 | Before public launch |
| AI APIs during build and content drafting | €30 to €100/month | Capped by a hard monthly limit |
| Infrastructure | €0 until beta, then about €40/month | Free tiers for development |
| Fonts, libraries | €0 | Open-source and OFL |

Founder time and company setup are excluded.

## Pricing to test (hypotheses)

| Plan | Monthly | Annual | Session pass |
|---|---|---|---|
| Free | €0 | €0 | n/a |
| Premium | €9.99 | €69 | n/a |
| Pro | €14.99 | €109 | €19 for 8 weeks |

Benchmarks: AMBOSS $12.50 to $19.99/month, Full Code $11.99/month, Complete Anatomy $74.99/year (D1).

## Spend so far

€0 of new spend (updated 17 Dec 2026). The Phase 0 research used 40 Firecrawl credits from the already-connected account on 29 Nov 2026; no subscription, credit purchase or paid service has been started since.

## Implementation notes (2026-12-17)

What the code does about cost today:

| Item | Today | Cost |
|---|---|---|
| Runtime | Next.js with an embedded PGlite database, run locally | €0 |
| AI | Offline professor only; the paid adapter stays off until `ANTHROPIC_API_KEY` and `AI_MONTHLY_BUDGET_EUR > 0` are set (D-012) | €0 |
| CI | GitHub Actions, about 3 minutes per run, free on a public repository | €0 |
| 3D asset | Heart built from two files of the Human Reference Atlas, CC BY 4.0; two files served with the app, 2.0 MB in all (D-046). Blender, free software, traces its light once on the developer's computer | €0 |
| Fonts and libraries | Open source (MIT, Apache-2.0, OFL) | €0 |
| Voice | Browser speech recognition and synthesis | €0 |
| OCR of scanned PDFs | Tesseract in the student's browser (Apache-2.0), engine, Italian model and pdf.js decoders served with the app (about 19 MB of static files; a student downloads about 3 MB compressed the first time, then the browser keeps them) | €0 |
| ECG lab | Synthetic tracings computed in the browser by our own generator; no ECG dataset, no licence, no server work beyond saving a reading (D-036) | €0 |
| Echo planes | Sections and B-mode images computed in the browser from the HRA heart already shipped (CC BY 4.0); no echo image library, no licence, no server work beyond saving a quiz answer (D-037) | €0 |
| Atrial fibrillation case | Rhythm, monitor and 12-lead computed in the browser by our own generator; guideline text read from public sources, no licensed content (D-038) | €0 |
| Cell laboratory | The cardiac cell model runs in the student's browser (about 0.2 s per simulation after tabulating the gates); no dataset, no licence, no server work beyond grading a prediction (D-040) | €0 |
| Immersive heart (WebXR) | Runs in the browser of the headset, the phone or the computer; @react-three/xr and iwer are MIT, the controller layouts (MIT, 277 KB) are served with the app; no headset bought (the session is tested against an emulator), no store account, no server work (D-041) | €0 |

**Guards already in the code for when the paid model is approved.** The gateway prices every call with the verified per-token prices above (Haiku 5.5 and Sonnet 5.5, converted with `AI_USD_TO_EUR`), checks the worst-case cost of a request against the per-user plan cap and the global monthly budget before sending it, raises alerts at 50%, 80% and 100% of the budget, caches stable prompts and repeated first-turn answers, rate-limits each user, and has a kill switch (admin page or `AI_KILL_SWITCH=1`) that sends every answer back to the free offline professor. Every call is written to `ai_usage` with tokens, euros and latency, so the assumptions in this file can be replaced by measured data from the first week of use.
