import { RegisterInput, registerUser } from '@/server/users';
import { startSession } from '@/server/session';
import { tooManyAttempts } from '@/server/auth';
import { body, clientIp, fail, ok, open } from '@/server/api';

export const POST = open(async ({ req }) => {
  if (tooManyAttempts(`register:${clientIp(req)}`, 10, 60 * 60_000))
    return fail(429, 'Troppi tentativi di registrazione da questa rete. Riprova più tardi.');
  const input = await body(req, RegisterInput);
  const result = await registerUser(input);
  if (!result.ok) return fail(409, result.error);
  await startSession(result.userId, req.headers.get('user-agent'));
  return ok({ ok: true, next: '/benvenuto' }, { status: 201 });
});
