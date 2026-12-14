/**
 * Cardiac cell: a teaching model of the action potential.
 *
 * This is NOT a published ionic model (Luo–Rudy, ten Tusscher, O'Hara–Rudy)
 * and its parameters are not taken from one. It is a Hodgkin–Huxley-style
 * model written for teaching, with one gated current per phase of the action
 * potential, whose conductances and kinetics were tuned so that the cell
 * reproduces the textbook numbers of a human ventricular myocyte (resting
 * potential about −85 mV, overshoot above +20 mV, plateau, APD90 about 300 ms
 * at 1 Hz, shortening with rate, refractory period). The point is to let a
 * student see WHICH current makes each phase and what happens when one is
 * blocked, not to predict a current density in picoamperes.
 *
 * What it leaves out is listed in `CELL_LIMITS` and shown next to the result.
 */

/** RT/F at 37 °C, mV. */
const RTF = 26.71;

/** Integration step, ms. */
const DT = 0.01;
/** Sampling of the recording the metrics are measured on, ms. */
const FINE = 0.2;

export type CurrentId = 'iNa' | 'iCaL' | 'ito' | 'iKr' | 'iKs' | 'iK1' | 'iF' | 'iKACh' | 'iB';

export interface CellParams {
  /** Myocyte of the working ventricular muscle, or a cell of the sinoatrial node. */
  kind: 'ventricular' | 'pacemaker';
  /** Extracellular potassium, mmol/L (3.0 hypokalaemia · 5.4 normal · 7.0 hyperkalaemia). */
  ko: number;
  /** Intracellular potassium, mmol/L. */
  ki: number;
  /** Extracellular and intracellular sodium, mmol/L. */
  nao: number;
  nai: number;
  /**
   * Fraction of each current that is blocked, 0 (none) to 1 (all): how a drug
   * enters this model. `iF` and the pacemaker currents only matter in the
   * sinoatrial cell.
   */
  block: Partial<Record<CurrentId, number>>;
  /**
   * Sympathetic tone, 1 = resting. Above 1 it increases the calcium and the
   * slow potassium current and, in the pacemaker, the funny current.
   */
  sympathetic: number;
  /** Stimuli per second for the ventricular cell (the pacemaker beats by itself). */
  paceHz: number;
}

export const DEFAULT_CELL: CellParams = {
  kind: 'ventricular',
  ko: 5.4,
  ki: 140,
  nao: 140,
  nai: 10,
  block: {},
  sympathetic: 1,
  paceHz: 1,
};

/** Maximum conductances of the teaching model, in arbitrary units per µF. */
const G = {
  ventricular: { iNa: 9, iCaL: 0.002, ito: 0.022, iKr: 0.0085, iKs: 0.042, iK1: 2.6, iF: 0, iKACh: 0, iB: 0.002 },
  pacemaker: { iNa: 0, iCaL: 0.078, ito: 0.01, iKr: 0.045, iKs: 0.02, iK1: 0.08, iF: 0.018, iKACh: 0.0015, iB: 0.001 },
} as const;

/** Reversal potential of the calcium current in this model (apparent, mV). */
const E_CA = 62;
/** Reversal potential of the funny current (mixed sodium and potassium), mV. */
const E_F = -22;
/** Reversal potential of the background leak, mV. */
const E_B = 0;

const sig = (v: number, half: number, slope: number) => 1 / (1 + Math.exp((half - v) / slope));

/**
 * Kinetics that differ between the two kinds of cell, as a factor on the time
 * constant. The calcium channels of a nodal cell inactivate several times
 * faster than those of the working muscle, which is why the nodal action
 * potential is short and has no plateau.
 */
const KINETICS: Record<'ventricular' | 'pacemaker', Partial<Record<keyof Omit<CellState, 'v'>, number>>> = {
  ventricular: {},
  pacemaker: { f: 0.15, xr: 0.15 },
};

/**
 * Voltage shift of a gate's curves, mV, where the two kinds of cell differ.
 * The calcium channels of a nodal cell open at more negative potentials than
 * those of the working muscle, which is what lets the nodal cell reach
 * threshold from a maximum diastolic potential near −60 mV. The shift also
 * stands in for the T-type calcium current, which this model does not have.
 */
const SHIFT: Record<'ventricular' | 'pacemaker', Partial<Record<keyof Omit<CellState, 'v'>, number>>> = {
  ventricular: {},
  pacemaker: { d: 12 },
};

export interface CellState {
  v: number;
  m: number;
  h: number;
  j: number;
  d: number;
  f: number;
  r: number;
  s: number;
  xr: number;
  xs: number;
  y: number;
}

interface Gate {
  inf: (v: number) => number;
  tau: (v: number) => number;
}

