import { and, eq, isNull } from 'drizzle-orm';
import { TEACHING_STRATEGIES, isPlanId, type PlanId } from '@medstudy/ai';
import { getDb, schema as s } from './db';
import { CONSENT_VERSION } from './users';

export async function saveProfile(
  userId: string,
  patch: Partial<{
    universityId: string | null;
    universityName: string | null;
    degreeProgramId: string | null;
    academicYear: number | null;
    teachingStrategy: string;
    dailyMinutes: number;
    onboardingCompletedAt: Date | null;
  }>,
) {
  const db = await getDb();
  const set = { ...patch, updatedAt: new Date() };
  if (set.teachingStrategy && !(TEACHING_STRATEGIES as readonly string[]).includes(set.teachingStrategy)) delete set.teachingStrategy;
  if (set.dailyMinutes !== undefined) set.dailyMinutes = Math.min(600, Math.max(15, Math.round(set.dailyMinutes)));
  await db.insert(s.profiles).values({ userId, ...set }).onConflictDoUpdate({ target: s.profiles.userId, set });
}

export async function setAiConsent(userId: string, granted: boolean) {
  const db = await getDb();
  const active = await db
    .select()
    .from(s.consents)
    .where(and(eq(s.consents.userId, userId), eq(s.consents.kind, 'ai_processing'), isNull(s.consents.revokedAt)));
  if (granted && !active.length) await db.insert(s.consents).values({ userId, kind: 'ai_processing', version: CONSENT_VERSION });
  if (!granted && active.length)
    await db
      .update(s.consents)
      .set({ revokedAt: new Date() })
      .where(and(eq(s.consents.userId, userId), eq(s.consents.kind, 'ai_processing'), isNull(s.consents.revokedAt)));
}

/** Plan changes without payment: only in development, with the explicit flag, or for admins. */
export function planSwitchAllowed(role: string): boolean {
  return role === 'admin' || process.env.NODE_ENV !== 'production' || process.env.MEDSTUDY_DEV_PLAN_SWITCH === '1';
}

/** Plan changes without payment exist only for development and admin (no checkout is connected). */
export async function setPlan(userId: string, plan: PlanId, actor: string) {
  if (!isPlanId(plan)) return;
  const db = await getDb();
  await db
    .insert(s.subscriptions)
    .values({ userId, plan, status: 'active', provider: 'none', periodStart: new Date() })
    .onConflictDoUpdate({ target: s.subscriptions.userId, set: { plan, status: 'active', updatedAt: new Date() } });
  await db.insert(s.auditLog).values({ actorUserId: actor, action: 'subscription.plan_changed', target: userId, payload: { plan, payment: 'none' } });
}

/** GDPR export: everything stored about the student, as JSON. Password hash and session ids excluded. */
export async function exportUserData(userId: string) {
  const db = await getDb();
  const [user] = await db
    .select({ id: s.users.id, email: s.users.email, displayName: s.users.displayName, role: s.users.role, createdAt: s.users.createdAt })
    .from(s.users)
    .where(eq(s.users.id, userId));
  const [profile, consents, subscription, exams, documents, flashcards, reviewLogs, attempts, answers, orals, sims, events, plan, aiUsage, contentReviews] = await Promise.all([
    db.select().from(s.profiles).where(eq(s.profiles.userId, userId)),
    db.select().from(s.consents).where(eq(s.consents.userId, userId)),
    db.select().from(s.subscriptions).where(eq(s.subscriptions.userId, userId)),
    db.select().from(s.userExams).where(eq(s.userExams.userId, userId)),
    db.select({ id: s.documents.id, title: s.documents.title, filename: s.documents.filename, pageCount: s.documents.pageCount, status: s.documents.status, createdAt: s.documents.createdAt }).from(s.documents).where(eq(s.documents.userId, userId)),
    db.select().from(s.flashcards).where(eq(s.flashcards.userId, userId)),
    db.select().from(s.reviewLogs).where(eq(s.reviewLogs.userId, userId)),
    db.select().from(s.quizAttempts).where(eq(s.quizAttempts.userId, userId)),
    db.select().from(s.answers).where(eq(s.answers.userId, userId)),
    db.select().from(s.oralSessions).where(eq(s.oralSessions.userId, userId)),
    db.select().from(s.simSessions).where(eq(s.simSessions.userId, userId)),
    db.select().from(s.learningEvents).where(eq(s.learningEvents.userId, userId)),
    db.select().from(s.studyPlanItems).where(eq(s.studyPlanItems.userId, userId)),
    db.select().from(s.aiUsage).where(eq(s.aiUsage.userId, userId)),
    // Medical review decisions signed by this account (reviewers only), without the content snapshots.
    db
      .select({
        id: s.contentReviews.id,
        itemKind: s.contentReviews.itemKind,
        itemId: s.contentReviews.itemId,
        contentHash: s.contentReviews.contentHash,
        decision: s.contentReviews.decision,
        checklist: s.contentReviews.checklist,
        notes: s.contentReviews.notes,
        reviewerName: s.contentReviews.reviewerName,
        createdAt: s.contentReviews.createdAt,
      })
      .from(s.contentReviews)
      .where(eq(s.contentReviews.reviewerId, userId)),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    format: 'medstudy-ai-export/1',
    user,
    profile: profile[0] ?? null,
    consents,
    subscription: subscription[0] ?? null,
    exams,
    documents: await Promise.all(
      documents.map(async (d) => ({
        ...d,
        pages: await db
          .select({ pageNumber: s.documentPages.pageNumber, text: s.documentPages.text })
          .from(s.documentPages)
          .where(eq(s.documentPages.documentId, d.id)),
      })),
    ),
    flashcards,
    reviewLogs,
    quizAttempts: attempts,
    answers,
    oralSessions: orals,
    simSessions: sims,
    learningEvents: events,
    studyPlan: plan,
    aiUsage,
    contentReviews,
  };
}

/** Delete the account and every row that belongs to it (cascades). Usage rows keep no user id. */
export async function deleteAccount(userId: string) {
  const db = await getDb();
  await db.insert(s.auditLog).values({ actorUserId: null, action: 'account.deleted', target: null, payload: {} });
  await db.delete(s.users).where(eq(s.users.id, userId));
}
