'use client';

import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { BellRing } from 'lucide-react';
import { beatTiming } from '@medstudy/sim/ecg12';
import {
  RHYTHM_LABELS,
  RHYTHM_TAGS,
  beatPatternOf,
  caseBeats,
  caseTrace,
  type CaseBeat,
  type CaseEcgOptions,
} from '@medstudy/sim/case-ecg';
import type { Rhythm, Vitals } from '@medstudy/sim';
import { cx } from '@/components/ui';

/**
 * Bedside monitor: lead II and a pulse wave swept left to right as on a real
 * monitor, numerics on the right. The ECG comes from the synthetic 12-lead
 * generator (packages/sim/src/ecg12.ts); the pulse wave is an illustrative
 * shape timed on the same beats, smaller after a premature beat (less filling).
 */

const FS = 250;
/** Sweep speed, CSS px per second (a real monitor sweeps at 25 mm/s). */
const PX_PER_S = 110;
const GAP_PX = 14;

export const MONITOR_COLORS = { ecg: '#4fe3a1', pleth: '#58d5e8', nibp: '#ff8a7a', resp: '#f2c14e' } as const;

/** Didactic alarm limits, close to common adult monitor defaults. */
const ALARMS = {
  hr: (v: Vitals) => v.hr > 120 || v.hr < 50,
  nibp: (v: Vitals) => v.sbp < 90 || v.sbp > 180,
  spo2: (v: Vitals) => v.spo2 < 90,
  rr: (v: Vitals) => v.rr > 24 || v.rr < 8,
};

interface Loop {
  ecg: Float32Array;
  pleth: Float32Array;
  seconds: number;
  /** R-peak times inside the loop, s. */
  rPeaks: number[];
}

function plethShape(x: number): number {
  if (x < 0 || x > 1.4) return 0;
  const wave = (1 - Math.exp(-x / 0.045)) * Math.exp(-x / 0.24) * 1.7;
  const notch = 0.14 * Math.exp(-((x - 0.32) ** 2) / (2 * 0.035 ** 2));
  return wave + notch;
}

/**
 * Pulse-wave size of a beat: smaller after a premature beat, and in atrial
 * fibrillation smaller after a short R–R interval (less diastolic filling).
 * Illustrative, not a model; a regular rhythm gives every normal beat 1.
 */
function plethGain(b: CaseBeat, meanRr: number): number {
  if (b.pvc) return 0.45;
  return Math.min(1.2, Math.max(0.35, 0.4 + 0.6 * (b.rr / meanRr)));
}

/** Seconds before a QRS onset where an irregular loop is cut: fibrillatory baseline, no P wave to split. */
const CUT_BEFORE_QRS = 0.09;

/**
 * A seamless loop. A regular rhythm repeats exactly, so the loop is a whole
 * number of beat patterns, generated with lead-in beats so it starts in steady
 * state. Atrial fibrillation never repeats: the loop runs from just before
 * one QRS to just before another, about ten seconds later.
 */
function buildLoop(profile: string, hr: number, rhythm: Rhythm): Loop {
  const { rr } = beatTiming(hr);
  const pattern = beatPatternOf(rhythm);
  let opts: CaseEcgOptions;
  let from: number;
  let to: number;
  if (pattern === null) {
    const leadIn = 2;
    opts = { rhythm, profile, hr, seconds: leadIn + 14, sampleRate: FS, startAt: 0.25 };
    const beats = caseBeats(opts);
    const first = beats.find((b) => b.at >= leadIn)!;
    const last = beats.find((b) => b.at >= first.at + 10)!;
    from = first.at - CUT_BEFORE_QRS;
    to = last.at - CUT_BEFORE_QRS;
  } else {
    const loopBeats = pattern * Math.max(1, Math.ceil(8 / pattern));
    from = pattern * Math.ceil(2 / pattern) * rr;
    to = from + loopBeats * rr;
    opts = { rhythm, profile, hr, seconds: to + 2 * rr, sampleRate: FS, startAt: 0.25 };
  }
  const full = caseTrace('II', opts);
  const beats = caseBeats(opts);
  const seconds = to - from;
  const start = Math.round(from * FS);
  const n = Math.round(seconds * FS);
  const ecg = full.slice(start, start + n);
  const pleth = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = (start + i) / FS;
    let v = 0;
    for (const b of beats) {
      const x = t - (b.at + 0.03 + 0.2);
      if (x < -0.01 || x > 1.4) continue;
      v += plethGain(b, rr) * plethShape(x);
    }
    pleth[i] = v;
  }
  const rPeaks = beats.map((b) => b.at + 0.03 - from).filter((t) => t >= 0 && t < seconds);
  return { ecg, pleth, seconds, rPeaks };
}

/* ── Sound: created on a user gesture (browsers block audio before one). ── */

let audio: AudioContext | null = null;

export function enableMonitorSound(on: boolean) {
  if (typeof window === 'undefined') return;
  if (on) {
    audio ??= new AudioContext();
    void audio.resume();
  } else void audio?.suspend();
}

