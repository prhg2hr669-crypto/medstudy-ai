import { z } from 'zod';
import { EXPERIMENTS } from '@medstudy/physio';
import { recordEvents } from '@/server/learning';
import { authed, body, notFound, ok } from '@/server/api';

/** A BioLab run: the student's prediction, checked against the model. */
export const POST = authed(async ({ req, user }) => {
  const input = await body(req, z.object({ experimentId: z.string().max(80), prediction: z.string().max(40), value: z.number() }));
  const exp = EXPERIMENTS.find((e) => e.id === input.experimentId);
  if (!exp) notFound('Esperimento');
  const correct = input.prediction === exp.prediction.correct;
  await recordEvents(user.id, [
    { topicId: exp.topicId, kind: 'biolab_prediction', outcome: correct ? 'correct' : 'incorrect', weight: 0.8, environment: 'biolab', payload: { experimentId: exp.id, prediction: input.prediction, value: input.value } },
  ]);
  return ok({ correct, expected: exp.expected, limit: exp.limit });
});
