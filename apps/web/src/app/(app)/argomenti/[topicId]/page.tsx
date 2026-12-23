import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ChevronRight, FlaskConical, HeartPulse, ListChecks, Mic, Scan, Stethoscope } from 'lucide-react';
import { CARD_BY_TOPIC, GRAPH, TOPIC_BY_ID, dependentsOf, neighboursOf, pathTo, prerequisitesOf } from '@medstudy/content';
import { requireStudent } from '@/server/session';
import { assessmentsFor } from '@/server/learning';
import { topicLinks, type TopicLink } from '@/server/catalog';
import { cardTopics } from '@/server/content';
import { reviewMark, reviewMarks } from '@/server/review';
import { ProfessorChat } from '@/components/professor/ProfessorChat';
import { SourceList } from '@/components/SourceList';
import { Badge, LinkButton, Panel, ReviewBadge, StateChip } from '@/components/ui';

const DISCIPLINES: Record<string, string> = {
  anatomy: 'Anatomia',
  histology: 'Istologia',
  physiology: 'Fisiologia',
  electrophysiology: 'Elettrofisiologia',
  biochemistry: 'Biochimica',
  pathology: 'Patologia',
  pharmacology: 'Farmacologia',
  clinical: 'Clinica',
  semeiotics: 'Semeiotica',
};
const RELIABILITY: Record<string, string> = { low: 'poche prove finora', medium: 'prove sufficienti', high: 'molte prove' };
const ICONS: Record<TopicLink['environment'], typeof Scan> = {
  anatomy: Scan,
  heartlab: HeartPulse,
  biolab: FlaskConical,
  hospital: Stethoscope,
  oral: Mic,
  quiz: ListChecks,
};

function TopicRow({ id, state }: { id: string; state: string }) {
  return (
    <li>
      <Link href={`/argomenti/${id}`} className="group flex items-center justify-between gap-3 py-1.5">
        <span className="min-w-0 truncate text-sm text-pearl-2 group-hover:text-ice">{TOPIC_BY_ID.get(id)?.titleIt ?? id}</span>
        <StateChip state={state} className="shrink-0" />
      </Link>
    </li>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ topicId: string }> }): Promise<Metadata> {
  const { topicId } = await params;
  return { title: TOPIC_BY_ID.get(topicId)?.titleIt ?? 'Argomento' };
}

