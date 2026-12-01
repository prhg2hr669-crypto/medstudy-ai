import { z } from 'zod';
import { setAiConsent } from '@/server/profile';
import { authed, body, ok } from '@/server/api';

export const POST = authed(async ({ req, user }) => {
  const { aiProcessing } = await body(req, z.object({ aiProcessing: z.boolean() }));
  await setAiConsent(user.id, aiProcessing);
  return ok({ ok: true, aiProcessing });
});
