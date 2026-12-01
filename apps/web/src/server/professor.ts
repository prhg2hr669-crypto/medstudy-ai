import { z } from 'zod';
import { CARDS, TOPIC_BY_ID } from '@medstudy/content';
import { ENVIRONMENTS, TEACHING_STRATEGIES, AI_TASKS, type GatewayRequest, type TeachingStrategy, type TutorReply } from '@medstudy/ai';
import { gateway } from './ai';
import { searchDocumentChunks } from './documents';
import { assessmentsFor, examsFor, recordEvents } from './learning';
import type { CurrentUser } from './session';

const CARD_TOPIC = new Map(CARDS.map((c) => [c.id, c.topicId]));

/** `card:<id>` and `topic:<id>` citations back to a topic id. */
function topicOfCitation(id: string): string | undefined {
  if (id.startsWith('card:')) return CARD_TOPIC.get(id.slice(5));
  if (id.startsWith('topic:')) return id.slice(6);
  return undefined;
}

export const ProfessorInput = z.object({
  message: z.string().trim().min(1).max(4000),
  task: z.enum(AI_TASKS).default('tutor_chat'),
  strategy: z.enum(TEACHING_STRATEGIES).optional(),
  context: z
    .object({
      environment: z.enum(ENVIRONMENTS).default('professor'),
      topicId: z.string().max(80).optional(),
      selection: z.record(z.string(), z.unknown()).optional(),
    })
    .default({ environment: 'professor' }),
  history: z
    .array(z.object({ role: z.enum(['student', 'professor']), text: z.string().max(6000) }))
    .max(40)
    .default([]),
  state: z
    .object({
      pending: z
        .union([
          z.object({ kind: z.literal('question'), questionId: z.string().max(120) }),
          z.object({ kind: z.literal('oral'), rubricId: z.string().max(120), questionIndex: z.number().int().min(0).max(50), followUpAsked: z.boolean() }),
        ])
        .optional(),
    })
    .default({}),
  useDocuments: z.boolean().default(true),
});
export type ProfessorInput = z.infer<typeof ProfessorInput>;

/**
 * One professor turn for the signed-in student. The gateway decides between
 * the free local professor and the paid model (key, budget, consent, quota);
 * this function adds what only the server knows: the student's strategy,
 * learner states, next exam and matching passages from their documents.
 */
export async function askProfessor(user: CurrentUser, input: ProfessorInput): Promise<TutorReply> {
  const topicId = input.context.topicId && TOPIC_BY_ID.has(input.context.topicId) ? input.context.topicId : undefined;
  const [assessments, exams, documentChunks] = await Promise.all([
    assessmentsFor(user.id),
    examsFor(user.id),
    input.useDocuments ? searchDocumentChunks(user.id, input.message) : Promise.resolve([]),
  ]);
  const learner: Record<string, string> = {};
  if (topicId) {
    const a = assessments.get(topicId);
    if (a) learner[topicId] = a.state;
  }
  const next = exams[0];
  const strategy = (input.strategy ?? user.profile?.teachingStrategy ?? 'patient') as TeachingStrategy;
  const req: GatewayRequest = {
    userId: user.id,
    plan: user.plan,
    allowExternal: user.aiProcessing,
    task: input.task,
    strategy,
    message: input.message,
    context: {
      environment: input.context.environment,
      topicId,
      selection: input.context.selection,
      learner,
      exam: next ? { name: next.name, date: next.date, format: next.format } : undefined,
    },
    history: input.history.slice(-12),
    state: input.state,
    documentChunks,
  };
  const reply = await gateway().respond(req);
  const events: Parameters<typeof recordEvents>[1] = [];
  if (reply.evaluation)
    events.push({
      topicId: reply.evaluation.topicId,
      kind: 'professor_check',
      outcome: reply.evaluation.outcome,
      weight: 0.8,
      environment: input.context.environment,
      payload: { questionId: reply.evaluation.questionId },
    });
  const discussed = topicId ?? reply.citations.map((c) => topicOfCitation(c.id)).find((x) => x && TOPIC_BY_ID.has(x));
  if (discussed && !reply.refused)
    events.push({ topicId: discussed, kind: 'professor_explanation', outcome: 'neutral', weight: 0.2, environment: input.context.environment });
  if (events.length) await recordEvents(user.id, events);
  return reply;
}
