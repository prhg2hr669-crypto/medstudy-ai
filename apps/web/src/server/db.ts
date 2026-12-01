import path from 'node:path';
import { createDatabase, seedContent, type Database, type DatabaseHandle } from '@medstudy/db';

export { schema } from '@medstudy/db';
export type { Database };

const g = globalThis as unknown as { __medstudyDb?: Promise<DatabaseHandle> };

/**
 * The local database: embedded Postgres (PGlite) persisted under
 * MEDSTUDY_DATA_DIR (default `.data/pglite`). Opened once per server
 * process, migrated and seeded with the content bundle (idempotent).
 */
export function getDb(): Promise<Database> {
  g.__medstudyDb ??= (async () => {
    const dataDir = process.env.MEDSTUDY_DATA_DIR ?? path.join(process.cwd(), '.data', 'pglite');
    const handle = await createDatabase({ dataDir });
    await seedContent(handle.db);
    return handle;
  })().catch((e) => {
    g.__medstudyDb = undefined;
    throw e;
  });
  return g.__medstudyDb.then((h) => h.db);
}
