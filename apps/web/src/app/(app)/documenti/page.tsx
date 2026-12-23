import type { Metadata } from 'next';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import { PLANS } from '@medstudy/ai';
import { requireStudent } from '@/server/session';
import { documentsThisMonth, listDocuments } from '@/server/documents';
import { formatDate } from '@/lib/format';
import { Badge, EmptyState, PageHeader, Panel } from '@/components/ui';
import { Uploader } from './Uploader';

export const metadata: Metadata = { title: 'Documenti' };

export default async function DocumentsPage() {
  const user = await requireStudent();
  const [docs, used] = await Promise.all([listDocuments(user.id), documentsThisMonth(user.id)]);
  const plan = PLANS[user.plan];
  return (
    <>
      <PageHeader
        eyebrow="Documenti"
        title="I tuoi appunti, trasformati in studio attivo."
        description="Carica dispense e appunti: individuo gli argomenti, estraggo le frasi chiave con il numero di pagina, propongo flashcard e domande, e il Professore può citarli nelle risposte."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          <Uploader used={used} limit={plan.quotas.documentsPerMonth} maxPages={plan.quotas.documentMaxPages} planName={plan.name} />
          <Panel title="Libreria" eyebrow={docs.length === 1 ? '1 documento' : `${docs.length} documenti`}>
            {docs.length === 0 ? (
              <EmptyState icon={<FileText className="size-6" />} title="Nessun documento">
                Inizia da un capitolo di dispensa o dai tuoi appunti di fisiologia cardiovascolare: è l’area che conosco meglio.
              </EmptyState>
            ) : (
              <ul className="flex flex-col divide-y divide-hairline">
                {docs.map((d) => (
                  <li key={d.id}>
                    <Link href={`/documenti/${d.id}`} className="group flex items-center gap-4 py-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface-2 text-ice">
                        <FileText className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-pearl group-hover:text-ice">{d.title}</span>
                        <span className="block text-xs text-pearl-3">
                          {d.pageCount === 1 ? '1 pagina' : `${d.pageCount} pagine`} · caricato il {formatDate(d.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })}
                        </span>
                      </span>
                      <span className="hidden flex-wrap justify-end gap-1.5 sm:flex">
                        {d.status !== 'ready' ? <Badge tone="warn">{d.status === 'failed' ? 'Errore' : 'In analisi'}</Badge> : null}
                        {d.analysis?.ocr?.pages.length ? <Badge title="Pagine scansionate lette con il riconoscimento del testo">OCR</Badge> : null}
                        {d.analysis?.topics.slice(0, 2).map((t) => (
                          <Badge key={t.topicId} tone="ice">
                            {t.title}
                          </Badge>
                        ))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <aside className="flex flex-col gap-4">
          <Panel title="Cosa succede al file" eyebrow="Privacy">
            <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-pearl-2">
              <li>Conservo solo il testo estratto, non il file originale.</li>
              <li>L’analisi è locale e gratuita: nessun servizio esterno legge il documento.</li>
              <li>Le pagine scansionate sono lette (OCR) nel tuo browser prima del caricamento, senza servizi esterni.</li>
              <li>Le domande e le flashcard generate sono marcate come tue e non verificate dalla piattaforma.</li>
              <li>Se elimini il documento, elimino anche pagine, frammenti e domande collegate.</li>
            </ul>
          </Panel>
          <Panel title="Cosa caricare" eyebrow="Consigli">
            <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-pearl-2">
              <li>PDF con testo selezionabile, file .txt o Markdown, fino a 20 MB.</li>
              <li>Scansioni e foto di pagine: ne riconosco il testo in italiano; più la scansione è nitida e dritta (almeno 200 dpi), meno errori.</li>
              <li>Solo materiale che hai il diritto di usare, e mai dati di pazienti reali.</li>
            </ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}
