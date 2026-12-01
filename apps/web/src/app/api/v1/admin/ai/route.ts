import { z } from 'zod';
import { gateway } from '@/server/ai';
import { aiOverview } from '@/server/admin';
import { admin, body, ok } from '@/server/api';

export const GET = admin(async () => ok({ status: await gateway().status(), overview: await aiOverview() }));

/** Kill switch: every answer falls back to the free local professor. */
export const POST = admin(async ({ req, user }) => {
  const { killSwitch } = await body(req, z.object({ killSwitch: z.boolean() }));
  await gateway().setKillSwitch(killSwitch, user.id);
  return ok({ status: await gateway().status() });
});
