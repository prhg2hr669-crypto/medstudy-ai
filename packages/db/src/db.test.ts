import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyMigrations, createDatabase, toOrTsQuery, type DatabaseHandle } from './client';
import { pruneTokens, resetTokens, takeToken } from './ratelimit';
import * as s from './schema';

let h: DatabaseHandle;
beforeAll(async () => {
  h = await createDatabase();
});
afterAll(async () => {
  await h.close();
});

describe('database', () => {
  it('keeps its data in a folder that does not exist yet, as on a fresh clone', async () => {
    const parent = mkdtempSync(join(tmpdir(), 'medstudy-db-'));
    const dataDir = join(parent, '.data', 'pglite');
    try {
      const first = await createDatabase({ dataDir });
      await first.db.insert(s.users).values({ email: 'anna@example.it', passwordHash: 'x', displayName: 'Anna' });
      await first.close();
      const again = await createDatabase({ dataDir });
      const names = await again.db.select({ name: s.users.displayName }).from(s.users);
      await again.close();
      expect(names).toEqual([{ name: 'Anna' }]);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  }, 30_000);

  it('applies migrations once', async () => {
    expect(await applyMigrations(h.client)).toEqual([]);
  });

  it('enforces case-insensitive unique emails', async () => {
    await h.db.insert(s.users).values({ email: 'Giulia@example.it', passwordHash: 'x', displayName: 'Giulia' });
    await expect(
      h.db.insert(s.users).values({ email: 'giulia@EXAMPLE.it', passwordHash: 'y', displayName: 'G' }),
    ).rejects.toThrow();
  });

  it('indexes document chunks with Italian full-text search', async () => {
    const [u] = await h.db
      .insert(s.users)
      .values({ email: 'marco@example.it', passwordHash: 'x', displayName: 'Marco' })
      .returning();
    const [d] = await h.db
      .insert(s.documents)
      .values({ userId: u!.id, title: 'Appunti', filename: 'a.pdf', mime: 'application/pdf', sizeBytes: 10 })
      .returning();
    await h.db.insert(s.documentChunks).values([
      {
        documentId: d!.id,
        userId: u!.id,
        pageNumber: 3,
        ordinal: 0,
        text: 'Durante la contrazione isovolumetrica le valvole sono chiuse.',
      },
      {
        documentId: d!.id,
        userId: u!.id,
        pageNumber: 7,
        ordinal: 1,
        text: 'Il nodo senoatriale è il segnapassi fisiologico del cuore.',
      },
    ]);
    const q = toOrTsQuery('Perché le valvole restano chiuse?');
    const rows = await h.db
      .select({
        page: s.documentChunks.pageNumber,
        rank: sql<number>`ts_rank_cd(${s.documentChunks.tsv}, to_tsquery('italian', ${q}))`,
      })
      .from(s.documentChunks)
      .where(sql`${s.documentChunks.tsv} @@ to_tsquery('italian', ${q}) and ${s.documentChunks.userId} = ${u!.id}`);
    expect(rows.map((r) => r.page)).toEqual([3]);
  });

  it('cascades user deletion to owned rows', async () => {
    const [u] = await h.db
      .insert(s.users)
      .values({ email: 'del@example.it', passwordHash: 'x', displayName: 'Del' })
      .returning();
    await h.db.insert(s.profiles).values({ userId: u!.id });
    await h.db.delete(s.users).where(eq(s.users.id, u!.id));
    const left = await h.db.select().from(s.profiles).where(eq(s.profiles.userId, u!.id));
    expect(left).toHaveLength(0);
  });

  it('builds safe OR tsqueries', () => {
    expect(toOrTsQuery("l'aorta, l'arco")).toBe("'aorta' | 'arco'");
    expect(toOrTsQuery('a b')).toBeNull();
  });
});

describe('content seed', () => {
  it('loads topics, edges, curriculum and curated questions idempotently', async () => {
    const { seedContent } = await import('./seed');
    const first = await seedContent(h.db);
    expect(first.seeded).toBe(true);
    const again = await seedContent(h.db);
    expect(again.seeded).toBe(false);
    const [{ n: topicCount }] = (await h.client.query<{ n: number }>('select count(*)::int as n from topics')).rows as [
      { n: number },
    ];
    const [{ n: questionCount }] = (
      await h.client.query<{ n: number }>("select count(*)::int as n from questions where origin = 'curated'")
    ).rows as [{ n: number }];
    expect(topicCount).toBeGreaterThanOrEqual(80);
    expect(questionCount).toBeGreaterThanOrEqual(60);
    const forced = await seedContent(h.db, { force: true });
    expect(forced.seeded).toBe(true);
  });
});

/** The database's own message, also when the driver wraps it in a query error. */
async function failure(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as Error & { cause?: Error };
    return `${err.message} ${err.cause?.message ?? ''}`;
  }
  return 'no error';
}

