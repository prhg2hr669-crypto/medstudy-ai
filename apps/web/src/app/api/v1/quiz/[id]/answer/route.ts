import { z } from 'zod';
import { answerQuestion } from '@/server/quiz';
import { authed, body, idParam, notFound, ok } from '@/server/api';

const Response = z.discriminatedUnion('type', [
  z.object({ type: z.literal('mcq'), optionId: z.string().max(20) }),
  z.object({ type: z.literal('clinical'), optionId: z.string().max(20) }),
  z.object({ type: z.literal('true_false'), value: z.boolean() }),
  z.object({ type: z.literal('completion'), text: z.string().max(300) }),
  z.object({ type: z.literal('open'), text: z.string().max(5000) }),
]);
const AnswerInput = z.object({ questionId: z.string().max(120), response: Response, timeMs: z.number().min(0).max(3_600_000).nullable().default(null) });

export const POST = authed(async ({ req, user, params }) => {
  const input = await body(req, AnswerInput);
  const r = await answerQuestion(user.id, idParam(params), input.questionId, input.response, input.timeMs);
  if (!r) notFound('Quiz o domanda');
  return ok(r);
});