export default async function TopicPage({ params }: { params: Promise<{ topicId: string }> }) {
  const user = await requireStudent();
  const { topicId } = await params;
  const topic = TOPIC_BY_ID.get(topicId);
  if (!topic) notFound();
  const cards = CARD_BY_TOPIC.get(topicId) ?? [];
  const [assessments, topicMark, cardMarks] = await Promise.all([
    assessmentsFor(user.id),
    reviewMark('topic', topicId),
    reviewMarks(
      'card',
      cards.map((c) => c.id),
    ),
  ]);
  const a = assessments.get(topicId);
  const state = a?.state ?? 'not_studied';
  const stateOf = (id: string) => assessments.get(id)?.state ?? 'not_studied';
  const crumbs = pathTo(GRAPH, topicId).slice(0, -1);
  const prereqs = prerequisitesOf(GRAPH, topicId);
  const deps = dependentsOf(GRAPH, topicId);
  const related = [...new Set(neighboursOf(GRAPH, topicId).filter((n) => n.kind !== 'prerequisite').map((n) => n.id))];
  const children = GRAPH.children.get(topicId) ?? [];
  const links = topicLinks(topicId);

  return (
    <>
      <nav aria-label="Percorso" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-pearl-3">
        <Link href="/argomenti" className="hover:text-pearl">
          Argomenti
        </Link>
        {crumbs
          .filter((c) => c.id !== 'cv')
          .map((c) => (
            <span key={c.id} className="flex items-center gap-1">
              <ChevronRight className="size-3.5" aria-hidden />
              <Link href={`/argomenti/${c.id}`} className="hover:text-pearl">
                {c.titleIt}
              </Link>
            </span>
          ))}
      </nav>

      <header className="mb-8 flex flex-col gap-3 animate-rise">
        <div className="eyebrow">{DISCIPLINES[topic.discipline] ?? topic.discipline}</div>
        <h1 className="font-serif text-4xl text-pearl md:text-5xl">{topic.titleIt}</h1>
        <p className="text-sm italic text-pearl-3">{topic.titleEn}</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <StateChip state={state} />
          <span className="text-xs text-pearl-3">· {RELIABILITY[a?.reliability ?? 'low']}</span>
          <ReviewBadge mark={topicMark} signed />
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-pearl-2">{a?.explanation ?? 'Non hai ancora svolto attività su questo argomento.'}</p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6">
          {cards.length === 0 ? (
            <Panel title="Scheda in preparazione">
              <p className="text-[15px] leading-relaxed text-pearl-2">{topic.summary}</p>
              <p className="mt-3 text-sm text-pearl-3">
                La scheda completa di questo argomento non è ancora stata scritta. Puoi comunque esercitarti, chiedere al Professore (che te lo dirà
                se non ha una scheda) o caricare i tuoi appunti.
              </p>
            </Panel>
          ) : (
            cards.map((c) => (
              <article key={c.id} className="panel p-6 md:p-8">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="font-serif text-3xl text-pearl">{c.title}</h2>
                  <ReviewBadge mark={cardMarks[c.id]} signed className="mt-2" />
                </div>
                <p className="mt-3 text-lg leading-relaxed text-pearl">{c.summary}</p>
                <div className="mt-6">
                  <div className="eyebrow mb-3">Punti chiave</div>
                  <ul className="flex flex-col gap-2.5">
                    {c.keyPoints.map((k, i) => (
                      <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-pearl-2">
                        <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-ice" aria-hidden />
                        {k}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="prose-lumen mt-6 flex flex-col gap-4">
                  {c.body.map((p, i) => (
                    <p key={i} className="text-[15px] leading-relaxed text-pearl-2">
                      {p}
                    </p>
                  ))}
                </div>
                {c.misconceptions.length ? (
                  <div className="mt-6">
                    <div className="eyebrow mb-3">Errori frequenti</div>
                    <ul className="flex flex-col gap-3">
                      {c.misconceptions.map((m, i) => (
                        <li key={i} className="rounded-[var(--radius-card)] border border-warn/20 bg-warn/5 px-4 py-3 text-sm leading-relaxed">
                          <p className="text-pearl-3">
                            <span className="text-warn">Non è così:</span> {m.wrong}
                          </p>
                          <p className="mt-1 text-pearl-2">{m.right}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {c.clinical ? (
                  <div className="mt-6 rounded-[var(--radius-card)] border border-hairline-strong bg-white/[0.03] px-4 py-3">
                    <div className="eyebrow mb-1">Collegamento clinico</div>
                    <p className="text-sm leading-relaxed text-pearl-2">{c.clinical}</p>
                  </div>
                ) : null}
                <SourceList sources={c.sources} className="mt-6 border-t border-hairline pt-4" />
              </article>
            ))
          )}

          {children.length ? (
            <Panel title="Sottoargomenti">
              <ul className="flex flex-col divide-y divide-hairline">
                {children.map((id) => (
                  <TopicRow key={id} id={id} state={stateOf(id)} />
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4">
          <Panel title="Studialo in modo attivo">
            <div className="flex flex-col gap-2">
              <LinkButton href={`/quiz?topic=${topicId}`} variant="primary" className="justify-between">
                <span className="flex items-center gap-2">
                  <ListChecks className="size-4" aria-hidden /> Quiz su questo argomento
                </span>
                <ArrowRight className="size-4" aria-hidden />
              </LinkButton>
              {links.map((l) => {
                const Icon = ICONS[l.environment];
                return (
                  <LinkButton key={l.href} href={l.href} className="justify-between">
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className="size-4 shrink-0" aria-hidden />
                      <span className="truncate">{l.label}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0" aria-hidden />
                  </LinkButton>
                );
              })}
            </div>
          </Panel>
          {prereqs.length ? (
            <Panel title="Prima di questo" eyebrow="Prerequisiti">
              <ul className="flex flex-col divide-y divide-hairline">
                {prereqs.map((id) => (
                  <TopicRow key={id} id={id} state={stateOf(id)} />
                ))}
              </ul>
            </Panel>
          ) : null}
          {deps.length ? (
            <Panel title="Apre la strada a" eyebrow="Dopo">
              <ul className="flex flex-col divide-y divide-hairline">
                {deps.map((id) => (
                  <TopicRow key={id} id={id} state={stateOf(id)} />
                ))}
              </ul>
            </Panel>
          ) : null}
          {related.length ? (
            <Panel title="Collegamenti" eyebrow="Correlati e clinica">
              <div className="flex flex-wrap gap-1.5">
                {related.map((id) => (
                  <Link key={id} href={`/argomenti/${id}`}>
                    <Badge className="hover:border-ice/40">{TOPIC_BY_ID.get(id)?.titleIt ?? id}</Badge>
                  </Link>
                ))}
              </div>
            </Panel>
          ) : null}
          <section className="panel p-4">
            <div className="eyebrow mb-3">Chiedi al Professore</div>
            <ProfessorChat
              environment="universe"
              topicId={topicId}
              compact
              cardTopics={cardTopics()}
              suggestions={[`Spiegami ${topic.titleIt.toLowerCase()} in parole semplici`, 'Interrogami su questo argomento']}
              className="h-[28rem]"
            />
          </section>
        </aside>
      </div>
    </>
  );
}
