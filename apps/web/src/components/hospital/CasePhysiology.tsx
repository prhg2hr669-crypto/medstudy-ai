'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, FlaskConical, RotateCcw } from 'lucide-react';
import type { CardioParamsPatch } from '@medstudy/physio';
import type { DebriefExtras } from '@/server/sim';
import { computeBeat, type Beat } from '@/components/heart/beat';
import { Legend, MetricCompare, PVCompare } from '@/components/biolab/Compare';
import { SourceList } from '@/components/SourceList';
import { Badge, Button, LinkButton, Notice, Panel } from '@/components/ui';

type Physiology = NonNullable<DebriefExtras['physiology']>;

/**
 * "Why the treatment works", computed: the case's two states of the 0D
 * cardiovascular model, run in the browser and drawn as pressure–volume loops
 * with the metrics the explanation is about. Predict first, then compute (the
 * BioLab method). The model is deterministic, so every student sees the same
 * numbers; they are the model's, not the patient's, and the panel says so.
 */
export function CasePhysiology({ physiology: p, topics }: { physiology: Physiology; topics: Record<string, string> }) {
  const [beats, setBeats] = useState<{ before: Beat; after: Beat } | null>(null);
  const [busy, setBusy] = useState(false);
  const labels: [string, string] = [p.before.label, p.after.label];

  const compute = () => {
    setBusy(true);
    // Let the button paint its busy state before the model runs (≈0.3 s for the two states).
    setTimeout(() => {
      setBeats({ before: computeBeat(p.before.patch as CardioParamsPatch), after: computeBeat(p.after.patch as CardioParamsPatch) });
      setBusy(false);
    }, 30);
  };

  return (
    <Panel title={p.title} eyebrow="Perché la terapia funziona · modello cardiovascolare">
      <div className="flex max-w-3xl flex-col gap-3 text-[15px] leading-relaxed text-pearl-2">
        {p.text.map((t) => (
          <p key={t.slice(0, 40)}>{t}</p>
        ))}
      </div>

      {!beats ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={compute} loading={busy}>
            <FlaskConical className="size-4" aria-hidden /> Calcola i due stati sul modello
          </Button>
          <span className="text-xs text-pearl-3">Prima di premere: secondo te come cambiano la pressione nell’atrio sinistro e il loop?</span>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-5">
          <Legend before={labels[0]} after={labels[1]} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <section className="min-w-0">
              <h3 className="mb-2 text-sm font-medium text-pearl">Loop pressione–volume del ventricolo sinistro</h3>
              <PVCompare before={beats.before} after={beats.after} labels={labels} />
            </section>
            <section className="min-w-0">
              <h3 className="mb-2 text-sm font-medium text-pearl">Grandezze del ciclo</h3>
              {/* The first watched metric is the one the explanation is about. */}
              <MetricCompare before={beats.before.metrics} after={beats.after.metrics} keys={p.watch} highlight={p.watch.slice(0, 1)} labels={labels} />
            </section>
          </div>
          <Notice>
            <strong className="text-pearl">Cosa il modello non include.</strong> {p.limit}
          </Notice>
          <div>
            <Button variant="ghost" size="sm" onClick={() => setBeats(null)}>
              <RotateCcw className="size-4" aria-hidden /> Nascondi il calcolo
            </Button>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Badge tone="neutral">Modello didattico a parametri concentrati</Badge>
        {p.links.map((l) => (
          <LinkButton key={l.href} href={l.href} variant="secondary" size="sm">
            {l.label} <ArrowRight className="size-3.5" aria-hidden />
          </LinkButton>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {p.topicIds.map((id) => (
          <Link key={id} href={`/argomenti/${id}`} className="inline-flex items-center gap-1 text-ice hover:underline">
            {topics[id] ?? id} <ArrowRight className="size-3" aria-hidden />
          </Link>
        ))}
      </div>
      <SourceList sources={p.sources} className="mt-2" />
    </Panel>
  );
}
