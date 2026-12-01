'use client';

import { useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowUp, Equal } from 'lucide-react';
import { PHASES, PHASE_LABELS_IT, type BeatMetrics } from '@medstudy/physio';
import type { Beat } from '@/components/heart/beat';
import { cx } from '@/components/ui';

/**
 * Before/after views for BioLab. Two series only, so "before" is a recessive
 * grey and "after" the accent ice; both always carry a legend, and the metric
 * table beside the charts is their table view.
 */

export const BEFORE = '#8193a7';
export const AFTER = '#58d5e8';
const INK = { axis: '#8193a7', grid: 'rgb(234 243 250 / 0.07)' };

const r1 = (v: number) => Math.round(v * 10) / 10;
const fmt = (v: number, digits = 0) => v.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function Legend({ before = 'Prima', after = 'Dopo', className }: { before?: string; after?: string; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-pearl-2', className)}>
      <span className="inline-flex items-center gap-1.5">
        <svg width="18" height="6" aria-hidden>
          <line x1="0" x2="18" y1="3" y2="3" stroke={BEFORE} strokeWidth="2" strokeDasharray="4 3" />
        </svg>
        {before}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <svg width="18" height="6" aria-hidden>
          <line x1="0" x2="18" y1="3" y2="3" stroke={AFTER} strokeWidth="2.5" />
        </svg>
        {after}
      </span>
    </div>
  );
}

/* ─────────────────────────── Pressure–volume loops ─────────────────────────── */

const W = 440;
const H = 300;
const m = { l: 44, r: 14, t: 14, b: 38 };

export function PVCompare({ before, after, labels = ['Prima', 'Dopo'] }: { before: Beat; after: Beat; labels?: [string, string] }) {
  const geo = useMemo(() => {
    const vMin = Math.floor((Math.min(before.range.vMin, after.range.vMin) - 10) / 20) * 20;
    const vMax = Math.ceil((Math.max(before.range.vMax, after.range.vMax) + 10) / 20) * 20;
    const pMax = Math.ceil((Math.max(...before.samples.map((s) => s.plv), ...after.samples.map((s) => s.plv)) + 10) / 20) * 20;
    const x = (v: number) => r1(m.l + ((v - vMin) / (vMax - vMin)) * (W - m.l - m.r));
    const y = (p: number) => r1(H - m.b - (Math.max(0, p) / pMax) * (H - m.t - m.b));
    const pts = (b: Beat) => b.samples.filter((_, i) => i % 2 === 0).map((s) => ({ v: s.vlv, p: s.plv, x: x(s.vlv), y: y(s.plv) }));
    const loop = (b: Beat) => pts(b).map((q, i) => `${i ? 'L' : 'M'}${q.x},${q.y}`).join('') + 'Z';
    const espvr = (b: Beat) => {
      const { emax, v0 } = b.params.lv;
      const vEnd = Math.min(vMax, v0 + pMax / emax);
      return `M${x(Math.max(vMin, v0))},${y(emax * (Math.max(vMin, v0) - v0))}L${x(vEnd)},${y(emax * (vEnd - v0))}`;
    };
    const vStep = vMax - vMin > 120 ? 40 : 20;
    const vTicks = Array.from({ length: Math.floor((vMax - vMin) / vStep) + 1 }, (_, i) => vMin + i * vStep);
    const pStep = pMax > 160 ? 40 : 20;
    const pTicks = Array.from({ length: Math.floor(pMax / pStep) + 1 }, (_, i) => i * pStep);
    return { x, y, vTicks, pTicks, before: { pts: pts(before), d: loop(before), espvr: espvr(before) }, after: { pts: pts(after), d: loop(after), espvr: espvr(after) } };
  }, [before, after]);
  const [hover, setHover] = useState<{ b: number; a: number; x: number; y: number } | null>(null);

  const onMove = (e: ReactPointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    const nearest = (list: { x: number; y: number }[]) => {
      let best = 0;
      let bd = Infinity;
      list.forEach((q, i) => {
        const d = (q.x - px) ** 2 + (q.y - py) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    };
    setHover({ b: nearest(geo.before.pts), a: nearest(geo.after.pts), x: px, y: py });
  };

  const hb = hover ? geo.before.pts[hover.b] : null;
  const ha = hover ? geo.after.pts[hover.a] : null;
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Loop pressione-volume del ventricolo sinistro: ${labels[0]} e ${labels[1]}`}>
        <g stroke={INK.grid}>
          {geo.pTicks.map((p) => (
            <line key={`p${p}`} x1={m.l} x2={W - m.r} y1={geo.y(p)} y2={geo.y(p)} />
          ))}
        </g>
        <g fill={INK.axis} fontSize="10" fontFamily="var(--font-mono)">
          {geo.pTicks.map((p) => (
            <text key={`pt${p}`} x={m.l - 6} y={geo.y(p) + 3} textAnchor="end">
              {p}
            </text>
          ))}
          {geo.vTicks.map((v) => (
            <text key={`vt${v}`} x={geo.x(v)} y={H - m.b + 14} textAnchor="middle">
              {v}
            </text>
          ))}
          <text x={(m.l + W - m.r) / 2} y={H - 6} textAnchor="middle">
            Volume VS (mL)
          </text>
          <text x={12} y={(m.t + H - m.b) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(m.t + H - m.b) / 2})`}>
            Pressione VS (mmHg)
          </text>
        </g>
        <path d={geo.before.espvr} stroke={BEFORE} strokeOpacity="0.5" strokeWidth="1" strokeDasharray="2 3" fill="none" />
        <path d={geo.after.espvr} stroke={AFTER} strokeOpacity="0.5" strokeWidth="1" strokeDasharray="2 3" fill="none" />
        <path d={geo.before.d} fill="none" stroke={BEFORE} strokeWidth="1.75" strokeDasharray="5 4" strokeLinejoin="round" />
        <path d={geo.after.d} fill="rgb(88 213 232 / 0.07)" stroke={AFTER} strokeWidth="2.25" strokeLinejoin="round" />
        {hb && ha ? (
          <g pointerEvents="none">
            <circle cx={hb.x} cy={hb.y} r="4" fill={BEFORE} stroke="#152337" strokeWidth="2" />
            <circle cx={ha.x} cy={ha.y} r="4.5" fill={AFTER} stroke="#152337" strokeWidth="2" />
          </g>
        ) : null}
        <rect
          x={m.l}
          y={m.t}
          width={W - m.l - m.r}
          height={H - m.t - m.b}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hb && ha && hover ? (
        <div
          className="pointer-events-none absolute z-10 rounded-[var(--radius-control)] border border-hairline-strong bg-surface-3 px-2.5 py-1.5 text-xs whitespace-nowrap text-pearl-2 shadow-lg"
          style={{
            ...(hover.x > W * 0.55 ? { right: `${100 - (hover.x / W) * 100 + 3}%` } : { left: `${(hover.x / W) * 100 + 3}%` }),
            top: `${Math.min(80, (Math.max(hover.y, hb.y, ha.y) / H) * 100 + 5)}%`,
          }}
        >
          <div>
            <span className="text-pearl-3">{labels[0]}:</span> <span className="tabular">{fmt(hb.v)} mL · {fmt(hb.p)} mmHg</span>
          </div>
          <div>
            <span className="text-pearl-3">{labels[1]}:</span> <span className="tabular text-pearl">{fmt(ha.v)} mL · {fmt(ha.p)} mmHg</span>
          </div>
        </div>
      ) : null}
      <figcaption className="mt-1 text-xs text-pearl-3">Le linee punteggiate sottili sono le rette telesistoliche (contrattilità, Emax).</figcaption>
    </figure>
  );
}

