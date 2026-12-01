import { atrialActivation, atrialWindow, elastance, timingFor, ventricularActivation, type Timing } from './activation';
import { ecgAt } from './ecg';
import { DEFAULT_PARAMS, mergeParams, type CardioParams, type CardioParamsPatch, type ValveParams } from './params';

/**
 * Closed-loop lumped-parameter model of the circulation:
 *
 *   RA → tricuspid → RV → pulmonary valve → pulmonary arteries → pulmonary
 *   veins → LA → mitral → LV → aortic valve → aortic root ─(inertance)→
 *   systemic arteries → systemic veins → RA
 *
 * The aortic root compliance, the inertial blood column and the distal
 * compliance form a C–L–C network: when the aortic valve closes the root
 * pressure dips and rebounds, which produces the dicrotic notch.
 *
 * Integrated with fixed-step RK4. The model is deterministic: the same
 * parameters always give the same curves.
 */

export const PHASES = [
  'atrial_systole',
  'isovolumetric_contraction',
  'rapid_ejection',
  'reduced_ejection',
  'isovolumetric_relaxation',
  'rapid_filling',
  'diastasis',
] as const;
export type Phase = (typeof PHASES)[number];

export const PHASE_LABELS_IT: Record<Phase, string> = {
  atrial_systole: 'Sistole atriale',
  isovolumetric_contraction: 'Contrazione isovolumetrica',
  rapid_ejection: 'Eiezione rapida',
  reduced_ejection: 'Eiezione ridotta',
  isovolumetric_relaxation: 'Rilasciamento isovolumetrico',
  rapid_filling: 'Riempimento rapido',
  diastasis: 'Diastasi',
};

/** Integration state. */
export interface State {
  vlv: number;
  vla: number;
  vrv: number;
  vra: number;
  pao: number;
  /** Flow through the aortic valve while open (inertial), mL/s. */
  qav: number;
  qao: number;
  psa: number;
  psv: number;
  ppa: number;
  ppv: number;
}

const KEYS = ['vlv', 'vla', 'vrv', 'vra', 'pao', 'qav', 'qao', 'psa', 'psv', 'ppa', 'ppv'] as const;

export interface ValveStates {
  mitral: boolean;
  aortic: boolean;
  tricuspid: boolean;
  pulmonary: boolean;
}

/** Everything the UI needs at one instant. */
export interface Sample {
  /** Simulation time since start, s. */
  t: number;
  /** Time since the current ventricular onset, s. */
  tCycle: number;
  /** Beat index (0-based). */
  beat: number;
  phase: Phase;
  plv: number;
  pla: number;
  prv: number;
  pra: number;
  pao: number;
  psa: number;
  psv: number;
  ppa: number;
  ppv: number;
  vlv: number;
  vla: number;
  vrv: number;
  vra: number;
  /** Valve flows, mL/s (negative = regurgitant). */
  qmv: number;
  qav: number;
  qtv: number;
  qpv: number;
  valves: ValveStates;
  /** Normalised ventricular and atrial activation, 0–1. */
  activationV: number;
  activationA: number;
  /** Synthetic lead-II-like ECG, mV. */
  ecg: number;
}

export type SimEventType =
  | 'mitral_close'
  | 'mitral_open'
  | 'aortic_open'
  | 'aortic_close'
  | 'tricuspid_close'
  | 'tricuspid_open'
  | 'pulmonary_open'
  | 'pulmonary_close'
  | 'beat_start'
  | 'phase_change'
  /** First heart sound: AV valves tensed at the onset of ventricular contraction. */
  | 's1'
  /** Second heart sound: semilunar valve closure (aortic component). */
  | 's2';

export interface SimEvent {
  type: SimEventType;
  t: number;
  beat: number;
  phase?: Phase;
}

