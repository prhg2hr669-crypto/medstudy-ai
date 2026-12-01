import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, FlaskConical, HeartPulse, Layers, Mic, Stethoscope } from 'lucide-react';
import { TOPIC_BY_ID } from '@medstudy/content';
import { ACTIVITY_LABELS, READINESS_LABELS, examReadiness } from '@medstudy/learning';
import { requireStudent } from '@/server/session';
import { planItems, recommendationsFor } from '@/server/learning';
import { daysUntilIso, formatDate, greeting, inDays, plural, todayIso } from '@/lib/format';
import { Badge, EmptyState, LinkButton, Panel, StateChip } from '@/components/ui';
import { PlanCheck } from './PlanCheck';

export const metadata: Metadata = { title: 'Oggi' };

const LAUNCH = [
  { href: '/heartlab', icon: HeartPulse, title: 'HeartLab', text: 'Guarda il ciclo cardiaco accadere' },
  { href: '/ospedale', icon: Stethoscope, title: 'Pronto soccorso', text: 'Un paziente con dolore toracico' },
  { href: '/orale', icon: Mic, title: 'Interrogazione', text: 'Esponi come all’esame' },
  { href: '/biolab', icon: FlaskConical, title: 'BioLab', text: 'Prevedi, poi verifica sul modello' },
];

export default async function Today() {
  const user = await requireStudent();
  const now = new Date();
  const today = todayIso(now);
  const [{ recommendations, exams, dueFlashcards, diagnosticDone, assessments }, items] = await Promise.all([
    recommendationsFor(user.id, now, 6),
    planItems(user.id, today, today),
  ]);
  const next = exams[0];
  const readiness = next ? examReadiness(next, assessments, now) : null;
  const weak = [...assessments.values()].filter((a) => a.state === 'weak' || a.state === 'needs_review').slice(0, 6);
  const minutesToday = items.reduce((s, i) => s + i.minutes, 0);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 animate-rise">
        <div className="eyebrow">{formatDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <h1 className="font-serif text-4xl text-pearl md:text-5xl">
          {greeting(now)}, {user.displayName.split(' ')[0]}.
        </h1>
        <p className="text-pearl-2">
          {next ? (
            <>
              {next.name} è {inDays(daysUntilIso(next.date, now))}. {minutesToday ? `Oggi il piano prevede ${minutesToday} minuti.` : ''}
            </>
          ) : (
            'Nessun esame in calendario: aggiungine uno per avere un piano costruito sulla data.'
          )}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel eyebrow="Adesso" title="Le prossime cose da fare, con il perché">
          {recommendations.length === 0 ? (
            <EmptyState title="Tutto in ordine">Hai completato quello che serviva oggi. Un ripasso con le flashcard o un caso clinico sono sempre utili.</EmptyState>
          ) : (
            <ol className="flex flex-col gap-2">
              {recommendations.map((r, i) => (
                <li key={`${r.kind}:${r.topicId ?? i}`}>
                  <Link href={r.href} className="group flex items-start gap-4 rounded-[var(--radius-card)] border border-hairline bg-white/[0.02] p-4 transition-colors hover:border-ice/40">
                    <span className="tabular mt-0.5 text-xs text-pearl-3">{String(i + 1).padStart(2, '0')}</span>
                    <span className="flex-1">
                      <span className="block text-[15px] text-pearl">{r.title}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-pearl-3">{r.reason}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-pearl-3">
                      {r.minutes} min <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:text-ice" />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {!diagnosticDone ? (
            <div className="mt-4">
              <LinkButton href="/benvenuto/verifica" variant="primary" size="sm">
                Fai la verifica iniziale (3 minuti)
              </LinkButton>
            </div>
          ) : null}
        </Panel>

        <div className="flex flex-col gap-6">
          {next && readiness ? (
            <Panel eyebrow="Prossimo esame" title={next.name} actions={<Badge tone="warn">{inDays(daysUntilIso(next.date, now))}</Badge>}>
              <p className="text-sm text-pearl-2">{formatDate(next.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
              <div className="mt-3 flex items-center gap-2">
                <span className="eyebrow">Preparazione</span>
                <span className="text-sm text-pearl">{READINESS_LABELS[readiness.level]}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-pearl-3">{readiness.explanation}</p>
              <LinkButton href="/esami" variant="ghost" size="sm" className="mt-3 -ml-3">
                Dettagli e priorità <ArrowRight className="size-4" />
              </LinkButton>
            </Panel>
          ) : (
            <Panel eyebrow="Esami">
              <p className="text-sm text-pearl-2">Con una data d’esame il piano si organizza a ritroso e Oggi ti dice cosa conta di più.</p>
              <LinkButton href="/esami" variant="secondary" size="sm" className="mt-3">
                Aggiungi un esame
              </LinkButton>
            </Panel>
          )}

          <Panel eyebrow="Flashcard">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-3xl text-pearl tabular">{dueFlashcards}</div>
                <div className="text-sm text-pearl-3">{dueFlashcards === 1 ? 'carta da ripassare ora' : 'carte da ripassare ora'}</div>
              </div>
              <LinkButton href="/flashcard" variant={dueFlashcards ? 'primary' : 'secondary'} size="sm">
                <Layers className="size-4" /> {dueFlashcards ? 'Ripassa' : 'Apri'}
              </LinkButton>
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel eyebrow="Piano di oggi" title={items.length ? plural(items.length, 'attività', 'attività') : 'Niente in programma'} actions={<LinkButton href="/piano" variant="ghost" size="sm">Tutto il piano</LinkButton>}>
          {items.length ? (
            <ul className="flex flex-col gap-2">
              {items.map((i) => (
                <PlanCheck
                  key={i.id}
                  id={i.id}
                  done={!!i.doneAt}
                  title={`${ACTIVITY_LABELS[i.activity as keyof typeof ACTIVITY_LABELS] ?? i.activity} · ${TOPIC_BY_ID.get(i.topicId)?.titleIt ?? i.topicId}`}
                  meta={`${i.minutes} min`}
                  reason={i.reason}
                  href={i.activity === 'flashcards' ? '/flashcard' : i.activity === 'oral_sim' ? '/orale' : i.activity === 'exam_sim' ? `/quiz?mode=exam&topic=${i.topicId}` : i.activity === 'practice' || i.activity === 'review' ? `/quiz?topic=${i.topicId}` : `/argomenti/${i.topicId}`}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-pearl-3">Il piano si genera dal tuo tempo giornaliero e dalle date d’esame.</p>
          )}
        </Panel>
        <Panel eyebrow="Da tenere d’occhio">
          {weak.length ? (
            <ul className="flex flex-col gap-2.5">
              {weak.map((a) => (
                <li key={a.topicId} className="flex items-center justify-between gap-3">
                  <Link href={`/argomenti/${a.topicId}`} className="truncate text-sm text-pearl-2 hover:text-ice">
                    {TOPIC_BY_ID.get(a.topicId)?.titleIt}
                  </Link>
                  <StateChip state={a.state} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-pearl-3">Nessun argomento debole o da ripassare per ora.</p>
          )}
        </Panel>
      </div>

      <section>
        <div className="eyebrow mb-3">Entra in un ambiente</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LAUNCH.map(({ href, icon: Icon, title, text }) => (
            <Link key={href} href={href} className="card group flex items-center gap-4 p-4 transition-colors hover:border-ice/40">
              <Icon className="size-6 text-ice" aria-hidden />
              <span>
                <span className="block text-[15px] text-pearl">{title}</span>
                <span className="block text-xs text-pearl-3">{text}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
