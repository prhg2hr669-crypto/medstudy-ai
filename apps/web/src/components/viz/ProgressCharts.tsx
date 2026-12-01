import { formatDate } from '@/lib/format';
import { STATE_COLORS, STATE_LABELS, cx } from '@/components/ui';

/*
 * Learning-analytics figures, rendered on the server as plain HTML so they
 * stay readable at any width. Every figure ships with a table view.
 * Ramps and the state palette are validated against the panel surface
 * (see the state-token note in globals.css).
 */

/** Sequential ice ramp for minutes of activity, light end clears the surface. */
const HEAT = ['#2d6377', '#3b879a', '#49aec1', '#58d5e8'];
const HEAT_BINS = [
  { min: 1, label: '1–14 min' },
  { min: 15, label: '15–29 min' },
  { min: 30, label: '30–59 min' },
  { min: 60, label: '60+ min' },
];
const EMPTY = 'rgb(255 255 255 / 0.05)';

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}
function heatColor(minutes: number): string {
  let c = EMPTY;
  HEAT_BINS.forEach((b, i) => {
    if (minutes >= b.min) c = HEAT[i]!;
  });
  return c;
}

export function ActivityHeatmap({ minutesByDay, today, weeks = 18 }: { minutesByDay: { day: string; minutes: number }[]; today: string; weeks?: number }) {
  const byDay = new Map(minutesByDay.map((d) => [d.day, d.minutes]));
  const start = addDays(mondayOf(today), -(weeks - 1) * 7);
  const columns = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  const active = minutesByDay.filter((d) => d.day >= start && d.day <= today).sort((a, b) => b.day.localeCompare(a.day));
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex gap-2 overflow-x-auto pb-1">
        <div className="grid shrink-0 grid-rows-7 gap-[3px] pt-5 text-[10px] leading-3 text-pearl-3" aria-hidden>
          {['Lun', '', 'Mer', '', 'Ven', '', 'Dom'].map((l, i) => (
            <span key={i} className="h-3">
              {l}
            </span>
          ))}
        </div>
        <div role="img" aria-label={`Attività degli ultimi ${weeks} settimane: ${active.length} giorni attivi. I dati sono nella tabella sotto.`}>
          <div className="flex gap-[3px]" aria-hidden>
            {columns.map((col, i) => {
              const first = col[0]!;
              const showMonth = i === 0 || first.slice(5, 7) !== columns[i - 1]![0]!.slice(5, 7);
              return (
                <div key={first} className="flex w-3 flex-col gap-[3px]">
                  <span className="h-[17px] overflow-visible whitespace-nowrap text-[10px] leading-4 text-pearl-3">
                    {showMonth ? formatDate(first, { month: 'short' }) : ''}
                  </span>
                  {col.map((day) => {
                    const future = day > today;
                    const m = byDay.get(day) ?? 0;
                    return (
                      <span
                        key={day}
                        title={future ? undefined : `${formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })}: ${m ? `circa ${m} min` : 'nessuna attività'}`}
                        className={cx('size-3 rounded-[3px]', day === today && 'ring-1 ring-pearl-2 ring-offset-1 ring-offset-surface')}
                        style={{ background: future ? 'transparent' : heatColor(m) }}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-pearl-3">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-[3px]" style={{ background: EMPTY }} aria-hidden /> nessuna
        </span>
        {HEAT_BINS.map((b, i) => (
          <span key={b.label} className="flex items-center gap-1.5">
            <span className="size-3 rounded-[3px]" style={{ background: HEAT[i] }} aria-hidden /> {b.label}
          </span>
        ))}
        <span>· minuti stimati dalle attività registrate</span>
      </figcaption>
      <details className="text-sm text-pearl-2">
        <summary className="cursor-pointer text-xs text-pearl-3 hover:text-pearl">Vedi i dati</summary>
        {active.length === 0 ? (
          <p className="mt-2 text-xs text-pearl-3">Nessuna attività nel periodo.</p>
        ) : (
          <table className="mt-2 w-full max-w-sm text-left text-xs">
            <thead className="text-pearl-3">
              <tr>
                <th className="py-1 font-normal">Giorno</th>
                <th className="py-1 text-right font-normal">Minuti stimati</th>
              </tr>
            </thead>
            <tbody>
              {active.map((d) => (
                <tr key={d.day} className="border-t border-hairline">
                  <td className="py-1">{formatDate(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                  <td className="py-1 text-right tabular">{d.minutes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </figure>
  );
}

/** Answers per week: correct answers highlighted, the rest de-emphasised. */
export function WeeklyAnswers({ byWeek, today, weeks = 12 }: { byWeek: { week: string; total: number; correct: number }[]; today: string; weeks?: number }) {
  const first = addDays(mondayOf(today), -(weeks - 1) * 7);
  const map = new Map(byWeek.map((w) => [w.week, w]));
  const data = Array.from({ length: weeks }, (_, i) => {
    const week = addDays(first, i * 7);
    const w = map.get(week);
    return { week, total: w?.total ?? 0, correct: w?.correct ?? 0 };
  });
  const max = Math.max(...data.map((d) => d.total));
  const step = max <= 10 ? 5 : max <= 40 ? 10 : max <= 100 ? 25 : 50;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = [0, top / 2, top];
  const last = data[data.length - 1]!;

  return (
    <figure className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-pearl-2" aria-label="Legenda">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-ice" aria-hidden /> Corrette
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-pearl-3/45" aria-hidden /> Parziali o sbagliate
        </li>
      </ul>
      <div className="flex gap-2" role="img" aria-label={`Risposte per settimana nelle ultime ${weeks} settimane. I dati sono nella tabella sotto.`}>
        <div className="relative flex h-40 w-6 shrink-0 flex-col justify-between text-right text-[10px] leading-none text-pearl-3 tabular" aria-hidden>
          {[...ticks].reverse().map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
            {ticks.map((t) => (
              <span key={t} className="block h-px bg-white/[0.07]" />
            ))}
          </div>
          <div className="relative flex h-40 items-end gap-1.5" aria-hidden>
            {data.map((d) => {
              const other = d.total - d.correct;
              const hOther = (other / top) * 100;
              const hCorrect = (d.correct / top) * 100;
              return (
                <div
                  key={d.week}
                  title={`Settimana dal ${formatDate(d.week, { day: 'numeric', month: 'short' })}: ${d.total} risposte, ${d.correct} corrette`}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end"
                >
                  {d === last && d.total > 0 ? (
                    <span className="absolute left-1/2 -translate-x-1/2 text-[10px] text-pearl-2 tabular" style={{ bottom: `calc(${hOther + hCorrect}% + 4px)` }}>
                      {d.total}
                    </span>
                  ) : null}
                  {other > 0 ? (
                    <span className="block w-full max-w-6 rounded-t-[4px] bg-pearl-3/45 group-hover:bg-pearl-3/70" style={{ height: `${hOther}%` }} />
                  ) : null}
                  {other > 0 && d.correct > 0 ? <span className="block h-[2px] w-full shrink-0" /> : null}
                  {d.correct > 0 ? (
                    <span
                      className={cx('block w-full max-w-6 bg-ice group-hover:bg-[#7fe2f0]', other === 0 && 'rounded-t-[4px]')}
                      style={{ height: `${hCorrect}%` }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1.5 text-[10px] text-pearl-3" aria-hidden>
            {data.map((d, i) => (
              <span key={d.week} className="flex-1 text-center">
                {i % 3 === 0 ? formatDate(d.week, { day: 'numeric', month: 'short' }) : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="text-sm text-pearl-2">
        <summary className="cursor-pointer text-xs text-pearl-3 hover:text-pearl">Vedi i dati</summary>
        <table className="mt-2 w-full max-w-sm text-left text-xs">
          <thead className="text-pearl-3">
            <tr>
              <th className="py-1 font-normal">Settimana dal</th>
              <th className="py-1 text-right font-normal">Risposte</th>
              <th className="py-1 text-right font-normal">Corrette</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.week} className="border-t border-hairline">
                <td className="py-1">{formatDate(d.week, { day: 'numeric', month: 'short' })}</td>
                <td className="py-1 text-right tabular">{d.total}</td>
                <td className="py-1 text-right tabular">{d.correct}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Display order of states: the order the palette was validated in. */
export const STATE_ORDER = ['consolidated', 'developing', 'practised', 'introduced', 'needs_review', 'weak', 'not_studied'] as const;

/** Thin segmented bar: one area's topics split by learning state. */
export function StateBar({ counts, label }: { counts: Record<string, number>; label: string }) {
  const total = STATE_ORDER.reduce((s, k) => s + (counts[k] ?? 0), 0);
  const parts = STATE_ORDER.filter((k) => (counts[k] ?? 0) > 0);
  return (
    <div
      className="flex h-2 gap-[2px]"
      role="img"
      aria-label={`${label}: ${parts.map((k) => `${STATE_LABELS[k]} ${counts[k]}`).join(', ')}`}
    >
      {parts.map((k) => (
        <span
          key={k}
          title={`${STATE_LABELS[k]}: ${counts[k]} su ${total}`}
          className="block h-full rounded-full"
          style={{ width: `${((counts[k] ?? 0) / total) * 100}%`, background: STATE_COLORS[k] }}
        />
      ))}
    </div>
  );
}

export function StateLegend({ counts }: { counts?: Record<string, number> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-pearl-2" aria-label="Legenda degli stati">
      {STATE_ORDER.map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: STATE_COLORS[k] }} aria-hidden />
          {STATE_LABELS[k]}
          {counts ? <span className="text-pearl-3 tabular">{counts[k] ?? 0}</span> : null}
        </li>
      ))}
    </ul>
  );
}
