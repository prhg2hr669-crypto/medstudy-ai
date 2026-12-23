'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import { PHASES, PHASE_LABELS_IT, REFERENCE_RANGES, timingFor, type Phase, type Sample } from '@medstudy/physio';
import { SAMPLE_DT, heartSoundTimes, type Beat, type BeatEvent } from './beat';
import type { BeatClock } from './clock';

/**
 * The cycle diagrams of HeartLab, drawn from the same recorded beat that
 * drives the 3D heart and moved by the same clock: Wiggers diagram
 * (pressures, LV volume, ECG, heart sounds), pressure–volume loop and the
 * beat's metrics against textbook ranges.
 *
 * Series colours were checked with the dataviz palette validator against the
 * surface (#152337): aorta, LV and LA stay distinguishable for the common
 * colour-vision deficiencies, and every series is also named in a legend.
 */

export const SERIES = { aorta: '#5b9ddf', lv: '#d95544', la: '#41b47f' } as const;
const INK = { title: '#b9c8d6', axis: '#8193a7', grid: 'rgb(234 243 250 / 0.07)', band: 'rgb(234 243 250 / 0.035)', ecg: '#b9c8d6' };

export const PHASE_SHORT: Record<Phase, string> = {
  atrial_systole: 'Sistole atriale',
  isovolumetric_contraction: 'Contrazione isovolumetrica',
  rapid_ejection: 'Eiezione rapida',
  reduced_ejection: 'Eiezione ridotta',
  isovolumetric_relaxation: 'Rilasciamento isovolumetrico',
  rapid_filling: 'Riempimento rapido',
  diastasis: 'Diastasi',
};

export const EVENT_LABELS: Partial<Record<BeatEvent['type'], { short: string; long: string }>> = {
  mitral_close: { short: 'CM', long: 'Chiusura della mitrale (S1)' },
  aortic_open: { short: 'AA', long: 'Apertura della valvola aortica' },
  aortic_close: { short: 'CA', long: 'Chiusura della valvola aortica (S2, incisura dicrota)' },
  mitral_open: { short: 'AM', long: 'Apertura della mitrale' },
};

const fmt = (v: number, digits = 0) => v.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const niceCeil = (v: number, step: number) => Math.ceil(v / step) * step;
/** SVG coordinates are rounded: the beat is computed on server and client, whose Math functions may differ in the last digit. */
const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Diagrams start just before the P wave, so the phases read in textbook order
 * (the recorded beat itself starts at ventricular onset).
 */
export function displayOffset(beat: Beat): number {
  const pr = timingFor(beat.params.hr, beat.params.pr).pr;
  const P = beat.period;
  return (((P - pr - 0.03) % P) + P) % P;
}

function groupPhases(ordered: Sample[], P: number): { phase: Phase; start: number; end: number }[] {
  const phases: { phase: Phase; start: number; end: number }[] = [];
  ordered.forEach((s, j) => {
    const tau = j * SAMPLE_DT;
    const last = phases[phases.length - 1];
    if (!last || last.phase !== s.phase) {
      if (last) last.end = tau;
      phases.push({ phase: s.phase, start: tau, end: P });
    }
  });
  return phases;
}

/** Phase intervals in display time (from just before the P wave). */
export function displayPhases(beat: Beat): { phase: Phase; start: number; end: number }[] {
  const n = beat.samples.length;
  const i0 = Math.round(displayOffset(beat) / SAMPLE_DT) % n;
  return groupPhases(
    Array.from({ length: n }, (_, j) => beat.samples[(i0 + j) % n]!),
    beat.period,
  );
}

interface Display {
  P: number;
  t0: number;
  ordered: Sample[];
  tauOf: (t: number) => number;
  tOf: (tau: number) => number;
  phases: { phase: Phase; start: number; end: number }[];
  events: (BeatEvent & { tau: number })[];
}

function useDisplay(beat: Beat): Display {
  return useMemo(() => {
    const n = beat.samples.length;
    const P = beat.period;
    const t0 = displayOffset(beat);
    const i0 = Math.round(t0 / SAMPLE_DT) % n;
    const ordered = Array.from({ length: n }, (_, j) => beat.samples[(i0 + j) % n]!);
    const tauOf = (t: number) => (((t - t0) % P) + P) % P;
    const tOf = (tau: number) => (tau + t0) % P;
    const phases = groupPhases(ordered, P);
    const events = beat.events.map((e) => ({ ...e, tau: tauOf(e.t) })).sort((a, b) => a.tau - b.tau);
    return { P, t0, ordered, tauOf, tOf, phases, events };
  }, [beat]);
}

