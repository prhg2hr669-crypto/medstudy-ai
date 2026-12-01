import { z } from 'zod';
import { answerOral } from '@/server/oral';
import { authed, body, idParam, notFound, ok } from '@/server/api';

export const POST = authed(async ({ req, user, params }) => {
  const { text } = await body(req, z.object({ text: z.string().max(4000) }));
  const r = await answerOral(user.id, idParam(params), text);
  if (!r) notFound('Interrogazione in corso');
  return ok(r);
});
