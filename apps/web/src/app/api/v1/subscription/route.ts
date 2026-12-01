import { z } from 'zod';
import { PLANS, PLAN_IDS } from '@medstudy/ai';
import { gateway } from '@/server/ai';
import { documentsThisMonth } from '@/server/documents';
import { planSwitchAllowed, setPlan } from '@/server/profile';
import { authed, body, fail, ok } from '@/server/api';

export const GET = authed(async ({ user }) => {
  const [usage, documents] = await Promise.all([gateway().usageFor(user.id, user.plan), documentsThisMonth(user.id)]);
  return ok({ plan: user.plan, plans: PLAN_IDS.map((id) => PLANS[id]), usage, documents, paymentsActive: false, switchAllowed: planSwitchAllowed(user.role) });
});

export const POST = authed(async ({ req, user }) => {
  const { plan } = await body(req, z.object({ plan: z.enum(PLAN_IDS) }));
  if (!planSwitchAllowed(user.role)) return fail(403, 'I pagamenti non sono ancora attivi: il cambio di piano non è disponibile.');
  await setPlan(user.id, plan, user.id);
  return ok({ ok: true, plan });
});
