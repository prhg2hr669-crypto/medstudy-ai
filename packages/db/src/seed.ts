import {
  CONTENT_VERSION,
  DEGREE_PROGRAMS,
  QUESTIONS,
  SUBJECTS,
  TOPIC_EDGES,
  TOPICS,
  UNIVERSITIES,
  validateContent,
} from '@medstudy/content';
import { eq, sql } from 'drizzle-orm';
import type { Database } from './client';
import * as s from './schema';

const CONTENT_KEY = 'content_version';

/**
 * Load the shipped content (topics, edges, curriculum, curated questions)
 * into the database. Idempotent: rows are upserted and the content version
 * is recorded, so it runs at every server start and only writes when the
 * bundle changed. Refuses to seed content that fails validation.
 */
export async function seedContent(
  db: Database,
  opts: { force?: boolean } = {},
): Promise<{ seeded: boolean; version: string }> {
  const [current] = await db.select().from(s.appSettings).where(eq(s.appSettings.key, CONTENT_KEY));
  if (!opts.force && current && current.value === CONTENT_VERSION) return { seeded: false, version: CONTENT_VERSION };

  const issues = validateContent();
  if (issues.length)
    throw new Error(`content validation failed: ${issues.map((i) => `${i.kind}:${i.id} ${i.message}`).join('; ')}`);

  await db.transaction(async (tx) => {
    for (const t of TOPICS) {
      const row = {
        id: t.id,
        parentId: t.parentId ?? null,
        titleIt: t.titleIt,
        titleEn: t.titleEn,
        kind: t.kind,
        discipline: t.discipline,
        summary: t.summary,
        lenses: t.lenses,
        status: t.status,
      };
      await tx.insert(s.topics).values(row).onConflictDoUpdate({ target: s.topics.id, set: row });
    }
    await tx.delete(s.topicEdges);
    if (TOPIC_EDGES.length) {
      await tx.insert(s.topicEdges).values(TOPIC_EDGES.map((e) => ({ fromId: e.from, toId: e.to, kind: e.kind })));
    }
    for (const u of UNIVERSITIES) {
      await tx
        .insert(s.universities)
        .values(u)
        .onConflictDoUpdate({ target: s.universities.id, set: { name: u.name, city: u.city } });
    }
    for (const d of DEGREE_PROGRAMS) {
      const row = { id: d.id, name: `${d.name} (${d.classCode})`, years: d.years };
      await tx.insert(s.degreePrograms).values(row).onConflictDoUpdate({ target: s.degreePrograms.id, set: row });
    }
    for (const sub of SUBJECTS) {
      const row = { id: sub.id, name: sub.name, typicalYear: sub.typicalYear, rootTopicId: sub.rootTopicId ?? null };
      await tx.insert(s.subjects).values(row).onConflictDoUpdate({ target: s.subjects.id, set: row });
    }
    for (const q of QUESTIONS) {
      const row = {
        id: q.id,
        userId: null,
        topicId: q.topicId,
        type: q.type,
        difficulty: q.difficulty,
        payload: q,
        origin: 'curated' as const,
        status: q.status,
      };
      await tx.insert(s.questions).values(row).onConflictDoUpdate({ target: s.questions.id, set: row });
    }
    await tx
      .insert(s.appSettings)
      .values({ key: CONTENT_KEY, value: CONTENT_VERSION })
      .onConflictDoUpdate({ target: s.appSettings.key, set: { value: CONTENT_VERSION, updatedAt: sql`now()` } });
  });
  return { seeded: true, version: CONTENT_VERSION };
}
