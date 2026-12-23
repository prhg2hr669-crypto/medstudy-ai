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
