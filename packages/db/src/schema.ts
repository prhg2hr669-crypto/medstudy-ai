/**
 * MedStudy AI database schema (PostgreSQL, via Drizzle ORM).
 *
 * One schema for every environment: PGlite (embedded Postgres) in local
 * mode and Supabase Postgres in the cloud (D-010). The topic ID (dotted
 * text, e.g. `cv.heart.left_ventricle`) is the shared key across modules.
 *
 * Every user-owned table carries `user_id`. The server always filters by
 * the session user; row level security is planned for the cloud database
 * and not written yet (docs/DATABASE_SCHEMA.md).
 */
import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();

/* ───────────────────────────── Identity ───────────────────────────── */

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    /** reviewer: a physician who signs off curated content (assigned by an admin). */
    role: text('role', { enum: ['student', 'reviewer', 'admin'] })
      .notNull()
      .default('student'),
    createdAt: createdAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [uniqueIndex('users_email_idx').on(sql`lower(${t.email})`)],
);

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the opaque session token; the token itself is never stored. */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    expiresAt: ts('expires_at').notNull(),
    userAgent: text('user_agent'),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  universityId: text('university_id').references(() => universities.id),
  universityName: text('university_name'),
  degreeProgramId: text('degree_program_id').references(() => degreePrograms.id),
  academicYear: integer('academic_year'),
  teachingStrategy: text('teaching_strategy').notNull().default('patient'),
  dailyMinutes: integer('daily_minutes').notNull().default(90),
  locale: text('locale').notNull().default('it'),
  onboardingCompletedAt: ts('onboarding_completed_at'),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const consents = pgTable(
  'consents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['terms', 'privacy', 'educational_use', 'ai_processing'] }).notNull(),
    version: text('version').notNull(),
    grantedAt: createdAt(),
    revokedAt: ts('revoked_at'),
  },
  (t) => [index('consents_user_idx').on(t.userId)],
);

export const subscriptions = pgTable('subscriptions', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  plan: text('plan', { enum: ['free', 'premium', 'pro'] })
    .notNull()
    .default('free'),
  status: text('status', { enum: ['active', 'canceled', 'past_due'] })
    .notNull()
    .default('active'),
  /** Payment provider; "none" until a provider is approved (COST_TRACKER.md). */
  provider: text('provider').notNull().default('none'),
  externalId: text('external_id'),
  periodStart: ts('period_start').notNull().defaultNow(),
  periodEnd: ts('period_end'),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/* ──────────────────────────── Curriculum ─────────────────────────── */

export const universities = pgTable('universities', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  city: text('city').notNull(),
});

export const degreePrograms = pgTable('degree_programs', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** Programme length in years (6 for Medicina e Chirurgia). */
  years: integer('years').notNull(),
});

export const subjects = pgTable('subjects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** Typical year in an Italian LM-41 programme; configurable per user exam. */
  typicalYear: integer('typical_year'),
  /** Root topic of the subject in the knowledge graph, when one exists. */
  rootTopicId: text('root_topic_id'),
});

export const userExams = pgTable(
  'user_exams',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    subjectId: text('subject_id').references(() => subjects.id),
    name: text('name').notNull(),
    examDate: date('exam_date', { mode: 'string' }),
    format: text('format', { enum: ['oral', 'written', 'mixed'] })
      .notNull()
      .default('oral'),
    status: text('status', { enum: ['planned', 'passed', 'dropped'] })
      .notNull()
      .default('planned'),
    syllabus: text('syllabus'),
    createdAt: createdAt(),
  },
  (t) => [index('user_exams_user_idx').on(t.userId)],
);

export const examTopics = pgTable(
  'exam_topics',
  {
    examId: uuid('exam_id')
      .notNull()
      .references(() => userExams.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id),
  },
  (t) => [primaryKey({ columns: [t.examId, t.topicId] })],
);

/* ───────────────────────────── Knowledge ─────────────────────────── */

export const topics = pgTable(
  'topics',
  {
    id: text('id').primaryKey(),
    parentId: text('parent_id'),
    titleIt: text('title_it').notNull(),
    titleEn: text('title_en').notNull(),
    kind: text('kind').notNull(),
    discipline: text('discipline').notNull(),
    summary: text('summary').notNull(),
    lenses: jsonb('lenses').$type<string[]>().notNull().default([]),
    status: text('status', { enum: ['draft', 'reviewed'] })
      .notNull()
      .default('draft'),
  },
  (t) => [index('topics_parent_idx').on(t.parentId)],
);

export const topicEdges = pgTable(
  'topic_edges',
  {
    fromId: text('from_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    toId: text('to_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['prerequisite', 'related', 'clinical_link'] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.fromId, t.toId, t.kind] }), index('topic_edges_to_idx').on(t.toId)],
);

