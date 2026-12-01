import { z } from 'zod';
import { addSuggestedCards } from '@/server/documents';
import { authed, body, idParam, ok } from '@/server/api';

export const POST = authed(async ({ req, user, params }) => {
  const { indices } = await body(req, z.object({ indices: z.array(z.number().int().min(0).max(200)).max(200).nullable() }));
  const created = await addSuggestedCards(user.id, idParam(params), indices);
  return ok({ created });
});
