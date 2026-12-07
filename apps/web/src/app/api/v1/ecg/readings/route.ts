import { z } from 'zod';
import { authed, body, notFound, ok } from '@/server/api';
import { recordReading } from '@/server/ecg';

const answer = z
  .union([z.string().max(40), z.number().finite().min(0).max(1000)])
  .nullable()
  .optional();

/** A guided reading in the ECG lab: graded again here and recorded for the learner model. */
export const POST = authed(async ({ req, user }) => {
  const input = await body(
    req,
    z.object({
      patternId: z.string().max(40),
      values: z.record(z.string().max(20), z.union([z.string().max(20), z.number().finite()])).default({}),
      seed: z
        .number()
        .int()
        .min(1)
        .max(2 ** 31),
      answers: z.object({
        rate: answer,
        rhythm: answer,
        p: answer,
        pr: answer,
        qrs: answer,
        axis: answer,
        st: answer,
        diagnosis: answer,
      }),
    }),
  );
  const result = await recordReading(user.id, input);
  if (!result) notFound('Tracciato');
  return ok(result);
});