/* ───────────────────────────── Documents ─────────────────────────── */

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    filename: text('filename').notNull(),
    mime: text('mime').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    pageCount: integer('page_count').notNull().default(0),
    status: text('status', { enum: ['processing', 'ready', 'failed'] })
      .notNull()
      .default('processing'),
    error: text('error'),
    /** Local analysis: topics, extractive summary, suggested cards, stats (Document Intelligence). */
    analysis: jsonb('analysis'),
    createdAt: createdAt(),
  },
  (t) => [index('documents_user_idx').on(t.userId)],
);

export const documentPages = pgTable(
  'document_pages',
  {
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    pageNumber: integer('page_number').notNull(),
    text: text('text').notNull(),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.pageNumber] })],
);

export const documentChunks = pgTable(
  'document_chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pageNumber: integer('page_number').notNull(),
    ordinal: integer('ordinal').notNull(),
    text: text('text').notNull(),
    tsv: tsvector('tsv').generatedAlwaysAs(sql`to_tsvector('italian', text)`),
  },
  (t) => [
    index('document_chunks_user_idx').on(t.userId),
    index('document_chunks_doc_idx').on(t.documentId),
    index('document_chunks_tsv_idx').using('gin', t.tsv),
  ],
);

export const chunkTopics = pgTable(
  'chunk_topics',
  {
    chunkId: uuid('chunk_id')
      .notNull()
      .references(() => documentChunks.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id),
    score: real('score').notNull(),
  },
  (t) => [primaryKey({ columns: [t.chunkId, t.topicId] })],
);

/* ──────────────────────────── Assessment ─────────────────────────── */

export const questions = pgTable(
  'questions',
  {
    id: text('id').primaryKey(),
    /** null for curated questions shared by everyone. */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id),
    type: text('type', { enum: ['mcq', 'true_false', 'open', 'completion', 'clinical'] }).notNull(),
    difficulty: integer('difficulty').notNull(),
    payload: jsonb('payload').notNull(),
    origin: text('origin', { enum: ['curated', 'document', 'ai'] }).notNull(),
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['draft', 'reviewed'] })
      .notNull()
      .default('draft'),
    createdAt: createdAt(),
  },
  (t) => [index('questions_topic_idx').on(t.topicId), index('questions_user_idx').on(t.userId)],
);

export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mode: text('mode', { enum: ['practice', 'exam', 'check'] }).notNull(),
    config: jsonb('config').notNull(),
    questionIds: jsonb('question_ids').$type<string[]>().notNull(),
    startedAt: createdAt(),
    finishedAt: ts('finished_at'),
    correctCount: integer('correct_count'),
    totalCount: integer('total_count'),
  },
  (t) => [index('quiz_attempts_user_idx').on(t.userId)],
);

export const answers = pgTable(
  'answers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => quizAttempts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    response: jsonb('response').notNull(),
    outcome: text('outcome', { enum: ['correct', 'incorrect', 'partial'] }).notNull(),
    timeMs: integer('time_ms'),
    createdAt: createdAt(),
  },
  (t) => [index('answers_attempt_idx').on(t.attemptId)],
);

export const flashcards = pgTable(
  'flashcards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    topicId: text('topic_id').references(() => topics.id),
    front: text('front').notNull(),
    back: text('back').notNull(),
    origin: text('origin', { enum: ['manual', 'quiz_error', 'document', 'curated', 'ai', 'professor'] }).notNull(),
    sourceRef: jsonb('source_ref'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    suspended: boolean('suspended').notNull().default(false),
    // FSRS card state (ts-fsrs)
    due: ts('due').notNull().defaultNow(),
    stability: doublePrecision('stability').notNull().default(0),
    difficulty: doublePrecision('difficulty').notNull().default(0),
    elapsedDays: integer('elapsed_days').notNull().default(0),
    scheduledDays: integer('scheduled_days').notNull().default(0),
    learningSteps: integer('learning_steps').notNull().default(0),
    reps: integer('reps').notNull().default(0),
    lapses: integer('lapses').notNull().default(0),
    state: integer('state').notNull().default(0),
    lastReview: ts('last_review'),
    createdAt: createdAt(),
  },
  (t) => [index('flashcards_user_due_idx').on(t.userId, t.due), index('flashcards_topic_idx').on(t.userId, t.topicId)],
);

export const reviewLogs = pgTable(
  'review_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    flashcardId: uuid('flashcard_id')
      .notNull()
      .references(() => flashcards.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    state: integer('state').notNull(),
    due: ts('due').notNull(),
    stability: doublePrecision('stability').notNull(),
    difficulty: doublePrecision('difficulty').notNull(),
    scheduledDays: integer('scheduled_days').notNull(),
    reviewedAt: createdAt(),
    durationMs: integer('duration_ms'),
  },
  (t) => [index('review_logs_user_idx').on(t.userId, t.reviewedAt)],
);

export const oralSessions = pgTable(
  'oral_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rubricId: text('rubric_id').notNull(),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id),
    state: jsonb('state').notNull(),
    report: jsonb('report'),
    startedAt: createdAt(),
    finishedAt: ts('finished_at'),
  },
  (t) => [index('oral_sessions_user_idx').on(t.userId)],
);

