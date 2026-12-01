import { getSim } from '@/server/sim';
import { authed, idParam, notFound, ok } from '@/server/api';

export const GET = authed(async ({ user, params }) => {
  const r = await getSim(user.id, idParam(params));
  if (!r) notFound('Simulazione');
  return ok(r);
});
