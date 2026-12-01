import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyMigrations, createDatabase, toOrTsQuery, type DatabaseHandle } from './client';
import * as s from './schema';

let h: DatabaseHandle;
beforeAll(async () => {
  h = await createDatabase();
});
afterAll(async () => {
  await h.close();
});

describe('database', () => {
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
