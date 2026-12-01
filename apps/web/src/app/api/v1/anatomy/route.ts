import { z } from 'zod';
import { STRUCTURE_BY_ID } from '@medstudy/content';
import { recordEvents } from '@/server/learning';
import { authed, body, notFound, ok } from '@/server/api';

/**
 * One answer of the "find the structure" drill in the Anatomy Universe.
 * First-try identifications count as correct, later ones as partial.
 */
export const POST = authed(async ({ req, user }) => {
  const input = await body(req, z.object({ structureId: z.string().max(80), found: z.boolean(), attempts: z.number().int().min(1).max(5) }));
  const s = STRUCTURE_BY_ID.get(input.structureId);
  if (!s) notFound('Struttura');
  const outcome = !input.found ? 'incorrect' : input.attempts === 1 ? 'correct' : 'partial';
  await recordEvents(user.id, [
    { topicId: s.topicId, kind: 'anatomy_identification', outcome, weight: 0.6, environment: 'anatomy', payload: { structureId: s.id, attempts: input.attempts } },
  ]);
  return ok({ outcome });
});
