import type { RateLimiter } from '@medstudy/ai';
import { pruneTokens, resetTokens, takeToken, type TakeResult, type TokenRule } from '@medstudy/db';
import { getDb } from './db';

/**
 * Every rate limit of the app, in one place. Buckets live in the database
 * (rate_limits), so they hold across restarts and across server instances.
 * A bucket allows a burst up to `capacity`, then refills steadily.
 */
export const LIMITS = {
  /** One email from one network: 8 tries, then one about every 2 minutes. */
  loginPair: { capacity: 8, refillPerSecond: 8 / (15 * 60) },
  /** One account from any network, against guessing spread over many addresses. */
  loginAccount: { capacity: 20, refillPerSecond: 20 / 3600 },
  /** One network across accounts, against credential stuffing; roomy for a shared university network. */
  loginNetwork: { capacity: 60, refillPerSecond: 60 / (15 * 60) },
  /** Sign-ups from one network. */
  register: { capacity: 10, refillPerSecond: 10 / 3600 },
  /** Tries at the administrator's code, for one account and for one network. */
  adminCode: { capacity: 5, refillPerSecond: 5 / 3600 },
} satisfies Record<string, TokenRule>;

let calls = 0;

export async function take(key: string, rule: TokenRule): Promise<TakeResult> {
  const db = await getDb();
  const result = await takeToken(db, key, rule);
  // Now and then, drop buckets idle for a day: they have refilled, so a missing row means the same.
  if (++calls % 500 === 0) void pruneTokens(db).catch(() => {});
  return result;
}

export async function reset(key: string): Promise<void> {
  await resetTokens(await getDb(), key);
}

/** "Riprova tra 3 minuti" / "tra 40 secondi". */
export function retryText(ms: number): string {
  if (ms < 60_000) return `${Math.max(1, Math.ceil(ms / 1000))} secondi`;
  const min = Math.ceil(ms / 60_000);
  return min === 1 ? '1 minuto' : `${min} minuti`;
}

const loginKeys = (ip: string, email: string) => {
  const e = email.trim().toLowerCase();
  return { pair: `login:pair:${ip}:${e}`, account: `login:account:${e}`, network: `login:network:${ip}` };
};

/**
 * Takes one sign-in attempt from the three login buckets. Returns null when
 * the attempt may go ahead, otherwise the longest wait among the refusals.
 */
export async function limitLogin(ip: string, email: string): Promise<number | null> {
  const k = loginKeys(ip, email);
  const results = await Promise.all([
    take(k.pair, LIMITS.loginPair),
    take(k.account, LIMITS.loginAccount),
    take(k.network, LIMITS.loginNetwork),
  ]);
  const waits = results.flatMap((r) => (r.ok ? [] : [r.retryAfterMs]));
  return waits.length ? Math.max(...waits) : null;
}

/** A successful sign-in forgets the attempts of that email from that network (not the account or network totals). */
export async function clearLogin(ip: string, email: string): Promise<void> {
  await reset(loginKeys(ip, email).pair);
}

/** The AI gateway's limiter: the same table, keyed `ai:<user>`. */
export const dbRateLimiter: RateLimiter = {
  async take(key, rule, nowMs) {
    const db = await getDb();
    return takeToken(db, key, { capacity: rule.capacity, refillPerSecond: rule.perMinute / 60 }, new Date(nowMs));
  },
};
