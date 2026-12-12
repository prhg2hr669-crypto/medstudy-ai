import { z } from 'zod';
import { authed, body, ok } from '@/server/api';
import { recordEchoQuiz } from '@/server/echo';

const answer = z.string().max(60).nullable().optional();

/** "Riconosci la vista" in the echo planes: graded again here from the seed and recorded for the learner model. */
export const POST = authed(async ({ req, user }) => {
  const input = await body(
    req,
    z.object({
      seed: z
        .number()
        .int()
        .min(1)
        .max(2 ** 31),
      answers: z.object({ view: answer, structure: answer }),
    }),
  );
  return ok(await recordEchoQuiz(user.id, input));
});
