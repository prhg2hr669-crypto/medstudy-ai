import { finishOral } from '@/server/oral';
import { authed, idParam, notFound, ok } from '@/server/api';

export const POST = authed(async ({ user, params }) => {
  const r = await finishOral(user.id, idParam(params));
  if (!r) notFound('Interrogazione');
  return ok(r);
});
