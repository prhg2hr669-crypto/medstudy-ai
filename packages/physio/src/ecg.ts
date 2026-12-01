import type { Timing } from './activation';

/**
 * Synthetic lead-II-like ECG built as a sum of Gaussian waves (P, Q, R, S,
 * T), the morphology approach of McSharry et al., "A dynamical model for
 * generating synthetic electrocardiogram signals", IEEE Trans Biomed Eng
 * 2003;50(3):289–294.
 *
 * It is a teaching signal locked to the model's electrical timing (PR and QT
 * scale with heart rate). It is NOT a recorded ECG and must be labelled as
 * synthetic wherever it is shown.
 */

interface Wave {
  /** Centre relative to ventricular onset, s. */
  centre: (t: Timing) => number;
  /** Amplitude, mV. */
  amp: number;
  /** Width (standard deviation), s. */
  width: (t: Timing) => number;
}

const WAVES: Wave[] = [
  { centre: (t) => -t.pr + 0.05 * t.scale, amp: 0.15, width: (t) => 0.022 * t.scale },
  { centre: () => 0.0, amp: -0.12, width: () => 0.008 },
  { centre: () => 0.02, amp: 1.25, width: () => 0.01 },
  { centre: () => 0.042, amp: -0.28, width: () => 0.01 },
  { centre: (t) => t.qt - 0.1 * t.scale, amp: 0.32, width: (t) => 0.045 * t.scale },
];

function gaussianSum(x: number, timing: Timing): number {
  let v = 0;
  for (const w of WAVES) {
    const c = w.centre(timing);
    const s = w.width(timing);
    const d = x - c;
    v += w.amp * Math.exp(-(d * d) / (2 * s * s));
  }
  return v;
}

/** ECG value (mV) at `tCycle` seconds after ventricular onset. */
export function ecgAt(tCycle: number, timing: Timing): number {
  // Evaluate this beat and the neighbours so waves that straddle the cycle
  // boundary (the P wave of the next beat) are continuous.
  return (
    gaussianSum(tCycle, timing) +
    gaussianSum(tCycle - timing.period, timing) +
    gaussianSum(tCycle + timing.period, timing)
  );
}

/** Wave landmarks (s after ventricular onset) for labelling the trace. */
export function ecgLandmarks(timing: Timing): { p: number; qrs: number; t: number } {
  return {
    p: timing.period - timing.pr + 0.05 * timing.scale,
    qrs: 0.02,
    t: timing.qt - 0.1 * timing.scale,
  };
}
