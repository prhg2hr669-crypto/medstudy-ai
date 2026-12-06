import type { SimEvent } from '@medstudy/sim';
import { cx } from '@/components/ui';

/**
 * The case on one time axis: what the student did and when, lane by lane, so
 * delays become visible (the debrief's numbers, drawn). Marks are positioned in
 * HTML so the text stays legible at any width; every mark has a tooltip and the
 * full diary below is the table view.
 */

type Lane = 'history' | 'exam' | 'tests' | 'therapy' | 'diagnosis' | 'monitor';

const LANES: { id: Lane; label: string }[] = [
  { id: 'history', label: 'Anamnesi' },
  { id: 'exam', label: 'Esame obiettivo' },
  { id: 'tests', label: 'Esami e referti' },
  { id: 'therapy', label: 'Terapia' },
  { id: 'diagnosis', label: 'Diagnosi' },
  { id: 'monitor', label: 'Monitor' },
];

function laneOf(e: SimEvent): Lane | null {
  if (e.kind === 'patient' && e.ref?.startsWith('ask:')) return 'history';
  if (e.kind === 'finding') return 'exam';
  if (e.kind === 'result') return 'tests';
  if (e.kind === 'treatment') return 'therapy';
  // A deterioration that ends the case is an authored event too (it carries the event id).
  if (e.kind === 'monitor' || (e.kind === 'end' && e.ref)) return 'monitor';
  if (e.kind === 'student' && e.text.startsWith('Diagnosi')) return 'diagnosis';
  return null;
}

export const fmtMin = (m: number) => String(Math.round(m * 10) / 10).replace('.', ',');

/** A time target of the case drawn as a dashed line (e.g. "arrival → ECG within 10 minutes"). */
export interface TimelineTarget {
  minute: number;
  label: string;
}

export function CaseTimeline({
  log,
  minutes,
  targets = [],
  className,
}: {
  log: SimEvent[];
  minutes: number;
  targets?: TimelineTarget[];
  className?: string;
}) {
  const end = Math.max(...targets.map((t) => t.minute + 5), Math.ceil(minutes / 5) * 5, 5);
  const pct = (m: number) => `${Math.min(100, Math.max(0, (m / end) * 100))}%`;
  const marks = log.flatMap((e, i) => {
    const lane = laneOf(e);
    return lane ? [{ ...e, lane, i }] : [];
  });
  // One tick per minute in the history lane: a burst of questions is one mark.
  const seen = new Set<string>();
  const shown = marks.filter((m) => {
    if (m.lane !== 'history') return true;
    const k = `${Math.floor(m.minute)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const step = end > 40 ? 10 : 5;
  const ticks = Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step);

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {LANES.map((lane) => {
        const own = shown.filter((m) => m.lane === lane.id);
        return (
          <div key={lane.id} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <div className="truncate text-xs text-pearl-3">{lane.label}</div>
            <div className="relative h-7 rounded-[var(--radius-control)] bg-white/[0.03]">
              {targets.map((t) => (
                <div key={t.label} className="absolute inset-y-0 border-l border-dashed border-warn/50" style={{ left: pct(t.minute) }} aria-hidden />
              ))}
              {own.map((m) => (
                <span
                  key={m.i}
                  tabIndex={0}
                  className="group absolute top-1/2 -translate-x-1/2 -translate-y-1/2 outline-none"
                  style={{ left: pct(m.minute) }}
                  aria-label={`Minuto ${fmtMin(m.minute)}: ${m.text}`}
                >
                  <span
                    className={cx(
                      'block size-3 rounded-full ring-2 ring-surface transition-transform group-hover:scale-125 group-focus-visible:scale-125',
                      lane.id === 'monitor' ? 'bg-warn' : 'bg-ice',
                    )}
                  />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden w-64 -translate-x-1/2 rounded-[var(--radius-control)] border border-hairline-strong bg-surface-3 px-2.5 py-1.5 text-xs leading-relaxed text-pearl-2 shadow-lg group-hover:block group-focus-visible:block">
                    <span className="tabular text-pearl-3">min {fmtMin(m.minute)} · </span>
                    {m.text.length > 160 ? `${m.text.slice(0, 157)}…` : m.text}
                  </span>
                </span>
              ))}
            </div>
          </div>
        );
      })}
      <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <div className="text-[10px] text-pearl-3">minuti</div>
        <div className="relative h-5">
          {ticks.map((t) => (
            <span key={t} className="tabular absolute -translate-x-1/2 text-[10px] text-pearl-3" style={{ left: pct(t) }}>
              {t}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-0 text-[11px] text-pearl-3 sm:pl-[8.75rem]">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-ice" aria-hidden /> Le tue azioni e i referti
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-warn" aria-hidden /> Eventi al monitor
        </span>
        {targets.map((t) => (
          <span key={t.label} className="inline-flex items-center gap-1.5">
            <span className="h-3 border-l border-dashed border-warn/70" aria-hidden /> {t.label}
          </span>
        ))}
      </div>
    </div>
  );
}
