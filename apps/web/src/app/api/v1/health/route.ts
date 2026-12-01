import { CONTENT_VERSION } from '@medstudy/content';
import { gateway } from '@/server/ai';
import { getDb } from '@/server/db';
import { ok, open } from '@/server/api';

export const dynamic = 'force-dynamic';

/** Liveness and configuration summary (no secrets, no user data). */
export const GET = open(async () => {
  await getDb();
  const ai = await gateway().status();
  return ok({ status: 'ok', contentVersion: CONTENT_VERSION, ai: { mode: ai.mode, killSwitch: ai.killSwitch } });
});
