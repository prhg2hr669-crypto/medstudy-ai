import { randomInt } from 'node:crypto';
import type { Metadata } from 'next';
import { HeartPulse } from 'lucide-react';
import { ECHO_VIEWS, isEchoViewId } from '@/lib/echo/views';
import { requireStudent } from '@/server/session';
import { reviewMarks } from '@/server/review';
import { LinkButton, PageHeader, PrototypeBadge } from '@/components/ui';
import { EchoLab, type EchoStart } from './EchoLab';

export const metadata: Metadata = { title: 'Piani ecocardiografici' };

type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function EchoPage({ searchParams }: { searchParams: Search }) {
  await requireStudent();
  const sp = await searchParams;
  const vista = one(sp.vista) ?? '';
  const seedRaw = Number(one(sp.seed));
  const start: EchoStart =
    one(sp.mode) === 'riconosci'
      ? {
          mode: 'quiz',
          // A link with a seed opens that image again; otherwise a new one.
          seed:
            Number.isSafeInteger(seedRaw) && seedRaw > 0 && seedRaw <= 2 ** 31 ? seedRaw : randomInt(1, 2_000_000_000),
        }
      : { mode: 'explore', viewId: isEchoViewId(vista) ? vista : 'plax' };
  const marks = await reviewMarks(
    'echo',
    ECHO_VIEWS.map((v) => `view.${v.id}`),
  );
  return (
    <>
      <PageHeader
        eyebrow="HeartLab · Piani ecocardiografici"
        title="Il cuore, tagliato dalla sonda."
        description="Le undici viste standard dell’ecocardiogramma transtoracico, ottenute tagliando il cuore 3D dell’atlante con il piano del trasduttore. Ruota e inclina la sonda, guarda l’immagine formarsi accanto al taglio anatomico, poi riconosci la vista senza aiuti."
        actions={
          <>
            <PrototypeBadge>Immagini ecografiche sintetiche</PrototypeBadge>
            <LinkButton href="/heartlab" size="sm">
              <HeartPulse className="size-4" aria-hidden /> HeartLab
            </LinkButton>
          </>
        }
      />
      <EchoLab start={start} marks={marks} />
    </>
  );
}