describe('content reviews', () => {
  it('are append-only, and keep the signature when the reviewer account is deleted', async () => {
    const [u] = await h.db
      .insert(s.users)
      .values({ email: 'rossi@example.it', passwordHash: 'x', displayName: 'Dott.ssa Rossi', role: 'reviewer' })
      .returning();
    const [r] = await h.db
      .insert(s.contentReviews)
      .values({
        itemKind: 'card',
        itemId: 'card.cv.example',
        contentHash: 'h1',
        decision: 'approved',
        checklist: { accurate: true },
        reviewerId: u!.id,
        reviewerName: 'Dott.ssa Rossi',
        snapshot: { title: 'Esempio' },
      })
      .returning();
    const row = eq(s.contentReviews.id, r!.id);
    expect(await failure(h.db.update(s.contentReviews).set({ decision: 'changes_requested' }).where(row))).toMatch(
      /append-only/,
    );
    expect(
      await failure(h.db.update(s.contentReviews).set({ reviewerId: null, notes: 'cambiata' }).where(row)),
    ).toMatch(/append-only/);
    expect(await failure(h.db.delete(s.contentReviews).where(row))).toMatch(/append-only/);

    await h.db.delete(s.users).where(eq(s.users.id, u!.id));
    const [kept] = await h.db.select().from(s.contentReviews).where(row);
    expect(kept).toMatchObject({
      reviewerId: null,
      reviewerName: 'Dott.ssa Rossi',
      decision: 'approved',
      contentHash: 'h1',
    });
  });
});

describe('rate limits', () => {
  const rule = { capacity: 3, refillPerSecond: 1 / 60 }; // 3 at once, then one a minute
  const t0 = new Date('2026-12-06T10:00:00Z');
  const at = (seconds: number) => new Date(t0.getTime() + seconds * 1000);

  it('allows a burst up to capacity, then refuses with the time to the next token', async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await takeToken(h.db, 'login:a', rule, at(i)));
    expect(results.slice(0, 3).map((r) => r.ok)).toEqual([true, true, true]);
    const refused = results[3]!;
    expect(refused.ok).toBe(false);
    // Three tokens used at t = 0, 1, 2 s; by t = 3 s, 3/60 of a token has come back.
    if (!refused.ok) expect(refused.retryAfterMs).toBe(57_000);
  });

  it('refills over time and never above capacity', async () => {
    expect((await takeToken(h.db, 'login:a', rule, at(63))).ok).toBe(true);
    expect((await takeToken(h.db, 'login:a', rule, at(64))).ok).toBe(false);
    const later = await takeToken(h.db, 'login:a', rule, at(10_000));
    expect(later).toEqual({ ok: true, remaining: 2 });
  });

  it('keeps the limit when concurrent requests race for the last tokens', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => takeToken(h.db, 'race', rule, at(0))));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
  });

  it('does not add tokens when a server clock runs behind', async () => {
    await takeToken(h.db, 'skew', { capacity: 1, refillPerSecond: 1 }, at(100));
    expect((await takeToken(h.db, 'skew', { capacity: 1, refillPerSecond: 1 }, at(50))).ok).toBe(false);
  });

  it('forgets a bucket on reset and prunes idle buckets', async () => {
    await resetTokens(h.db, 'login:a');
    expect(await takeToken(h.db, 'login:a', rule, at(10_001))).toEqual({ ok: true, remaining: 2 });
    const pruned = await pruneTokens(h.db, 3600_000, at(20_000));
    expect(pruned).toBeGreaterThanOrEqual(3);
    const left = (await h.client.query<{ n: number }>('select count(*)::int as n from rate_limits')).rows[0]!.n;
    expect(left).toBe(0);
  });
});
