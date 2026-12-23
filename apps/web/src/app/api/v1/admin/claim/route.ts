import { z } from 'zod';
import { awaitsAdmin, claimAdmin } from '@/server/admin';
import { authed, body, clientIp, fail, notFound, ok } from '@/server/api';
import { LIMITS, retryText, take } from '@/server/ratelimit';

const Input = z.object({ code: z.string().trim().min(1).max(200) });

/** The account that knows the code set on the server becomes the administrator; once there is one, this answers as if it did not exist. */
export const POST = authed(async ({ req, user }) => {
  if (!(await awaitsAdmin())) notFound();
  const { code } = await body(req, Input);
  const tries = await Promise.all([
    take(`admin-code:account:${user.id}`, LIMITS.adminCode),
    take(`admin-code:network:${clientIp(req)}`, LIMITS.adminCode),
  ]);
  const wait = Math.max(0, ...tries.map((t) => (t.ok ? 0 : t.retryAfterMs)));
  if (wait) return fail(429, `Troppi tentativi. Riprova tra ${retryText(wait)}.`, { retryAfter: Math.ceil(wait / 1000) });
  if (!(await claimAdmin(user.id, code))) return fail(403, 'Il codice non è quello impostato sul server.');
  return ok({ ok: true });
});