/** Gates, written as steady state and time constant (ms) so each is readable on its own. */
const GATES: Record<keyof Omit<CellState, 'v'>, Gate> = {
  // Fast sodium: activation m (sub-millisecond), fast inactivation h, recovery j.
  m: { inf: (v) => sig(v, -40, 6.2), tau: () => 0.12 },
  h: { inf: (v) => 1 - sig(v, -71, 7.1), tau: (v) => 0.12 + 58 * (1 - sig(v, -45, 6)) },
  j: { inf: (v) => 1 - sig(v, -71, 7.1), tau: (v) => 16 + 170 * (1 - sig(v, -45, 6)) },
  // L-type calcium: activation d, voltage inactivation f (slow: it holds the plateau).
  d: { inf: (v) => sig(v, -9, 6.5), tau: (v) => 2.5 + 7 * Math.exp(-(((v + 28) / 24) ** 2)) },
  f: { inf: (v) => 1 - sig(v, -27, 6.6), tau: (v) => 22 + 340 * sig(v, -20, 8) },
  // Transient outward: fast activation r, inactivation s (phase 1 notch).
  r: { inf: (v) => sig(v, 8, 11), tau: () => 3 },
  s: { inf: (v) => 1 - sig(v, -39, 5.5), tau: (v) => 22 + 130 * (1 - sig(v, -40, 8)) },
  // Delayed rectifiers: rapid (xr, with inward rectification) and slow (xs).
  xr: { inf: (v) => sig(v, -20, 9), tau: (v) => 120 + 480 * Math.exp(-(((v + 15) / 34) ** 2)) },
  xs: { inf: (v) => sig(v, -6, 13), tau: (v) => 320 + 600 * Math.exp(-(((v + 10) / 40) ** 2)) },
  // Funny current of the pacemaker cell: activates on hyperpolarisation.
  y: { inf: (v) => 1 - sig(v, -58, 8), tau: (v) => 180 + 400 * Math.exp(-(((v + 70) / 28) ** 2)) },
};

/**
 * The gate curves and the rectifiers are read from tables rather than
 * recomputed at every step. Each kind of cell gets its own table, so the
 * kinetics and the voltage shifts above are baked in, and `decay` holds
 * exp(-DT/tau) ready for the Rush-Larsen update. This is what makes a whole
 * simulation fast enough to follow a slider.
 */
const V_MIN = -140;
const V_STEP = 0.05;
const V_N = Math.round((60 - V_MIN) / V_STEP) + 1;
const vAt = (i: number) => V_MIN + i * V_STEP;
const vIndex = (v: number) => {
  const i = Math.round((v - V_MIN) / V_STEP);
  return i < 0 ? 0 : i > V_N - 1 ? V_N - 1 : i;
};

type GateKey = keyof Omit<CellState, 'v'>;

interface GateTable {
  inf: Float64Array;
  decay: Float64Array;
}

function buildGateTables(kind: 'ventricular' | 'pacemaker', dt: number): Record<GateKey, GateTable> {
  const out = {} as Record<GateKey, GateTable>;
  for (const k of Object.keys(GATES) as GateKey[]) {
    const gate = GATES[k];
    const shift = SHIFT[kind][k] ?? 0;
    const scale = KINETICS[kind][k] ?? 1;
    const inf = new Float64Array(V_N);
    const decay = new Float64Array(V_N);
    for (let i = 0; i < V_N; i++) {
      const v = vAt(i) + shift;
      inf[i] = gate.inf(v);
      decay[i] = Math.exp(-dt / Math.max(dt, gate.tau(v) * scale));
    }
    out[k] = { inf, decay };
  }
  return out;
}

const GATE_TABLES: Record<'ventricular' | 'pacemaker', Record<GateKey, GateTable>> = {
  ventricular: buildGateTables('ventricular', DT),
  pacemaker: buildGateTables('pacemaker', DT),
};

/** Inward rectification of IKr and IK1: both conduct much less when the cell is depolarised. */
const rectifyKr = (v: number) => 1 / (1 + Math.exp((v + 12) / 24));
const rectifyK1 = (v: number, ek: number) => 1 / (1 + Math.exp((v - ek - 4) / 10));

/** The same two, tabulated: IKr over the potential, IK1 over the distance from E_K. */
const KR_TABLE = Float64Array.from({ length: V_N }, (_, i) => rectifyKr(vAt(i)));
const D_MIN = -80;
const D_N = Math.round((260 - D_MIN) / V_STEP) + 1;
const K1_TABLE = Float64Array.from({ length: D_N }, (_, i) => rectifyK1(D_MIN + i * V_STEP, 0));
const k1At = (v: number, ek: number) => {
  const i = Math.round((v - ek - D_MIN) / V_STEP);
  return K1_TABLE[i < 0 ? 0 : i > D_N - 1 ? D_N - 1 : i]!;
};

export interface Currents {
  iNa: number;
  iCaL: number;
  ito: number;
  iKr: number;
  iKs: number;
  iK1: number;
  iF: number;
  iKACh: number;
  iB: number;
}

export interface Reversals {
  ek: number;
  ena: number;
}

export function reversals(p: CellParams): Reversals {
  return { ek: RTF * Math.log(p.ko / p.ki), ena: RTF * Math.log(p.nao / p.nai) };
}

/** Currents in µA/µF; negative is inward (depolarising). */
export function currents(p: CellParams, st: CellState): Currents {
  const { ek, ena } = reversals(p);
  return currentsAt(p, st, ek, ena, Math.sqrt(p.ko / 5.4));
}

/**
 * The same, with the reversal potentials already worked out, which is how the
 * integrator calls it: nothing here is slower than a table lookup.
 */
