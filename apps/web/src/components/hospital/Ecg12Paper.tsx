'use client';

import { useId, useMemo, useState } from 'react';
import { ecgTrace, type Lead } from '@medstudy/sim/ecg12';
import type { Rhythm } from '@medstudy/sim';
import { cx } from '@/components/ui';
import { pvcEveryFor } from './rhythm';

/**
 * A 12-lead ECG printed the way students meet it on the ward: 25 mm/s,
 * 10 mm/mV, standard 3 × 4 layout with a lead II rhythm strip, on paper with
 * 1 mm and 5 mm squares. Coordinates are in millimetres. The tracing is
 * synthetic (packages/sim/src/ecg12.ts) and never annotated: reading it is the
 * student's job, the reviewed report comes with the debrief.
 */

const FS = 250;
const SECONDS = 10;
const MM_PER_S = 25;
const MM_PER_MV = 10;
const LEFT = 9;
const COL_W = (SECONDS / 4) * MM_PER_S;
const ROW_H = 30;
const TOP = 6;
const WIDTH = LEFT + SECONDS * MM_PER_S + 2;
const HEIGHT = TOP + ROW_H * 4 + 2;

const GRID: Lead[][] = [
  ['I', 'aVR', 'V1', 'V4'],
  ['II', 'aVL', 'V2', 'V5'],
  ['III', 'aVF', 'V3', 'V6'],
];

const PAPER = { bg: '#fff8f5', minor: '#f4caca', major: '#e59a9a', ink: '#151515', label: '#2b2b2b' };

const rowCentre = (r: number) => TOP + ROW_H * r + ROW_H * 0.6;
const r1 = (v: number) => Math.round(v * 10) / 10;

function path(trace: Float32Array, from: number, to: number, x0: number, yc: number): string {
  let d = '';
  for (let i = from; i < to; i++) {
    const x = r1(x0 + ((i - from) / FS) * MM_PER_S);
    const y = r1(yc - (trace[i] ?? 0) * MM_PER_MV);
    d += `${i === from ? 'M' : 'L'}${x},${y}`;
  }
  return d;
}

/** Standardisation pulse: 1 mV high, 0.2 s wide. */
const calibration = (yc: number) => `M1,${yc}H2.5V${yc - MM_PER_MV}H7.5V${yc}H${LEFT}`;

interface Traced {
  segments: { lead: Lead; row: number; col: number; d: string }[];
  rhythm: string;
  traces: Map<Lead, Float32Array>;
}

function trace(profile: string, hr: number, rhythm: Rhythm): Traced {
  const opts = { profile, hr, seconds: SECONDS, sampleRate: FS, pvcEvery: pvcEveryFor(rhythm), startAt: 0.35 };
  const traces = new Map<Lead, Float32Array>();
  const get = (lead: Lead) => {
    let t = traces.get(lead);
    if (!t) traces.set(lead, (t = ecgTrace(lead, opts)));
    return t;
  };
  const per = (SECONDS / 4) * FS;
  const segments = GRID.flatMap((row, r) =>
    row.map((lead, c) => ({ lead, row: r, col: c, d: path(get(lead), c * per, (c + 1) * per, LEFT + c * COL_W, rowCentre(r)) })),
  );
  return { segments, rhythm: path(get('II'), 0, SECONDS * FS, LEFT, rowCentre(3)), traces };
}

