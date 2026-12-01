import { and, asc, eq } from 'drizzle-orm';
import { TOPIC_BY_ID } from '@medstudy/content';
import {
  buildReviewQueue,
  newCardMemory,
  previewIntervals,
  reviewCard,
  type CardMemory,
  type ReviewRating,
} from '@medstudy/learning';
import { getDb, schema as s } from './db';
import { recordEvents } from './learning';

type Row = typeof s.flashcards.$inferSelect;
export type FlashcardOrigin = Row['origin'];

export function memoryOf(r: Row): CardMemory {
  return {
    due: r.due,
    stability: r.stability,
    difficulty: r.difficulty,
    elapsedDays: r.elapsedDays,
    scheduledDays: r.scheduledDays,
    learningSteps: r.learningSteps,
    reps: r.reps,
    lapses: r.lapses,
    state: r.state as CardMemory['state'],
    lastReview: r.lastReview,
  };
}

function memoryColumns(m: CardMemory) {
  return {
    due: m.due,
    stability: m.stability,
    difficulty: m.difficulty,
    elapsedDays: m.elapsedDays,
    scheduledDays: m.scheduledDays,
    learningSteps: m.learningSteps,
    reps: m.reps,
    lapses: m.lapses,
    state: m.state,
    lastReview: m.lastReview,
  };
}

export interface NewCard {
  topicId?: string | null;
  front: string;
  back: string;
  origin: FlashcardOrigin;
  sourceRef?: Record<string, unknown> | null;
  tags?: string[];
}

/** Create cards, skipping ones whose front the student already has. */
export async function createCards(userId: string, cards: NewCard[], now = new Date()): Promise<number> {
  if (!cards.length) return 0;
  const db = await getDb();
  const existing = new Set(
    (await db.select({ front: s.flashcards.front }).from(s.flashcards).where(eq(s.flashcards.userId, userId))).map((r) =>
      r.front.trim().toLowerCase(),
    ),
  );
  const rows = cards
    .filter((c) => c.front.trim().length >= 3 && c.back.trim().length >= 1)
    .filter((c) => {
      const k = c.front.trim().toLowerCase();
      if (existing.has(k)) return false;
      existing.add(k);
      return true;
    })
    .map((c) => ({
      userId,
      topicId: c.topicId && TOPIC_BY_ID.has(c.topicId) ? c.topicId : null,
      front: c.front.trim().slice(0, 600),
      back: c.back.trim().slice(0, 1200),
      origin: c.origin,
      sourceRef: c.sourceRef ?? null,
      tags: c.tags ?? [],
      ...memoryColumns(newCardMemory(now)),
    }));
  if (rows.length) await db.insert(s.flashcards).values(rows);
  return rows.length;
}

export async function listCards(userId: string) {
  const db = await getDb();
  return db.select().from(s.flashcards).where(eq(s.flashcards.userId, userId)).orderBy(asc(s.flashcards.createdAt));
}

/** The review session: due cards most at risk first, then new ones. */
export async function reviewQueue(userId: string, now = new Date(), limit = 50) {
  const rows = (await listCards(userId)).filter((r) => !r.suspended);
  const queue = buildReviewQueue(
    rows.map((r) => ({ id: r.id, memory: memoryOf(r), row: r })),
    now,
    { limit, newLimit: 15 },
  );
  return queue.map((q) => ({
    id: q.row.id,
    topicId: q.row.topicId,
    front: q.row.front,
    back: q.row.back,
    origin: q.row.origin,
    sourceRef: q.row.sourceRef,
    state: q.row.state,
    intervals: Object.fromEntries(Object.entries(previewIntervals(q.memory, now)).map(([k, v]) => [k, v.label])),
  }));
}

export async function review(userId: string, cardId: string, rating: ReviewRating, durationMs: number | null, now = new Date()) {
  const db = await getDb();
  const [row] = await db.select().from(s.flashcards).where(and(eq(s.flashcards.id, cardId), eq(s.flashcards.userId, userId)));
  if (!row) return null;
  const { memory } = reviewCard(memoryOf(row), rating, now);
  await db.update(s.flashcards).set(memoryColumns(memory)).where(eq(s.flashcards.id, cardId));
  await db.insert(s.reviewLogs).values({
    flashcardId: cardId,
    userId,
    rating,
    state: memory.state,
    due: memory.due,
    stability: memory.stability,
    difficulty: memory.difficulty,
    scheduledDays: memory.scheduledDays,
    durationMs: durationMs ? Math.min(600_000, Math.round(durationMs)) : null,
    reviewedAt: now,
  });
  if (row.topicId)
    await recordEvents(
      userId,
      [
        {
          topicId: row.topicId,
          kind: 'flashcard_review',
          outcome: rating === 1 ? 'incorrect' : rating === 2 ? 'partial' : 'correct',
          weight: 0.5,
          environment: 'flashcards',
        },
      ],
      now,
    );
  return { due: memory.due, state: memory.state };
}

export async function updateCard(userId: string, cardId: string, patch: { front?: string; back?: string; suspended?: boolean }) {
  const db = await getDb();
  const set: Partial<Row> = {};
  if (patch.front !== undefined) set.front = patch.front.trim().slice(0, 600);
  if (patch.back !== undefined) set.back = patch.back.trim().slice(0, 1200);
  if (patch.suspended !== undefined) set.suspended = patch.suspended;
  await db.update(s.flashcards).set(set).where(and(eq(s.flashcards.id, cardId), eq(s.flashcards.userId, userId)));
}

export async function deleteCard(userId: string, cardId: string) {
  const db = await getDb();
  await db.delete(s.flashcards).where(and(eq(s.flashcards.id, cardId), eq(s.flashcards.userId, userId)));
}
