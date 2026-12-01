import { z } from 'zod';
import { authenticate } from '@/server/users';
import { startSession } from '@/server/session';
import { clearAttempts, tooManyAttempts } from '@/server/auth';
import { body, clientIp, fail, ok, open } from '@/server/api';

const LoginInput = z.object({ email: z.string().trim().max(200), password: z.string().max(200) });

export const POST = open(async ({ req }) => {
  const input = await body(req, LoginInput);
  const key = `login:${clientIp(req)}:${input.email.toLowerCase()}`;
  if (tooManyAttempts(key)) return fail(429, 'Troppi tentativi di accesso. Riprova tra 15 minuti.');
  const userId = await authenticate(input.email, input.password);
  if (!userId) return fail(401, 'Email o password non corrette.');
  clearAttempts(key);
  await startSession(userId, req.headers.get('user-agent'));
  return ok({ ok: true, next: '/oggi' });
});