/** Pulse-oximeter beep: the pitch falls with the saturation, as on real monitors. */
function beep(spo2: number) {
  if (!audio || audio.state !== 'running') return;
  const now = audio.currentTime;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = 'sine';
  o.frequency.value = 300 + Math.max(0, spo2 - 70) * 16;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.07, now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
  o.connect(g).connect(audio.destination);
  o.start(now);
  o.stop(now + 0.12);
}

/* ─────────────────────────────── Drawing ─────────────────────────────── */

interface Bands {
  w: number;
  h: number;
  ecgMid: number;
  ecgScale: number;
  plethBase: number;
  plethScale: number;
}

function bandsFor(w: number, h: number): Bands {
  const ecgH = h * 0.6;
  return { w, h, ecgMid: ecgH * 0.64, ecgScale: ecgH / 2.5, plethBase: h - 10, plethScale: (h - ecgH - 22) / 1.2 };
}

function sample(buf: Float32Array, loop: Loop, t: number): number {
  const i = Math.floor((((t % loop.seconds) + loop.seconds) % loop.seconds) * FS);
  return buf[Math.min(buf.length - 1, i)] ?? 0;
}

export function BedsideMonitor({
  vitals,
  rhythm,
  profile,
  frozen = false,
  sound = false,
  delta,
  className,
}: {
  vitals: Vitals;
  rhythm: Rhythm;
  /** ECG profile for lead II. */
  profile: string;
  /** Stop the sweep (case over). */
  frozen?: boolean;
  sound?: boolean;
  /** Last change of each vital, shown next to the value for a few seconds. */
  delta?: { key: number; values: Partial<Vitals> } | null;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loop = useMemo(() => buildLoop(profile, vitals.hr, rhythm), [profile, vitals.hr, rhythm]);
  const live = useRef({ loop, spo2: vitals.spo2, sound });
  /** Redraws the whole strip at once (frozen or reduced motion), set by the drawing effect. */
  const redrawStatic = useRef<(() => void) | null>(null);
  useEffect(() => {
    live.current = { loop, spo2: vitals.spo2, sound };
    redrawStatic.current?.();
  }, [loop, vitals.spo2, sound]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let bands = bandsFor(1, 1);
    let dpr = 1;
    let lastPx = -1;
    let prev = { ecg: 0, pleth: 0 };
    let raf = 0;
    const t0 = performance.now() / 1000;

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      bands = bandsFor(w, h);
      lastPx = -1;
    };

    const yEcg = (v: number) => bands.ecgMid - v * bands.ecgScale;
    const yPleth = (v: number) => bands.plethBase - v * bands.plethScale;

    const segment = (color: string, x0: number, y0: number, x1: number, y1: number) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };

    /** Draws columns up to absolute pixel `px` (the sweep position since t0). */
    const drawTo = (px: number) => {
      const { loop: lp, spo2, sound: snd } = live.current;
      const w = Math.max(1, Math.floor(bands.w));
      if (lastPx < 0 || px - lastPx > w) lastPx = px - Math.min(w, px);
      ctx.lineWidth = 1.7;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowBlur = 6;
      for (let p = lastPx + 1; p <= px; p++) {
        const col = p % w;
        const t = p / PX_PER_S;
        const ecg = yEcg(sample(lp.ecg, lp, t));
        const pleth = yPleth(sample(lp.pleth, lp, t));
        if (col === 0) {
          prev = { ecg, pleth };
          continue;
        }
        ctx.clearRect(col, 0, GAP_PX, bands.h);
        if (col + GAP_PX > w) ctx.clearRect(0, 0, col + GAP_PX - w, bands.h);
        ctx.shadowColor = `${MONITOR_COLORS.ecg}99`;
        segment(MONITOR_COLORS.ecg, col - 1, prev.ecg, col, ecg);
        ctx.shadowColor = `${MONITOR_COLORS.pleth}88`;
        segment(MONITOR_COLORS.pleth, col - 1, prev.pleth, col, pleth);
        prev = { ecg, pleth };
        if (snd) {
          const t1 = ((t % lp.seconds) + lp.seconds) % lp.seconds;
          const t0p = t1 - 1 / PX_PER_S;
          if (lp.rPeaks.some((r) => r > t0p && r <= t1)) beep(spo2);
        }
      }
      lastPx = px;
    };

    const frame = () => {
      const t = performance.now() / 1000 - t0;
      drawTo(Math.floor(t * PX_PER_S));
      raf = requestAnimationFrame(frame);
    };

    const still = reduced || frozen;
    const drawStill = () => {
      resize();
      drawTo(Math.max(1, Math.floor(bands.w)) - GAP_PX - 1);
    };
    redrawStatic.current = still ? drawStill : null;
    const ro = new ResizeObserver(() => (still ? drawStill() : resize()));
    ro.observe(wrap);
    if (still) drawStill();
    else {
      resize();
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      redrawStatic.current = null;
    };
  }, [frozen]);

  const map = Math.round(vitals.dbp + (vitals.sbp - vitals.dbp) / 3);
  return (
    <div
      className={cx(
        'overflow-hidden rounded-[var(--radius-panel)] border border-hairline-strong bg-[#03070c] shadow-[inset_0_0_60px_rgb(0_0_0/0.6)]',
        className,
      )}
      role="group"
      aria-label="Monitor del paziente"
    >
      <div className="flex flex-col md:flex-row">
        <div className="relative flex min-w-0 flex-1 flex-col border-b border-white/5 md:border-r md:border-b-0">
          <div ref={wrapRef} className="relative h-36 w-full sm:h-44 md:h-auto md:min-h-44 md:flex-1">
            <canvas ref={canvasRef} className="absolute inset-0" aria-hidden />
          </div>
          <span
            className="tabular absolute top-2 left-3 text-[10px] tracking-wider"
            style={{ color: MONITOR_COLORS.ecg }}
          >
            II · ×1 · 25 mm/s
            {RHYTHM_TAGS[rhythm] ? (
              <abbr
                title={RHYTHM_LABELS[rhythm]}
                className="ml-2 rounded bg-white/10 px-1 py-px font-semibold no-underline"
              >
                {RHYTHM_TAGS[rhythm]}
              </abbr>
            ) : null}
          </span>
          <span
            className="tabular absolute top-[61%] left-3 text-[10px] tracking-wider"
            style={{ color: MONITOR_COLORS.pleth }}
          >
            PLETH
          </span>
          {frozen ? (
            <span className="tabular absolute top-2 right-3 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-pearl-2">
              IN PAUSA
            </span>
          ) : null}
        </div>
        <dl className="grid grid-cols-3 gap-px bg-white/5 md:w-60 md:grid-cols-2">
          <Numeric
            label="FC"
            unit="bpm"
            color={MONITOR_COLORS.ecg}
            alarm={ALARMS.hr(vitals)}
            delta={delta?.values.hr}
            dkey={delta?.key}
          >
            {Math.round(vitals.hr)}
          </Numeric>
          <Numeric
            label="SpO₂"
            unit="%"
            color={MONITOR_COLORS.pleth}
            alarm={ALARMS.spo2(vitals)}
            delta={delta?.values.spo2}
            dkey={delta?.key}
          >
            {Math.round(vitals.spo2)}
          </Numeric>
          <Numeric
            label="PA non invasiva"
            unit={`mmHg · media ${map}`}
            color={MONITOR_COLORS.nibp}
            alarm={ALARMS.nibp(vitals)}
            delta={delta?.values.sbp}
            dkey={delta?.key}
            wide
          >
            {Math.round(vitals.sbp)}/{Math.round(vitals.dbp)}
          </Numeric>
          <Numeric
            label="FR"
            unit="atti/min"
            color={MONITOR_COLORS.resp}
            alarm={ALARMS.rr(vitals)}
            delta={delta?.values.rr}
            dkey={delta?.key}
          >
            {Math.round(vitals.rr)}
          </Numeric>
          <Numeric label="Temp." unit="°C" color="#d7e2ec">
            {vitals.temp.toFixed(1).replace('.', ',')}
          </Numeric>
          <Numeric
            label="Dolore"
            unit="su 10 (scala numerica riferita dal paziente)"
            color="#d7e2ec"
            delta={delta?.values.pain}
            dkey={delta?.key}
            wide
          >
            {Math.round(vitals.pain)}
          </Numeric>
        </dl>
      </div>
    </div>
  );
}

