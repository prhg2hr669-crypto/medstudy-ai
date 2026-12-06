import { z } from 'zod';
import { listRubrics, recentOrals, startOral } from '@/server/oral';
import { authed, body, notFound, ok } from '@/server/api';

export const GET = authed(async ({ user }) => ok({ rubrics: await listRubrics(), recent: await recentOrals(user.id) }));

export const POST = authed(async ({ req, user }) => {
  const { rubricId } = await body(req, z.object({ rubricId: z.string().max(120) }));
  const r = await startOral(user.id, rubricId);
  if (!r) notFound('Interrogazione');
  return ok(r, { status: 201 });
});