/* ──────────────────────────── Simulation ─────────────────────────── */

export const simSessions = pgTable(
  'sim_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scenarioId: text('scenario_id').notNull(),
    scenarioVersion: text('scenario_version').notNull(),
    state: jsonb('state').notNull(),
    debrief: jsonb('debrief'),
    startedAt: createdAt(),
    finishedAt: ts('finished_at'),
  },
  (t) => [index('sim_sessions_user_idx').on(t.userId)],
);

export const simActions = pgTable(
  'sim_actions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => simSessions.id, { onDelete: 'cascade' }),
    simMinute: real('sim_minute').notNull(),
    action: jsonb('action').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('sim_actions_session_idx').on(t.sessionId)],
);

/* ───────────────────────────── Learning ──────────────────────────── */

export const learningEvents = pgTable(
  'learning_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id),
    kind: text('kind').notNull(),
    outcome: text('outcome', { enum: ['correct', 'incorrect', 'partial', 'neutral'] }).notNull(),
    weight: real('weight').notNull().default(1),
    environment: text('environment').notNull(),
    payload: jsonb('payload'),
    createdAt: createdAt(),
  },
  (t) => [
    index('learning_events_user_topic_idx').on(t.userId, t.topicId),
    index('learning_events_user_time_idx').on(t.userId, t.createdAt),
  ],
);

export const topicStates = pgTable(
  'topic_states',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id),
    state: text('state').notNull(),
    reliability: text('reliability', { enum: ['low', 'medium', 'high'] }).notNull(),
    evidence: jsonb('evidence').notNull(),
    explanation: text('explanation').notNull(),
    updatedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.topicId] })],
);

export const studyPlanItems = pgTable(
  'study_plan_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    examId: uuid('exam_id').references(() => userExams.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id),
    activity: text('activity').notNull(),
    minutes: integer('minutes').notNull(),
    reason: text('reason').notNull(),
    doneAt: ts('done_at'),
  },
  (t) => [index('study_plan_user_day_idx').on(t.userId, t.day)],
);

/* ─────────────────────────── Medical review ─────────────────────────── */

/**
 * Sign-offs of curated content, append-only (the audit trail). Content lives
 * in versioned files (@medstudy/content, @medstudy/sim, @medstudy/physio);
 * a decision applies to the exact version it was made on, identified by the
 * SHA-256 of the item. When the file changes, the hash changes and the item
 * goes back to the review queue. `snapshot` keeps what was reviewed, so the
 * reviewer sees what changed since.
 */
export const contentReviews = pgTable(
  'content_reviews',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    itemKind: text('item_kind').notNull(),
    itemId: text('item_id').notNull(),
    contentHash: text('content_hash').notNull(),
    decision: text('decision', { enum: ['approved', 'changes_requested'] }).notNull(),
    /** Answers to the checklist for this kind of item: { [checkId]: true }. */
    checklist: jsonb('checklist').notNull(),
    notes: text('notes'),
    reviewerId: uuid('reviewer_id').references(() => users.id, { onDelete: 'set null' }),
    /** The reviewer's name when they signed, kept if the account is deleted. */
    reviewerName: text('reviewer_name').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('content_reviews_item_idx').on(t.itemKind, t.itemId, t.createdAt)],
);

/* ────────────────────────────── AI ops ───────────────────────────── */

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    task: text('task').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull(),
    outputTokens: integer('output_tokens').notNull(),
    costEur: doublePrecision('cost_eur').notNull(),
    cached: boolean('cached').notNull().default(false),
    latencyMs: integer('latency_ms').notNull(),
    status: text('status', { enum: ['ok', 'error', 'blocked'] })
      .notNull()
      .default('ok'),
    createdAt: createdAt(),
  },
  (t) => [index('ai_usage_user_time_idx').on(t.userId, t.createdAt), index('ai_usage_time_idx').on(t.createdAt)],
);

export const aiCache = pgTable('ai_cache', {
  key: text('key').primaryKey(),
  response: jsonb('response').notNull(),
  hits: integer('hits').notNull().default(0),
  createdAt: createdAt(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/**
 * Token buckets for rate limits (sign-in, sign-up, AI requests), shared by
 * every server instance and kept across restarts. Updated atomically by
 * `takeToken` in ratelimit.ts; idle buckets are pruned after a day.
 */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    tokens: doublePrecision('tokens').notNull(),
    allowed: boolean('allowed').notNull(),
    updatedAt: ts('updated_at').notNull(),
  },
  (t) => [index('rate_limits_updated_idx').on(t.updatedAt)],
);

export const auditLog = pgTable('audit_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  actorUserId: uuid('actor_user_id'),
  action: text('action').notNull(),
  target: text('target'),
  payload: jsonb('payload'),
  createdAt: createdAt(),
});
