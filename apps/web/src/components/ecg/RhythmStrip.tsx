'use client';

import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Ruler, Repeat } from 'lucide-react';
import { QRS_DURATION, ecgLeads, ecgSchedule, type EcgSchedule, type EcgSpec, type Lead } from '@medstudy/sim/ecg12';
import { cx } from '@/components/ui';
import { FS, MM_PER_S, PAPER, PaperDefs, calibrationPath, tracePath } from './paper';
import { specKey } from './Ecg12Paper';

/**
 * A 10-second rhythm strip to measure on: a pair of calipers (drag the arms,
 * or tap the strip to move the nearer one; arrow keys move a focused arm by a
 * small square), the interval marched along the strip, and, below it, the
 * ladder diagram of the same beats (atria, AV junction, ventricles): each
 * line is an impulse, a bar where it is blocked. Coordinates are in mm.
 */

const SECONDS = 10;
const LEFT = 12;
const WIDTH = LEFT + SECONDS * MM_PER_S + 3;
const STRIP_H = 38;
const BASE = 19;
const LADDER = { a0: 42, a1: 50, av0: 50, av1: 61, v0: 61, v1: 69 };
const HEIGHT_LADDER = 72;

const x = (t: number) => LEFT + t * MM_PER_S;
const clampT = (t: number) => Math.min(SECONDS, Math.max(0, t));
const fmtMs = (s: number) => `${Math.round(s * 1000)} ms`;

export interface Calipers {
  a: number;
  b: number;
}

/** Caliper arms sit on the samples of the tracing (4 ms), so a step of one small square is exactly 40 ms. */
const snap = (t: number) => Math.round(t * FS) / FS;

function firstInterval(sched: EcgSchedule): Calipers {
  const v = sched.ventricular.filter((e) => e.at >= 0 && e.at < SECONDS);
  return v.length > 1 ? { a: snap(v[0]!.at), b: snap(v[1]!.at) } : { a: 1, b: 2 };
}

