import { z } from 'zod';
import { DEGREE_PROGRAMS, UNIVERSITIES } from '@medstudy/content';
import { TEACHING_STRATEGIES } from '@medstudy/ai';
import { deleteAccount, saveProfile } from '@/server/profile';
import { endSession } from '@/server/session';
import { regeneratePlan } from '@/server/learning';
import { verifyPassword } from '@/server/auth';
import { getDb, schema as s } from '@/server/db';
import { eq } from 'drizzle-orm';
import { ApiError, authed, body, fail, ok } from '@/server/api';

const ProfilePatch = z.object({
  universityId: z.string().max(80).nullable().optional(),
  universityName: z.string().trim().max(160).nullable().optional(),
  degreeProgramId: z.string().max(80).nullable().optional(),
  academicYear: z.number().int().min(1).max(6).nullable().optional(),
  teachingStrategy: z.enum(TEACHING_STRATEGIES).optional(),
  dailyMinutes: z.number().int().min(15).max(600).optional(),
  completeOnboarding: z.boolean().optional(),
});

export const PATCH = authed(async ({ req, user }) => {
  const p = await body(req, ProfilePatch);
  if (p.universityId && !UNIVERSITIES.some((u) => u.id === p.universityId)) throw new ApiError(400, 'Ateneo non riconosciuto.');
  if (p.degreeProgramId && !DEGREE_PROGRAMS.some((d) => d.id === p.degreeProgramId)) throw new ApiError(400, 'Corso di laurea non riconosciuto.');
  const { completeOnboarding, ...patch } = p;
  await saveProfile(user.id, {
    ...patch,
    ...(completeOnboarding ? { onboardingCompletedAt: new Date() } : {}),
  });
  if (completeOnboarding || patch.dailyMinutes) await regeneratePlan(user.id, patch.dailyMinutes ?? user.profile?.dailyMinutes ?? 90);
  return ok({ ok: true });
});

const DeleteInput = z.object({ password: z.string().min(1).max(200), confirm: z.literal('ELIMINA', { message: 'Scrivi ELIMINA per confermare.' }) });

/** Delete the account and everything that belongs to it (GDPR art. 17). */
export const DELETE = authed(async ({ req, user }) => {
  const input = await body(req, DeleteInput);
  const db = await getDb();
  const [row] = await db.select({ hash: s.users.passwordHash }).from(s.users).where(eq(s.users.id, user.id));
  if (!row || !(await verifyPassword(input.password, row.hash))) return fail(403, 'Password non corretta.');
  await deleteAccount(user.id);
  await endSession();
  return ok({ ok: true });
});