function currentsAt(p: CellParams, st: CellState, ek: number, ena: number, krK: number, out?: Currents): Currents {
  const g = G[p.kind];
  const b = p.block;
  const open = (id: CurrentId) => {
    const x = b[id];
    return x === undefined ? 1 : x <= 0 ? 1 : x >= 1 ? 0 : 1 - x;
  };
  // Beta-adrenergic stimulation increases the calcium current and the slow rectifier.
  const beta = Math.max(0, p.sympathetic);
  const v = st.v;
  const ik = v - ek;
  const i = out ?? ({} as Currents);
  i.iNa = g.iNa * open('iNa') * st.m ** 3 * st.h * st.j * (v - ena);
  i.iCaL = g.iCaL * open('iCaL') * (0.6 + 0.4 * beta) * st.d * st.f * (v - E_CA);
  i.ito = g.ito * open('ito') * st.r * st.s * ik;
  i.iKr = g.iKr * open('iKr') * krK * st.xr * KR_TABLE[vIndex(v)]! * ik;
  i.iKs = g.iKs * open('iKs') * (0.1 + 0.9 * beta) * st.xs ** 2 * ik;
  i.iK1 = g.iK1 * open('iK1') * krK * k1At(v, ek) * ik;
  i.iF = g.iF * open('iF') * (0.2 + 0.8 * beta) * st.y * (v - E_F);
  // Vagal tone, which this model represents as a tone below 1, opens the
  // acetylcholine-activated potassium channel of the nodal cell.
  i.iKACh = g.iKACh * open('iKACh') * Math.max(0, 1 - beta) * krK * ik;
  i.iB = g.iB * (v - E_B);
  return i;
}

export const CURRENT_LABELS: Record<CurrentId, string> = {
  iNa: 'I_Na (sodio rapido)',
  iCaL: 'I_CaL (calcio tipo L)',
  ito: 'I_to (uscita transitoria)',
  iKr: 'I_Kr (rettificante ritardata rapida)',
  iKs: 'I_Ks (rettificante ritardata lenta)',
  iK1: 'I_K1 (rettificante entrante)',
  iF: 'I_f (corrente «funny»)',
  iKACh: 'I_K,ACh (potassio attivato dall’acetilcolina)',
  iB: 'corrente di fondo',
};

const startState = (p: CellParams): CellState => {
  const v = p.kind === 'pacemaker' ? -60 : -85;
  const at = (k: keyof Omit<CellState, 'v'>) => GATES[k].inf(v + (SHIFT[p.kind][k] ?? 0));
  return {
    v,
    m: at('m'),
    h: at('h'),
    j: at('j'),
    d: at('d'),
    f: at('f'),
    r: at('r'),
    s: at('s'),
    xr: at('xr'),
    xs: at('xs'),
    y: at('y'),
  };
};

/** Stimulus of the ventricular cell: 1 ms, strong enough to bring a resting cell to threshold. */
const STIM = { amplitude: -58, ms: 1 };

const GATE_KEYS = Object.keys(GATES) as GateKey[];
const CURRENT_KEYS = Object.keys(CURRENT_LABELS) as CurrentId[];

/**
 * One integration step, written in place. The potential is advanced explicitly
 * and every gate by the exact (Rush-Larsen) solution of its own first-order
 * equation, read from the table for this kind of cell. A whole simulation is
 * more than a million steps, so nothing is allocated here.
 */
function step(kind: CellParams['kind'], st: CellState, i: Currents, stim: number): void {
  const total = i.iNa + i.iCaL + i.ito + i.iKr + i.iKs + i.iK1 + i.iF + i.iKACh + i.iB + stim;
  const g = GATE_TABLES[kind];
  const at = vIndex(st.v);
  st.v -= total * DT;
  // Written out gate by gate on purpose: looking each one up by name costs
  // more than the arithmetic does, and this loop runs about a million times.
  st.m = relax(st.m, g.m, at);
  st.h = relax(st.h, g.h, at);
  st.j = relax(st.j, g.j, at);
  st.d = relax(st.d, g.d, at);
  st.f = relax(st.f, g.f, at);
  st.r = relax(st.r, g.r, at);
  st.s = relax(st.s, g.s, at);
  st.xr = relax(st.xr, g.xr, at);
  st.xs = relax(st.xs, g.xs, at);
  st.y = relax(st.y, g.y, at);
}

/** One gate, moved towards its steady state by one step. */
function relax(x: number, g: GateTable, at: number): number {
  const inf = g.inf[at]!;
  return inf + (x - inf) * g.decay[at]!;
}

export interface CellTrace {
  /** Sample times, ms, starting at the last stimulus. */
  t: Float32Array;
  v: Float32Array;
  currents: Record<CurrentId, Float32Array>;
  gates: Record<keyof Omit<CellState, 'v'>, Float32Array>;
  metrics: CellMetrics;
}

export interface CellMetrics {
  /** Resting (ventricular) or maximum diastolic (pacemaker) potential, mV. */
  restingVm: number;
  /** Peak of the action potential, mV. */
  peakVm: number;
  /** Amplitude, mV. */
  amplitude: number;
  /** Maximum upstroke velocity, V/s. */
  dvdtMax: number;
  /** Potential at the middle of the plateau, mV (null in a nodal cell, which has none). */
  plateauVm: number | null;
  /** Duration at 50% and 90% repolarisation, ms (null when the cell does not fire). */
  apd50: number | null;
  apd90: number | null;
  /** Effective refractory period, ms: the shortest interval at which a second stimulus still fires. */
  erp: number | null;
  /** Spontaneous rate of the pacemaker cell, beats per minute (null when it does not fire by itself). */
  rate: number | null;
  /** Slope of the diastolic depolarisation of the pacemaker, mV/s. */
  phase4Slope: number | null;
  /** True when the cell fired an action potential. */
  fired: boolean;
}