export interface BeatMetrics {
  beat: number;
  hr: number;
  /** End-diastolic volume (LV at mitral closure), mL. */
  edv: number;
  /** End-systolic volume (LV minimum), mL. */
  esv: number;
  /** Total stroke volume EDV − ESV, mL. */
  sv: number;
  /** Net forward stroke volume through the aortic valve, mL. */
  forwardSv: number;
  ef: number;
  /** Cardiac output from forward flow, L/min. */
  co: number;
  aorticSystolic: number;
  aorticDiastolic: number;
  map: number;
  lvSystolic: number;
  lvedp: number;
  laMean: number;
  raMean: number;
  paSystolic: number;
  paDiastolic: number;
  rvSystolic: number;
  rvedv: number;
  rvesv: number;
  /** Regurgitant volume through the mitral valve, mL. */
  mitralRegurgitantVolume: number;
  /** Regurgitant volume through the aortic valve, mL. */
  aorticRegurgitantVolume: number;
  /** Duration of each phase in this beat, s (0 when skipped). */
  phaseDurations: Record<Phase, number>;
}

function valveFlow(dp: number, v: ValveParams): number {
  if (dp > 0) return dp / v.r;
  return Number.isFinite(v.rBack) ? dp / v.rBack : 0;
}

interface Derived {
  plv: number;
  pla: number;
  prv: number;
  pra: number;
  qmv: number;
  qav: number;
  qtv: number;
  qpv: number;
  qsys: number;
  qvr: number;
  qpul: number;
  qpvr: number;
  aV: number;
  aA: number;
}

function derive(s: State, tCycle: number, p: CardioParams, timing: Timing, avOpen: boolean): Derived {
  const aV = ventricularActivation(tCycle, timing);
  const aA = atrialActivation(tCycle, timing);
  const plv = elastance(p.lv.emin, p.lv.emax, aV) * (s.vlv - p.lv.v0);
  const prv = elastance(p.rv.emin, p.rv.emax, aV) * (s.vrv - p.rv.v0);
  const pla = elastance(p.la.emin, p.la.emax, aA) * (s.vla - p.la.v0);
  const pra = elastance(p.ra.emin, p.ra.emax, aA) * (s.vra - p.ra.v0);
  return {
    plv,
    pla,
    prv,
    pra,
    qmv: valveFlow(pla - plv, p.valves.mitral),
    qav: avOpen
      ? s.qav
      : plv < s.pao && Number.isFinite(p.valves.aortic.rBack)
        ? (plv - s.pao) / p.valves.aortic.rBack
        : 0,
    qtv: valveFlow(pra - prv, p.valves.tricuspid),
    qpv: valveFlow(prv - s.ppa, p.valves.pulmonary),
    qsys: (s.psa - s.psv) / p.systemic.rSys,
    qvr: (s.psv - pra) / p.systemic.rVen,
    qpul: (s.ppa - s.ppv) / p.pulmonary.rPul,
    qpvr: (s.ppv - pla) / p.pulmonary.rVen,
    aV,
    aA,
  };
}

function derivatives(s: State, tCycle: number, p: CardioParams, timing: Timing, avOpen: boolean): State {
  const d = derive(s, tCycle, p, timing, avOpen);
  return {
    vlv: d.qmv - d.qav,
    vla: d.qpvr - d.qmv,
    vrv: d.qtv - d.qpv,
    vra: d.qvr - d.qtv,
    pao: (d.qav - s.qao) / p.systemic.cAo,
    qav: avOpen ? (d.plv - s.pao - p.valves.aortic.r * s.qav) / p.valves.aortic.l : 0,
    qao: (s.pao - s.psa - p.systemic.rAo * s.qao) / p.systemic.lAo,
    psa: (s.qao - d.qsys) / p.systemic.cArt,
    psv: (d.qsys - d.qvr) / p.systemic.cVen,
    ppa: (d.qpv - d.qpul) / p.pulmonary.cArt,
    ppv: (d.qpul - d.qpvr) / p.pulmonary.cVen,
  };
}