function useClockCursor(clock: BeatClock, apply: (t: number) => void) {
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });
  useEffect(() => clock.subscribe((t) => applyRef.current(t)), [clock]);
}

/* ───────────── Wiggers diagram ───────────── */

/** The width the diagram is drawn for; it grows with the page, and a screen narrower than this gets one drawn for it. */
const WIDE = 600;
const NARROW = 520;
const L = 46;
const R = 12;
const TOP = 26;
const PANELS = { pressure: 168, volume: 76, ecg: 64, sounds: 38 } as const;
const GAP = 16;

/** Shrinking the drawing with the screen would leave a phone with letters of 5 px: there it is drawn as wide as the page, one unit for each pixel. */
function useDrawnWidth(place: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(WIDE);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const room = Math.round(entry!.contentRect.width);
      if (room) setWidth(room < NARROW ? room : WIDE);
    });
    watch.observe(place.current!);
    return () => watch.disconnect();
  }, [place]);
  return width;
}

export function WiggersDiagram({
  beat,
  clock,
  onScrub,
  table,
}: {
  beat: Beat;
  clock: BeatClock;
  /** Called with model time when the student clicks or drags on the diagram. */
  onScrub?: (t: number) => void;
  table?: boolean;
}) {
  const d = useDisplay(beat);
  const cursor = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const place = useRef<HTMLElement>(null);
  const W = useDrawnWidth(place);
  const PW = W - L - R;
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);

  const g = useMemo(() => {
    const xOf = (tau: number) => r1(L + (tau / d.P) * PW);
    let y = TOP;
    const pTop = y;
    y += PANELS.pressure + GAP;
    const vTop = y;
    y += PANELS.volume + GAP;
    const eTop = y;
    y += PANELS.ecg + GAP;
    const sTop = y;
    y += PANELS.sounds;
    const height = y + 24;

    const pMax = Math.max(140, niceCeil(Math.max(...d.ordered.map((s) => Math.max(s.pao, s.plv, s.pla))) * 1.06, 20));
    const py = (p: number) => r1(pTop + PANELS.pressure - (p / pMax) * PANELS.pressure);
    const vols = d.ordered.map((s) => s.vlv);
    const vMin = Math.max(0, Math.floor((Math.min(...vols) - 8) / 10) * 10);
    const vMax = niceCeil(Math.max(...vols) + 8, 10);
    const vy = (v: number) => r1(vTop + PANELS.volume - ((v - vMin) / (vMax - vMin)) * PANELS.volume);
    const ecgs = d.ordered.map((s) => s.ecg);
    const eMin = Math.min(...ecgs, -0.2) - 0.1;
    const eMax = Math.max(...ecgs, 0.4) + 0.1;
    const ey = (v: number) => r1(eTop + PANELS.ecg - ((v - eMin) / (eMax - eMin)) * PANELS.ecg);

    const path = (f: (s: Sample) => number, yOf: (v: number) => number) =>
      d.ordered.map((s, j) => `${j ? 'L' : 'M'}${xOf(j * SAMPLE_DT).toFixed(1)},${yOf(f(s)).toFixed(1)}`).join('');

    // Heart sounds: damped bursts at the model's valve closures (timing real, waveform schematic).
    const hs = heartSoundTimes(beat);
    const closures = [
      ...(hs.s1 !== null ? [{ type: 's1' as const, tau: d.tauOf(hs.s1) }] : []),
      ...(hs.s2 !== null ? [{ type: 's2' as const, tau: d.tauOf(hs.s2) }] : []),
    ];
    const mid = sTop + PANELS.sounds / 2;
    let sounds = '';
    for (let tau = 0; tau <= d.P; tau += 0.0015) {
      let v = 0;
      for (const e of closures) {
        const dt = tau - e.tau;
        if (dt >= 0 && dt < 0.12) v += (e.type === 's1' ? 1 : 0.75) * Math.exp(-dt / 0.022) * Math.sin(2 * Math.PI * 48 * dt);
      }
      sounds += `${sounds ? 'L' : 'M'}${xOf(tau).toFixed(1)},${(mid - v * (PANELS.sounds / 2 - 3)).toFixed(1)}`;
    }

    const xTicks: number[] = [];
    const every = (PW / d.P) * 0.1 < 26 ? 0.2 : 0.1;
    for (let t = 0; t <= d.P + 1e-9; t += every) xTicks.push(t);
    const pTicks: number[] = [];
    for (let p = 0; p <= pMax; p += 40) pTicks.push(p);

    return {
      xOf,
      height,
      pTop,
      vTop,
      eTop,
      sTop,
      pMax,
      py,
      vMin,
      vMax,
      vy,
      ey,
      xTicks,
      pTicks,
      ao: path((s) => s.pao, py),
      lv: path((s) => s.plv, py),
      la: path((s) => s.pla, py),
      vol: path((s) => s.vlv, vy),
      ecg: path((s) => s.ecg, ey),
      sounds,
      closures,
    };
  }, [d, beat, PW]);

  useClockCursor(clock, (t) => {
    cursor.current?.setAttribute('transform', `translate(${g.xOf(d.tauOf(t)).toFixed(1)} 0)`);
  });

  const tauAt = (e: ReactPointerEvent<SVGSVGElement>) => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    return Math.min(d.P - 1e-6, Math.max(0, ((x - L) / PW) * d.P));
  };
  const hoverSample = hover === null ? null : d.ordered[Math.min(d.ordered.length - 1, Math.round(hover / SAMPLE_DT))]!;

  return (
    <figure ref={place} className="relative">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-pearl-2" aria-hidden>
        <LegendLine color={SERIES.aorta} label="Pressione aortica" />
        <LegendLine color={SERIES.lv} label="Ventricolo sinistro" />
        <LegendLine color={SERIES.la} label="Atrio sinistro" />
      </div>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${g.height}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={`Diagramma di Wiggers di un battito a ${fmt(beat.metrics.hr)} bpm: pressioni aortica, ventricolare e atriale sinistre, volume del ventricolo sinistro, ECG e toni cardiaci. Trascina per spostarti nel ciclo.`}
        onPointerMove={(e) => {
          const tau = tauAt(e);
          setHover(tau);
          if (dragging.current) onScrub?.(d.tOf(tau));
        }}
        onPointerLeave={() => setHover(null)}
        // A finger that comes down may be about to scroll the page: it moves the heart once it slides along the cycle, or is lifted in place.
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.pointerType !== 'touch') onScrub?.(d.tOf(tauAt(e)));
        }}
        onPointerUp={(e) => {
          if (e.pointerType === 'touch') onScrub?.(d.tOf(tauAt(e)));
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
          setHover(null);
        }}
      >
        {/* Phase bands and numbers */}
        {d.phases.map((p, i) => (
          <g key={`${p.phase}-${i}`}>
            {PHASES.indexOf(p.phase) % 2 === 0 ? (
              <rect x={g.xOf(p.start)} y={TOP - 18} width={Math.max(0, g.xOf(p.end) - g.xOf(p.start))} height={g.height - TOP - 6} fill={INK.band} />
            ) : null}
            {g.xOf(p.end) - g.xOf(p.start) > 12 ? (
              <text x={(g.xOf(p.start) + g.xOf(p.end)) / 2} y={TOP - 6} textAnchor="middle" fontSize="10" fill={INK.axis}>
                {PHASES.indexOf(p.phase) + 1}
                <title>{PHASE_LABELS_IT[p.phase]}</title>
              </text>
            ) : null}
          </g>
        ))}

        {/* Pressure panel */}
        <PanelTitle y={g.pTop + 11} label="Pressioni (mmHg)" />
        {g.pTicks.map((p) => (
          <g key={p}>
            <line x1={L} x2={W - R} y1={g.py(p)} y2={g.py(p)} stroke={INK.grid} />
            <text x={L - 6} y={g.py(p) + 3.5} textAnchor="end" fontSize="10" fill={INK.axis}>
              {p}
            </text>
          </g>
        ))}
        {d.events
          .filter((e) => EVENT_LABELS[e.type])
          .map((e, i) => (
            <g key={`${e.type}-${i}`}>
              <line x1={g.xOf(e.tau)} x2={g.xOf(e.tau)} y1={g.pTop + 14} y2={g.sTop + PANELS.sounds} stroke="rgb(234 243 250 / 0.22)" strokeDasharray="2 3" />
              <text x={g.xOf(e.tau) + 3} y={g.pTop + 22} fontSize="9.5" fill={INK.title}>
                {EVENT_LABELS[e.type]!.short}
                <title>{EVENT_LABELS[e.type]!.long}</title>
              </text>
            </g>
          ))}
        <path d={g.la} fill="none" stroke={SERIES.la} strokeWidth="2" strokeLinejoin="round" />
        <path d={g.ao} fill="none" stroke={SERIES.aorta} strokeWidth="2" strokeLinejoin="round" />
        <path d={g.lv} fill="none" stroke={SERIES.lv} strokeWidth="2" strokeLinejoin="round" />

        {/* LV volume */}
        <PanelTitle y={g.vTop + 2} label="Volume ventricolare sinistro (mL)" />
        {[g.vMin, g.vMax].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={g.vy(v)} y2={g.vy(v)} stroke={INK.grid} />
            <text x={L - 6} y={g.vy(v) + 3.5} textAnchor="end" fontSize="10" fill={INK.axis}>
              {v}
            </text>
          </g>
        ))}
        <path d={g.vol} fill="none" stroke={SERIES.lv} strokeWidth="2" strokeLinejoin="round" />

        {/* ECG */}
        <PanelTitle y={g.eTop + 2} label="ECG sintetico (derivazione II, mV)" />
        <line x1={L} x2={W - R} y1={g.ey(0)} y2={g.ey(0)} stroke={INK.grid} />
        <text x={L - 6} y={g.ey(0) + 3.5} textAnchor="end" fontSize="10" fill={INK.axis}>
          0
        </text>
        <path d={g.ecg} fill="none" stroke={INK.ecg} strokeWidth="1.6" strokeLinejoin="round" />

        {/* Heart sounds */}
        <PanelTitle y={g.sTop + 2} label="Toni cardiaci (tempi dal modello, forma schematica)" />
        <path d={g.sounds} fill="none" stroke={INK.axis} strokeWidth="1.2" />
        {g.closures.map((e) => (
          <text key={e.type} x={g.xOf(e.tau) + 4} y={g.sTop + PANELS.sounds - 2} fontSize="10" fill={INK.title}>
            {e.type === 's1' ? 'S1' : 'S2'}
          </text>
        ))}

        {/* Time axis */}
        {g.xTicks.map((t, i) => (
          <text key={t} x={g.xOf(t)} y={g.height - 8} textAnchor="middle" fontSize="10" fill={INK.axis}>
            {i ? fmt(t, 1) : '0 s'}
          </text>
        ))}

        {/* Hover crosshair */}
        {hover !== null ? <line x1={g.xOf(hover)} x2={g.xOf(hover)} y1={TOP - 18} y2={g.height - 22} stroke="rgb(234 243 250 / 0.35)" /> : null}

        {/* Clock cursor */}
        <g ref={cursor}>
          <line x1={0} x2={0} y1={TOP - 18} y2={g.height - 22} stroke="#58d5e8" strokeWidth="1.5" />
          <circle cx={0} cy={TOP - 18} r={3} fill="#58d5e8" />
        </g>
      </svg>
      {hover !== null && hoverSample ? (
        <div
          className="pointer-events-none absolute top-10 z-10 w-52 rounded-[var(--radius-control)] border border-hairline-strong bg-canvas/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
          style={{ left: `clamp(0px, calc(${((L + (hover / d.P) * PW) / W) * 100}% - 104px), calc(100% - 208px))` }}
        >
          <div className="mb-1 font-medium text-pearl">{PHASE_LABELS_IT[hoverSample.phase]}</div>
          <TipRow color={SERIES.aorta} label="Aorta" value={`${fmt(hoverSample.pao)} mmHg`} />
          <TipRow color={SERIES.lv} label="Ventricolo sinistro" value={`${fmt(hoverSample.plv)} mmHg`} />
          <TipRow color={SERIES.la} label="Atrio sinistro" value={`${fmt(hoverSample.pla)} mmHg`} />
          <TipRow color={SERIES.lv} label="Volume VS" value={`${fmt(hoverSample.vlv)} mL`} />
          <div className="mt-1 text-[11px] text-pearl-3">{fmt(hover * 1000)} ms · clic o trascina per portare qui il cuore</div>
        </div>
      ) : null}
      {table ? <EventsTable beat={beat} display={d} /> : null}
    </figure>
  );
}