/** Runs the cell and returns the last beat, sampled every `sample` ms. */
export function simulateCell(params: Partial<CellParams> = {}, sample = 1): CellTrace {
  const p = { ...DEFAULT_CELL, ...params, block: { ...params.block } };
  const period = p.kind === 'pacemaker' ? 2600 : 1000 / Math.min(4, Math.max(0.2, p.paceHz));
  const beats = p.kind === 'pacemaker' ? 4 : 5;
  let st = startState(p);
  // Warm-up beats, so the recorded one starts from the steady state of this rate.
  for (let b = 0; b < beats - 1; b++) st = run(p, st, period, 0, null).state;
  // Metrics are measured on a fine recording: the upstroke lasts about a millisecond.
  const fine = run(p, st, period, FINE, null);
  const m = metricsOf(p, fine, period);
  const rec = sample <= FINE ? fine : run(p, st, period, sample, null);
  return { ...rec.trace, metrics: { ...m, erp: p.kind === 'ventricular' ? erpOf(p, st, period) : null } };
}

interface Run {
  state: CellState;
  trace: Omit<CellTrace, 'metrics'>;
  /** Number of samples written. */
  samples: number;
}

/** One cycle: a stimulus (ventricular) and `period` ms of integration. */
function run(p: CellParams, start: CellState, period: number, sample: number, extra: { at: number } | null): Run {
  const steps = Math.round(period / DT);
  const every = sample > 0 ? Math.max(1, Math.round(sample / DT)) : 0;
  const n = every ? Math.ceil(steps / every) : 0;
  const t = new Float32Array(n);
  const v = new Float32Array(n);
  const cur = Object.fromEntries(
    (Object.keys(CURRENT_LABELS) as CurrentId[]).map((k) => [k, new Float32Array(n)]),
  ) as Record<CurrentId, Float32Array>;
  const gat = Object.fromEntries(
    (Object.keys(GATES) as (keyof Omit<CellState, 'v'>)[]).map((k) => [k, new Float32Array(n)]),
  ) as Record<keyof Omit<CellState, 'v'>, Float32Array>;
  // The reversal potentials do not change during a run, so they are worked out once.
  const { ek, ena } = reversals(p);
  const krK = Math.sqrt(p.ko / 5.4);
  // One state and one set of currents, reused for every step.
  const st: CellState = { ...start };
  const scratch = currentsAt(p, st, ek, ena, krK);
  let k = 0;
  for (let s = 0; s < steps; s++) {
    const ms = s * DT;
    const stimulating =
      p.kind === 'ventricular' && (ms < STIM.ms || (extra !== null && ms >= extra.at && ms < extra.at + STIM.ms));
    const stim = stimulating ? STIM.amplitude : 0;
    const i = currentsAt(p, st, ek, ena, krK, scratch);
    if (every && s % every === 0 && k < n) {
      t[k] = ms;
      v[k] = st.v;
      for (const id of CURRENT_KEYS) cur[id]![k] = i[id];
      for (const id of GATE_KEYS) gat[id]![k] = st[id];
      k++;
    }
    step(p.kind, st, i, stim);
  }
  return { state: { ...st }, trace: { t, v, currents: cur, gates: gat }, samples: k };
}

/**
 * The window one beat is measured over. The ventricular cell is measured over
 * the cycle that was recorded, which begins at its stimulus. The nodal cell
 * beats by itself, so one of its own cycles is measured instead: from one
 * upstroke to the next.
 */
function windowOf(p: CellParams, rec: Run): { from: number; to: number } {
  const n = rec.samples;
  if (p.kind !== 'pacemaker') return { from: 0, to: n };
  const ups = upstrokeIndices(rec, n);
  if (!ups.length) return { from: 0, to: n };
  // Normally one whole cycle, upstroke to upstroke. If the cell is slow enough
  // that only one upstroke was recorded, measure from it to the end instead.
  if (ups.length < 2) return { from: ups[0]!, to: n };
  return { from: ups[ups.length - 2]!, to: ups[ups.length - 1]! };
}

