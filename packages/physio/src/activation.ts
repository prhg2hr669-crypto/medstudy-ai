/**
 * Chamber activation functions and heart-rate timing.
 *
 * Ventricles: normalised "double Hill" elastance curve (Stergiopulos,
 * Meister & Westerhof, 1996), with the time constants used by Mynard et al.
 * (2012): tau1 = 0.269·T0, tau2 = 0.452·T0, m1 = 1.32, m2 = 27.4.
 *
 * Timing: systolic time constants scale with the square root of the RR
 * interval (as the QT interval does in Bazett's formula), so when heart rate
 * rises diastole — and diastasis first — shortens much more than systole.
 *
 * Atria: raised-cosine activation that starts after the P wave (PR interval
 * minus an electromechanical delay) and may overlap early ventricular systole.
 */

/** Reference cycle length at 72 bpm, s. */
export const T0 = 60 / 72;

export interface Timing {
  /** Cycle length (RR interval), s. */
  period: number;
  /** Systolic scale factor sqrt(T / T0). */
  scale: number;
  tau1: number;
  tau2: number;
  /** PR interval (P-wave onset to ventricular onset), s. */
  pr: number;
  /**
   * Electromechanical delay from P-wave onset to the start of atrial
   * contraction, s.
   */
  atrialDelay: number;
  /** Duration of atrial contraction, s. */
  atrialDuration: number;
  /** QT interval for the synthetic ECG, s (Bazett, QTc = 0.40 s). */
  qt: number;
}

const M1 = 1.32;
const M2 = 27.4;

export function timingFor(hr: number, pr: number): Timing {
  const period = 60 / hr;
  const scale = Math.sqrt(period / T0);
  return {
    period,
    scale,
    tau1: 0.269 * T0 * scale,
    tau2: 0.452 * T0 * scale,
    pr: pr * Math.sqrt(scale),
    atrialDelay: 0.06 * scale,
    atrialDuration: 0.17 * scale,
    qt: 0.4 * Math.sqrt(period),
  };
}

function rawDoubleHill(t: number, tau1: number, tau2: number): number {
  if (t <= 0) return 0;
  const g1 = Math.pow(t / tau1, M1);
  const g2 = Math.pow(t / tau2, M2);
  return (g1 / (1 + g1)) * (1 / (1 + g2));
}

const normCache = new Map<string, number>();

/** Peak of the raw double-Hill curve, found numerically and cached. */
function doubleHillPeak(tau1: number, tau2: number): number {
  const key = `${tau1.toFixed(6)}:${tau2.toFixed(6)}`;
  const cached = normCache.get(key);
  if (cached !== undefined) return cached;
  let peak = 0;
  const end = tau2 * 2;
  for (let i = 1; i <= 4000; i++) {
    const v = rawDoubleHill((end * i) / 4000, tau1, tau2);
    if (v > peak) peak = v;
  }
  if (normCache.size > 512) normCache.clear();
  normCache.set(key, peak);
  return peak;
}

/** Ventricular activation in [0, 1] at time `tCycle` after ventricular onset. */
export function ventricularActivation(tCycle: number, timing: Timing): number {
  const peak = doubleHillPeak(timing.tau1, timing.tau2);
  return rawDoubleHill(tCycle, timing.tau1, timing.tau2) / peak;
}

/**
 * Atrial activation in [0, 1]. Atrial contraction starts one
 * electromechanical delay after the P wave, i.e. `pr - atrialDelay` seconds
 * before ventricular onset, and can overlap the start of ventricular systole.
 */
export function atrialActivation(tCycle: number, timing: Timing): number {
  const start = timing.period - timing.pr + timing.atrialDelay;
  let ta = tCycle - start;
  if (ta < 0) ta += timing.period; // wrap: contraction overlaps the cycle boundary
  if (ta < 0 || ta > timing.atrialDuration) return 0;
  return 0.5 * (1 - Math.cos((2 * Math.PI * ta) / timing.atrialDuration));
}

/** True while the atria are in their active (contracting) window. */
export function atrialWindow(tCycle: number, timing: Timing): boolean {
  const start = timing.period - timing.pr + timing.atrialDelay;
  let ta = tCycle - start;
  if (ta < 0) ta += timing.period;
  return ta >= 0 && ta <= timing.atrialDuration;
}

export function elastance(emin: number, emax: number, activation: number): number {
  return emin + (emax - emin) * activation;
}