function addScaled(a: State, b: State, k: number): State {
  const out = {} as State;
  for (const key of KEYS) out[key] = a[key] + b[key] * k;
  return out;
}

/** Stressed volume held by the state, mL (conserved by the dynamics). */
export function stressedVolumeOf(s: State, p: CardioParams): number {
  return (
    s.vlv -
    p.lv.v0 +
    (s.vla - p.la.v0) +
    (s.vrv - p.rv.v0) +
    (s.vra - p.ra.v0) +
    p.systemic.cAo * s.pao +
    p.systemic.cArt * s.psa +
    p.systemic.cVen * s.psv +
    p.pulmonary.cArt * s.ppa +
    p.pulmonary.cVen * s.ppv
  );
}

/** A plausible starting state whose stressed volume equals the parameter. */
export function initialState(p: CardioParams): State {
  const s: State = {
    vlv: 120,
    vla: 50,
    vrv: 130,
    vra: 50,
    pao: 90,
    qav: 0,
    qao: 0,
    psa: 90,
    psv: 0,
    ppa: 15,
    ppv: 8,
  };
  const others = stressedVolumeOf(s, p);
  s.psv = (p.stressedVolume - others) / p.systemic.cVen;
  return s;
}

interface BeatAccumulator {
  beat: number;
  startT: number;
  edv: number | null;
  lvedp: number | null;
  esv: number;
  vlvMax: number;
  aoMax: number;
  aoMin: number;
  aoSum: number;
  lvMax: number;
  laSum: number;
  raSum: number;
  paMax: number;
  paMin: number;
  rvMax: number;
  rvMaxVol: number;
  rvMinVol: number;
  n: number;
  forward: number;
  mrVol: number;
  arVol: number;
  phaseDurations: Record<Phase, number>;
}

function newAccumulator(beat: number, t: number): BeatAccumulator {
  return {
    beat,
    startT: t,
    edv: null,
    lvedp: null,
    esv: Infinity,
    vlvMax: -Infinity,
    aoMax: -Infinity,
    aoMin: Infinity,
    aoSum: 0,
    lvMax: -Infinity,
    laSum: 0,
    raSum: 0,
    paMax: -Infinity,
    paMin: Infinity,
    rvMax: -Infinity,
    rvMaxVol: -Infinity,
    rvMinVol: Infinity,
    n: 0,
    forward: 0,
    mrVol: 0,
    arVol: 0,
    phaseDurations: Object.fromEntries(PHASES.map((ph) => [ph, 0])) as Record<Phase, number>,
  };
}

export interface SimulationOptions {
  /** Integration step, s. Default 0.0005 (0.5 ms). */
  dt?: number;
}

/**
 * Stateful simulation. Use `advance()` to move forward in time; read
 * `sample` for the current instant and `lastBeat` for the latest completed
 * beat's metrics.
 */
export class CardioSimulation {
  params: CardioParams;
  readonly dt: number;
  state: State;
  t = 0;
  tCycle = 0;
  beat = 0;
  phase: Phase = 'isovolumetric_contraction';
  timing: Timing;
  lastBeat: BeatMetrics | null = null;
  readonly beats: BeatMetrics[] = [];
  private valves: ValveStates = { mitral: false, aortic: false, tricuspid: false, pulmonary: false };
  private acc: BeatAccumulator;
  private prevPao = 0;
  private aoPeakPassed = false;
  private aoOpenPressure = 0;
  private aoMaxPressure = 0;
  private peakFilling = 0;
  private pendingTiming: Timing | null = null;
  private current: Sample;
  /** Aortic valve leaflet state (hybrid: discrete open/closed + inertial flow). */
  private avOpen = false;
  private avReverseVolume = 0;
  /** Time of the last aortic closure, to tell a brief closure (chatter) from the end of ejection. */
  private avClosedAt = -Infinity;