function metricsOf(p: CellParams, rec: Run, period: number): Omit<CellMetrics, 'erp'> {
  const { v, t } = rec.trace;
  const { from, to } = windowOf(p, rec);
  const zero = t[from]!;
  let peak = -Infinity;
  let peakAt = from;
  for (let i = from; i < to; i++)
    if (v[i]! > peak) {
      peak = v[i]!;
      peakAt = i;
    }
  // Resting (or maximum diastolic) potential: the lowest value of the cycle.
  let rest = Infinity;
  for (let i = from; i < to; i++) rest = Math.min(rest, v[i]!);
  const amplitude = peak - rest;
  const fired = amplitude > 60 && peak > -20;
  const dtSample = to - from > 1 ? t[from + 1]! - t[from]! : 1;
  // Upstroke velocity. The nodal upstroke is slow enough to read off the
  // samples; the ventricular one lasts about a millisecond, so it is
  // remeasured by rerunning the beat at the integration step.
  let dvdtMax = 0;
  for (let i = from + 1; i < to; i++) dvdtMax = Math.max(dvdtMax, (v[i]! - v[i - 1]!) / dtSample);
  if (fired && p.kind === 'ventricular') dvdtMax = Math.max(dvdtMax, upstroke(p, rec, period));
  // Repolarisation to a fraction of the amplitude, measured from the start of the beat.
  const apd = (fraction: number): number | null => {
    if (!fired) return null;
    const level = peak - fraction * amplitude;
    // The last crossing of the level, so the phase 1 notch is not mistaken for repolarisation.
    for (let i = to - 1; i > peakAt; i--)
      if (v[i - 1]! > level && v[i]! <= level) return Math.round((t[i]! - zero) * 10) / 10;
    return null;
  };
  const apd90 = apd(0.9);
  const plateauAt = Math.min(to - 1, peakAt + Math.round((0.25 * (apd90 ?? 300)) / dtSample));
  // Only the working myocyte has a plateau to report.
  const plateau = fired && p.kind === 'ventricular' ? v[plateauAt]! : null;
  let rate: number | null = null;
  let slope: number | null = null;
  if (p.kind === 'pacemaker') {
    const ups = upstrokeIndices(rec, rec.samples);
    if (ups.length >= 2) rate = Math.round(60000 / (t[ups[ups.length - 1]!]! - t[ups[ups.length - 2]!]!));
    slope = fired ? phase4(rec, from, to) : null;
  }
  return {
    restingVm: Math.round(rest * 10) / 10,
    peakVm: Math.round(peak * 10) / 10,
    amplitude: Math.round(amplitude * 10) / 10,
    dvdtMax: Math.round(dvdtMax),
    plateauVm: plateau === null ? null : Math.round(plateau * 10) / 10,
    apd50: apd(0.5),
    apd90,
    rate,
    phase4Slope: slope === null ? null : Math.round(slope * 10) / 10,
    fired,
  };
}

/** Upstroke velocity in V/s, from a rerun of the beat at the integration step. */
function upstroke(p: CellParams, rec: Run, period: number): number {
  let best = 0;
  const fine = run(p, startFrom(rec), Math.min(25, period), DT, null);
  for (let i = 1; i < fine.samples; i++) best = Math.max(best, (fine.trace.v[i]! - fine.trace.v[i - 1]!) / DT);
  return best;
}

/** The state the recorded beat started from, reconstructed from its first sample. */
function startFrom(rec: Run): CellState {
  const g = rec.trace.gates;
  return {
    v: rec.trace.v[0]!,
    m: g.m[0]!,
    h: g.h[0]!,
    j: g.j[0]!,
    d: g.d[0]!,
    f: g.f[0]!,
    r: g.r[0]!,
    s: g.s[0]!,
    xr: g.xr[0]!,
    xs: g.xs[0]!,
    y: g.y[0]!,
  };
}

/** Sample indices where the potential crosses -20 mV on the way up. */
function upstrokeIndices(rec: Run, n: number): number[] {
  const { v } = rec.trace;
  const out: number[] = [];
  for (let i = 1; i < n; i++) if (v[i - 1]! < -20 && v[i]! >= -20) out.push(i);
  return out;
}

/** Slope of the diastolic depolarisation, mV/s, from the maximum diastolic potential towards threshold. */
function phase4(rec: Run, from: number, to: number): number | null {
  const { v, t } = rec.trace;
  let minAt = -1;
  let min = Infinity;
  for (let i = from; i < to; i++)
    if (v[i]! < min) {
      min = v[i]!;
      minAt = i;
    }
  if (minAt < 0) return null;
  // From the maximum diastolic potential to the last sample below threshold.
  let endAt = minAt;
  for (let i = minAt; i < to; i++) if (v[i]! <= -45) endAt = i;
  const dt = t[endAt]! - t[minAt]!;
  return dt > 1 ? ((v[endAt]! - v[minAt]!) / dt) * 1000 : null;
}

/**
 * Effective refractory period: the shortest coupling interval at which a
 * second stimulus still produces a propagating upstroke (amplitude over
 * 60 mV). Searched by bisection between 100 and 600 ms.
 */
function erpOf(p: CellParams, start: CellState, period: number): number | null {
  // The stimulus lifts the potential by itself, captured or not, so a capture is
  // judged on what happens once it ends: the cell keeps going up, which only a
  // regenerative sodium current can do. A refractory cell falls back instead.
  const captures = (at: number) => {
    const end = at + STIM.ms;
    const r = run(p, start, Math.min(period, at + 45), 0.2, { at });
    const { v, t } = r.trace;
    let endV: number | null = null;
    let peak = -Infinity;
    for (let i = 0; i < r.samples; i++) {
      if (t[i]! < end) continue;
      endV ??= v[i]!;
      peak = Math.max(peak, v[i]!);
    }
    return endV !== null && peak - endV > 15 && peak > -20;
  };
  const hiLimit = Math.min(600, period - 40);
  const loLimit = 60;
  if (hiLimit <= loLimit || !captures(hiLimit)) return null;
  if (captures(loLimit)) return loLimit;
  let lo = loLimit;
  let hi = hiLimit;
  for (let k = 0; k < 6; k++) {
    const mid = (lo + hi) / 2;
    if (captures(mid)) hi = mid;
    else lo = mid;
  }
  return Math.round(hi);
}

