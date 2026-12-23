import type { Metadata } from 'next';
import Link from 'next/link';
import { requireStudent } from '@/server/session';
import { progressFor } from '@/server/progress';
import { topicAreas } from '@/server/catalog';
import { formatDate, inDays, daysUntilIso, todayIso } from '@/lib/format';
import { Badge, Notice, PageHeader, Panel, Stat, StateChip, inlineLink } from '@/components/ui';
import { ActivityHeatmap, STATE_ORDER, StateBar, StateLegend, WeeklyAnswers } from '@/components/viz/ProgressCharts';

export const metadata: Metadata = { title: 'Progressi' };

const ENVIRONMENTS: Record<string, { label: string; href: string }> = {
  quiz: { label: 'Quiz', href: '/quiz' },
  flashcards: { label: 'Flashcard', href: '/flashcard' },
  oral: { label: 'Interrogazione orale', href: '/orale' },
  professor: { label: 'Professore', href: '/professore' },
  documents: { label: 'Documenti', href: '/documenti' },
  hospital: { label: 'Ospedale virtuale', href: '/ospedale' },
  biolab: { label: 'BioLab', href: '/biolab' },
  heartlab: { label: 'HeartLab', href: '/heartlab' },
  anatomy: { label: 'Anatomia', href: '/anatomia' },
  onboarding: { label: 'Verifica iniziale', href: '/oggi' },
};
const TYPES: Record<string, string> = {
  mcq: 'Scelta multipla',
  true_false: 'Vero o falso',
  completion: 'Completamento',
  clinical: 'Caso clinico',
  open: 'Risposta aperta',
};