export function RhythmStrip({
  spec,
  lead,
  leads = ['II', 'V1'],
  onLeadChange,
  ladder = false,
  blockAt = 0.5,
  time = null,
  toolbar,
  className,
}: {
  spec: EcgSpec;
  lead: Lead;
  /** Leads offered for the strip. */
  leads?: Lead[];
  onLeadChange?: (lead: Lead) => void;
  /** Draw the ladder diagram under the strip. */
  ladder?: boolean;
  /** Where a blocked impulse stops in the AV tier, 0 (top) to 1 (bottom): the node is high, His–Purkinje low. */
  blockAt?: number;
  /** Sweep cursor, s. */
  time?: number | null;
  /** Extra controls at the end of the toolbar. */
  toolbar?: ReactNode;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const key = specKey(spec);
  const sched = useMemo(() => ecgSchedule({ ...spec, seconds: SECONDS }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = useMemo(() => {
    const trace = ecgLeads({ ...spec, seconds: SECONDS, sampleRate: FS })[lead];
    return tracePath(trace, 0, SECONDS * FS, LEFT, BASE);
  }, [key, lead]); // eslint-disable-line react-hooks/exhaustive-deps

  const [calipersOn, setCalipersOn] = useState(true);
  const [march, setMarch] = useState(false);
  const [cal, setCal] = useState<Calipers>(() => firstInterval(sched));
  const [calKey, setCalKey] = useState(key);
  // A new tracing puts the calipers back on its first R–R interval.
  if (calKey !== key) {
    setCalKey(key);
    setCal(firstInterval(sched));
  }

  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<'a' | 'b' | null>(null);
  const toTime = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect();
    return clampT((((clientX - r.left) / r.width) * WIDTH - LEFT) / MM_PER_S);
  };
  const move = (arm: 'a' | 'b', t: number) => setCal((c) => ({ ...c, [arm]: snap(clampT(t)) }));

  const height = ladder ? HEIGHT_LADDER : STRIP_H;
  const interval = Math.abs(cal.b - cal.a);
  const marks = useMemo(() => {
    if (!march || interval < 0.08) return [];
    const from = Math.min(cal.a, cal.b);
    const out: number[] = [];
    for (let t = from - Math.floor(from / interval) * interval; t <= SECONDS + 1e-6; t += interval) out.push(t);
    return out;
  }, [march, interval, cal.a, cal.b]);

  const onKey = (arm: 'a' | 'b') => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.2 : 0.04;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') move(arm, cal[arm] - step);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') move(arm, cal[arm] + step);
    else return;
    e.preventDefault();
  };

  const startDrag = (arm: 'a' | 'b') => (e: PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = arm;
  };
  const onMove = (e: PointerEvent) => {
    if (drag.current) move(drag.current, toTime(e.clientX));
  };
  const endDrag = () => (drag.current = null);
  /** A tap on the strip moves the nearer arm there. */
  const onTap = (e: MouseEvent) => {
    if (!calipersOn) return;
    const t = toTime(e.clientX);
    move(Math.abs(t - cal.a) <= Math.abs(t - cal.b) ? 'a' : 'b', t);
  };

  return (
    <figure className={cx('flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center gap-2">
        {onLeadChange ? (
          <div
            role="radiogroup"
            aria-label="Derivazione della striscia"
            className="flex rounded-[var(--radius-control)] border border-hairline p-0.5"
          >
            {leads.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={lead === l}
                onClick={() => onLeadChange(l)}
                className={cx(
                  'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                  lead === l ? 'bg-white/10 text-pearl' : 'text-pearl-3 hover:text-pearl',
                )}
              >
                {l}
              </button>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          aria-pressed={calipersOn}
          onClick={() => setCalipersOn((v) => !v)}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs transition-colors',
            calipersOn ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline text-pearl-3 hover:text-pearl',
          )}
        >
          <Ruler className="size-3.5" aria-hidden />
          Compasso
        </button>
        <button
          type="button"
          aria-pressed={march}
          disabled={!calipersOn}
          onClick={() => setMarch((v) => !v)}
          title="Ripete l’intervallo del compasso lungo tutta la striscia: se il ritmo è regolare, ogni battito cade su un segno"
          className={cx(
            'inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs transition-colors disabled:opacity-40',
            march ? 'border-ice/40 bg-ice/10 text-ice' : 'border-hairline text-pearl-3 hover:text-pearl',
          )}
        >
          <Repeat className="size-3.5" aria-hidden />
          Riporta l’intervallo
        </button>
        {calipersOn ? (
          <span className="tabular text-xs text-pearl-2" aria-live="polite">
            Compasso: <strong className="text-pearl">{fmtMs(interval)}</strong>
            {interval >= 0.2 ? <> · {Math.round(60 / interval)} al minuto</> : null}
          </span>
        ) : null}
        {toolbar ? <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div> : null}
      </div>
      <div role="region" aria-label="Tracciato, scorre in orizzontale" tabIndex={0} className="overflow-x-auto rounded-[var(--radius-card)] shadow-[0_10px_40px_-20px_rgb(0_0_0/0.8)] scrollbar-thin">
        <svg
          ref={svg}
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="block w-full min-w-[720px] select-none"
          role="group"
          aria-label={`Striscia del ritmo in ${lead}, 10 secondi${ladder ? ', con il diagramma a scala' : ''}`}
          onPointerMove={onMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={onTap}
        >
          <PaperDefs id={id} />
          <rect x="0" y="0" width={WIDTH} height={STRIP_H} fill={PAPER.bg} />
          <rect x="0" y="0" width={WIDTH} height={STRIP_H} fill={`url(#${id}-major)`} />
          <g fill="none" stroke={PAPER.ink} strokeWidth="0.3" strokeLinejoin="round" strokeLinecap="round">
            <path d={calibrationPath(2, BASE)} />
            <path d={d} />
          </g>
          <text
            x={LEFT + 1.5}
            y={5}
            fill={PAPER.label}
            fontSize="3.2"
            fontWeight="600"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {lead}
          </text>
          {ladder ? <Ladder sched={sched} blockAt={blockAt} /> : null}

          {calipersOn ? (
            <g>
              {marks.map((t, i) => (
                <path
                  key={i}
                  d={`M${x(t)},0V${height}`}
                  stroke="var(--color-violet)"
                  strokeWidth="0.25"
                  strokeDasharray="0.8 0.8"
                  opacity="0.8"
                />
              ))}
              <rect
                x={Math.min(x(cal.a), x(cal.b))}
                y={0}
                width={Math.abs(x(cal.b) - x(cal.a))}
                height={height}
                fill="rgb(157 140 255 / 0.08)"
                pointerEvents="none"
              />
              {(['a', 'b'] as const).map((arm) => (
                <g key={arm}>
                  <path
                    d={`M${x(cal[arm])},0V${height}`}
                    stroke="var(--color-violet)"
                    strokeWidth="0.35"
                    pointerEvents="none"
                  />
                  <rect
                    x={x(cal[arm]) - 4}
                    y={0}
                    width={8}
                    height={height}
                    fill="transparent"
                    style={{ touchAction: 'none', cursor: 'ew-resize' }}
                    onPointerDown={startDrag(arm)}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <circle
                    cx={x(cal[arm])}
                    cy={2.6}
                    r={2.2}
                    fill="var(--color-violet)"
                    stroke="#fff"
                    strokeWidth="0.3"
                    tabIndex={0}
                    role="slider"
                    aria-label={arm === 'a' ? 'Braccio sinistro del compasso' : 'Braccio destro del compasso'}
                    aria-valuemin={0}
                    aria-valuemax={SECONDS * 1000}
                    aria-valuenow={Math.round(cal[arm] * 1000)}
                    aria-valuetext={`${cal[arm].toLocaleString('it-IT', { maximumFractionDigits: 2 })} s`}
                    onKeyDown={onKey(arm)}
                    style={{ touchAction: 'none', cursor: 'ew-resize', outline: 'none' }}
                    className="focus-visible:stroke-[0.8]"
                    onPointerDown={startDrag(arm)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </g>
              ))}
            </g>
          ) : null}

          {time !== null ? (
            <g pointerEvents="none">
              <path d={`M${x(time)},0V${height}`} stroke="var(--color-ice)" strokeWidth="0.9" opacity="0.25" />
              <path d={`M${x(time)},0V${height}`} stroke="var(--color-ice)" strokeWidth="0.3" />
            </g>
          ) : null}
        </svg>
      </div>
      <figcaption className="text-xs leading-relaxed text-pearl-3">
        ECG sintetico didattico · 25 mm/s · 10 mm/mV. Trascina i bracci del compasso o tocca la striscia per spostare il
        più vicino; con un braccio selezionato, le frecce lo spostano di un quadratino (40 ms).
        {ladder ? ' Sotto, il diagramma a scala: atri (A), giunzione atrioventricolare (AV), ventricoli (V).' : ''}
      </figcaption>
    </figure>
  );
}

/** Ladder diagram of the schedule the strip was drawn from. */
function Ladder({ sched, blockAt }: { sched: EcgSchedule; blockAt: number }) {
  const L = LADDER;
  const visible = (t: number) => t > -0.3 && t < SECONDS + 0.05;
  const conductedBy = new Map(sched.ventricular.filter((v) => v.from !== undefined).map((v) => [v.from!, v]));
  const avLen = L.av1 - L.av0;
  const lines: ReactNode[] = [];

  sched.atrial.forEach((a, i) => {
    if (!visible(a.at)) return;
    const v = conductedBy.get(i);
    if (sched.mode === 'fibrillation') {
      // Chaotic wavelets: short strokes of varying slant; only the impulses that cross the node go on.
      const tilt = ((i * 37) % 7) / 7;
      lines.push(
        <path
          key={`a${i}`}
          d={`M${x(a.at)},${L.a0 + 1 + tilt * 2}L${x(a.at + 0.025 + tilt * 0.02)},${L.a1 - 1 - (1 - tilt) * 2}`}
          stroke="var(--color-ice)"
          strokeWidth="0.3"
          opacity="0.75"
        />,
      );
      if (v)
        lines.push(
          <path
            key={`n${i}`}
            d={`M${x(a.at + 0.03)},${L.av0}L${x(v.at)},${L.av1}`}
            stroke="var(--color-pearl-2)"
            strokeWidth="0.35"
          />,
        );
      return;
    }
    const atrialEnd = a.at + (sched.mode === 'flutter' ? 0.1 : 0.08);
    lines.push(
      <path
        key={`a${i}`}
        d={`M${x(a.at)},${L.a0}L${x(atrialEnd)},${L.a1}`}
        stroke="var(--color-ice)"
        strokeWidth="0.4"
      />,
    );
    const enter = a.at + (sched.mode === 'flutter' ? 0.05 : 0.06);
    if (v) {
      lines.push(
        <path
          key={`n${i}`}
          d={`M${x(enter)},${L.av0}L${x(v.at)},${L.av1}`}
          stroke="var(--color-pearl-2)"
          strokeWidth="0.4"
        />,
      );
    } else {
      const f = sched.mode === 'flutter' ? 0.35 : blockAt;
      const endT = enter + f * 0.14;
      const endY = L.av0 + f * avLen;
      lines.push(
        <g key={`n${i}`}>
          <path d={`M${x(enter)},${L.av0}L${x(endT)},${endY}`} stroke="var(--color-pearl-2)" strokeWidth="0.4" />
          <path
            d={`M${x(endT) - 1.4},${endY}H${x(endT) + 1.4}`}
            stroke="var(--color-critical)"
            strokeWidth="0.6"
            strokeLinecap="round"
          />
        </g>,
      );
    }
  });

  sched.ventricular.forEach((v, i) => {
    if (!visible(v.at)) return;
    const dur = QRS_DURATION[v.morph];
    if (v.origin === 'conducted') {
      lines.push(
        <path
          key={`v${i}`}
          d={`M${x(v.at)},${L.v0}L${x(v.at + dur)},${L.v1}`}
          stroke="var(--color-pearl)"
          strokeWidth="0.45"
        />,
      );
    } else if (v.origin === 'junctional') {
      const cy = L.av1 - 2.2;
      lines.push(
        <g key={`v${i}`}>
          <circle cx={x(v.at - 0.03)} cy={cy} r={0.8} fill="var(--color-warn)" />
          <path
            d={`M${x(v.at - 0.03)},${cy}L${x(v.at)},${L.v0}L${x(v.at + dur)},${L.v1}`}
            fill="none"
            stroke="var(--color-warn)"
            strokeWidth="0.45"
          />
        </g>,
      );
    } else {
      const cy = (L.v0 + L.v1) / 2;
      lines.push(
        <g key={`v${i}`}>
          <circle cx={x(v.at + 0.01)} cy={cy} r={0.8} fill="var(--color-warn)" />
          <path
            d={`M${x(v.at + dur * 0.55)},${L.v0}L${x(v.at + 0.01)},${cy}L${x(v.at + dur * 0.55)},${L.v1}`}
            fill="none"
            stroke="var(--color-warn)"
            strokeWidth="0.45"
          />
        </g>,
      );
    }
  });

  return (
    <g>
      <rect x="0" y={STRIP_H} width={WIDTH} height={HEIGHT_LADDER - STRIP_H} fill="var(--color-surface-2)" />
      {[L.a0, L.av0, L.v0, L.v1].map((y) => (
        <path key={y} d={`M${LEFT},${y}H${WIDTH - 2}`} stroke="var(--color-hairline-strong)" strokeWidth="0.2" />
      ))}
      <g fill="var(--color-pearl-3)" fontSize="2.8" fontWeight="600" fontFamily="ui-sans-serif, system-ui, sans-serif">
        <text x={2} y={(L.a0 + L.a1) / 2 + 1}>
          A
        </text>
        <text x={2} y={(L.av0 + L.av1) / 2 + 1}>
          AV
        </text>
        <text x={2} y={(L.v0 + L.v1) / 2 + 1}>
          V
        </text>
      </g>
      <svg
        x={LEFT}
        y={STRIP_H}
        width={SECONDS * MM_PER_S}
        height={HEIGHT_LADDER - STRIP_H}
        viewBox={`${LEFT} ${STRIP_H} ${SECONDS * MM_PER_S} ${HEIGHT_LADDER - STRIP_H}`}
        overflow="hidden"
      >
        <g strokeLinecap="round">{lines}</g>
      </svg>
    </g>
  );
}
