import { PHASES, runToSteadyState, type BeatMetrics, type CardioParams, type CardioParamsPatch, type Phase, type Sample } from '@medstudy/physio';

/** Sampling step of the recorded beat, s. */
export const SAMPLE_DT = 0.002;

export interface BeatEvent {
  type: 'mitral_close' | 'aortic_open' | 'aortic_close' | 'mitral_open' | 'tricuspid_close' | 'tricuspid_open' | 'pulmonary_open' | 'pulmonary_close';
  t: number;
}

export interface Beat {
  samples: Sample[];
  /** Duration of the recorded beat, s. */
  period: number;
  metrics: BeatMetrics;
  params: CardioParams;
  /** Contiguous phase intervals in time order (a phase can appear twice when the beat wraps). */
  phases: { phase: Phase; start: number; end: number }[];
  events: BeatEvent[];
  range: { pMax: number; vMin: number; vMax: number; ecgMin: number; ecgMax: number };
  /** Time-averaged chamber volumes, used as the "rest" size of the 3D chambers. */
  meanVolume: { lv: number; rv: number; la: number; ra: number };
}

const VALVE_EVENTS: { key: keyof Sample['valves']; open: BeatEvent['type']; close: BeatEvent['type'] }[] = [
  { key: 'mitral', open: 'mitral_open', close: 'mitral_close' },
  { key: 'aortic', open: 'aortic_open', close: 'aortic_close' },
  { key: 'tricuspid', open: 'tricuspid_open', close: 'tricuspid_close' },
  { key: 'pulmonary', open: 'pulmonary_open', close: 'pulmonary_close' },
];

/**
 * Run the teaching model to steady state and record one beat. Deterministic:
 * the same patch always gives the same beat (≈100–200 ms on a laptop).
 */
export function computeBeat(patch: CardioParamsPatch = {}): Beat {
  const r = runToSteadyState(patch, { sampleEvery: SAMPLE_DT });
  const samples = r.beatSamples;
  const period = samples.length * SAMPLE_DT;
  const phases: Beat['phases'] = [];
  const events: BeatEvent[] = [];
  let pMax = 0;
  let vMin = Infinity;
  let vMax = 0;
  let ecgMin = Infinity;
  let ecgMax = -Infinity;
  const sum = { lv: 0, rv: 0, la: 0, ra: 0 };
  samples.forEach((s, i) => {
    const t = i * SAMPLE_DT;
    const last = phases[phases.length - 1];
    if (!last || last.phase !== s.phase) {
      if (last) last.end = t;
      phases.push({ phase: s.phase, start: t, end: period });
    }
    if (i > 0) {
      const prev = samples[i - 1]!;
      for (const v of VALVE_EVENTS) {
        if (!prev.valves[v.key] && s.valves[v.key]) events.push({ type: v.open, t });
        if (prev.valves[v.key] && !s.valves[v.key]) events.push({ type: v.close, t });
      }
    }
    pMax = Math.max(pMax, s.plv, s.pao, s.pla);
    vMin = Math.min(vMin, s.vlv);
    vMax = Math.max(vMax, s.vlv);
    ecgMin = Math.min(ecgMin, s.ecg);
    ecgMax = Math.max(ecgMax, s.ecg);
    sum.lv += s.vlv;
    sum.rv += s.vrv;
    sum.la += s.vla;
    sum.ra += s.vra;
  });
  const n = Math.max(1, samples.length);
  // Drop valve chatter: an opening and a closing of the same valve less than 12 ms apart.
  const kept = events.filter((e, i) => {
    const valve = e.type.split('_')[0];
    return !events.some((o, j) => j !== i && o.type.split('_')[0] === valve && o.type !== e.type && Math.abs(o.t - e.t) < 0.012);
  });
  return {
    samples,
    period,
    metrics: r.metrics,
    params: r.sim.params,
    phases,
    events: kept,
    range: { pMax, vMin, vMax, ecgMin, ecgMax },
    meanVolume: { lv: sum.lv / n, rv: sum.rv / n, la: sum.la / n, ra: sum.ra / n },
  };
}

export function sampleAt(beat: Beat, t: number): Sample {
  const i = Math.min(beat.samples.length - 1, Math.max(0, Math.floor(t / SAMPLE_DT)));
  return beat.samples[i]!;
}

/** First instant of a phase in the recorded beat (the longest interval if it wraps). */
export function phaseStart(beat: Beat, phase: Phase): number {
  const intervals = beat.phases.filter((p) => p.phase === phase).sort((a, b) => b.end - b.start - (a.end - a.start));
  return intervals[0]?.start ?? 0;
}

export { PHASES };

/**
 * The two heart sounds of the beat: S1 at the mitral closure that opens
 * ventricular systole, S2 at the aortic closure that ends it. Other closures
 * (e.g. a premature diastolic mitral closure) make no sound here.
 */
export function heartSoundTimes(beat: Beat): { s1: number | null; s2: number | null } {
  const P = beat.period;
  const dist = (a: number, b: number) => Math.min(Math.abs(a - b), P - Math.abs(a - b));
  const nearest = (type: BeatEvent['type'], to: number) =>
    beat.events.filter((e) => e.type === type).sort((a, b) => dist(a.t, to) - dist(b.t, to))[0]?.t ?? null;
  return { s1: nearest('mitral_close', phaseStart(beat, 'isovolumetric_contraction')), s2: nearest('aortic_close', phaseStart(beat, 'isovolumetric_relaxation')) };
}
