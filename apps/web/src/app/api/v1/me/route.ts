import { gateway } from '@/server/ai';
import { authed, ok } from '@/server/api';

export const GET = authed(async ({ user }) => {
  const usage = await gateway().usageFor(user.id, user.plan);
  return ok({ user: { ...user, email: user.email }, usage });
});