export const CELL_LIMITS = [
  'È un modello didattico a conduttanze: una corrente per ogni fase del potenziale d’azione, con cinetiche scelte per riprodurre i numeri dei libri di testo. Non è un modello ionico pubblicato e non va usato per prevedere densità di corrente.',
  'Non ha pompe né scambiatori. Il potenziale di riposo segue quindi da vicino il potenziale di Nernst del potassio: con potassio extracellulare basso scende più di quanto faccia una cellula reale.',
  'Non calcola il calcio intracellulare, quindi non c’è accoppiamento fra eccitazione e contrazione: il modello dice come cambia il potenziale, non quanto la cellula si accorcia.',
  'La cellula nodale non ha la corrente di calcio di tipo T: al suo posto i canali del calcio si aprono a potenziali più negativi. Il tono autonomo è utilizzabile fra 0,5 e 1,7 circa; fuori da questo intervallo il nodo si ferma o perde il ritmo.',
  'Non ha il canale del potassio sensibile all’ATP, quindi l’ischemia si può solo approssimare con potassio alto e correnti ridotte.',
  'I farmaci agiscono come blocco costante di una frazione di corrente: non c’è dipendenza dall’uso né dal voltaggio, mentre i farmaci reali si legano di più a frequenze alte o a cellule depolarizzate.',
  'Le correnti sono in unità relative per microfarad, non in picoampere: i rapporti fra loro sono realistici, i valori assoluti no.',
  'Non ci sono compartimenti né differenze fra epicardio, mesocardio ed endocardio, e non c’è propagazione fra cellule.',
] as const;

/** The numbers the ventricular model is tuned to reproduce, with their sources in the content package. */
export const CELL_TARGETS = [
  { label: 'Potenziale di riposo', value: 'da −85 a −90 mV' },
  { label: 'Ampiezza', value: 'oltre 100 mV, con picco fra +20 e +40 mV' },
  { label: 'Velocità massima di salita', value: 'da 200 a 400 V/s' },
  { label: 'Durata al 90% (1 Hz)', value: 'circa 250 ms, più breve a frequenze alte' },
  { label: 'Periodo refrattario efficace', value: 'poco oltre la fine della ripolarizzazione' },
  { label: 'Frequenza propria del nodo', value: 'da 90 a 100 al minuto' },
] as const;

export interface CellPreset {
  id: string;
  /** What the student picks, in Italian. */
  label: string;
  /** Which kind of cell the preset belongs to. */
  kind: CellParams['kind'];
  /** The topic card this preset belongs to. */
  topicId: string;
  /** What it represents, and what it leaves out. */
  note: string;
  /** What should be looked at in the result. */
  watch: string;
  /** What the model actually does, shown after the student has predicted. */
  expected: string;
  /**
   * The question asked before the simulation runs. The reference presets have
   * none: there is nothing to predict about the normal cell.
   */
  prediction?: {
    prompt: string;
    options: { id: string; label: string }[];
    correct: string;
  };
  params: Partial<CellParams>;
}

/**
 * Starting points for the laboratory. Each one is a CLASS of action, not a
 * dose: the block is a fixed fraction of a current, so these reproduce the
 * direction and the rough size of an effect, never a plasma concentration.
 */
