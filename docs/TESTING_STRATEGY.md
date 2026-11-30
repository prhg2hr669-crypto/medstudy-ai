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
