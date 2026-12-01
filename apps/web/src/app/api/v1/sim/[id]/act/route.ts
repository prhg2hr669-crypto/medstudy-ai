import { z } from 'zod';
import { SimActionInput, actSim } from '@/server/sim';
import { authed, body, idParam, notFound, ok } from '@/server/api';

export const POST = authed(async ({ req, user, params }) => {
  const { action } = await body(req, z.object({ action: SimActionInput }));
  const r = await actSim(user.id, idParam(params), action);
  if (!r) notFound('Simulazione in corso');
  return ok(r);
});
