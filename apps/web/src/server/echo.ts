import { STRUCTURE_BY_ID } from '@medstudy/content';
import { gradeEchoQuiz, type EchoQuizAnswers, type EchoQuizResult } from '@/lib/echo/quiz';
import { ECHO_TOPIC } from '@/lib/echo/views';
import { recordEvents, type NewEvent } from './learning';

/**
 * "Riconosci la vista" (HeartLab echo planes). The server grades again from
 * the seed alone: the case, the view and the structure under the arrow
 * follow from it, so the learner model never trusts the browser's grade.
 */

export function echoQuizEvents(r: EchoQuizResult): NewEvent[] {
  const [view, structure] = r.steps;
  const payload = { viewId: r.viewId, target: r.target, score: r.score, max: r.max };
  const events: NewEvent[] = [
    {
      topicId: ECHO_TOPIC,
      kind: 'echo_view',
      outcome: r.score >= r.max ? 'correct' : r.score >= 1 ? 'partial' : 'incorrect',
      weight: 0.8,
      environment: 'heartlab',
      payload: { ...payload, answer: view!.answer },
    },
  ];
  // Naming the structure on the image also says something about its anatomy.
  const topic = STRUCTURE_BY_ID.get(r.target)?.topicId;
  if (topic && structure!.outcome !== 'skipped')
    events.push({
      topicId: topic,
      kind: 'echo_view',
      outcome: structure!.outcome === 'correct' ? 'correct' : 'incorrect',
      weight: 0.4,
      environment: 'heartlab',
      payload: { ...payload, answer: structure!.answer },
    });
  return events;
}

export async function recordEchoQuiz(
  userId: string,
  input: { seed: number; answers: EchoQuizAnswers },
  at = new Date(),
): Promise<EchoQuizResult> {
  const result = gradeEchoQuiz(input.seed, input.answers);
  await recordEvents(userId, echoQuizEvents(result), at);
  return result;
}
