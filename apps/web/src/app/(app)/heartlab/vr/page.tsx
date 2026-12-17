import type { Metadata } from 'next';
import { HeartPulse, ScanHeart } from 'lucide-react';
import { requireStudent } from '@/server/session';
import { reviewMark } from '@/server/review';
import { LinkButton, PageHeader, PrototypeBadge } from '@/components/ui';
import { VrLab } from './VrLab';

export const metadata: Metadata = { title: 'HeartLab immersivo' };

type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function VrPage({ searchParams }: { searchParams: Search }) {
  await requireStudent();
  const sp = await searchParams;
  const modelReview = await reviewMark('model', 'cardio0d');
  return (
    <>
      <PageHeader
        eyebrow="HeartLab · Realtà immersiva"
        title="Il cuore, nella stanza."
        description="Lo stesso cuore dell’atlante, sospeso davanti a te e più grande del vero. Con una mano lo prendi e lo giri, con due lo ingrandisci fino a sei volte; con la mano sinistra appoggi la sonda e guardi il piano eco formarsi mentre la muovi. Senza visore la stanza resta sullo schermo, e il mouse fa da mano."
        actions={
          <>
            <PrototypeBadge>Prototipo WebXR</PrototypeBadge>
            <LinkButton href="/heartlab/eco" size="sm">
              <ScanHeart className="size-4" aria-hidden /> Piani eco
            </LinkButton>
            <LinkButton href="/heartlab" size="sm">
              <HeartPulse className="size-4" aria-hidden /> HeartLab
            </LinkButton>
          </>
        }
      />
      <VrLab emulator={one(sp.emulatore) === '1'} modelReview={modelReview} />
    </>
  );
}