export default async function ProgressPage() {
  const user = await requireStudent();
  const today = todayIso();
  const p = await progressFor(user.id);
  const s = p.summary;
  const counts = Object.fromEntries(STATE_ORDER.map((k) => [k, p.states.filter((t) => t.state === k).length])) as Record<string, number>;
  const areas = topicAreas().map((a) => {
    const topics = p.states.filter((t) => a.topicIds.includes(t.topicId));
    return {
      ...a,
      topics,
      counts: Object.fromEntries(STATE_ORDER.map((k) => [k, topics.filter((t) => t.state === k).length])) as Record<string, number>,
    };
  });
  const maxEnv = Math.max(1, ...p.environments.map((e) => e.n));

  return (
    <>
      <PageHeader
        eyebrow="Progressi"
        title="Cosa sai, con le prove di quello che sai."
        description="Ogni stato di un argomento nasce dalle tue risposte e dice perché. Niente percentuali di padronanza: solo attività, risultati verificabili e prossimi passi."
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Risposte negli ultimi 120 giorni" value={s.answers.total.toLocaleString('it-IT')} hint={`${s.answers.correct} corrette · ${s.answers.partial} parziali`} />
        <Stat label="Giorni attivi" value={s.activeDays} hint="negli ultimi 120 giorni" />
        <Stat label="Serie attuale" value={s.streakDays === 1 ? '1 giorno' : `${s.streakDays} giorni`} hint="giorni consecutivi di studio" />
        <Stat label="Argomenti consolidati" value={`${counts.consolidated ?? 0} di ${p.states.length}`} hint={`${(counts.weak ?? 0) + (counts.needs_review ?? 0)} da rinforzare o ripassare`} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Costanza" eyebrow="Ultime 18 settimane">
          <ActivityHeatmap minutesByDay={s.minutesByDay} today={today} />
        </Panel>
        <Panel title="Risposte per settimana" eyebrow="Ultime 12 settimane">
          {s.answers.total === 0 ? (
            <p className="text-sm text-pearl-3">Le risposte a quiz, flashcard e verifiche compariranno qui.</p>
          ) : (
            <WeeklyAnswers byWeek={s.byWeek} today={today} />
          )}
        </Panel>
      </div>

      <Panel
        title="Stato degli argomenti"
        eyebrow="Mappa del programma"
        className="mt-6"
        actions={
          <Link href="/argomenti" className="text-sm text-ice hover:underline">
            Mappa completa
          </Link>
        }
      >
        <StateLegend counts={counts} />
        <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-8 md:grid-cols-2">
          {areas.map((a) => (
            <section key={a.id} className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-xl text-pearl">{a.title}</h3>
                <span className="text-xs text-pearl-3">
                  {a.counts.consolidated ?? 0} consolidati su {a.topics.length}
                </span>
              </div>
              <StateBar counts={a.counts} label={a.title} />
              {a.topics.every((t) => t.state === 'not_studied') ? (
                <p className="text-sm text-pearl-3">Nessun argomento ancora affrontato in quest’area.</p>
              ) : null}
              <ul className="flex flex-col divide-y divide-hairline">
                {a.topics.filter((t) => t.state !== 'not_studied').map((t) => (
                  <li key={t.topicId} className="flex items-center justify-between gap-3 py-1.5">
                    <Link href={`/argomenti/${t.topicId}`} title={t.explanation} className="min-w-0 truncate text-sm text-pearl-2 hover:text-ice">
                      {t.title}
                    </Link>
                    <StateChip state={t.state} className="shrink-0" />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Panel>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel title="Dove studi" eyebrow="Ambienti">
          {p.environments.length === 0 ? (
            <p className="text-sm text-pearl-3">Nessuna attività registrata.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {p.environments.map((e) => {
                const env = ENVIRONMENTS[e.environment];
                return (
                  <li key={e.environment}>
                    <div className="mb-1 flex justify-between text-sm">
                      {env ? (
                        <Link href={env.href} className="text-pearl-2 hover:text-ice">
                          {env.label}
                        </Link>
                      ) : (
                        <span className="text-pearl-2">{e.environment}</span>
                      )}
                      <span className="text-xs text-pearl-3 tabular">{e.n}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/5">
                      <div className="h-full rounded-full bg-ice" style={{ width: `${(e.n / maxEnv) * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title="Per tipo di domanda" eyebrow="Risposte">
          {s.byType.length === 0 ? (
            <p className="text-sm text-pearl-3">Ancora nessuna risposta.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-pearl-3">
                <tr>
                  <th className="pb-2 font-normal">Tipo</th>
                  <th className="pb-2 text-right font-normal">Corrette</th>
                  <th className="pb-2 text-right font-normal">Totale</th>
                </tr>
              </thead>
              <tbody>
                {s.byType.map((t) => (
                  <tr key={t.type} className="border-t border-hairline">
                    <td className="py-1.5 text-pearl-2">{TYPES[t.type] ?? t.type}</td>
                    <td className="py-1.5 text-right tabular text-pearl">{t.correct}</td>
                    <td className="py-1.5 text-right tabular text-pearl-3">{t.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Esami" eyebrow="Preparazione" actions={<Link href="/esami" className="text-sm text-ice hover:underline">Dettagli</Link>}>
          {p.readiness.length === 0 ? (
            <p className="text-sm text-pearl-3">
              Nessun esame in programma. <Link href="/esami" className={inlineLink}>Aggiungine uno</Link> per vedere la preparazione.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {p.readiness.map((r) => (
                <li key={r.exam.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-pearl">{r.exam.name}</span>
                    <Badge tone={r.level === 'ready_for_simulation' ? 'ok' : r.level === 'good_base' ? 'ice' : r.level === 'not_assessable' ? 'neutral' : 'warn'}>
                      {r.levelLabel}
                    </Badge>
                  </div>
                  <span className="text-xs text-pearl-3">
                    {formatDate(r.exam.date)} · {inDays(daysUntilIso(r.exam.date))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Notice className="mt-6">
        I minuti sono stimati dalle attività registrate (non misuro il tempo passato sulle pagine). Gli stati usano tutte le tue risposte degli ultimi mesi,
        pesando di più quelle recenti, le domande più difficili e le risposte date all’orale.
      </Notice>
    </>
  );
}
