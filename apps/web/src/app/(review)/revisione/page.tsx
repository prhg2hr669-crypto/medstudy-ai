import type { Metadata } from 'next';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { isReviewKind, REVIEW_STATES, type ReviewState } from '@/lib/review';
import { requireStaff } from '@/server/session';
import { reviewOverview, reviewQueue } from '@/server/review';
import { Notice, PageHeader, Panel, Stat, buttonClass, inlineLink } from '@/components/ui';
import { ReviewProgress, StateBar, StateLegend } from '@/components/review/ReviewProgress';
import { ReviewQueue, type QueueFilter } from './ReviewQueue';

export const metadata: Metadata = { title: 'Revisione medica' };

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

export default async function ReviewHome({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff();
  const sp = await searchParams;
  const { rows, byKind, totals, total } = await reviewOverview();
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
  const state = one(sp.stato);
  const kind = one(sp.tipo);
  const initial: QueueFilter = {
    state: state === 'tutti' ? 'all' : (REVIEW_STATES as string[]).includes(state) ? (state as ReviewState) : 'todo',
    kind: isReviewKind(kind) ? kind : 'all',
    q: one(sp.q).slice(0, 80),
  };
  const todo = reviewQueue(rows).length;

  return (
    <>
      <PageHeader
        eyebrow="Revisione medica"
        title="Firmato da un medico, versione per versione."
        description="Casi clinici, schede, domande, argomenti, griglie dell’orale, anatomia, esperimenti, tracciati e modello: ogni contenuto curato passa da qui. Una decisione vale per la versione esatta che hai letto; se il file cambia, il contenuto torna in coda e gli studenti lo vedono di nuovo come bozza."
        actions={
          <a href="/api/v1/review/export" className={buttonClass('secondary')} download>
            <Download className="size-4" aria-hidden /> Esporta le cose da fare
          </a>
        }
      />

      {user.role === 'admin' ? (
        <Notice className="mb-6">
          Sei nella console come amministratore: puoi leggere tutto, ma le decisioni le firmano solo i revisori medici,
          con il proprio nome. Per nominarne uno vai alla{' '}
          <Link href="/admin#revisori" className={inlineLink}>
            pagina Admin
          </Link>
          .
        </Notice>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Da fare"
          value={todo.toLocaleString('it-IT')}
          hint={`${totals.stale} cambiati dopo la revisione, ${totals.unreviewed} mai rivisti`}
        />
        <Stat
          label="Modifiche richieste"
          value={totals.changes_requested.toLocaleString('it-IT')}
          hint="in attesa del team contenuti"
        />
        <Stat
          label="Approvati"
          value={`${pct(totals.approved, total)}%`}
          hint={`${totals.approved} di ${total} contenuti`}
        />
        <Stat label="Contenuti curati" value={total.toLocaleString('it-IT')} hint={`${byKind.length} tipi`} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Panel title="Coda di revisione" eyebrow="Prima i contenuti cambiati, poi quelli mai rivisti">
          <ReviewQueue rows={rows} initial={initial} />
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel title="Avanzamento" eyebrow="Per tipo di contenuto">
            <div className="mb-4">
              <StateBar counts={totals} total={total} label="Tutti i contenuti" />
            </div>
            <div className="mb-5">
              <StateLegend counts={totals} />
            </div>
            <ReviewProgress byKind={byKind} />
          </Panel>
          <Panel title="Come funziona">
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed text-pearl-2">
              <li>Apri un contenuto e leggilo tutto: testi, opzioni, fonti con il capitolo, collegamenti.</li>
              <li>Per approvare spunta ogni verifica della lista: quelle comuni e quelle specifiche del tipo.</li>
              <li>
                Se qualcosa non va, chiedi modifiche e scrivi cosa cambiare: finisce nell’elenco esportato per il team
                contenuti.
              </li>
              <li>
                Quando il file viene corretto, il contenuto torna qui come «cambiato» con le differenze campo per campo.
              </li>
            </ol>
            <p className="mt-3 text-xs text-pearl-3">
              Ogni decisione resta nello storico con nome, data e versione; nulla viene modificato o cancellato dopo la
              firma.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
