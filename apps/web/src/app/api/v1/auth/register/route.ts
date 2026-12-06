import { RegisterInput, registerUser } from '@/server/users';
import { startSession } from '@/server/session';
import { LIMITS, retryText, take } from '@/server/ratelimit';
import { body, clientIp, fail, ok, open } from '@/server/api';

export const POST = open(async ({ req }) => {
  const limit = await take(`register:${clientIp(req)}`, LIMITS.register);
  if (!limit.ok)
    return fail(
      429,
      `Troppi tentativi di registrazione da questa rete. Riprova tra ${retryText(limit.retryAfterMs)}.`,
      {
        retryAfter: Math.ceil(limit.retryAfterMs / 1000),
      },
    );
  const input = await body(req, RegisterInput);
  const result = await registerUser(input);
  if (!result.ok) return fail(409, result.error);
  await startSession(result.userId, req.headers.get('user-agent'));
  return ok({ ok: true, next: '/benvenuto' }, { status: 201 });
});