function PaperDefs({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-minor`} width="1" height="1" patternUnits="userSpaceOnUse">
        <path d="M1,0V1H0" fill="none" stroke={PAPER.minor} strokeWidth="0.06" />
      </pattern>
      <pattern id={`${id}-major`} width="5" height="5" patternUnits="userSpaceOnUse">
        <rect width="5" height="5" fill={`url(#${id}-minor)`} />
        <path d="M5,0V5H0" fill="none" stroke={PAPER.major} strokeWidth="0.16" />
      </pattern>
    </defs>
  );
}

export function Ecg12Paper({
  profile,
  hr,
  rhythm,
  caption,
  className,
}: {
  profile: string;
  hr: number;
  rhythm: Rhythm;
  caption?: string;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const traced = useMemo(() => trace(profile, hr, rhythm), [profile, hr, rhythm]);
  const [lens, setLens] = useState<{ lead: Lead; col: number } | null>(null);
  const label = `ECG sintetico didattico a 12 derivazioni, 25 mm/s, 10 mm/mV, frequenza ${Math.round(hr)} al minuto. Tocca una derivazione per ingrandirla.`;

  return (
    <figure className={cx('flex flex-col gap-3', className)}>
      <div className="overflow-x-auto rounded-[var(--radius-card)] shadow-[0_10px_40px_-20px_rgb(0_0_0/0.8)] scrollbar-thin">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full min-w-[720px]" role="img" aria-label={label} style={{ background: PAPER.bg }}>
          <PaperDefs id={id} />
          <rect x="0" y="0" width={WIDTH} height={HEIGHT} fill={`url(#${id}-major)`} />
          <g fill="none" stroke={PAPER.ink} strokeWidth="0.3" strokeLinejoin="round" strokeLinecap="round">
            {[0, 1, 2, 3].map((r) => (
              <path key={`cal-${r}`} d={calibration(rowCentre(r))} />
            ))}
            {traced.segments.map((s) => (
              <path key={s.lead} d={s.d} />
            ))}
            <path d={traced.rhythm} />
            {[1, 2, 3].flatMap((c) =>
              [0, 1, 2].map((r) => (
                <path key={`tick-${c}-${r}`} d={`M${LEFT + c * COL_W},${rowCentre(r) - 3}V${rowCentre(r) + 3}`} strokeWidth="0.35" />
              )),
            )}
          </g>
          <g fill={PAPER.label} fontSize="3.2" fontWeight="600" fontFamily="ui-sans-serif, system-ui, sans-serif">
            {traced.segments.map((s) => (
              <text key={`l-${s.lead}`} x={LEFT + s.col * COL_W + 1.5} y={rowCentre(s.row) - 12}>
                {s.lead}
              </text>
            ))}
            <text x={LEFT + 1.5} y={rowCentre(3) - 12}>
              II
            </text>
          </g>
          {traced.segments.map((s) => (
            <rect
              key={`hit-${s.lead}`}
              x={LEFT + s.col * COL_W}
              y={rowCentre(s.row) - ROW_H * 0.6}
              width={COL_W}
              height={ROW_H}
              fill={lens?.lead === s.lead ? 'rgb(88 213 232 / 0.12)' : 'transparent'}
              className="cursor-zoom-in"
              onClick={() => setLens(lens?.lead === s.lead ? null : { lead: s.lead, col: s.col })}
            >
              <title>{`Ingrandisci ${s.lead}`}</title>
            </rect>
          ))}
        </svg>
      </div>
      {lens ? <Lens id={id} lead={lens.lead} col={lens.col} trace={traced.traces.get(lens.lead)!} onClose={() => setLens(null)} /> : null}
      <figcaption className="text-xs leading-relaxed text-pearl-3">
        <span className="text-pearl-2 md:hidden">Scorri di lato per vedere tutte le derivazioni. </span>
        {caption ?? 'ECG sintetico didattico'} · 25 mm/s · 10 mm/mV · ogni quadratino 1 mm = 0,04 s e 0,1 mV. Tocca una derivazione per
        ingrandirla.
      </figcaption>
    </figure>
  );
}

/** One lead, 2.5 s, drawn large to read the ST segment and the T wave. */
function Lens({ id, lead, col, trace, onClose }: { id: string; lead: Lead; col: number; trace: Float32Array; onClose: () => void }) {
  const per = (SECONDS / 4) * FS;
  const w = COL_W + 4;
  const h = 34;
  const d = path(trace, col * per, (col + 1) * per, 2, h * 0.6);
  return (
    <div className="rounded-[var(--radius-card)] border border-hairline bg-surface-2 p-3 animate-fade-in">
      <div className="mb-2 flex items-center justify-between text-xs text-pearl-2">
        <span>
          Lente su <strong className="text-pearl">{lead}</strong> · {col * 2.5}–{(col + 1) * 2.5} s
        </span>
        <button type="button" onClick={onClose} className="text-ice hover:underline">
          Chiudi la lente
        </button>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full" role="img" aria-label={`Derivazione ${lead} ingrandita`} style={{ background: PAPER.bg, borderRadius: 6 }}>
        <rect width={w} height={h} fill={`url(#${id}-major)`} />
        <path d={d} fill="none" stroke={PAPER.ink} strokeWidth="0.25" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
