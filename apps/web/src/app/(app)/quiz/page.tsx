import type { Metadata } from 'next';
import { TOPIC_BY_ID } from '@medstudy/content';
import { requireStudent } from '@/server/session';
import { examsFor } from '@/server/learning';
import { topicAreas } from '@/server/catalog';
import { PageHeader } from '@/components/ui';
import { QuizRunner } from './QuizRunner';

export const metadata: Metadata = { title: 'Quiz' };

export default async function QuizPage({ searchParams }: { searchParams: Promise<{ topic?: string; mode?: string; count?: string; exam?: string }> }) {
  const user = await requireStudent();
  const sp = await searchParams;
  const exams = await examsFor(user.id);
  const topic = sp.topic && TOPIC_BY_ID.has(sp.topic) ? sp.topic : null;
  return (
    <>
      <PageHeader
        eyebrow="Quiz"
        title="Esercitati dove serve davvero."
        description="Le domande partono dai tuoi argomenti più deboli e cambiano tipo. Ogni risposta ha il ragionamento e le fonti; gli errori diventano flashcard."
      />
      <QuizRunner
        areas={topicAreas().map((a) => ({ id: a.id, title: a.title, topicIds: a.topicIds }))}
        exams={exams.map((e) => ({ id: e.id, name: e.name, topicIds: e.topicIds }))}
        initial={{
          topicId: topic,
          topicTitle: topic ? TOPIC_BY_ID.get(topic)!.titleIt : null,
          examId: sp.exam && exams.some((e) => e.id === sp.exam) ? sp.exam : null,
          mode: sp.mode === 'exam' ? 'exam' : 'practice',
          count: Math.min(40, Math.max(1, Number(sp.count) || 10)),
        }}
      />
    </>
  );
}
