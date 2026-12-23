import { createHash, timingSafeEqual } from 'node:crypto';
import { and, count, desc, eq, gte, isNull, notExists, sql, sum } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { monthStart } from '@medstudy/ai';
import { getDb, schema as s } from './db';

/** A shorter code could be guessed, so it counts as no code at all. */
const SHORTEST_CODE = 24;
const setupCode = () => {
  const code = process.env.MEDSTUDY_ADMIN_CODE?.trim() ?? '';
  return code.length >= SHORTEST_CODE ? code : null;
};
const digest = (text: string) => createHash('sha256').update(text).digest();

const holder = alias(s.users, 'holder');
const admins = (db: Awaited<ReturnType<typeof getDb>>) =>
  db.select({ id: holder.id }).from(holder).where(and(eq(holder.role, 'admin'), isNull(holder.deletedAt)));

/** Whether the server waits for its administrator: a code is set, and nobody has used it yet. */
export async function awaitsAdmin(): Promise<boolean> {
  return !!setupCode() && !(await admins(await getDb()).limit(1)).length;
}

/**
 * Makes an administrator of the account that knows the code set on the server
 * (MEDSTUDY_ADMIN_CODE), the only proof that whoever asks also runs the app.
 * It works once: from then on the code opens nothing.
 */
export async function claimAdmin(userId: string, code: string): Promise<boolean> {
  const wanted = setupCode();
  if (!wanted || !timingSafeEqual(digest(code.trim()), digest(wanted))) return false;
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [named] = await tx
      .update(s.users)
      .set({ role: 'admin' })
      .where(and(eq(s.users.id, userId), eq(s.users.role, 'student'), notExists(admins(db))))
      .returning({ id: s.users.id });
    if (!named) return false;
    await tx.insert(s.auditLog).values({ actorUserId: userId, action: 'admin.claimed', target: userId, payload: {} });
    return true;
  });
}

/** AI operations overview for the admin page: this month's traffic by provider and task. */
export async function aiOverview(now = new Date()) {
  const db = await getDb();
  const since = monthStart(now);
  const byTask = await db
    .select({
      provider: s.aiUsage.provider,
      task: s.aiUsage.task,
      status: s.aiUsage.status,
      n: count(),
      cost: sum(s.aiUsage.costEur),
      cached: sql<number>`count(*) filter (where ${s.aiUsage.cached})`,
      latency: sql<number>`avg(${s.aiUsage.latencyMs})`,
    })
    .from(s.aiUsage)
    .where(gte(s.aiUsage.createdAt, since))
    .groupBy(s.aiUsage.provider, s.aiUsage.task, s.aiUsage.status);
  const [users] = await db.select({ n: count() }).from(s.users);
  const audit = await db.select().from(s.auditLog).orderBy(desc(s.auditLog.createdAt)).limit(20);
  return {
    since: since.toISOString(),
    users: users?.n ?? 0,
    byTask: byTask.map((r) => ({ ...r, cost: Number(r.cost ?? 0), cached: Number(r.cached), latency: Math.round(Number(r.latency ?? 0)) })),
    audit: audit.map((a) => ({ id: a.id, action: a.action, target: a.target, createdAt: a.createdAt, payload: a.payload })),
  };
}
