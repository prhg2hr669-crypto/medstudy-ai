import { z } from 'zod';
import { setPlanItemDone } from '@/server/learning';
import { authed, body, idParam, ok } from '@/server/api';

export const PATCH = authed(async ({ req, user, params }) => {
  const { done } = await body(req, z.object({ done: z.boolean() }));
  await setPlanItemDone(user.id, idParam(params), done);
  return ok({ ok: true });
});
