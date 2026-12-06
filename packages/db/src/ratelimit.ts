import { sql } from 'drizzle-orm';
import type { Database } from './client';

/** A bucket holds up to `capacity` tokens and refills continuously at `refillPerSecond`. */
export interface TokenRule {
  capacity: number;
  refillPerSecond: number;
}

export type TakeResult = { ok: true; remaining: number } | { ok: false; retryAfterMs: number };

/**
 * Take one token from the bucket `key`, in a single atomic statement on the
 * rate_limits table, so every server instance shares the same limit and a
 * restart does not reset it. A new key starts full. When the bucket is
 * empty nothing is taken and the result says when the next token arrives.
 * Clock skew between instances never adds tokens: elapsed time is clamped
 * at zero and the stored time only moves forward.
 */
export async function takeToken(
  db: Database,
  key: string,
  rule: TokenRule,
  now: Date = new Date(),
): Promise<TakeResult> {
  const capacity = Math.max(1, rule.capacity);
  const rate = Math.max(1e-9, rule.refillPerSecond);
  const at = sql`${now.toISOString()}::timestamptz`;
  const refilled = sql`least(${capacity}::float8, r.tokens + greatest(0, extract(epoch from (${at} - r.updated_at))) * ${rate}::float8)`;
  const res = await db.execute<{ tokens: number; allowed: boolean }>(sql`
    insert into rate_limits as r (key, tokens, allowed, updated_at)
    values (${key}, ${capacity - 1}::float8, true, ${at})
    on conflict (key) do update set
      tokens = case when ${refilled} >= 1 then ${refilled} - 1 else ${refilled} end,
      allowed = ${refilled} >= 1,
      updated_at = greatest(r.updated_at, ${at})
    returning tokens, allowed`);
  const row = res.rows[0];
  if (!row) throw new Error('rate limit update returned no row');
  const tokens = Number(row.tokens);
  if (row.allowed) return { ok: true, remaining: Math.floor(tokens) };
  // The small epsilon keeps floating-point noise from adding a millisecond.
  return { ok: false, retryAfterMs: Math.max(1, Math.ceil(((1 - tokens) / rate) * 1000 - 1e-6)) };
}

/** Forget a bucket (for example the attempts of a successful sign-in). */
export async function resetTokens(db: Database, key: string): Promise<void> {
  await db.execute(sql`delete from rate_limits where key = ${key}`);
}

/**
 * Drop buckets idle for longer than `idleMs`. Every rule in the app refills
 * completely well within a day, and a full bucket is the same as no row.
 */
export async function pruneTokens(db: Database, idleMs = 24 * 3600 * 1000, now: Date = new Date()): Promise<number> {
  const res = await db.execute(
    sql`delete from rate_limits where updated_at < ${new Date(now.getTime() - idleMs).toISOString()}::timestamptz`,
  );
  return res.affectedRows ?? 0;
}