  constructor(patch: CardioParamsPatch = {}, options: SimulationOptions = {}) {
    this.params = mergeParams(DEFAULT_PARAMS, patch);
    this.dt = options.dt ?? 0.0005;
    this.timing = timingFor(this.params.hr, this.params.pr);
    this.state = initialState(this.params);
    this.acc = newAccumulator(0, 0);
    this.prevPao = this.state.pao;
    this.current = this.buildSample();
    this.valves = { ...this.current.valves };
    this.acc.edv = this.state.vlv;
  }

  get sample(): Sample {
    return this.current;
  }

  /**
   * Change parameters while running. Heart-rate changes take effect at the
   * next beat so the activation curve is never cut mid-beat. A change of
   * `stressedVolume` adds or removes blood from the systemic veins (fluid
   * bolus or haemorrhage), conserving everything else.
   */
  setParams(patch: CardioParamsPatch): void {
    const next = mergeParams(this.params, patch);
    if (next.stressedVolume !== this.params.stressedVolume) {
      const delta = next.stressedVolume - this.params.stressedVolume;
      this.state.psv += delta / next.systemic.cVen;
    }
    // Keep the stored blood volume when compliances change: re-express the
    // pressure states so the volumes stay the same.
    const ratio = (a: number, b: number) => (b === 0 ? 1 : a / b);
    this.state.pao *= ratio(this.params.systemic.cAo, next.systemic.cAo);
    this.state.psa *= ratio(this.params.systemic.cArt, next.systemic.cArt);
    this.state.psv *= ratio(this.params.systemic.cVen, next.systemic.cVen);
    this.state.ppa *= ratio(this.params.pulmonary.cArt, next.pulmonary.cArt);
    this.state.ppv *= ratio(this.params.pulmonary.cVen, next.pulmonary.cVen);
    if (next.hr !== this.params.hr || next.pr !== this.params.pr) {
      this.pendingTiming = timingFor(next.hr, next.pr);
    }
    this.params = next;
  }

  /** Advance by `seconds`, calling `onSample` every `sampleEvery` seconds. */
  advance(
    seconds: number,
    opts: { sampleEvery?: number; onSample?: (s: Sample) => void; onEvent?: (e: SimEvent) => void } = {},
  ): void {
    const steps = Math.max(1, Math.round(seconds / this.dt));
    const every = opts.sampleEvery ? Math.max(1, Math.round(opts.sampleEvery / this.dt)) : 0;
    for (let i = 0; i < steps; i++) {
      this.step(opts.onEvent);
      if (every && opts.onSample && (i + 1) % every === 0) opts.onSample(this.current);
    }
  }

  /** Run until `n` more beats have completed. */
  runBeats(
    n: number,
    opts: { sampleEvery?: number; onSample?: (s: Sample) => void; onEvent?: (e: SimEvent) => void } = {},
  ): void {
    const target = this.beat + n;
    const every = opts.sampleEvery ? Math.max(1, Math.round(opts.sampleEvery / this.dt)) : 0;
    let i = 0;
    const guard = Math.ceil((n * 3) / this.dt); // never loop forever
    while (this.beat < target && i < guard) {
      this.step(opts.onEvent);
      i++;
      if (every && opts.onSample && i % every === 0) opts.onSample(this.current);
    }
  }

