# API documentation

HTTP endpoints (`/api/v1/...`, Next.js route handlers) and the typed contracts between modules. Every request and response body is validated with Zod schemas exported from the owning package, so the same schemas serve the web app, the future mobile app and the tests.

This file is updated whenever an endpoint is added or changed. Endpoints not listed here do not exist yet.

## Conventions

- JSON in and out; errors as `{ "error": { "code": string, "message": string } }` with a matching HTTP status.
- Authentication: `ms_session` HttpOnly cookie (local mode, D-011). Unauthenticated calls to user data return `401`.
- The shared key across modules is the **topic ID** (dotted path, e.g. `cv.heart.left_ventricle`).
- AI endpoints always return the provider that answered, token counts, cost in EUR, and whether the answer came from cache.

## Endpoints

None yet.
