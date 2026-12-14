import { z } from 'zod';
import { CELL_PRESETS } from '@medstudy/physio';
import { recordEvents } from '@/server/learning';
import { authed, body, notFound, ok } from '@/server/api';

/** A run in the cell laboratory: the student's prediction, checked against the model. */
export const POST = authed(async ({ req, user }) => {
  const input = await body(req, z.object({ presetId: z.string().max(80), prediction: z.string().max(40) }));
  const preset = CELL_PRESETS.find((p) => p.id === input.presetId);
  if (!preset?.prediction) notFound('Cellula');
  const correct = input.prediction === preset.prediction.correct;
  await recordEvents(user.id, [
    {
      topicId: preset.topicId,
      kind: 'biolab_cell_prediction',
      outcome: correct ? 'correct' : 'incorrect',
      weight: 0.8,
      environment: 'biolab',
      payload: { presetId: preset.id, prediction: input.prediction },
    },
  ]);
  return ok({ correct, expected: preset.expected });
});
