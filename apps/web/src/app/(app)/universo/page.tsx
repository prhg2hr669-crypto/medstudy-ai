import type { Metadata } from 'next';
import { TOPIC_BY_ID, TOPIC_EDGES } from '@medstudy/content';
import { requireStudent } from '@/server/session';
import { universeFor } from '@/server/universe';
import { reviewMarks } from '@/server/review';
import { KnowledgeUniverse } from '@/components/universe/KnowledgeUniverse';

export const metadata: Metadata = { title: 'Universo della conoscenza' };

export default async function UniversePage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const user = await requireStudent();
  const sp = await searchParams;
  const [{ topics, areaTitles }, marks] = await Promise.all([universeFor(user.id), reviewMarks('topic')]);
  const initialTopic = sp.topic && TOPIC_BY_ID.has(sp.topic) ? sp.topic : null;
  return (
    <KnowledgeUniverse
      topics={topics}
      edges={TOPIC_EDGES}
      areaTitles={areaTitles}
      initialTopic={initialTopic}
      marks={marks}
    />
  );
}
