import type { State} from 'ts-fsrs';
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';

/** Memory state of a flashcard, mirroring the `flashcards` table columns. */
export interface CardMemory {
  due: Date;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  /** 0 new, 1 learning, 2 review, 3 relearning. */
  state: number;
  lastReview: Date | null;
}

export type ReviewRating = 1 | 2 | 3 | 4;

export const RATING_LABELS: Record<ReviewRating, string> = {
  1: 'Di nuovo',
  2: 'Difficile',
  3: 'Bene',
  4: 'Facile',
};

/**
 * FSRS-6 scheduler with the default parameters, 90% target retention and
 * no fuzz (deterministic intervals). Parameters can be optimised per user
 * later from the review log.
 */
const scheduler = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: false, maximum_interval: 365 }));

const toCard = (m: CardMemory): Card => ({
  due: m.due,
  stability: m.stability,
  difficulty: m.difficulty,
  scheduled_days: m.scheduledDays,
  learning_steps: m.learningSteps,
  reps: m.reps,
  lapses: m.lapses,
  state: m.state as State,
  last_review: m.lastReview ?? undefined,
});

const fromCard = (c: Card, elapsedDays = 0): CardMemory => ({
  due: c.due,
  stability: c.stability,
  difficulty: c.difficulty,
  elapsedDays,
  scheduledDays: c.scheduled_days,
  learningSteps: c.learning_steps,
  reps: c.reps,
  lapses: c.lapses,
  state: c.state,
  lastReview: c.last_review ?? null,
});

export function newCardMemory(now: Date): CardMemory {
  return fromCard(createEmptyCard(now));
}

export function reviewCard(
  memory: CardMemory,
  rating: ReviewRating,
  now: Date,
): {
  memory: CardMemory;
  log: { rating: number; state: number; due: Date; stability: number; difficulty: number; scheduledDays: number };
} {
  const r = scheduler.next(toCard(memory), now, rating as Grade);
  return {
    memory: fromCard(
      r.card,
      memory.lastReview ? Math.max(0, Math.floor((now.getTime() - memory.lastReview.getTime()) / 86_400_000)) : 0,
    ),
    log: {
      rating,
      state: r.log.state,
      due: r.card.due,
      stability: r.card.stability,
      difficulty: r.card.difficulty,
      scheduledDays: r.card.scheduled_days,
    },
  };
}

/** Next due date for each rating, for the buttons under a card. */
export function previewIntervals(memory: CardMemory, now: Date): Record<ReviewRating, { due: Date; label: string }> {
  const preview = scheduler.repeat(toCard(memory), now);
  const out = {} as Record<ReviewRating, { due: Date; label: string }>;
  for (const r of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const) {
    const due = preview[r].card.due;
    out[r as ReviewRating] = { due, label: formatInterval(due.getTime() - now.getTime()) };
  }
  return out;
}

/** Probability of recall now (0–1); 0 for cards never reviewed. */
export function recallProbability(memory: CardMemory, now: Date): number {
  if (memory.state === 0 || !memory.lastReview) return 0;
  const r: unknown = scheduler.retrievability(toCard(memory), now);
  return typeof r === 'number' ? r : Number.parseFloat(String(r)) / 100;
}

export function formatInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} g`;
  const mo = Math.round(d / 30);
  return `${mo} mesi`;
}

export interface DueCard {
  id: string;
  memory: CardMemory;
}

/**
 * Review queue: due cards first, the ones most at risk of being forgotten
 * (lowest recall probability) and with most lapses ahead ("difficult cards
 * priority"), then new cards up to `newLimit`.
 */
export function buildReviewQueue<T extends DueCard>(
  cards: T[],
  now: Date,
  opts: { newLimit?: number; limit?: number } = {},
): T[] {
  const newLimit = opts.newLimit ?? 15;
  const limit = opts.limit ?? 100;
  const due = cards
    .filter((c) => c.memory.state !== 0 && c.memory.due.getTime() <= now.getTime())
    .map((c) => ({ c, p: recallProbability(c.memory, now) }))
    .sort((a, b) => a.p - b.p || b.c.memory.lapses - a.c.memory.lapses)
    .map((x) => x.c);
  const fresh = cards.filter((c) => c.memory.state === 0).slice(0, newLimit);
  return [...due, ...fresh].slice(0, limit);
}
