import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ChevronLeft, ChevronRight, MessageCircleQuestion, ListChecks, ScanText } from 'lucide-react';
import { requireStudent } from '@/server/session';
import { documentPage, getDocument } from '@/server/documents';
import { formatDate } from '@/lib/format';
import { OCR_MIN_CARD_CONFIDENCE } from '@/lib/ocr';
import { Badge, LinkButton, Notice, Panel, Stat, buttonClass, cx } from '@/components/ui';
import { DocumentActions, SuggestedCards } from './DocumentClient';

export const metadata: Metadata = { title: 'Documento' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DocumentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string }> }) {
  const user = await requireStudent();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const doc = await getDocument(user.id, id);
  if (!doc) notFound();
  const a = doc.analysis;
  const firstPage = a?.summary[0]?.pageNumber ?? 1;
  const pageNumber = Math.min(Math.max(1, Number(sp.p) || firstPage), Math.max(1, doc.pageCount));
  const page = await documentPage(user.id, id, pageNumber);
  const topTopic = a?.topics[0];
  const ocr = a?.ocr?.pages ?? [];
  const ocrMean = ocr.length ? Math.round(ocr.reduce((sum, p) => sum + p.confidence, 0) / ocr.length) : 0;
  const ocrUncertain = ocr.filter((p) => p.confidence < OCR_MIN_CARD_CONFIDENCE).length;
  const pagesHint = [ocr.length ? `${ocr.length} ${ocr.length === 1 ? 'letta' : 'lette'} con OCR` : '', a?.emptyPages.length ? `${a.emptyPages.length} senza testo` : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Link href="/documenti" className="mb-4 inline-flex items-center gap-1.5 text-sm text-pearl-3 hover:text-pearl">
        <ArrowLeft className="size-4" aria-hidden /> Documenti
      </Link>
      <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between animate-rise">
        <div className="min-w-0">
          <div className="eyebrow mb-2">Documento · {doc.filename}</div>
          <h1 className="font-serif text-4xl text-pearl md:text-5xl">{doc.title}</h1>
          <p className="mt-2 text-sm text-pearl-3">Caricato il {formatDate(doc.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {topTopic ? (
            <LinkButton href={`/quiz?topic=${topTopic.topicId}`} variant="primary">
              <ListChecks className="size-4" aria-hidden /> Quiz su {topTopic.title.toLowerCase()}
            </LinkButton>
          ) : null}
          <LinkButton href={`/professore?q=${encodeURIComponent(`Aiutami a studiare il mio documento «${doc.title}»`)}`} variant="ai">
            <MessageCircleQuestion className="size-4" aria-hidden /> Chiedi al Professore
          </LinkButton>
          <DocumentActions id={doc.id} />
        </div>
      </header>

      {!a ? (
        <Notice tone="warn">Analisi non disponibile per questo documento.</Notice>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Pagine" value={a.stats.pages} hint={pagesHint || 'tutte con testo'} />
            <Stat label="Parole" value={a.stats.words.toLocaleString('it-IT')} />
            <Stat label="Argomenti riconosciuti" value={a.topics.length} />
            <Stat label="Domande create" value={a.questions} hint="entrano nei tuoi quiz" />
          </div>

          {ocr.length ? (
            <Notice>
              {ocr.length === 1 ? '1 pagina è stata letta' : `${ocr.length} pagine sono state lette`} con il riconoscimento del testo (OCR) nel tuo
              browser, con un’affidabilità media del {ocrMean}%. Il testo riconosciuto può contenere errori: controlla sul PDF originale.
              {ocrUncertain
                ? ` ${ocrUncertain === 1 ? 'La pagina' : `Le ${ocrUncertain} pagine`} sotto il ${OCR_MIN_CARD_CONFIDENCE}% non ${ocrUncertain === 1 ? 'è stata usata' : 'sono state usate'} per flashcard e domande.`
                : ''}
            </Notice>
          ) : null}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="flex flex-col gap-6">
              <Panel title="Frasi chiave" eyebrow="Sintesi estrattiva">
                {a.summary.length === 0 ? (
                  <p className="text-sm text-pearl-3">Non ho trovato frasi abbastanza informative da riassumere.</p>
                ) : (
                  <ol className="flex flex-col gap-3">
                    {a.summary.map((s, i) => (
                      <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-pearl-2">
                        <Link
                          href={`?p=${s.pageNumber}#pagina`}
                          scroll={false}
                          className="mt-0.5 h-fit shrink-0 rounded-full border border-hairline px-2 py-0.5 text-[11px] text-ice tabular hover:border-ice/50"
                        >
                          p. {s.pageNumber}
                        </Link>
                        <span>{s.text}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <p className="mt-4 text-xs text-pearl-3">
                  Frasi copiate dal tuo documento e scelte automaticamente per densità di concetti: non sono riscritte né verificate.
                </p>
              </Panel>

              <section id="pagina" className="panel scroll-mt-24">
                <div className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-3">
                  <div>
                    <div className="eyebrow">{page?.ocr ? 'Testo riconosciuto (OCR)' : 'Testo estratto'}</div>
                    <h2 className="flex flex-wrap items-center gap-2 text-lg font-medium text-pearl">
                      Pagina {pageNumber} di {doc.pageCount}
                      {page?.ocr ? (
                        <Badge
                          tone={page.ocr.confidence < OCR_MIN_CARD_CONFIDENCE ? 'warn' : 'neutral'}
                          title="Pagina scansionata: il testo è stato riconosciuto nel tuo browser e può contenere errori"
                        >
                          <ScanText className="size-3" aria-hidden /> OCR · affidabilità {page.ocr.confidence}%
                        </Badge>
                      ) : null}
                    </h2>
                  </div>
                  <nav className="flex items-center gap-1" aria-label="Pagine">
                    <Link
                      aria-label="Pagina precedente"
                      href={`?p=${Math.max(1, pageNumber - 1)}#pagina`}
                      scroll={false}
                      className={cx(buttonClass('ghost', 'sm'), pageNumber <= 1 && 'pointer-events-none opacity-30')}
                    >
                      <ChevronLeft className="size-4" />
                    </Link>
                    <Link
                      aria-label="Pagina successiva"
                      href={`?p=${Math.min(doc.pageCount, pageNumber + 1)}#pagina`}
                      scroll={false}
                      className={cx(buttonClass('ghost', 'sm'), pageNumber >= doc.pageCount && 'pointer-events-none opacity-30')}
                    >
                      <ChevronRight className="size-4" />
                    </Link>
                  </nav>
                </div>
                <div className="scrollbar-thin max-h-[60dvh] overflow-y-auto px-5 py-4">
                  {page && page.text.trim() ? (
                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-pearl-2">{page.text}</p>
                  ) : (
                    <p className="text-sm text-pearl-3">Nessun testo selezionabile in questa pagina (immagine o scansione).</p>
                  )}
                </div>
              </section>
            </div>

            <div className="flex flex-col gap-6">
              <Panel title="Argomenti" eyebrow="Collegati al programma">
                {a.topics.length === 0 ? (
                  <p className="text-sm text-pearl-3">
                    Non ho riconosciuto argomenti del programma cardiovascolare: il documento resta consultabile e cercabile dal Professore.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {a.topics.map((t) => (
                      <li key={t.topicId} className="flex items-center justify-between gap-3">
                        <Link href={`/argomenti/${t.topicId}`} className="text-sm text-pearl hover:text-ice">
                          {t.title}
                        </Link>
                        <span className="flex flex-wrap justify-end gap-1">
                          {t.pages.slice(0, 4).map((p) => (
                            <Link key={p} href={`?p=${p}#pagina`} scroll={false}>
                              <Badge className="hover:border-ice/50">p. {p}</Badge>
                            </Link>
                          ))}
                          {t.pages.length > 4 ? <Badge>+{t.pages.length - 4}</Badge> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <SuggestedCards id={doc.id} cards={a.cards} />
            </div>
          </div>
          <Notice>
            Tutto ciò che vedi qui è estratto automaticamente dal tuo documento: argomenti, frasi chiave, flashcard e domande non sono verificati dalla piattaforma.
            Controlla sempre sul testo originale.
          </Notice>
        </div>
      )}
    </>
  );
}
