import { z } from 'zod';
import { listScenarios, recentSims, startSim } from '@/server/sim';
import { authed, body, notFound, ok } from '@/server/api';

export const GET = authed(async ({ user }) => ok({ scenarios: listScenarios(), recent: await recentSims(user.id) }));

export const POST = authed(async ({ req, user }) => {
  const { scenarioId } = await body(req, z.object({ scenarioId: z.string().max(120) }));
  const r = await startSim(user.id, scenarioId);
  if (!r) notFound('Scenario');
  return ok(r, { status: 201 });
});