export const CELL_PRESETS: CellPreset[] = [
  {
    id: 'normal',
    topicId: 'cv.ep.ventricular_ap',
    label: 'Miocita ventricolare normale',
    kind: 'ventricular',
    note: 'Cellula del muscolo ventricolare stimolata a 1 Hz, potassio e sodio normali.',
    watch:
      'Le cinque fasi: salita rapida (I_Na), incisura (I_to), plateau (I_CaL), ripolarizzazione (I_Kr e I_Ks), riposo (I_K1).',
    expected:
      'Le cinque fasi si susseguono nell’ordine dei libri di testo, con un plateau che tiene la cellula depolarizzata per circa duecento millisecondi.',
    params: {},
  },
  {
    id: 'class_ic',
    topicId: 'cv.pharm.antiarrhythmics',
    label: 'Bloccante del sodio (classe Ic)',
    kind: 'ventricular',
    note: 'Blocco del 50% di I_Na, come un antiaritmico di classe Ic. Nel modello il blocco è costante: non dipende dalla frequenza né dal voltaggio, mentre i farmaci reali si legano di più a frequenze alte.',
    watch:
      'La velocità massima di salita crolla: è quella che in vivo rallenta la conduzione e allarga il QRS. La durata del potenziale cambia poco.',
    expected:
      'La corrente del sodio fa la fase 0: bloccarne metà fa crollare la velocità massima di salita e abbassa il picco, mentre la durata del potenziale resta quasi la stessa. Nel cuore intero è questo rallentamento della fase 0 che rallenta la conduzione e allarga il QRS.',
    prediction: {
      prompt: 'Bloccando metà della corrente del sodio, la velocità massima di salita…',
      options: [
        { id: 'down', label: 'cala molto' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'aumenta' },
      ],
      correct: 'down',
    },
    params: { block: { iNa: 0.5 } },
  },
  {
    id: 'class_iii',
    topicId: 'cv.pharm.antiarrhythmics',
    label: 'Bloccante di I_Kr (classe III)',
    kind: 'ventricular',
    note: 'Blocco del 70% di I_Kr, il bersaglio dei farmaci di classe III e di molti farmaci non cardiologici che allungano il QT.',
    watch: 'La ripolarizzazione si allunga e con essa il periodo refrattario: è il meccanismo del QT lungo acquisito.',
    expected:
      'I_Kr è la corrente che chiude la ripolarizzazione: bloccarla la allunga, e con essa il periodo refrattario. È il meccanismo con cui i farmaci di classe III, e molti farmaci non cardiologici, allungano il QT.',
    prediction: {
      prompt: 'Bloccando I_Kr, la durata del potenziale d’azione…',
      options: [
        { id: 'down', label: 'si accorcia' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'si allunga' },
      ],
      correct: 'up',
    },
    params: { block: { iKr: 0.7 } },
  },
  {
    id: 'class_iv',
    topicId: 'cv.pharm.antiarrhythmics',
    label: 'Bloccante del calcio (classe IV)',
    kind: 'ventricular',
    note: 'Blocco del 50% di I_CaL, come verapamil o diltiazem.',
    watch:
      'Il plateau si abbassa e il potenziale si accorcia. Nel cuore intero questo riduce anche la contrazione, che il modello non calcola.',
    expected:
      'La corrente di calcio di tipo L è ciò che tiene su il plateau: ridurla lo abbassa e accorcia il potenziale. La velocità di salita, che fa il sodio, non cambia.',
    prediction: {
      prompt: 'Bloccando metà della corrente di calcio, il plateau…',
      options: [
        { id: 'down', label: 'si abbassa e il potenziale si accorcia' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'si alza' },
      ],
      correct: 'down',
    },
    params: { block: { iCaL: 0.5 } },
  },
  {
    id: 'beta_agonist',
    topicId: 'cv.physio.cardiac_cycle',
    label: 'Stimolazione adrenergica',
    kind: 'ventricular',
    note: 'Tono simpatico raddoppiato: più corrente di calcio e più I_Ks.',
    watch: 'Il plateau si alza e la ripolarizzazione finisce un poco prima, perché I_Ks guadagna più di I_CaL.',
    expected:
      'Il tono adrenergico aumenta sia la corrente di calcio sia I_Ks, ma I_Ks guadagna di più: il plateau si alza e la ripolarizzazione finisce un poco prima. Nel cuore intero si somma l’aumento di frequenza, che accorcia ancora.',
    prediction: {
      prompt: 'Con il tono adrenergico raddoppiato, la ripolarizzazione…',
      options: [
        { id: 'down', label: 'finisce prima' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'finisce dopo' },
      ],
      correct: 'down',
    },
    params: { sympathetic: 2 },
  },
  {
    id: 'tachycardia',
    topicId: 'cv.ep.ventricular_ap',
    label: 'Stimolazione a 3 Hz',
    kind: 'ventricular',
    note: 'La stessa cellula stimolata a 180 battiti al minuto.',
    watch:
      'Il potenziale si accorcia al salire della frequenza, e con esso il periodo refrattario: è l’adattamento alla frequenza.',
    expected:
      'A frequenze alte la corrente lenta di potassio non si disattiva del tutto fra un battito e l’altro, quindi parte già aperta: il potenziale si accorcia e con esso il periodo refrattario. È l’adattamento alla frequenza, ciò che permette al cuore di battere veloce senza perdere la diastole.',
    prediction: {
      prompt: 'Passando da 60 a 180 battiti al minuto, il potenziale d’azione…',
      options: [
        { id: 'down', label: 'si accorcia' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'si allunga' },
      ],
      correct: 'down',
    },
    params: { paceHz: 3 },
  },
  {
    id: 'hyperkalaemia',
    topicId: 'cv.physio.cardiac_cycle',
    label: 'Iperkaliemia (K⁺ 7,0)',
    kind: 'ventricular',
    note: 'Potassio extracellulare 7,0 mmol/L.',
    watch:
      'Il riposo si depolarizza, la salita rallenta perché meno canali del sodio sono disponibili, il potenziale si accorcia e il periodo refrattario resta lungo oltre la fine della ripolarizzazione.',
    expected:
      'Il potassio extracellulare alto porta il potenziale di equilibrio del potassio verso lo zero, e con esso il riposo: la cellula si depolarizza. Da un riposo più alto meno canali del sodio sono disponibili, quindi la salita rallenta; e la maggiore conduttanza al potassio accorcia il potenziale. Il periodo refrattario resta invece lungo oltre la fine della ripolarizzazione.',
    prediction: {
      prompt: 'Con potassio extracellulare 7,0 mmol/L, il potenziale di riposo…',
      options: [
        { id: 'up', label: 'si depolarizza' },
        { id: 'same', label: 'resta uguale' },
        { id: 'down', label: 'si iperpolarizza' },
      ],
      correct: 'up',
    },
    params: { ko: 7 },
  },
  {
    id: 'hypokalaemia',
    topicId: 'cv.physio.cardiac_cycle',
    label: 'Ipokaliemia (K⁺ 3,0)',
    kind: 'ventricular',
    note: 'Potassio extracellulare 3,0 mmol/L. Nel modello il riposo segue da vicino il potenziale di Nernst del potassio, perché non c’è la pompa sodio-potassio: in una cellula reale il riposo scende meno.',
    watch:
      'La ripolarizzazione si allunga: è la ragione per cui l’ipokaliemia allunga il QT e favorisce la torsione di punta.',
    expected:
      'Con poco potassio fuori, la conduttanza al potassio cala e la ripolarizzazione si allunga: è la ragione per cui l’ipokaliemia allunga il QT e favorisce la torsione di punta. Nel modello il riposo scende più di quanto farebbe in una cellula reale, perché non c’è la pompa sodio-potassio.',
    prediction: {
      prompt: 'Con potassio extracellulare 3,0 mmol/L, la ripolarizzazione…',
      options: [
        { id: 'down', label: 'si accorcia' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'si allunga' },
      ],
      correct: 'up',
    },
    params: { ko: 3 },
  },
  {
    id: 'sa_normal',
    topicId: 'cv.ep.pacemaker_ap',
    label: 'Cellula del nodo seno-atriale',
    kind: 'pacemaker',
    note: 'Cellula nodale senza stimolo esterno: batte da sola. Non ha I_Na e quasi non ha I_K1, quindi non ha un vero potenziale di riposo.',
    watch:
      'La depolarizzazione diastolica (fase 4) porta la cellula alla soglia da sola, e la salita è lenta perché la fa il calcio.',
    expected:
      'La cellula non ha un potenziale di riposo: dopo ogni battito risale da sola verso la soglia, e la salita la fa il calcio, non il sodio.',
    params: {},
  },
  {
    id: 'sa_vagal',
    topicId: 'cv.ep.pacemaker_ap',
    label: 'Tono vagale',
    kind: 'pacemaker',
    note: 'Tono ridotto a 0,7: meno corrente «funny» e meno calcio, e si apre il canale del potassio attivato dall’acetilcolina. Sotto 0,5 circa questo modello si ferma del tutto, un arresto vagale più brusco di quello reale.',
    watch: 'La fase 4 diventa meno ripida e la frequenza scende.',
    expected:
      'Il vago riduce la corrente «funny» e quella di calcio e apre il canale del potassio attivato dall’acetilcolina: la fase 4 diventa meno ripida, la cellula arriva alla soglia più tardi e la frequenza scende.',
    prediction: {
      prompt: 'Con tono vagale, la frequenza della cellula nodale…',
      options: [
        { id: 'down', label: 'scende' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'sale' },
      ],
      correct: 'down',
    },
    params: { sympathetic: 0.7 },
  },
  {
    id: 'sa_exercise',
    topicId: 'cv.ep.pacemaker_ap',
    label: 'Tono adrenergico',
    kind: 'pacemaker',
    note: 'Tono a 1,5, come sotto sforzo moderato. Oltre 1,7 circa il modello del nodo smette di dare potenziali regolari.',
    watch: 'La fase 4 si fa più ripida e la frequenza sale.',
    expected:
      'Il tono adrenergico aumenta la corrente «funny» e quella di calcio: la fase 4 si fa più ripida, la soglia arriva prima e la frequenza sale.',
    prediction: {
      prompt: 'Con tono adrenergico, la frequenza della cellula nodale…',
      options: [
        { id: 'down', label: 'scende' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'sale' },
      ],
      correct: 'up',
    },
    params: { sympathetic: 1.5 },
  },
  {
    id: 'sa_ivabradine',
    topicId: 'cv.pharm.antiarrhythmics',
    label: 'Blocco della corrente «funny»',
    kind: 'pacemaker',
    note: 'Blocco del 30% di I_f, il bersaglio dell’ivabradina. In questo modello la corrente «funny» è l’unica corrente entrante della diastole, quindi conta più che in una cellula reale: oltre il 50% circa di blocco il nodo si ferma, e anche il potenziale diastolico massimo scende più di quanto farebbe in vivo.',
    watch: 'La frequenza scende senza che la forma del potenziale cambi: è un farmaco che rallenta solo il nodo.',
    expected:
      'L’ivabradina blocca la corrente «funny», che è la corrente entrante della diastole: la fase 4 rallenta e la frequenza scende, senza che la forma del potenziale cambi e senza toccare la contrattilità. È il senso di un farmaco che agisce solo sul nodo.',
    prediction: {
      prompt: 'Bloccando la corrente «funny», la frequenza…',
      options: [
        { id: 'down', label: 'scende' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'sale' },
      ],
      correct: 'down',
    },
    params: { block: { iF: 0.3 } },
  },
  {
    id: 'sa_ccb',
    topicId: 'cv.pharm.antiarrhythmics',
    label: 'Bloccante del calcio sul nodo',
    kind: 'pacemaker',
    note: 'Blocco del 25% di I_CaL. Oltre il 30% circa questo modello perde la salita del nodo, perché non ha la corrente di calcio di tipo T che nella cellula reale la sostiene.',
    watch: 'La frequenza scende poco e l’ampiezza del potenziale si riduce.',
    expected:
      'Nel nodo la salita la fa il calcio: ridurne la corrente abbassa l’ampiezza del potenziale e rallenta un poco la frequenza. È il motivo per cui verapamil e diltiazem rallentano il nodo del seno e, soprattutto, quello atrioventricolare.',
    prediction: {
      prompt: 'Bloccando un quarto della corrente di calcio nel nodo, la frequenza…',
      options: [
        { id: 'down', label: 'scende un poco' },
        { id: 'same', label: 'resta uguale' },
        { id: 'up', label: 'sale' },
      ],
      correct: 'down',
    },
    params: { block: { iCaL: 0.25 } },
  },
];
