import type { Metadata } from 'next';
import { requireStudent } from '@/server/session';
import { listRubrics, recentOrals } from '@/server/oral';
import { PageHeader } from '@/components/ui';
import { OralRoom } from './OralRoom';

export const metadata: Metadata = { title: 'Interrogazione orale' };

export default async function OralPage({ searchParams }: { searchParams: Promise<{ rubric?: string; session?: string }> }) {
  const user = await requireStudent();
  const sp = await searchParams;
  const [rubrics, recent] = await Promise.all([listRubrics(), recentOrals(user.id)]);
  const uuid = /^[0-9a-f-]{36}$/i;
  return (
    <>
      <PageHeader
        eyebrow="Interrogazione orale"
        title="Allenati a parlare, non solo a riconoscere."
        description="L’esaminatore fa una domanda alla volta, chiede di approfondire quando manca un punto importante e corregge le imprecisioni. Alla fine ricevi un resoconto qualitativo: è un allenamento, non un voto."
      />
      <OralRoom
        rubrics={rubrics}
        recent={recent.map((r) => ({ ...r, startedAt: r.startedAt.toISOString(), finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null }))}
        initialRubric={sp.rubric && rubrics.some((r) => r.id === sp.rubric) ? sp.rubric : null}
        initialSession={sp.session && uuid.test(sp.session) ? sp.session : null}
      />
    </>
  );
}
