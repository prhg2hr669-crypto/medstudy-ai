import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { TOPIC_BY_ID } from '@medstudy/content';
import { CELL_PRESETS } from '@medstudy/physio';
import { requireStudent } from '@/server/session';
import { reviewMarks } from '@/server/review';
import { PageHeader } from '@/components/ui';
import { CellLab } from './CellLab';

export const metadata: Metadata = { title: 'La cellula · BioLab' };

export default async function CellLabPage({ searchParams }: { searchParams: Promise<{ preset?: string }> }) {
  await requireStudent();
  const sp = await searchParams;
  const initial = sp.preset && CELL_PRESETS.some((p) => p.id === sp.preset) ? sp.preset : CELL_PRESETS[0]!.id;
  const topics = Object.fromEntries(
    CELL_PRESETS.map((p) => [p.topicId, TOPIC_BY_ID.get(p.topicId)?.titleIt ?? p.topicId]),
  );
  const marks = await reviewMarks('cell');
  return (
    <>
      <PageHeader
        eyebrow="BioLab · La cellula"
        title="Quale corrente fa quale fase."
        description="Un miocita ventricolare e una cellula del nodo del seno, simulati corrente per corrente. Blocchi un canale, cambi il potassio o il tono autonomo e vedi che cosa succede al potenziale d’azione, alla sua durata e al periodo refrattario. Il modello è didattico: dichiara che cosa lascia fuori."
      />
      <Link href="/biolab" className="mb-4 -mt-2 inline-flex items-center gap-1 text-sm text-ice hover:underline">
        <ArrowLeft className="size-3.5" aria-hidden /> Esperimenti sul cuore intero
      </Link>
      <CellLab initial={initial} topics={topics} marks={marks} />
    </>
  );
}
