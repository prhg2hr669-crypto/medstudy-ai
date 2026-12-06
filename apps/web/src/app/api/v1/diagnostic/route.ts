import { z } from 'zod';
import { submitDiagnostic, diagnosticQuestions } from '@/server/diagnostic';
import { authed, body, ok } from '@/server/api';

export const GET = authed(async () => ok({ questions: await diagnosticQuestions() }));

const Input = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().max(120),
        response: z.union([
          z.object({ type: z.enum(['mcq', 'clinical']), optionId: z.string().max(20) }),
          z.object({ type: z.literal('true_false'), value: z.boolean() }),
          z.object({ type: z.literal('completion'), text: z.string().max(300) }),
          z.object({ type: z.literal('skip') }),
        ]),
      }),
    )
    .max(20),
});

export const POST = authed(async ({ req, user }) => {
  const { answers } = await body(req, Input);
  return ok(await submitDiagnostic(user.id, answers));
});
