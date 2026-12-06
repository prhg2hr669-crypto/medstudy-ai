import { and, count, eq, gte, ne, sql, sum } from 'drizzle-orm';
import { AiGateway, type AiStore, type CachedAnswer, type UsageRow, type UsageTotals } from '@medstudy/ai';
import { getDb, schema as s } from './db';
import { dbRateLimiter } from './ratelimit';

/** The gateway's storage on the ai_usage, ai_cache, app_settings and audit_log tables. */
class DbAiStore implements AiStore {
  async paidUsageSince(userId: string | null, since: Date): Promise<UsageTotals> {
    const db = await getDb();
    const where = and(
      eq(s.aiUsage.provider, 'anthropic'),
      gte(s.aiUsage.createdAt, since),
      userId ? eq(s.aiUsage.userId, userId) : undefined,
    );
    const [all] = await db.select({ cost: sum(s.aiUsage.costEur) }).from(s.aiUsage).where(where);
    const [billed] = await db
      .select({
        messages: count(),
        deep: sql<number>`count(*) filter (where ${s.aiUsage.task} <> 'tutor_chat')`,
      })
      .from(s.aiUsage)
      .where(and(where, eq(s.aiUsage.cached, false)));
    return { messages: Number(billed?.messages ?? 0), deepTasks: Number(billed?.deep ?? 0), costEur: Number(all?.cost ?? 0) };
  }

  async recordUsage(row: UsageRow): Promise<void> {
    const db = await getDb();
    await db.insert(s.aiUsage).values({
      userId: row.userId,
      task: row.task,
      provider: row.provider,
      model: row.model,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      costEur: row.costEur,
      cached: row.cached,
      latencyMs: Math.round(row.latencyMs),
      status: row.status,
      createdAt: row.createdAt,
    });
  }

  async cacheGet(key: string): Promise<CachedAnswer | null> {
    const db = await getDb();
    const [row] = await db.select().from(s.aiCache).where(eq(s.aiCache.key, key));
    if (!row) return null;
    await db.update(s.aiCache).set({ hits: row.hits + 1 }).where(eq(s.aiCache.key, key));
    return row.response as CachedAnswer;
  }

  async cachePut(key: string, value: CachedAnswer): Promise<void> {
    const db = await getDb();
    await db.insert(s.aiCache).values({ key, response: value }).onConflictDoUpdate({ target: s.aiCache.key, set: { response: value } });
  }

  async getSetting(key: string): Promise<unknown> {
    const db = await getDb();
    const [row] = await db.select().from(s.appSettings).where(eq(s.appSettings.key, key));
    return row?.value ?? null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    const db = await getDb();
    await db
      .insert(s.appSettings)
      .values({ key, value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: s.appSettings.key, set: { value, updatedAt: new Date() } });
  }

  async audit(action: string, target: string | null, payload: Record<string, unknown>): Promise<void> {
    const db = await getDb();
    await db.insert(s.auditLog).values({ action, target, payload });
  }
}

const g = globalThis as unknown as { __medstudyGateway?: AiGateway };

/**
 * One gateway per server process. Paid mode needs ANTHROPIC_API_KEY and
 * AI_MONTHLY_BUDGET_EUR > 0 in the server environment; without them every
 * answer comes from the free offline professor.
 */
export function gateway(): AiGateway {
  g.__medstudyGateway ??= new AiGateway({
    store: new DbAiStore(),
    limiter: dbRateLimiter,
    env: process.env,
    onAlert: (a) => console.warn(`[ai] budget alert ${a.level}% for ${a.month}: €${a.spentEur} of €${a.budgetEur}`),
  });
  return g.__medstudyGateway;
}

/** Recent professor messages for analytics (local and paid). */
export async function professorMessageCount(userId: string, since: Date): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(s.aiUsage)
    .where(and(eq(s.aiUsage.userId, userId), gte(s.aiUsage.createdAt, since), ne(s.aiUsage.status, 'blocked')));
  return row?.n ?? 0;
}