function PanelTitle({ y, label }: { y: number; label: string }) {
  return (
    <text x={L} y={y} fontSize="10.5" fill={INK.title} fontWeight={500}>
      {label}
    </text>
  );
}

function LegendLine({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-0.5 w-4 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

function TipRow({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 py-0.5">
      <span className="flex items-center gap-1.5 text-pearl-2">
        <span className="h-0.5 w-3 rounded-full" style={{ background: color }} />
        {label}
      </span>
      <span className="text-pearl">{value}</span>
    </div>
  );
}

/** Accessible table view of the same beat: valve events and phase durations. */
function EventsTable({ beat, display }: { beat: Beat; display: Display }) {
  const rows = display.events.filter((e) => EVENT_LABELS[e.type]);
  return (
    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
      <table className="w-full text-left text-xs">
        <caption className="mb-2 text-left text-pearl-2">Eventi valvolari del cuore sinistro</caption>
        <thead className="text-pearl-3">
          <tr>
            <th className="py-1 font-normal">Evento</th>
            <th className="py-1 text-right font-normal">ms</th>
            <th className="py-1 text-right font-normal">P VS</th>
            <th className="py-1 text-right font-normal">P Ao</th>
            <th className="py-1 text-right font-normal">Vol VS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline text-pearl-2">
          {rows.map((e, i) => {
            const s = beat.samples[Math.min(beat.samples.length - 1, Math.round(e.t / SAMPLE_DT))]!;
            return (
              <tr key={`${e.type}-${i}`}>
                <td className="py-1.5">{EVENT_LABELS[e.type]!.long}</td>
                <td className="py-1.5 text-right">{fmt(e.tau * 1000)}</td>
                <td className="py-1.5 text-right">{fmt(s.plv)}</td>
                <td className="py-1.5 text-right">{fmt(s.pao)}</td>
                <td className="py-1.5 text-right">{fmt(s.vlv)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <table className="w-full text-left text-xs">
        <caption className="mb-2 text-left text-pearl-2">Durata delle fasi</caption>
        <tbody className="divide-y divide-hairline text-pearl-2">
          {PHASES.map((p, i) => (
            <tr key={p}>
              <td className="py-1.5">
                {i + 1}. {PHASE_LABELS_IT[p]}
              </td>
              <td className="py-1.5 text-right">{fmt((beat.metrics.phaseDurations[p] ?? 0) * 1000)} ms</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ───────────── Pressure–volume loop ───────────── */

const PV = { w: 340, h: 280, l: 44, r: 14, t: 16, b: 34 };

export function PVLoop({ beat, clock }: { beat: Beat; clock: BeatClock }) {
  const dot = useRef<SVGGElement>(null);
  const g = useMemo(() => {
    const s = beat.samples;
    const vMaxData = Math.max(...s.map((x) => x.vlv));
    const pMaxData = Math.max(...s.map((x) => x.plv));
    const xMax = niceCeil(vMaxData + 20, 20);
    const yMax = Math.max(140, niceCeil(pMaxData * 1.12, 20));
    const x = (v: number) => r1(PV.l + (v / xMax) * (PV.w - PV.l - PV.r));
    const y = (p: number) => r1(PV.t + (1 - p / yMax) * (PV.h - PV.t - PV.b));
    const loop = s.map((p, i) => `${i ? 'L' : 'M'}${x(p.vlv).toFixed(1)},${y(p.plv).toFixed(1)}`).join('') + 'Z';
    const { emax, emin, v0 } = beat.params.lv;
    const espvrEnd = Math.min(xMax, v0 + yMax / emax);
    const corners = beat.events
      .filter((e) => e.type === 'mitral_close' || e.type === 'aortic_open' || e.type === 'aortic_close' || e.type === 'mitral_open')
      .map((e) => {
        const p = s[Math.min(s.length - 1, Math.round(e.t / SAMPLE_DT))]!;
        return { type: e.type, x: x(p.vlv), y: y(p.plv) };
      });
    const xTicks: number[] = [];
    for (let v = 0; v <= xMax; v += 40) xTicks.push(v);
    const yTicks: number[] = [];
    for (let p = 0; p <= yMax; p += 40) yTicks.push(p);
    return {
      x,
      y,
      loop,
      xTicks,
      yTicks,
      espvr: { x1: x(v0), y1: y(0), x2: x(espvrEnd), y2: y(emax * (espvrEnd - v0)) },
      edpvr: { x1: x(v0), y1: y(0), x2: x(xMax), y2: y(Math.min(yMax, emin * (xMax - v0))) },
      corners,
      emax,
      edv: beat.metrics.edv,
      esv: beat.metrics.esv,
    };
  }, [beat]);

  useClockCursor(clock, (t) => {
    const s = beat.samples[Math.min(beat.samples.length - 1, Math.max(0, Math.floor(t / SAMPLE_DT)))]!;
    dot.current?.setAttribute('transform', `translate(${g.x(s.vlv).toFixed(1)} ${g.y(s.plv).toFixed(1)})`);
  });

  const svY = g.y(0) - 12;
  return (
    <figure>
      <svg
        viewBox={`0 0 ${PV.w} ${PV.h}`}
        className="w-full"
        role="img"
        aria-label={`Loop pressione-volume del ventricolo sinistro: volume telediastolico ${fmt(g.edv)} mL, telesistolico ${fmt(g.esv)} mL, gittata sistolica ${fmt(g.edv - g.esv)} mL.`}
      >
        {g.yTicks.map((p) => (
          <g key={`y${p}`}>
            <line x1={PV.l} x2={PV.w - PV.r} y1={g.y(p)} y2={g.y(p)} stroke={INK.grid} />
            <text x={PV.l - 6} y={g.y(p) + 3.5} textAnchor="end" fontSize="10" fill={INK.axis}>
              {p}
            </text>
          </g>
        ))}
        {g.xTicks.map((v) => (
          <text key={`x${v}`} x={g.x(v)} y={PV.h - PV.b + 14} textAnchor="middle" fontSize="10" fill={INK.axis}>
            {v}
          </text>
        ))}
        <text x={PV.w - PV.r} y={PV.h - 4} textAnchor="end" fontSize="10" fill={INK.axis}>
          Volume VS (mL)
        </text>
        <text x={PV.l} y={PV.t - 4} fontSize="10" fill={INK.axis}>
          Pressione VS (mmHg)
        </text>

        <line {...g.espvr} stroke={INK.title} strokeOpacity="0.55" strokeDasharray="4 4" />
        <text x={g.espvr.x2 - 4} y={g.espvr.y2 + 12} textAnchor="end" fontSize="9.5" fill={INK.title}>
          ESPVR · Emax {fmt(g.emax, 1)}
        </text>
        <line {...g.edpvr} stroke={INK.title} strokeOpacity="0.4" strokeDasharray="2 4" />
        <text x={g.edpvr.x2} y={g.edpvr.y2 - 6} textAnchor="end" fontSize="9.5" fill={INK.axis}>
          EDPVR
        </text>

        <path d={g.loop} fill={SERIES.lv} fillOpacity="0.1" stroke={SERIES.lv} strokeWidth="2" strokeLinejoin="round" />
        {g.corners.map((c, i) => (
          <g key={`${c.type}-${i}`}>
            <circle cx={c.x} cy={c.y} r={3} fill="#152337" stroke={INK.title} strokeWidth="1.2" />
            <text
              x={c.x + (c.type === 'mitral_close' || c.type === 'aortic_open' ? 6 : -6)}
              y={c.y + (c.type === 'aortic_open' || c.type === 'aortic_close' ? -5 : 12)}
              textAnchor={c.type === 'mitral_close' || c.type === 'aortic_open' ? 'start' : 'end'}
              fontSize="9.5"
              fill={INK.title}
            >
              {EVENT_LABELS[c.type]!.short}
              <title>{EVENT_LABELS[c.type]!.long}</title>
            </text>
          </g>
        ))}

        {/* Stroke volume bracket */}
        <line x1={g.x(g.esv)} x2={g.x(g.edv)} y1={svY} y2={svY} stroke={INK.axis} />
        <line x1={g.x(g.esv)} x2={g.x(g.esv)} y1={svY - 3} y2={svY + 3} stroke={INK.axis} />
        <line x1={g.x(g.edv)} x2={g.x(g.edv)} y1={svY - 3} y2={svY + 3} stroke={INK.axis} />
        <text x={(g.x(g.esv) + g.x(g.edv)) / 2} y={svY - 4} textAnchor="middle" fontSize="9.5" fill={INK.title}>
          GS {fmt(g.edv - g.esv)} mL
        </text>

        <g ref={dot}>
          <circle r={7} fill="#58d5e8" fillOpacity="0.18" />
          <circle r={3.6} fill="#58d5e8" stroke="#080d16" strokeWidth="1.2" />
        </g>
      </svg>
      <figcaption className="mt-1 text-xs text-pearl-3">
        L’area del loop è il lavoro sistolico. CM, AA, CA e AM sono chiusura e apertura di mitrale e valvola aortica; nel modello la
        relazione passiva (EDPVR) è lineare.
      </figcaption>
    </figure>
  );
}

/* ───────────── Metrics against reference ranges ───────────── */

const METRICS: { key: keyof typeof REFERENCE_RANGES | 'hr'; label: string; unit: string; digits?: number; scale?: number }[] = [
  { key: 'hr', label: 'Frequenza cardiaca', unit: 'bpm' },
  { key: 'edv', label: 'Volume telediastolico', unit: 'mL' },
  { key: 'esv', label: 'Volume telesistolico', unit: 'mL' },
  { key: 'sv', label: 'Gittata sistolica', unit: 'mL' },
  { key: 'ef', label: 'Frazione di eiezione', unit: '%', scale: 100 },
  { key: 'co', label: 'Gittata cardiaca', unit: 'L/min', digits: 1 },
  { key: 'aorticSystolic', label: 'Pressione aortica sistolica', unit: 'mmHg' },
  { key: 'aorticDiastolic', label: 'Pressione aortica diastolica', unit: 'mmHg' },
  { key: 'map', label: 'Pressione arteriosa media', unit: 'mmHg' },
  { key: 'lvedp', label: 'Pressione telediastolica VS', unit: 'mmHg' },
];

export function BeatMetricsPanel({ beat, compareTo }: { beat: Beat; compareTo?: Beat | null }) {
  const m = beat.metrics as unknown as Record<string, number>;
  const base = compareTo?.metrics as unknown as Record<string, number> | undefined;
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-pearl-3">
        <tr>
          <th className="pb-2 font-normal">Grandezza</th>
          <th className="pb-2 text-right font-normal">Valore</th>
          <th className="hidden pb-2 text-right font-normal sm:table-cell">Riferimento</th>
          <th className="pb-2 text-right font-normal">Stato</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-hairline">
        {METRICS.map((row) => {
          const scale = row.scale ?? 1;
          const value = (m[row.key] ?? 0) * scale;
          const range = row.key === 'hr' ? null : REFERENCE_RANGES[row.key];
          const lo = range ? range[0] * scale : null;
          const hi = range ? range[1] * scale : null;
          const status = lo === null || hi === null ? null : value < lo ? 'low' : value > hi ? 'high' : 'ok';
          const delta = base ? value - (base[row.key] ?? 0) * scale : 0;
          return (
            <tr key={row.key}>
              <td className="py-2 pr-2 text-pearl-2">{row.label}</td>
              <td className="py-2 text-right text-pearl">
                {fmt(value, row.digits ?? 0)} <span className="text-xs text-pearl-3">{row.unit}</span>
                {base && Math.abs(delta) >= (row.digits ? 0.05 : 0.5) ? (
                  <span className="ml-1.5 text-xs text-pearl-3">
                    ({delta > 0 ? '+' : '−'}
                    {fmt(Math.abs(delta), row.digits ?? 0)})
                  </span>
                ) : null}
              </td>
              <td className="hidden py-2 text-right text-xs text-pearl-3 sm:table-cell">
                {lo !== null && hi !== null ? `${fmt(lo, row.digits ?? 0)}–${fmt(hi, row.digits ?? 0)}` : '—'}
              </td>
              <td className="py-2 text-right text-xs">
                {status === 'ok' ? (
                  <span className="inline-flex items-center gap-1 text-ok">
                    <Check className="size-3.5" aria-hidden /> nella norma
                  </span>
                ) : status === 'high' ? (
                  <span className="inline-flex items-center gap-1 text-warn">
                    <ArrowUp className="size-3.5" aria-hidden /> sopra
                  </span>
                ) : status === 'low' ? (
                  <span className="inline-flex items-center gap-1 text-warn">
                    <ArrowDown className="size-3.5" aria-hidden /> sotto
                  </span>
                ) : (
                  <span className="text-pearl-3">—</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
