import { z } from 'zod';
import { startQuiz } from '@/server/quiz';
import { authed, body, fail, ok } from '@/server/api';

const StartInput = z.object({
  mode: z.enum(['practice', 'exam', 'check']).default('practice'),
  topicIds: z.array(z.string().max(80)).max(100).nullable().default(null),
  count: z.number().int().min(1).max(40).default(10),
  examId: z.uuid().nullable().optional(),
});

export const POST = authed(async ({ req, user }) => {
  const input = await body(req, StartInput);
  const quiz = await startQuiz(user.id, input);
  if (!quiz) return fail(404, 'Nessuna domanda disponibile per questi argomenti.');
  return ok(quiz, { status: 201 });
});
