import { GRAPH, TOPICS, TOPIC_BY_ID, subtreeOf } from '@medstudy/content';

/** Areas of the knowledge graph used by pickers (quiz, flashcards, documents). */
export function topicAreas(): { id: string; title: string; topicIds: string[] }[] {
  const roots = TOPICS.filter((t) => t.parentId === 'cv');
  return roots.map((r) => ({ id: r.id, title: r.titleIt, topicIds: subtreeOf(GRAPH, r.id) }));
}

export function topicOptions(): { id: string; title: string; area: string }[] {
  const areaOf = (id: string): string => {
    let t = TOPIC_BY_ID.get(id);
    while (t?.parentId && t.parentId !== 'cv') t = TOPIC_BY_ID.get(t.parentId);
    return t?.titleIt ?? '';
  };
  return TOPICS.filter((t) => t.id !== 'cv').map((t) => ({ id: t.id, title: t.titleIt, area: areaOf(t.id) }));
}
