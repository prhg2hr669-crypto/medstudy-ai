'use client';

import { useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowUp, Equal } from 'lucide-react';
import { CURRENT_LABELS, type CellMetrics, type CellTrace, type CurrentId } from '@medstudy/physio';
import { cx } from '@/components/ui';
import { AFTER, BEFORE } from './Compare';

/**
 * Views of one cardiac cell against the normal one. Two series only, so
 * "normal" is a recessive grey dash and the chosen cell the accent ice; both
 * always carry a legend, and the table of measurements is their table view.
 *
 * The currents span three orders of magnitude between the sodium spike and the
 * plateau, so they are never put on one axis: each gets its own small panel
 * with its own scale, and the scale is written on the panel.
 */

const INK = { axis: '#8193a7', grid: 'rgb(234 243 250 / 0.07)' };
const r1 = (v: number) => Math.round(v * 10) / 10;
const fmt = (v: number, digits = 0) =>
  v.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The symbol of a current, and the Italian gloss that follows it in the label. */
export const currentName = (id: CurrentId): [string, string] => {
  const [symbol, gloss] = CURRENT_LABELS[id].split(' (');
  return [symbol!, gloss?.replace(/\)$/, '') ?? ''];
};

/** A trace, read at a time in milliseconds, repeating the recorded cycle. */
function sampler(trace: CellTrace) {
  const n = trace.t.length;
  const step = n > 1 ? trace.t[1]! - trace.t[0]! : 1;
  const span = n * step;
  return (series: Float32Array, ms: number) => {
    const i = Math.min(n - 1, Math.max(0, Math.round((ms % span) / step)));
    return series[i]!;
  };
}

/* ─────────────────────────── The action potential ─────────────────────────── */

const W = 560;
const H = 260;
const m = { l: 44, r: 30, t: 26, b: 34 };

export interface Phase {
  n: string;
  from: number;
  to: number;
  title: string;
}

/**
 * The phases, marked on the trace. The boundaries are operational: phase 1
 * ends at the lowest point between the peak and half repolarisation, and
 * phases 2 and 3 are divided at half repolarisation.
 */
export function phasesOf(trace: CellTrace, kind: 'ventricular' | 'pacemaker'): Phase[] {
  const { metrics: mt, t, v } = trace;
  if (!mt.fired || mt.apd90 === null) return [];
  // The node fires several times in one recording: annotate the first cycle only.
  const until =
    kind === 'pacemaker' && mt.rate ? Math.min(t[t.length - 1]!, (60000 / mt.rate) * 1.05) : t[t.length - 1]!;
  let peakIdx = 0;
  for (let i = 0; i < v.length && t[i]! <= until; i++) if (v[i]! > v[peakIdx]!) peakIdx = i;
  const peakAt = t[peakIdx]!;
  if (kind === 'pacemaker') {
    return [
      {
        n: '4',
        from: 0,
        to: peakAt - 12,
        title: 'Depolarizzazione diastolica: la corrente «funny» e quella di calcio portano la cellula alla soglia',
      },
      { n: '0', from: peakAt - 12, to: peakAt, title: 'Salita, lenta perché la fa il calcio' },
      { n: '3', from: peakAt, to: peakAt + mt.apd90, title: 'Ripolarizzazione' },
    ];
  }
  const half = mt.apd50 ?? mt.apd90 * 0.8;
  /**
   * The knee between the notch and the plateau: the first moment after the
   * peak when the fall slows to a sixth of its fastest rate. With I_to
   * blocked there is no notch, the knee falls on the peak itself and the
   * phase 1 band disappears, which is the right answer.
   */
  let steepest = 0;
  const slope: number[] = [];
  for (let i = peakIdx; i + 1 < t.length && t[i]! < half; i++) {
    const d = (v[i + 1]! - v[i]!) / (t[i + 1]! - t[i]!);
    slope.push(d);
    if (d < steepest) steepest = d;
  }
  let knee = slope.findIndex((d) => d > steepest * 0.15);
  if (knee < 0) knee = slope.length;
  const notchEnd = Math.min(half, t[Math.min(t.length - 1, peakIdx + knee)]!);
  return [
    { n: '0', from: 0, to: peakAt, title: 'Depolarizzazione rapida: corrente del sodio' },
    { n: '1', from: peakAt, to: notchEnd, title: 'Incisura: corrente transitoria di potassio' },
    { n: '2', from: notchEnd, to: half, title: 'Plateau: il calcio che entra bilancia il potassio che esce' },
    { n: '3', from: half, to: mt.apd90, title: 'Ripolarizzazione rapida: I_Kr e I_Ks' },
    { n: '4', from: mt.apd90, to: Infinity, title: 'Riposo, tenuto da I_K1' },
  ];
}

