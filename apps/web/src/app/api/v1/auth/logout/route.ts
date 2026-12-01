import { endSession } from '@/server/session';
import { ok, open } from '@/server/api';

export const POST = open(async () => {
  await endSession();
  return ok({ ok: true });
});
