import { getOral } from '@/server/oral';
import { authed, idParam, notFound, ok } from '@/server/api';

export const GET = authed(async ({ user, params }) => {
  const r = await getOral(user.id, idParam(params));
  if (!r) notFound('Interrogazione');
  return ok(r);
});