export function ApTrace({
  before,
  after,
  kind,
  labels,
  xMax,
}: {
  before: CellTrace;
  after: CellTrace;
  kind: 'ventricular' | 'pacemaker';
  labels: [string, string];
  xMax: number;
}) {
  const geo = useMemo(() => {
    const all = [...before.v, ...after.v];
    const lo = Math.floor((Math.min(...all) - 6) / 20) * 20;
    const hi = Math.ceil((Math.max(...all) + 6) / 20) * 20;
    const x = (ms: number) => r1(m.l + (ms / xMax) * (W - m.l - m.r));
    const y = (mv: number) => r1(H - m.b - ((mv - lo) / (hi - lo)) * (H - m.t - m.b));
    const line = (trace: CellTrace) => {
      const at = sampler(trace);
      const pts: string[] = [];
      for (let ms = 0; ms <= xMax; ms += 1) pts.push(`${pts.length ? 'L' : 'M'}${x(ms)},${y(at(trace.v, ms))}`);
      return pts.join('');
    };
    const vStep = hi - lo > 160 ? 40 : 20;
    const vTicks = Array.from({ length: Math.floor((hi - lo) / vStep) + 1 }, (_, i) => lo + i * vStep);
    const tStep = xMax > 1200 ? 500 : xMax > 600 ? 200 : 100;
    const tTicks = Array.from({ length: Math.floor(xMax / tStep) + 1 }, (_, i) => i * tStep);
    return { x, y, lo, hi, vTicks, tTicks, before: line(before), after: line(after) };
  }, [before, after, xMax]);

  const phases = useMemo(() => phasesOf(after, kind), [after, kind]);
  const [hover, setHover] = useState<{ ms: number; b: number; a: number } | null>(null);
  const readBefore = useMemo(() => sampler(before), [before]);
  const readAfter = useMemo(() => sampler(after), [after]);

  const onMove = (e: ReactPointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const ms = Math.min(xMax, Math.max(0, ((px - m.l) / (W - m.l - m.r)) * xMax));
    setHover({ ms, b: readBefore(before.v, ms), a: readAfter(after.v, ms) });
  };

  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaAp(before, after, labels)}>
        {geo.vTicks.map((mv) => (
          <g key={mv}>
            <line
              x1={m.l}
              x2={W - m.r}
              y1={geo.y(mv)}
              y2={geo.y(mv)}
              stroke={mv === 0 ? 'rgb(234 243 250 / 0.16)' : INK.grid}
              strokeWidth="1"
            />
            <text x={m.l - 7} y={geo.y(mv) + 3.5} textAnchor="end" fontSize="10" fill={INK.axis} className="tabular">
              {mv}
            </text>
          </g>
        ))}
        {geo.tTicks.map((ms) => (
          <text key={ms} x={geo.x(ms)} y={H - 12} textAnchor="middle" fontSize="10" fill={INK.axis} className="tabular">
            {ms}
          </text>
        ))}
        <text x={m.l - 7} y={m.t - 10} textAnchor="end" fontSize="10" fill={INK.axis}>
          mV
        </text>
        <text x={W - 2} y={H - 12} textAnchor="end" fontSize="10" fill={INK.axis}>
          ms
        </text>
        {/* The phases of the selected cell, marked along the top. */}
        {phases.map((p) => {
          const from = geo.x(Math.max(0, p.from));
          const to = geo.x(Math.min(xMax, p.to));
          if (to - from < 9) return null;
          return (
            <g key={p.n}>
              <title>{`Fase ${p.n} · ${p.title}`}</title>
              <line
                x1={from + 1}
                x2={to - 1}
                y1={m.t - 15}
                y2={m.t - 15}
                stroke={AFTER}
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.5"
              />
              <text
                x={(from + to) / 2}
                y={m.t - 19}
                textAnchor="middle"
                fontSize="9.5"
                fill={INK.axis}
                className="tabular"
              >
                {p.n}
              </text>
            </g>
          );
        })}
        <path d={geo.before} fill="none" stroke={BEFORE} strokeWidth="2" strokeDasharray="4 3" />
        <path d={geo.after} fill="none" stroke={AFTER} strokeWidth="2.5" />
        {hover ? (
          <g>
            <line
              x1={geo.x(hover.ms)}
              x2={geo.x(hover.ms)}
              y1={m.t}
              y2={H - m.b}
              stroke="rgb(234 243 250 / 0.22)"
              strokeWidth="1"
            />
            <circle
              cx={geo.x(hover.ms)}
              cy={geo.y(hover.b)}
              r="3.5"
              fill={BEFORE}
              stroke="var(--color-canvas, #0b1016)"
              strokeWidth="2"
            />
            <circle
              cx={geo.x(hover.ms)}
              cy={geo.y(hover.a)}
              r="4"
              fill={AFTER}
              stroke="var(--color-canvas, #0b1016)"
              strokeWidth="2"
            />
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
          className="touch-none"
        />
      </svg>
      <figcaption className="mt-1 min-h-5 text-xs text-pearl-3">
        {hover ? (
          <span className="tabular">
            {fmt(hover.ms)} ms · {labels[0]} {fmt(hover.b, 1)} mV · {labels[1]} {fmt(hover.a, 1)} mV
          </span>
        ) : (
          'Passa sopra il grafico per leggere i valori. Il ciclo registrato è ripetuto per riempire l’asse.'
        )}
      </figcaption>
    </figure>
  );
}

