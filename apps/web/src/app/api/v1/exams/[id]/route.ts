import { regeneratePlan, removeExam } from '@/server/learning';
import { authed, idParam, ok } from '@/server/api';

export const DELETE = authed(async ({ user, params }) => {
  await removeExam(user.id, idParam(params));
  await regeneratePlan(user.id, user.profile?.dailyMinutes ?? 90);
  return ok({ ok: true });
});