/* ─────────────────────────── Phase durations ─────────────────────────── */

/** Dumbbell per phase: how long each lasts before and after, in ms. */
export function PhaseDumbbell({ before, after, labels = ['Prima', 'Dopo'] }: { before: BeatMetrics; after: BeatMetrics; labels?: [string, string] }) {
  const rows = PHASES.map((p) => ({ phase: p, a: before.phaseDurations[p] * 1000, b: after.phaseDurations[p] * 1000 }));
  const max = Math.ceil(Math.max(...rows.flatMap((r) => [r.a, r.b]), 100) / 100) * 100;
  const pct = (v: number) => `${(v / max) * 100}%`;
  const ticks = Array.from({ length: max / 100 + 1 }, (_, i) => i * 100).filter((t, _, all) => all.length <= 7 || t % 200 === 0);
  const cycle = (m: BeatMetrics) => Object.values(m.phaseDurations).reduce((s, v) => s + v, 0) * 1000;
  return (
    <div className="flex flex-col gap-1">
      {rows.map((r) => {
        const d = r.b - r.a;
        return (
          <div key={r.phase} className="group grid grid-cols-[8.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 sm:grid-cols-[11rem_minmax(0,1fr)_5rem]">
            <span className="truncate text-xs text-pearl-2">{PHASE_LABELS_IT[r.phase]}</span>
            <div className="relative h-6" title={`${PHASE_LABELS_IT[r.phase]}: ${labels[0]} ${fmt(r.a)} ms, ${labels[1]} ${fmt(r.b)} ms`}>
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/5" aria-hidden />
              <div
                className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-pearl-3/50"
                style={{ left: pct(Math.min(r.a, r.b)), width: `${(Math.abs(d) / max) * 100}%` }}
                aria-hidden
              />
              <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface" style={{ left: pct(r.a), borderColor: BEFORE }} aria-hidden />
              <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface" style={{ left: pct(r.b), background: AFTER }} aria-hidden />
            </div>
            <span className="tabular text-right text-xs text-pearl-2">
              {Math.abs(d) < 1 ? '=' : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} ms`}
            </span>
          </div>
        );
      })}
      <div className="grid grid-cols-[8.5rem_minmax(0,1fr)_4.5rem] gap-3 sm:grid-cols-[11rem_minmax(0,1fr)_5rem]">
        <span className="text-[10px] text-pearl-3">durata (ms)</span>
        <div className="relative h-4">
          {ticks.map((t) => (
            <span
              key={t}
              className={cx('tabular absolute -translate-x-1/2 text-[10px] text-pearl-3', t !== 0 && t !== max && 'hidden sm:inline')}
              style={{ left: pct(t) }}
            >
              {t}
            </span>
          ))}
        </div>
        <span />
      </div>
      <p className="mt-1 text-xs text-pearl-3">
        Durata del ciclo: <span className="tabular text-pearl-2">{fmt(cycle(before))} ms</span> →{' '}
        <span className="tabular text-pearl">{fmt(cycle(after))} ms</span>
      </p>
    </div>
  );
}

/* ─────────────────────────── Metrics ─────────────────────────── */

export const METRIC_INFO: Record<string, { label: string; unit: string; digits?: number; scale?: number }> = {
  edv: { label: 'Volume telediastolico', unit: 'mL' },
  esv: { label: 'Volume telesistolico', unit: 'mL' },
  sv: { label: 'Gittata sistolica', unit: 'mL' },
  forwardSv: { label: 'Gittata anterograda', unit: 'mL' },
  ef: { label: 'Frazione di eiezione', unit: '%', scale: 100 },
  co: { label: 'Gittata cardiaca', unit: 'L/min', digits: 1 },
  aorticSystolic: { label: 'Pressione aortica sistolica', unit: 'mmHg' },
  aorticDiastolic: { label: 'Pressione aortica diastolica', unit: 'mmHg' },
  map: { label: 'Pressione arteriosa media', unit: 'mmHg' },
  lvSystolic: { label: 'Pressione sistolica VS', unit: 'mmHg' },
  lvedp: { label: 'Pressione telediastolica VS', unit: 'mmHg' },
  laMean: { label: 'Pressione media atrio sinistro', unit: 'mmHg' },
};

export function MetricCompare({
  before,
  after,
  keys,
  highlight = [],
  labels = ['Prima', 'Dopo'],
}: {
  before: BeatMetrics;
  after: BeatMetrics;
  keys: string[];
  highlight?: string[];
  labels?: [string, string];
}) {
  const a = before as unknown as Record<string, number>;
  const b = after as unknown as Record<string, number>;
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">Grandezze del ciclo: {labels[0]} e {labels[1]}</caption>
      <thead className="text-xs text-pearl-3">
        <tr>
          <th className="pb-2 font-normal">Grandezza</th>
          <th className="pb-2 text-right font-normal">{labels[0]}</th>
          <th className="pb-2 pl-3 text-right font-normal">{labels[1]}</th>
          <th className="pb-2 pl-3 text-right font-normal">Variazione</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-hairline">
        {keys.map((k) => {
          const info = METRIC_INFO[k]!;
          const s = info.scale ?? 1;
          const dg = info.digits ?? 0;
          const va = (a[k] ?? 0) * s;
          const vb = (b[k] ?? 0) * s;
          const d = vb - va;
          const same = Math.abs(d) < (dg ? 0.05 : 0.5);
          const hot = highlight.includes(k);
          return (
            <tr key={k} className={cx(hot && 'bg-ice/[0.04]')}>
              <td className={cx('py-2 pr-2', hot ? 'text-pearl' : 'text-pearl-2')}>
                {info.label}
                {hot ? <span className="sr-only"> (da osservare)</span> : null}
              </td>
              <td className="tabular py-2 text-right text-pearl-3">{fmt(va, dg)}</td>
              <td className="tabular py-2 pl-3 text-right text-pearl">
                {fmt(vb, dg)} <span className="text-xs text-pearl-3">{info.unit}</span>
              </td>
              <td className="py-2 pl-3 text-right text-xs">
                {same ? (
                  <span className="inline-flex items-center gap-1 text-pearl-3">
                    <Equal className="size-3.5" aria-hidden /> invariata
                  </span>
                ) : (
                  <span className="tabular inline-flex items-center gap-1 text-pearl-2">
                    {d > 0 ? <ArrowUp className="size-3.5 text-ice" aria-hidden /> : <ArrowDown className="size-3.5 text-ice" aria-hidden />}
                    {d > 0 ? '+' : '−'}
                    {fmt(Math.abs(d), dg)}
                    <span className="sr-only">{d > 0 ? ' in aumento' : ' in calo'}</span>
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
