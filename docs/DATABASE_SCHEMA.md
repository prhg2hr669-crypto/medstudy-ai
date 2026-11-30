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