const ariaAp = (before: CellTrace, after: CellTrace, labels: [string, string]) => {
  const one = (t: CellTrace, l: string) =>
    `${l}: riposo ${fmt(t.metrics.restingVm, 1)} mV, picco ${fmt(t.metrics.peakVm, 1)} mV` +
    (t.metrics.apd90 !== null ? `, durata al 90% ${fmt(t.metrics.apd90)} ms` : ', nessun potenziale d’azione');
  return `Potenziale d’azione nel tempo. ${one(before, labels[0])}. ${one(after, labels[1])}.`;
};

/* ─────────────────────────── The currents, one panel each ─────────────────────────── */

const PW = 176;
const PH = 78;
const pm = { l: 4, r: 4, t: 12, b: 12 };

export function CurrentPanels({
  before,
  after,
  xMax,
  ids,
}: {
  before: CellTrace;
  after: CellTrace;
  xMax: number;
  ids: CurrentId[];
}) {
  return (
    <ul className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
      {ids.map((id) => (
        <li key={id} className="min-w-0">
          <CurrentPanel id={id} before={before} after={after} xMax={xMax} />
        </li>
      ))}
    </ul>
  );
}

function CurrentPanel({
  id,
  before,
  after,
  xMax,
}: {
  id: CurrentId;
  before: CellTrace;
  after: CellTrace;
  xMax: number;
}) {
  const [symbol, gloss] = currentName(id);
  const geo = useMemo(() => {
    const readB = sampler(before);
    const readA = sampler(after);
    const vals: number[] = [];
    const pts = (trace: CellTrace, read: ReturnType<typeof sampler>) => {
      const out: number[] = [];
      for (let ms = 0; ms <= xMax; ms += 2) {
        const v = read(trace.currents[id], ms);
        out.push(v);
        vals.push(v);
      }
      return out;
    };
    const b = pts(before, readB);
    const a = pts(after, readA);
    const peak = Math.max(1e-9, ...vals.map(Math.abs));
    const x = (i: number) => r1(pm.l + ((i * 2) / xMax) * (PW - pm.l - pm.r));
    // Inward (negative) upward, as a current trace is usually drawn.
    const y = (v: number) => r1(PH - pm.b - ((-v / peak + 1) / 2) * (PH - pm.t - pm.b));
    const line = (list: number[]) => list.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('');
    return {
      zero: y(0),
      before: line(b),
      after: line(a),
      peak,
      worst: a.reduce((w, v) => (Math.abs(v) > Math.abs(w) ? v : w), 0),
    };
  }, [id, before, after, xMax]);

  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-pearl" title={gloss}>
          {symbol}
        </span>
        <span className="tabular text-pearl-3">max {fmt(geo.worst, 2)}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${PW} ${PH}`}
        className="mt-1 w-full"
        role="img"
        aria-label={`${symbol}, ${gloss}: valore massimo ${fmt(geo.worst, 2)} unità relative`}
      >
        <line x1={pm.l} x2={PW - pm.r} y1={geo.zero} y2={geo.zero} stroke="rgb(234 243 250 / 0.14)" strokeWidth="1" />
        <path d={geo.before} fill="none" stroke={BEFORE} strokeWidth="1.5" strokeDasharray="3 2.5" />
        <path d={geo.after} fill="none" stroke={AFTER} strokeWidth="2" />
        <text x={pm.l} y={9} fontSize="8" fill={INK.axis}>
          entrante ↑
        </text>
      </svg>
    </figure>
  );
}

/* ─────────────────────────── The measurements ─────────────────────────── */

type Row = { key: keyof CellMetrics; label: string; unit: string; digits?: number };

const VENT_ROWS: Row[] = [
  { key: 'restingVm', label: 'Potenziale di riposo', unit: 'mV', digits: 1 },
  { key: 'peakVm', label: 'Picco', unit: 'mV', digits: 1 },
  { key: 'dvdtMax', label: 'Velocità massima di salita', unit: 'V/s' },
  { key: 'plateauVm', label: 'Plateau', unit: 'mV', digits: 1 },
  { key: 'apd50', label: 'Durata al 50%', unit: 'ms' },
  { key: 'apd90', label: 'Durata al 90%', unit: 'ms' },
  { key: 'erp', label: 'Periodo refrattario efficace', unit: 'ms' },
];

const NODE_ROWS: Row[] = [
  { key: 'rate', label: 'Frequenza propria', unit: '/min' },
  { key: 'restingVm', label: 'Potenziale diastolico massimo', unit: 'mV', digits: 1 },
  { key: 'peakVm', label: 'Picco', unit: 'mV', digits: 1 },
  { key: 'phase4Slope', label: 'Pendenza della fase 4', unit: 'mV/s', digits: 1 },
  { key: 'dvdtMax', label: 'Velocità massima di salita', unit: 'V/s' },
  { key: 'apd90', label: 'Durata al 90%', unit: 'ms' },
];

export const rowsFor = (kind: 'ventricular' | 'pacemaker') => (kind === 'pacemaker' ? NODE_ROWS : VENT_ROWS);

export function CellMetricTable({
  before,
  after,
  kind,
  labels,
  highlight = [],
}: {
  before: CellMetrics;
  after: CellMetrics;
  kind: 'ventricular' | 'pacemaker';
  labels: [string, string];
  highlight?: (keyof CellMetrics)[];
}) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-pearl-3">
          <th scope="col" className="pb-2 text-left font-normal">
            Misura
          </th>
          <th scope="col" className="pb-2 pl-3 text-right font-normal">
            {labels[0]}
          </th>
          <th scope="col" className="pb-2 pl-3 text-right font-normal">
            {labels[1]}
          </th>
          <th scope="col" className="pb-2 pl-3 text-right font-normal">
            Differenza
          </th>
        </tr>
      </thead>
      <tbody>
        {rowsFor(kind).map((row) => {
          const b = before[row.key] as number | null;
          const a = after[row.key] as number | null;
          const delta = typeof b === 'number' && typeof a === 'number' ? r1(a - b) : null;
          const dir =
            delta === null
              ? 'same'
              : delta > (row.digits ? 0.15 : 0.5)
                ? 'up'
                : delta < -(row.digits ? 0.15 : 0.5)
                  ? 'down'
                  : 'same';
          const Icon = dir === 'up' ? ArrowUp : dir === 'down' ? ArrowDown : Equal;
          return (
            <tr
              key={String(row.key)}
              className={cx('border-t border-hairline', highlight.includes(row.key) && 'bg-ice/[0.05]')}
            >
              <th scope="row" className="py-1.5 pr-2 text-left font-normal text-pearl-2">
                {row.label}
              </th>
              <td className="tabular py-1.5 pl-3 text-right text-pearl-3">
                {b === null ? '—' : `${fmt(b, row.digits ?? 0)}`}
              </td>
              <td className="tabular py-1.5 pl-3 text-right whitespace-nowrap text-pearl">
                {a === null ? '—' : `${fmt(a, row.digits ?? 0)}`}{' '}
                <span className="text-xs text-pearl-3">{row.unit}</span>
              </td>
              <td className="tabular py-1.5 pl-3 text-right whitespace-nowrap">
                {delta === null ? (
                  <span className="text-pearl-3">—</span>
                ) : (
                  <span
                    className={cx('inline-flex items-center gap-1', dir === 'same' ? 'text-pearl-3' : 'text-pearl-2')}
                  >
                    <Icon className="size-3" aria-hidden />
                    {fmt(Math.abs(delta), row.digits ?? 0)}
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

/* ─────────────────────────── The gates ─────────────────────────── */

const GATE_LABELS: Record<string, string> = {
  m: 'm · attivazione del sodio',
  h: 'h · inattivazione rapida del sodio',
  j: 'j · recupero del sodio',
  d: 'd · attivazione del calcio',
  f: 'f · inattivazione del calcio',
  r: 'r · attivazione della transitoria',
  s: 's · inattivazione della transitoria',
  xr: 'xr · attivazione di I_Kr',
  xs: 'xs · attivazione di I_Ks',
  y: 'y · attivazione della «funny»',
};

export function GatePanels({
  before,
  after,
  xMax,
  keys,
}: {
  before: CellTrace;
  after: CellTrace;
  xMax: number;
  keys: string[];
}) {
  return (
    <ul className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
      {keys.map((k) => (
        <li key={k} className="min-w-0">
          <GatePanel k={k} before={before} after={after} xMax={xMax} />
        </li>
      ))}
    </ul>
  );
}

function GatePanel({ k, before, after, xMax }: { k: string; before: CellTrace; after: CellTrace; xMax: number }) {
  const geo = useMemo(() => {
    const line = (trace: CellTrace) => {
      const read = sampler(trace);
      const series = trace.gates[k as keyof CellTrace['gates']];
      const out: string[] = [];
      for (let ms = 0; ms <= xMax; ms += 2) {
        const v = Math.min(1, Math.max(0, read(series, ms)));
        out.push(
          `${out.length ? 'L' : 'M'}${r1(pm.l + (ms / xMax) * (PW - pm.l - pm.r))},${r1(PH - pm.b - v * (PH - pm.t - pm.b))}`,
        );
      }
      return out.join('');
    };
    return { before: line(before), after: line(after) };
  }, [k, before, after, xMax]);

  return (
    <figure className="min-w-0">
      <figcaption className="text-xs text-pearl-2">{GATE_LABELS[k] ?? k}</figcaption>
      <svg
        viewBox={`0 0 ${PW} ${PH}`}
        className="mt-1 w-full"
        role="img"
        aria-label={`${GATE_LABELS[k] ?? k}, da 0 a 1 nel tempo`}
      >
        <line x1={pm.l} x2={PW - pm.r} y1={PH - pm.b} y2={PH - pm.b} stroke="rgb(234 243 250 / 0.14)" strokeWidth="1" />
        <line x1={pm.l} x2={PW - pm.r} y1={pm.t} y2={pm.t} stroke={INK.grid} strokeWidth="1" />
        <path d={geo.before} fill="none" stroke={BEFORE} strokeWidth="1.5" strokeDasharray="3 2.5" />
        <path d={geo.after} fill="none" stroke={AFTER} strokeWidth="2" />
        <text x={pm.l} y={9} fontSize="8" fill={INK.axis}>
          1
        </text>
      </svg>
    </figure>
  );
}