  private step(onEvent?: (e: SimEvent) => void): void {
    const p = this.params;
    const dt = this.dt;
    const tc = this.tCycle;
    const s = this.state;
    const open = this.avOpen;
    const k1 = derivatives(s, tc, p, this.timing, open);
    const k2 = derivatives(addScaled(s, k1, dt / 2), tc + dt / 2, p, this.timing, open);
    const k3 = derivatives(addScaled(s, k2, dt / 2), tc + dt / 2, p, this.timing, open);
    const k4 = derivatives(addScaled(s, k3, dt), tc + dt, p, this.timing, open);
    const next = {} as State;
    for (const key of KEYS) {
      next[key] = s[key] + (dt / 6) * (k1[key] + 2 * k2[key] + 2 * k3[key] + k4[key]);
    }
    this.state = next;
    this.t += dt;
    this.tCycle += dt;
    this.updateAorticValve();

    let newBeat = false;
    if (this.tCycle >= this.timing.period) {
      this.tCycle -= this.timing.period;
      newBeat = true;
    }

    const sample = this.buildSample();
    const emit = (type: SimEventType) => onEvent?.({ type, t: this.t, beat: this.beat, phase: this.phase });

    // Valve transitions and heart-sound events.
    const v = sample.valves;
    const pv = this.valves;
    if (pv.mitral && !v.mitral) emit('mitral_close');
    if (!pv.mitral && v.mitral) emit('mitral_open');
    if (!pv.aortic && v.aortic) emit('aortic_open');
    if (pv.aortic && !v.aortic) emit('aortic_close');
    if (pv.tricuspid && !v.tricuspid) emit('tricuspid_close');
    if (!pv.tricuspid && v.tricuspid) emit('tricuspid_open');
    if (!pv.pulmonary && v.pulmonary) emit('pulmonary_open');
    if (pv.pulmonary && !v.pulmonary) emit('pulmonary_close');

    // Phase state machine (left heart).
    const prevPhase = this.phase;
    this.phase = this.nextPhase(sample, pv);
    sample.phase = this.phase;
    if (this.phase !== prevPhase) {
      emit('phase_change');
      if (this.phase === 'isovolumetric_contraction') emit('s1');
    }
    if (pv.aortic && !v.aortic) emit('s2');

    this.accumulate(sample);
    this.valves = { ...v };
    this.prevPao = sample.pao;
    this.current = sample;

    if (newBeat) {
      this.finishBeat();
      this.beat += 1;
      if (this.pendingTiming) {
        this.timing = this.pendingTiming;
        this.pendingTiming = null;
      }
      this.acc = newAccumulator(this.beat, this.t);
      // End-diastole: the instant ventricular activation starts.
      this.acc.edv = sample.vlv;
      this.acc.lvedp = sample.plv;
      emit('beat_start');
    }
  }

  /**
   * Aortic valve with inertance (after Mynard et al., 2012, simplified to an
   * open/closed state): it opens when LV pressure exceeds aortic pressure;
   * once open, flow has inertia, so ejection continues briefly after the
   * pressure crossover and a small reverse flow (the closing volume) occurs
   * before the leaflets shut. Stopping that reverse flow abruptly produces
   * the incisura (dicrotic notch) in the aortic pressure.
   */
  private updateAorticValve(): void {
    const p = this.params;
    const s = this.state;
    if (!this.avOpen) {
      const plv = this.lvPressure();
      if (plv > s.pao) {
        this.avOpen = true;
        this.avReverseVolume = 0;
        s.qav = 0;
      }
      return;
    }
    if (s.qav < 0) {
      this.avReverseVolume += -s.qav * this.dt;
      if (this.avReverseVolume >= p.valves.aortic.closingVolume) {
        this.avOpen = false;
        this.avReverseVolume = 0;
        this.avClosedAt = this.t;
        s.qav = 0;
      }
    } else {
      // Only a continuous reverse flow shuts the leaflets: brief reversals
      // during ejection (inertial ripples) must not add up.
      this.avReverseVolume = 0;
    }
  }

  private lvPressure(): number {
    const aV = ventricularActivation(this.tCycle, this.timing);
    return elastance(this.params.lv.emin, this.params.lv.emax, aV) * (this.state.vlv - this.params.lv.v0);
  }

