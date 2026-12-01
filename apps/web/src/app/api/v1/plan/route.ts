import { planItems, regeneratePlan } from '@/server/learning';
import { authed, ok } from '@/server/api';

export const GET = authed(async ({ req, user }) => {
  const from = req.nextUrl.searchParams.get('from') ?? new Date().toISOString().slice(0, 10);
  const to = req.nextUrl.searchParams.get('to') ?? new Date(Date.now() + 13 * 86_400_000).toISOString().slice(0, 10);
  return ok({ items: await planItems(user.id, from, to) });
});

export const POST = authed(async ({ user }) => ok(await regeneratePlan(user.id, user.profile?.dailyMinutes ?? 90)));