function Numeric({
  label,
  unit,
  color,
  alarm,
  delta,
  dkey,
  wide,
  children,
}: {
  label: string;
  unit: string;
  color: string;
  alarm?: boolean;
  delta?: number;
  dkey?: number;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cx('relative bg-[#03070c] px-3 py-2', wide && 'md:col-span-2', alarm && 'bg-critical/10')}>
      <dt className="flex items-center justify-between gap-1 text-[10px] tracking-wider uppercase" style={{ color }}>
        <span>{label}</span>
        {alarm ? (
          <span
            className="inline-flex items-center gap-0.5 text-critical animate-pulse-glow"
            title="Fuori dai limiti d’allarme didattici"
          >
            <BellRing className="size-3" aria-hidden />
            Allarme
          </span>
        ) : null}
      </dt>
      <dd className="mt-0.5 flex items-baseline gap-1.5">
        <span className="tabular text-2xl leading-none font-medium sm:text-[28px]" style={{ color }}>
          {children}
        </span>
        {delta ? (
          <span key={dkey} className="tabular text-[11px] text-pearl-2 animate-rise">
            {delta > 0 ? '+' : '−'}
            {Math.abs(Math.round(delta))}
          </span>
        ) : null}
      </dd>
      <div className="mt-0.5 truncate text-[10px] text-pearl-3">{unit}</div>
    </div>
  );
}
