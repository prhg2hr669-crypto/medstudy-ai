import type { Metadata } from 'next';
import { TOPIC_BY_ID } from '@medstudy/content';
import { EXPERIMENTS, PATHOLOGIES } from '@medstudy/physio';
import { requireStudent } from '@/server/session';
import { reviewMarks } from '@/server/review';
import { PageHeader } from '@/components/ui';
import { BioLab, type Selection } from './BioLab';

export const metadata: Metadata = { title: 'BioLab' };

export default async function BioLabPage({ searchParams }: { searchParams: Promise<{ experiment?: string; pathology?: string }> }) {
  await requireStudent();
  const sp = await searchParams;
  const initial: Selection =
    sp.pathology && PATHOLOGIES.some((p) => p.id === sp.pathology)
      ? { kind: 'pathology', id: sp.pathology }
      : { kind: 'experiment', id: sp.experiment && EXPERIMENTS.some((e) => e.id === sp.experiment) ? sp.experiment : EXPERIMENTS[0]!.id };
  const topics = Object.fromEntries([...EXPERIMENTS, ...PATHOLOGIES].map((x) => [x.topicId, TOPIC_BY_ID.get(x.topicId)?.titleIt ?? x.topicId]));
  const [experimentMarks, pathologyMarks] = await Promise.all([reviewMarks('experiment'), reviewMarks('pathology')]);
  const marks = {
    ...Object.fromEntries(Object.entries(experimentMarks).map(([id, m]) => [`experiment:${id}`, m])),
    ...Object.fromEntries(Object.entries(pathologyMarks).map(([id, m]) => [`pathology:${id}`, m])),
  };
  return (
    <>
      <PageHeader
        eyebrow="BioLab"
        title="Prima prevedi, poi misura."
        description="Esperimenti sul modello cardiovascolare: formuli un’ipotesi, cambi una sola variabile e confronti il prima e il dopo. Il modello è didattico e semplificato: ogni esperimento dice che cosa lascia fuori."
      />
      <BioLab initial={initial} topics={topics} marks={marks} />
    </>
  );
}