  private nextPhase(s: Sample, prev: ValveStates): Phase {
    const v = s.valves;
    const ph = this.phase;
    if (v.aortic) {
      // Reopening a few ms after a closure (possible with a leaking valve) continues the same ejection.
      if (!prev.aortic && this.t - this.avClosedAt < 0.03 && ph === 'isovolumetric_relaxation') {
        return this.aoPeakPassed ? 'reduced_ejection' : 'rapid_ejection';
      }
      if (!prev.aortic) {
        this.aoPeakPassed = false;
        this.aoOpenPressure = s.pao;
        this.aoMaxPressure = s.pao;
        return 'rapid_ejection';
      }
      // Rapid ejection ends at the peak of aortic pressure (classic Wiggers
      // boundary). Small ripples are ignored: the peak counts only once the
      // pressure has risen clearly above the opening pressure and then fallen
      // clearly below its maximum.
      if (s.pao > this.aoMaxPressure) this.aoMaxPressure = s.pao;
      if (!this.aoPeakPassed && this.aoMaxPressure > this.aoOpenPressure + 5 && s.pao < this.aoMaxPressure - 1.5) {
        this.aoPeakPassed = true;
      }
      return this.aoPeakPassed ? 'reduced_ejection' : 'rapid_ejection';
    }
    if (prev.aortic && !v.aortic) return 'isovolumetric_relaxation';
    if (v.mitral) {
      if (!prev.mitral && (ph === 'isovolumetric_relaxation' || ph === 'reduced_ejection')) {
        this.peakFilling = 0;
        return 'rapid_filling';
      }
      if (atrialWindow(s.tCycle, this.timing) && s.activationA > 0.02 && ph !== 'rapid_ejection') {
        return 'atrial_systole';
      }
      if (ph === 'rapid_filling') {
        if (s.qmv > this.peakFilling) this.peakFilling = s.qmv;
        if (this.peakFilling > 0 && s.qmv < 0.3 * this.peakFilling && s.qmv < this.peakFilling) return 'diastasis';
        return 'rapid_filling';
      }
      if (ph === 'isovolumetric_relaxation') {
        this.peakFilling = 0;
        return 'rapid_filling';
      }
      return ph === 'atrial_systole' ? 'atrial_systole' : 'diastasis';
    }
    // Both left valves closed.
    if (prev.mitral && !v.mitral) {
      // A mitral closure in mid-diastole (premature closure, e.g. in severe aortic
      // regurgitation) is not the start of systole: the ventricle is not yet active.
      if ((ph === 'diastasis' || ph === 'rapid_filling') && s.activationV <= 0.01) return ph;
      return 'isovolumetric_contraction';
    }
    if (ph === 'reduced_ejection' || ph === 'rapid_ejection') return 'isovolumetric_relaxation';
    if (ph === 'atrial_systole' || ph === 'diastasis' || ph === 'rapid_filling') {
      return s.activationV > 0.01 ? 'isovolumetric_contraction' : ph;
    }
    return ph;
  }

  private accumulate(s: Sample): void {
    const a = this.acc;
    const dt = this.dt;
    a.n += 1;
    a.esv = Math.min(a.esv, s.vlv);
    a.vlvMax = Math.max(a.vlvMax, s.vlv);
    a.aoMax = Math.max(a.aoMax, s.pao);
    a.aoMin = Math.min(a.aoMin, s.pao);
    a.aoSum += s.pao;
    a.lvMax = Math.max(a.lvMax, s.plv);
    a.laSum += s.pla;
    a.raSum += s.pra;
    a.paMax = Math.max(a.paMax, s.ppa);
    a.paMin = Math.min(a.paMin, s.ppa);
    a.rvMax = Math.max(a.rvMax, s.prv);
    a.rvMaxVol = Math.max(a.rvMaxVol, s.vrv);
    a.rvMinVol = Math.min(a.rvMinVol, s.vrv);
    a.forward += s.qav * dt;
    if (s.qmv < 0) a.mrVol += -s.qmv * dt;
    if (s.qav < 0) a.arVol += -s.qav * dt;
    a.phaseDurations[s.phase] += dt;
  }

