# MEDSTUDY AI

**Beyond studying. Experience medicine.**

MedStudy AI is an AI-native medical education platform for Italian medical students: an interactive 3D heart driven by a live physiology model, a contextual AI professor, a virtual hospital with deterministic clinical scenarios, an oral-exam simulator in Italian, and an adaptive learning engine that connects them through one topic graph.

> Educational software only. It does not diagnose, treat or advise on real patients. All medical content is a draft until a physician reviewer signs it off in the review console (`/revisione`), and the app labels it as such.

## Run it locally

Requirements: Node 22 (see `.nvmrc`) and pnpm 10. No account, key or paid service is needed.

```bash
pnpm install
pnpm dev                # http://localhost:3000, database in apps/web/.data/pglite (also copies the OCR engine into apps/web/public/vendor)
pnpm check              # lint, typecheck, unit tests
pnpm --filter @medstudy/web build && pnpm e2e   # end-to-end tests in Chromium
```

Optional server environment variables (never in the frontend or the repository):

| Variable                                                                                    | Effect                                                                                                                   |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `MEDSTUDY_DATA_DIR`                                                                         | Where the embedded database lives (default `.data/pglite`)                                                               |
| `MEDSTUDY_ADMIN_EMAILS`                                                                     | Comma-separated emails that get the admin role (at sign-up or at the next sign-in)                                       |
| `MEDSTUDY_DEV_PLAN_SWITCH=1`                                                                | Allows changing plan without payment outside development                                                                 |
| `MEDSTUDY_INSECURE_COOKIES=1`                                                               | Session cookie without `Secure`, for a production build served over plain HTTP in tests                                  |
| `ANTHROPIC_API_KEY` and `AI_MONTHLY_BUDGET_EUR`                                             | Turn the paid model on only when both are set and the budget is above zero; otherwise the free offline professor answers |
| `AI_KILL_SWITCH=1`, `AI_MODEL_CHAT`, `AI_MODEL_DEEP`, `AI_RATE_PER_MINUTE`, `AI_USD_TO_EUR` | Kill switch, model routes, rate limit and currency for cost accounting                                                   |

## Documentation

Everything about the product, the architecture and the current state lives in [`docs/`](docs/README.md). Start from [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md).

## License

Proprietary. All rights reserved. Third-party assets keep their own licences (see `docs/HEARTLAB_SPEC.md` and the in-app "About this model" panel).
