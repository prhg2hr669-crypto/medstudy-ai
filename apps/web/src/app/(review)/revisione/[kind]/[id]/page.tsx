import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight, ExternalLink } from 'lucide-react';
import { KIND_LABELS, STATE_LABELS, checklistFor, isReviewKind } from '@/lib/review';
import { formatDate, formatDateTime } from '@/lib/format';
import { requireStaff } from '@/server/session';
import { nextInQueue, reviewDetail, reviewOverview } from '@/server/review';
import { reviewItem } from '@/server/review-items';
import { Badge, Notice, Panel, buttonClass, cx, inlineLink } from '@/components/ui';
import { ChangeList, ReviewContent } from '@/components/review/ReviewContent';
import { STATE_STYLE } from '@/components/review/ReviewProgress';
import { ReviewForm } from './ReviewForm';

type Params = Promise<{ kind: string; id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { kind, id } = await params;
  const it = isReviewKind(kind) ? reviewItem(kind, id) : null;
  return { title: it ? `Revisione · ${it.title}` : 'Revisione medica' };
}

export default async function ReviewItemPage({ params }: { params: Params }) {
  const user = await requireStaff();
  const { kind, id } = await params;
  if (!isReviewKind(kind)) notFound();
  const detail = await reviewDetail(kind, id);
  if (!detail) notFound();
  const { item, topic, state, changes, history } = detail;
  const { rows } = await reviewOverview();
  const next = nextInQueue(rows, kind, id);
  const latest = history[0];
  const st = STATE_STYLE[state];
  const Icon = st.icon;

  return (
    <>
      <nav aria-label="Percorso" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-pearl-3">
        <Link href="/revisione" className="hover:text-pearl">
          Revisione
        </Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <Link href={`/revisione?tipo=${kind}&stato=tutti`} className="hover:text-pearl">
          {KIND_LABELS[kind].many}
        </Link>
      </nav>

      <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between animate-rise">
        <div className="max-w-3xl">
          <div className="eyebrow mb-2">
            {KIND_LABELS[kind].one}
            {topic && topic !== item.title ? ` · ${topic}` : ''}
          </div>
          <h1 className="font-serif text-3xl text-pearl md:text-4xl">{item.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className={cx('inline-flex items-center gap-1.5', st.text)}>
              <Icon className="size-4" aria-hidden /> {STATE_LABELS[state]}
            </span>
            {latest ? (
              <span className="text-pearl-3">
                Ultima decisione: {latest.reviewerName}, {formatDateTime(latest.at)}
              </span>
            ) : null}
            <span className="font-mono text-xs text-pearl-3" title={`Versione (SHA-256 del contenuto): ${item.hash}`}>
              {item.id} · v.{item.hash.slice(0, 8)}
            </span>
          </div>
        </div>
        {item.studentHref ? (
          <Link href={item.studentHref} target="_blank" className={buttonClass('secondary')}>
            <ExternalLink className="size-4" aria-hidden /> Come lo vede lo studente
          </Link>
        ) : null}
      </header>

      {state === 'changes_requested' && latest?.notes ? (
        <Notice tone="warn" className="mb-6">
          <span className="font-medium text-pearl">
            Modifiche richieste da {latest.reviewerName} il {formatDate(latest.at)}:
          </span>
          <span className="mt-1 block whitespace-pre-line">{latest.notes}</span>
          <span className="mt-2 block text-xs text-pearl-3">
            Il contenuto torna in coda da solo quando il file viene corretto.
          </span>
        </Notice>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-6">
          {state === 'stale' && latest ? (
            <Panel
              title="Cosa è cambiato"
              eyebrow={`${latest.decision === 'approved' ? 'Dall’approvazione' : 'Dalla richiesta di modifiche'} del ${formatDate(latest.at)}`}
              className="border-warn/30"
            >
              <ChangeList changes={changes} />
            </Panel>
          ) : null}
          <Panel title="Cosa stai firmando" eyebrow="Il contenuto com’è adesso nei file">
            <ReviewContent data={item.data} />
          </Panel>
        </div>

        <aside className="flex flex-col gap-6 xl:sticky xl:top-20 xl:self-start">
          {user.role === 'reviewer' ? (
            <ReviewForm
              kind={kind}
              id={id}
              hash={item.hash}
              checklist={checklistFor(kind)}
              approvedNow={state === 'approved'}
              next={next ? { href: `/revisione/${next.kind}/${encodeURIComponent(next.id)}`, title: next.title } : null}
            />
          ) : (
            <Panel title="Decisione">
              <p className="text-sm leading-relaxed text-pearl-2">
                Le decisioni le firmano i revisori medici, con il proprio nome: da amministratore puoi leggere il
                contenuto e lo storico. Per nominare un revisore vai alla{' '}
                <Link href="/admin#revisori" className={inlineLink}>
                  pagina Admin
                </Link>
                .
              </p>
              <div className="eyebrow mb-2 mt-4">Verifiche richieste per approvare</div>
              <ul className="flex flex-col gap-1.5 text-sm text-pearl-3">
                {checklistFor(kind).map((c) => (
                  <li key={c.id}>· {c.label}</li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel
            title="Storico"
            eyebrow={
              history.length ? `${history.length} ${history.length === 1 ? 'decisione' : 'decisioni'}` : undefined
            }
          >
            {history.length === 0 ? (
              <p className="text-sm text-pearl-3">Nessuna decisione finora.</p>
            ) : (
              <ol className="flex flex-col divide-y divide-hairline">
                {history.map((h) => (
                  <li key={h.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={h.decision === 'approved' ? 'ok' : 'warn'}>
                        {h.decision === 'approved' ? 'Approvato' : 'Modifiche richieste'}
                      </Badge>
                      <span className="text-xs text-pearl-3">{formatDateTime(h.at)}</span>
                    </div>
                    <div className="mt-1.5 text-sm text-pearl-2">
                      {h.reviewerName}
                      <span className="text-xs text-pearl-3">
                        {' '}
                        · {h.current ? 'questa versione' : 'versione precedente'}
                      </span>
                    </div>
                    {h.notes ? (
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-pearl-3">{h.notes}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