  private finishBeat(): void {
    const a = this.acc;
    const edv = a.edv ?? a.vlvMax;
    const sv = edv - a.esv;
    const metrics: BeatMetrics = {
      beat: a.beat,
      hr: 60 / this.timing.period,
      edv,
      esv: a.esv,
      sv,
      forwardSv: a.forward,
      ef: edv > 0 ? sv / edv : 0,
      co: (a.forward * (60 / this.timing.period)) / 1000,
      aorticSystolic: a.aoMax,
      aorticDiastolic: a.aoMin,
      map: a.aoSum / a.n,
      lvSystolic: a.lvMax,
      lvedp: a.lvedp ?? NaN,
      laMean: a.laSum / a.n,
      raMean: a.raSum / a.n,
      paSystolic: a.paMax,
      paDiastolic: a.paMin,
      rvSystolic: a.rvMax,
      rvedv: a.rvMaxVol,
      rvesv: a.rvMinVol,
      mitralRegurgitantVolume: a.mrVol,
      aorticRegurgitantVolume: a.arVol,
      phaseDurations: a.phaseDurations,
    };
    this.lastBeat = metrics;
    this.beats.push(metrics);
    if (this.beats.length > 200) this.beats.shift();
  }

  private buildSample(): Sample {
    const d = derive(this.state, this.tCycle, this.params, this.timing, this.avOpen);
    const s = this.state;
    return {
      t: this.t,
      tCycle: this.tCycle,
      beat: this.beat,
      phase: this.phase,
      plv: d.plv,
      pla: d.pla,
      prv: d.prv,
      pra: d.pra,
      pao: s.pao,
      psa: s.psa,
      psv: s.psv,
      ppa: s.ppa,
      ppv: s.ppv,
      vlv: s.vlv,
      vla: s.vla,
      vrv: s.vrv,
      vra: s.vra,
      qmv: d.qmv,
      qav: d.qav,
      qtv: d.qtv,
      qpv: d.qpv,
      valves: { mitral: d.qmv > 0, aortic: this.avOpen, tricuspid: d.qtv > 0, pulmonary: d.qpv > 0 },
      activationV: d.aV,
      activationA: d.aA,
      ecg: ecgAt(this.tCycle, this.timing),
    };
  }
}

export interface SteadyStateResult {
  sim: CardioSimulation;
  /** Metrics of the last beat. */
  metrics: BeatMetrics;
  /** Samples of one full beat at steady state, from ventricular onset. */
  beatSamples: Sample[];
  /** Beats it took to settle. */
  beatsRun: number;
}

/**
 * Run the model until consecutive beats agree (EDV, ESV and MAP within
 * `tolerance`), then record one more beat of samples.
 */
export function runToSteadyState(
  patch: CardioParamsPatch = {},
  opts: { maxBeats?: number; tolerance?: number; sampleEvery?: number; dt?: number } = {},
): SteadyStateResult {
  const sim = new CardioSimulation(patch, opts.dt ? { dt: opts.dt } : {});
  const maxBeats = opts.maxBeats ?? 80;
  const tol = opts.tolerance ?? 0.05;
  let prev: BeatMetrics | null = null;
  let run = 0;
  while (run < maxBeats) {
    sim.runBeats(1);
    run++;
    const m = sim.lastBeat;
    if (prev && m && run > 5) {
      const close =
        Math.abs(m.edv - prev.edv) < tol && Math.abs(m.esv - prev.esv) < tol && Math.abs(m.map - prev.map) < tol;
      if (close) break;
    }
    prev = m;
  }
  const beatSamples: Sample[] = [];
  sim.runBeats(1, { sampleEvery: opts.sampleEvery ?? 0.002, onSample: (s) => beatSamples.push(s) });
  return { sim, metrics: sim.lastBeat as BeatMetrics, beatSamples, beatsRun: run + 1 };
}
