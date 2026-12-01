import { TOPICS, TOPIC_EDGES } from '@medstudy/content';
import { assessmentsFor } from '@/server/learning';
import { authed, ok } from '@/server/api';

/** The knowledge graph with the student's state on every topic (Knowledge Universe). */
export const GET = authed(async ({ user }) => {
  const a = await assessmentsFor(user.id);
  return ok({
    topics: TOPICS.map((t) => ({ id: t.id, parentId: t.parentId ?? null, title: t.titleIt, kind: t.kind, discipline: t.discipline, state: a.get(t.id)?.state ?? 'not_studied' })),
    edges: TOPIC_EDGES,
  });
});
