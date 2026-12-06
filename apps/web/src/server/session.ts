import { and, eq, gt, isNull } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { isPlanId, type PlanId } from '@medstudy/ai';
import { SESSION_COOKIE, SESSION_DAYS, newSessionToken, sessionIdOf } from './auth';
import { getDb, schema as s } from './db';

export interface CurrentUser {
  id: string;
  email: string;
  displayName: string;
  role: 'student' | 'reviewer' | 'admin';
  plan: PlanId;
  profile: {
    universityId: string | null;
    universityName: string | null;
    degreeProgramId: string | null;
    academicYear: number | null;
    teachingStrategy: string;
    dailyMinutes: number;
    onboardingCompletedAt: Date | null;
  } | null;
  /** Consent to send text to an external AI provider (only relevant in paid mode). */
  aiProcessing: boolean;
}

/** The signed-in user for this request, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ user: s.users, profile: s.profiles, sub: s.subscriptions })
    .from(s.sessions)
    .innerJoin(s.users, eq(s.users.id, s.sessions.userId))
    .leftJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .leftJoin(s.subscriptions, eq(s.subscriptions.userId, s.users.id))
    .where(and(eq(s.sessions.id, sessionIdOf(token)), gt(s.sessions.expiresAt, new Date()), isNull(s.users.deletedAt)));
  if (!row) return null;
  const consents = await db
    .select()
    .from(s.consents)
    .where(and(eq(s.consents.userId, row.user.id), eq(s.consents.kind, 'ai_processing'), isNull(s.consents.revokedAt)));
  return {
    id: row.user.id,
    email: row.user.email,
    displayName: row.user.displayName,
    role: row.user.role,
    plan: row.sub && row.sub.status === 'active' && isPlanId(row.sub.plan) ? row.sub.plan : 'free',
    profile: row.profile
      ? {
          universityId: row.profile.universityId,
          universityName: row.profile.universityName,
          degreeProgramId: row.profile.degreeProgramId,
          academicYear: row.profile.academicYear,
          teachingStrategy: row.profile.teachingStrategy,
          dailyMinutes: row.profile.dailyMinutes,
          onboardingCompletedAt: row.profile.onboardingCompletedAt,
        }
      : null,
    aiProcessing: consents.length > 0,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/accedi');
  return user;
}

/**
 * Signed in and through onboarding; otherwise sent to the right step. A
 * medical reviewer who never set up a study profile works in the review
 * console, so that is where they land.
 */
export async function requireStudent(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.profile?.onboardingCompletedAt) redirect(user.role === 'reviewer' ? '/revisione' : '/benvenuto');
  return user;
}

/** The medical review console: reviewers and admins. Anyone else gets a 404, as for the admin page. */
export async function requireStaff(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role === 'student') notFound();
  return user;
}

export async function startSession(userId: string, userAgent: string | null): Promise<void> {
  const db = await getDb();
  const { token, id } = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(s.sessions).values({ id, userId, expiresAt, userAgent: userAgent?.slice(0, 200) ?? null });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.MEDSTUDY_INSECURE_COOKIES !== '1',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(s.sessions).where(eq(s.sessions.id, sessionIdOf(token)));
  }
  jar.delete(SESSION_COOKIE);
}
