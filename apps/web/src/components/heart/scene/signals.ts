import { timingFor } from '@medstudy/physio';
import { SAMPLE_DT, type Beat } from '../beat';

/** Signals computed once per beat, read at every frame. */
export interface Derived {
  /** Venous inflow into the atria from mass balance (dV/dt + outflow), mL/s. */
  inflowRA: Float32Array;
  inflowLA: Float32Array;
  /** P-wave onset in beat time (the beat starts at ventricular onset), s. */
  tP: number;
  pr: number;
  period: number;
}

export function derive(beat: Beat): Derived {
  const n = beat.samples.length;
  const inflowRA = new Float32Array(n);
  const inflowLA = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = beat.samples[(i - 1 + n) % n]!;
    const b = beat.samples[(i + 1) % n]!;
    const s = beat.samples[i]!;
    inflowRA[i] = (b.vra - a.vra) / (2 * SAMPLE_DT) + s.qtv;
    inflowLA[i] = (b.vla - a.vla) / (2 * SAMPLE_DT) + s.qmv;
  }
  const tm = timingFor(beat.params.hr, beat.params.pr);
  return { inflowRA, inflowLA, tP: beat.period - tm.pr, pr: tm.pr, period: beat.period };
}

/** Smooth 0→1→0 bump while (t − start) mod period is within [0, dur]. */
function bump(t: number, start: number, dur: number, period: number): number {
  const d = (((t - start) % period) + period) % period;
  return d < dur ? Math.sin((Math.PI * d) / dur) : 0;
}

/** Electrical activation, in ECG order: SA node → atria → AV node → His → branches → Purkinje → ventricles. */
export function activationGlow(id: string, t: number, d: Derived): number {
  const P = d.period;
  switch (id) {
    case 'sa_node':
      return bump(t, d.tP, 0.08, P);
    case 'left_atrium':
    case 'right_atrium':
      return bump(t, d.tP + 0.015, 0.1, P);
    case 'av_node':
      return Math.min(1, 2.2 * bump(t, d.tP + 0.04, Math.max(0.06, d.pr - 0.03), P)) * 0.8;
    case 'his_bundle':
      return bump(t, P - 0.04, 0.05, P);
    case 'left_bundle_branch':
    case 'right_bundle_branch':
      return bump(t, P - 0.022, 0.045, P);
    case 'purkinje_network':
      return bump(t, 0, 0.07, P);
    case 'left_ventricle':
    case 'right_ventricle':
    case 'interventricular_septum':
      return bump(t, 0.01, 0.09, P);
    default:
      return 0;
  }
}
