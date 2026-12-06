import { z } from 'zod';
import { authenticate } from '@/server/users';
import { startSession } from '@/server/session';
import { clearLogin, limitLogin, retryText } from '@/server/ratelimit';
import { body, clientIp, fail, ok, open } from '@/server/api';

const LoginInput = z.object({ email: z.string().trim().max(200), password: z.string().max(200) });

export const POST = open(async ({ req }) => {
  const input = await body(req, LoginInput);
  const ip = clientIp(req);
  const wait = await limitLogin(ip, input.email);
  if (wait !== null)
    return fail(429, `Troppi tentativi di accesso. Riprova tra ${retryText(wait)}.`, {
      retryAfter: Math.ceil(wait / 1000),
    });
  const userId = await authenticate(input.email, input.password);
  if (!userId) return fail(401, 'Email o password non corrette.');
  await clearLogin(ip, input.email);
  await startSession(userId, req.headers.get('user-agent'));
  return ok({ ok: true, next: '/oggi' });
});
