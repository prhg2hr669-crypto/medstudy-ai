import { timingFor } from '@medstudy/physio';
import type { Beat } from '../beat';
import { bloodOf, type Half, type HalfBlood } from '../blood';

/** Signals computed once per beat, read at every frame. */
export interface Derived {
  /** Where the blood of each half of the heart is. */
  blood: Record<Half, HalfBlood>;
  /** P-wave onset in beat time (the beat starts at ventricular onset), s. */
  tP: number;
  pr: number;
  period: number;
}

export function derive(beat: Beat): Derived {
  const tm = timingFor(beat.params.hr, beat.params.pr);
  return {
    blood: { right: bloodOf(beat, 'right'), left: bloodOf(beat, 'left') },
    tP: beat.period - tm.pr,
    pr: tm.pr,
    period: beat.period,
  };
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
