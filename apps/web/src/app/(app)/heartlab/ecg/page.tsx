import { randomInt } from 'node:crypto';
import type { Metadata } from 'next';
import { TOPIC_BY_ID } from '@medstudy/content';
import { ECG_LAB_GROUPS, ECG_PATTERN_BY_ID, ECG_PATTERNS, normalizeValues } from '@medstudy/sim/ecg-lab';
import { requireStudent } from '@/server/session';
import { reviewMarks } from '@/server/review';
import { PageHeader, PrototypeBadge } from '@/components/ui';
import { EcgLab, type LabStart } from './EcgLab';

export const metadata: Metadata = { title: 'Laboratorio ECG' };

type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function EcgLabPage({ searchParams }: { searchParams: Search }) {
  await requireStudent();
  const sp = await searchParams;
  const pattern = ECG_PATTERN_BY_ID.get(one(sp.pattern) ?? '') ?? ECG_PATTERNS[0]!;
  const seedRaw = Number(one(sp.seed));
  const group = ECG_LAB_GROUPS.find((g) => g.id === one(sp.gruppo))?.id;
  const start: LabStart =
    one(sp.mode) === 'lettura'
      ? {
          mode: 'reading',
          // A link with a seed opens that tracing again; otherwise a new one.
          seed:
            Number.isSafeInteger(seedRaw) && seedRaw > 0 && seedRaw <= 2 ** 31 ? seedRaw : randomInt(1, 2_000_000_000),
          group: group ?? null,
        }
      : {
          mode: 'explore',
          patternId: pattern.id,
          values: normalizeValues(pattern, Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, one(v)]))),
        };
  const marks = await reviewMarks(
    'ecg',
    ECG_PATTERNS.map((p) => `lab.${p.id}`),
  );
  const topics = Object.fromEntries(
    ECG_PATTERNS.map((p) => [p.topicId, TOPIC_BY_ID.get(p.topicId)?.titleIt ?? p.topicId]),
  );
  return (
    <>
      <PageHeader
        eyebrow="HeartLab · Laboratorio ECG"
        title="Leggi il ritmo, poi capisci perché."
        description="Sedici quadri, dal ritmo sinusale ai blocchi e alle tachicardie ventricolari, disegnati da un generatore che tiene separati atri e ventricoli. Cambia frequenza e conduzione, misura con il compasso, segui ogni impulso nel diagramma a scala; poi mettiti alla prova con la lettura guidata."
        actions={<PrototypeBadge>ECG sintetici didattici</PrototypeBadge>}
      />
      <EcgLab start={start} marks={marks} topics={topics} />
    </>
  );
}
