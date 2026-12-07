import { ECG_PATTERN_BY_ID, gradeReading, type ReadingAnswers, type ReadingResult } from '@medstudy/sim/ecg-lab';
import { recordEvents, type NewEvent } from './learning';

/**
 * Guided ECG readings (HeartLab ECG lab). The server grades again what the
 * browser graded, from the pattern, its parameters and the seed, so the
 * learner model only ever sees grades computed on the tracing itself.
 */

const POINTS = { correct: 1, partial: 0.5, wrong: 0, skipped: 0 } as const;

/** The systematic part of the reading (rate to ST) trains the normal ECG; the conclusion, the pattern's topic. */
const SYSTEMATIC_TOPIC = 'cv.ep.normal_ecg';

export function readingEvents(r: ReadingResult): NewEvent[] {
  const p = ECG_PATTERN_BY_ID.get(r.patternId);
  if (!p) return [];
  const diagnosis = r.steps.find((s) => s.step === 'diagnosis')!;
  const systematic = r.steps.filter((s) => s.step !== 'diagnosis');
  const points = systematic.reduce((sum, s) => sum + POINTS[s.outcome], 0);
  const payload = { patternId: r.patternId, score: r.score, max: r.max };
  const events: NewEvent[] = [
    {
      topicId: p.topicId,
      kind: 'ecg_reading',
      outcome: diagnosis.outcome === 'correct' ? 'correct' : diagnosis.outcome === 'partial' ? 'partial' : 'incorrect',
      weight: 0.8,
      environment: 'heartlab',
      payload: { ...payload, answer: diagnosis.answer },
    },
  ];
  if (p.topicId !== SYSTEMATIC_TOPIC)
    events.push({
      topicId: SYSTEMATIC_TOPIC,
      kind: 'ecg_reading',
      outcome: points >= systematic.length - 1 ? 'correct' : points >= systematic.length / 2 ? 'partial' : 'incorrect',
      weight: 0.5,
      environment: 'heartlab',
      payload: { ...payload, systematic: points },
    });
  return events;
}

export interface ReadingInput {
  patternId: string;
  values: Record<string, string | number>;
  seed: number;
  answers: ReadingAnswers;
}

/** Grades a reading and records it; null for an unknown pattern. */
export async function recordReading(
  userId: string,
  input: ReadingInput,
  at = new Date(),
): Promise<ReadingResult | null> {
  const result = gradeReading(input.patternId, input.values, input.seed, input.answers);
  if (!result) return null;
  await recordEvents(userId, readingEvents(result), at);
  return result;
}
