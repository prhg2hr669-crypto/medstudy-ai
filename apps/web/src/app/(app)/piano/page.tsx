import type { Metadata } from 'next';
import { CalendarDays } from 'lucide-react';
import { TOPIC_BY_ID } from '@medstudy/content';
import { ACTIVITY_LABELS } from '@medstudy/learning';
import { requireStudent } from '@/server/session';
import { examsFor, planItems } from '@/server/learning';
import { daysUntilIso, formatDate, inDays, todayIso } from '@/lib/format';
import { activityHref } from '@/lib/plan';
import { Badge, EmptyState, LinkButton, Meter, PageHeader, Stat, cx } from '@/components/ui';
import { PlanCheck } from '../oggi/PlanCheck';
import { RegeneratePlan } from './RegeneratePlan';

export const metadata: Metadata = { title: 'Piano di studio' };

const HORIZON = 14;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export default async function PlanPage() {
  const user = await requireStudent();
  const today = todayIso();
  const last = addDays(today, HORIZON - 1);
  const [items, exams] = await Promise.all([planItems(user.id, today, last), examsFor(user.id)]);
  const budget = user.profile?.dailyMinutes ?? 90;
  const days = Array.from({ length: HORIZON }, (_, i) => addDays(today, i)).map((day) => ({
    day,
    items: items.filter((it) => it.day === day),
    exams: exams.filter((e) => e.date === day),
  }));
  const total = items.length;
  const done = items.filter((i) => i.doneAt).length;
  const minutes = items.reduce((s, i) => s + i.minutes, 0);
  const next = exams[0];

  return (
    <>
      <PageHeader
        eyebrow="Piano di studio"
        title="Due settimane, un passo alla volta."
        description="Il piano mette prima i prerequisiti, alterna studio ed esercizi, distanzia i ripassi e prima dell’esame lascia spazio alle simulazioni. Ogni attività dice perché è lì."
        actions={<RegeneratePlan />}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Tempo al giorno" value={`${budget} min`} hint="modificabile dal profilo" />
        <Stat label="Attività in 14 giorni" value={total} hint={`${Math.round(minutes / 60)} ore di studio pianificate`} />
        <Stat label="Completate" value={`${done} di ${total}`} />
        <Stat
          label="Prossimo esame"
          value={next ? inDays(daysUntilIso(next.date)) : '—'}
          hint={next ? `${next.name} · ${formatDate(next.date)}` : 'aggiungilo da Esami'}
        />
      </div>

      {total === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-6" />}
          title="Nessuna attività pianificata"
          action={<LinkButton href="/esami">Aggiungi un esame</LinkButton>}
        >
          Aggiungi un esame con la data o rigenera il piano: lo costruisco sui tuoi argomenti deboli e sul tempo che hai indicato.
        </EmptyState>
      ) : (
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {days.map(({ day, items: list, exams: dayExams }, i) => {
            const used = list.reduce((s, it) => s + it.minutes, 0);
            return (
              <li key={day} className={cx('panel flex flex-col gap-3 p-4', i === 0 && 'border-ice/40')}>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-base font-medium capitalize text-pearl">
                    {i === 0 ? 'Oggi' : i === 1 ? 'Domani' : formatDate(day, { weekday: 'long', day: 'numeric', month: 'short' })}
                  </h2>
                  <span className="tabular text-xs text-pearl-3">
                    {used}/{budget} min
                  </span>
                </div>
                <Meter value={used} max={budget} label={`Minuti pianificati il ${formatDate(day)}`} />
                {dayExams.map((e) => (
                  <Badge key={e.id} tone="critical" className="w-fit">
                    Esame: {e.name}
                  </Badge>
                ))}
                {list.length === 0 ? (
                  <p className="text-sm text-pearl-3">{dayExams.length ? 'In bocca al lupo.' : 'Giornata libera: recupero o riposo.'}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {list.map((it) => (
                      <PlanCheck
                        key={it.id}
                        id={it.id}
                        done={!!it.doneAt}
                        title={`${ACTIVITY_LABELS[it.activity as keyof typeof ACTIVITY_LABELS] ?? it.activity} · ${TOPIC_BY_ID.get(it.topicId)?.titleIt ?? it.topicId}`}
                        meta={`${it.minutes} min`}
                        reason={it.reason}
                        href={activityHref(it.activity, it.topicId)}
                      />
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
