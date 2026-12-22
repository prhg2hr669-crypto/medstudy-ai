import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { MIGRATIONS } from './migrations.generated';
import * as schema from './schema';

export type Database = PgliteDatabase<typeof schema>;

export interface DatabaseHandle {
  db: Database;
  client: PGlite;
  close: () => Promise<void>;
}

/**
 * Open the local database. With `dataDir` the data persists on disk;
 * without it the database lives in memory (tests).
 *
 * Cloud mode (Supabase) uses the same schema and migrations with a
 * Postgres driver; see docs/TECH_ARCHITECTURE.md, "Runtime modes".
 */
export async function createDatabase(opts: { dataDir?: string } = {}): Promise<DatabaseHandle> {
  if (opts.dataDir) prepareFolder(opts.dataDir);
  const client = opts.dataDir ? new PGlite(opts.dataDir) : new PGlite();
  await client.waitReady;
  await applyMigrations(client);
  const db = drizzle(client, { schema });
  return { db, client, close: () => client.close() };
}

/**
 * PGlite makes the folder of its data but not the ones above it, and `.data`
 * is not in the repository. Addresses such as `memory://` are not folders.
 */
function prepareFolder(dataDir: string) {
  const folder = dataDir.replace(/^file:\/\//, '');
  if (!folder.includes('://')) mkdirSync(folder, { recursive: true });
}

/** Apply embedded migrations that have not run yet, each in a transaction. */
export async function applyMigrations(client: PGlite): Promise<string[]> {
  await client.exec(
    'create table if not exists __medstudy_migrations (id text primary key, applied_at timestamptz not null default now())',
  );
  const done = new Set(
    (await client.query<{ id: string }>('select id from __medstudy_migrations')).rows.map((r) => r.id),
  );
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await client.transaction(async (tx) => {
      for (const statement of m.statements) await tx.exec(statement);
      await tx.query('insert into __medstudy_migrations (id) values ($1)', [m.id]);
    });
    applied.push(m.id);
  }
  return applied;
}

/**
 * Turn free text into an OR-joined Italian tsquery string, safe to pass to
 * `to_tsquery('italian', $1)`. Returns null when nothing searchable is left.
 */
export function toOrTsQuery(text: string): string | null {
  const words = text
    .toLowerCase()
    .normalize('NFKC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3)
    .slice(0, 24);
  if (words.length === 0) return null;
  return [...new Set(words)].map((w) => `'${w.replace(/'/g, "''")}'`).join(' | ');
}
