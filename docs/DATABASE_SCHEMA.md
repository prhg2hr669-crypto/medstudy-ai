# Database schema

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

## Database architecture

| Module | Main tables |
|---|---|
| Identity | users, profiles, consents, subscriptions, usage_ledger |
| Curriculum | universities, degree_programs, academic_years, subjects, exams, user_exams (dates, format) |
| Knowledge | topics, topic_edges (prerequisite, part_of, related, clinical_link), learning_objectives, sources, knowledge_cards |
| Documents | documents, document_pages, document_chunks (embedding, tsvector, page), chunk_topics |
| Assessment | questions, question_topics, quiz_attempts, answers, flashcards, review_logs (FSRS), oral_sessions |
| Simulation | scenarios (versioned), scenario_reviews, sim_sessions, sim_actions, sim_findings |
| Learning | learning_events (append-only), topic_states (per user and topic, with explanation), recommendations |
| Assets | assets (licence, attribution, version), asset_entities (entity to topic) |

- **Row Level Security** on every user-owned table (`user_id = auth.uid()`); documents in private buckets with signed URLs; service role only in the worker.
- **Indexes:** HNSW on chunk embeddings, GIN on Italian tsvector, B-tree on (user_id, topic_id) and (user_id, due_at).
- **Migrations** in the repo, applied by CI; seed data for the cardiovascular graph is versioned and reviewed.
- **Retention:** account deletion removes documents, chunks and events within 30 days; AI logs keep metadata (tokens, cost, model) without content after 30 days.

## Implementation notes (updated 2026-12-06)

The schema lives in `packages/db/src/schema.ts` (Drizzle ORM). Migrations are generated SQL files in `packages/db/drizzle` (`0000_init`, `0001_document_analysis`, `0002_rate_limits`, `0003_content_reviews`), embedded in `migrations.generated.ts` so the server applies them on first use; the curriculum, topic graph and curated questions are seeded idempotently. Locally the database is PGlite (Postgres in WebAssembly, D-010) in `MEDSTUDY_DATA_DIR`; the same SQL is meant to run on Supabase Postgres later.

33 tables today:

| Module | Tables | Notes |
|---|---|---|
| Identity | `users`, `sessions`, `profiles`, `consents`, `subscriptions` | Case-insensitive unique email; role `student`, `reviewer` (named by an admin) or `admin` (the first account to enter the code of the server); sessions keyed by the SHA-256 of the token (the token is never stored); consents versioned per kind (terms, privacy, educational use, AI processing) with revocation |
| Curriculum | `universities`, `degree_programs`, `subjects`, `user_exams`, `exam_topics` | Exams carry date and format and drive the plan |
| Knowledge | `topics`, `topic_edges` | Seeded from `@medstudy/content`; hierarchy through `parent_id`, edge kinds prerequisite, related and clinical link |
| Documents | `documents`, `document_pages`, `document_chunks`, `chunk_topics` | Chunks never cross a page; `tsv` is a generated `to_tsvector('italian', text)` column for full-text search; no embeddings yet (D-023) |
| Assessment | `questions`, `quiz_attempts`, `answers`, `flashcards`, `review_logs`, `oral_sessions` | Flashcards store the FSRS memory (due, stability, difficulty, steps); every review is logged |
| Simulation | `sim_sessions`, `sim_actions` | Session state as JSON (the engine is pure); every action logged with its scenario minute; scenarios themselves are versioned files in `@medstudy/sim`, not rows |
| Learning | `learning_events`, `topic_states`, `study_plan_items` | Events are append-only (environment, outcome, weight, payload); states keep the reliability, the evidence and a plain-language explanation |
| Medical review | `content_reviews` | One row per decision on a curated item: kind and id, the SHA-256 of the version read, approved or changes requested, the checklist answers, notes, the reviewer's id and the name they signed with, and a snapshot of the item. Append-only: a trigger refuses every update and delete except the reviewer id going to null when that account is deleted, so the signature stays (D-034) |
| AI and operations | `ai_usage`, `ai_cache`, `app_settings`, `audit_log`, `rate_limits` | Usage keeps metadata only (task, provider, model, tokens, cost, latency, status), never the text; the kill switch lives in settings; admin actions are audited; rate limits are token buckets keyed by purpose and network, account or user, updated atomically and pruned after a day idle (D-033) |

**Differences from the target above.** No Row Level Security yet: in local mode every query is filtered by the session's user in the server code, and other students' records return `404`. Not yet created: `usage_ledger` (covered by `ai_usage`), `academic_years`, `learning_objectives`, `sources` and `knowledge_cards` as tables (they are versioned content files), `question_topics` (one topic per question), `scenario_reviews` (replaced by `content_reviews`, which covers every kind of content), `sim_findings`, `recommendations` (computed on the fly), `assets` and `asset_entities` (the one 3D asset is documented in the content sources). Deleting an account cascades to every owned row (tested); usage rows keep their metadata with the user set to null.
