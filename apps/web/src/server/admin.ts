import { count, desc, gte, sql, sum } from 'drizzle-orm';
import { monthStart } from '@medstudy/ai';
import { getDb, schema as s } from './db';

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
