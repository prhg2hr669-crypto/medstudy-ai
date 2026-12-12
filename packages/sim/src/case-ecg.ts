import { ecgLeads, ecgSchedule, type EcgSpec, type Lead } from './ecg12';
import type { Rhythm } from './schema';

/**
 * The bridge between the clinical rhythm a scenario declares (`Rhythm`) and
 * the synthetic 12-lead generator (`EcgSpec` in ecg12.ts). The bedside
 * monitor, the 12-lead tracing and the debrief all go through here, so the
 * strip on the monitor and the one in the dialog are the same rhythm.
 */

/** Premature ventricular beats: one every n beats when the rhythm has them (monitor and 12-lead agree). */
export const PVC_EVERY = 6;

/** Seed of the irregular R–R intervals, so the same case always draws the same strip. */
export const AF_SEED = 20_241;

export interface CaseEcgOptions {
  rhythm: Rhythm;
  /** Ventricular rate: the mean rate in atrial fibrillation, beats per minute. */
  hr: number;
  /** Morphology overlay (a key of ECG_PROFILES). */
  profile?: string;
  seconds: number;
  sampleRate?: number;
  /** Onset of the first QRS, s. */
  startAt?: number;
  seed?: number;
}

export function caseEcgSpec(o: CaseEcgOptions): EcgSpec {
  const base = {
    profile: o.profile,
    seconds: o.seconds,
    sampleRate: o.sampleRate,
    startAt: o.startAt,
    seed: o.seed ?? AF_SEED,
  };
  if (o.rhythm === 'af') return { ...base, rhythm: { type: 'af', rate: o.hr } };
  return {
    ...base,
    rhythm: { type: 'sinus', rate: o.hr, pvcEvery: o.rhythm === 'sinus_tachycardia_pvc' ? PVC_EVERY : undefined },
  };
}

export interface CaseBeat {
  /** QRS onset, s. */
  at: number;
  pvc: boolean;
  /** The preceding R–R interval, s (it varies in atrial fibrillation). */
  rr: number;
}

/** The beats the trace draws (the monitor times its pulse wave and its beep on them). */
export function caseBeats(o: CaseEcgOptions): CaseBeat[] {
  return ecgSchedule(caseEcgSpec(o)).ventricular.map((v) => ({ at: v.at, pvc: v.morph === 'pvc', rr: v.rr }));
}

/** Sampled trace in mV for one lead. */
export function caseTrace(lead: Lead, o: CaseEcgOptions): Float32Array {
  return ecgLeads(caseEcgSpec(o))[lead];
}

/**
 * True when the R–R intervals have no repeating pattern: there is no whole
 * beat pattern to cut a monitor loop on (the monitor cuts at a QRS instead).
 */
export const isIrregular = (rhythm: Rhythm) => rhythm === 'af';

/** Italian names of the rhythms, for the monitor, the debrief and the review console. */
export const RHYTHM_LABELS: Record<Rhythm, string> = {
  sinus: 'Ritmo sinusale',
  sinus_tachycardia: 'Tachicardia sinusale',
  sinus_tachycardia_pvc: 'Tachicardia sinusale con extrasistoli ventricolari',
  af: 'Fibrillazione atriale',
};

/** Short tag a monitor shows next to the trace; nothing for a plain sinus rhythm. */
export const RHYTHM_TAGS: Record<Rhythm, string | null> = {
  sinus: null,
  sinus_tachycardia: null,
  sinus_tachycardia_pvc: 'ESV',
  af: 'FA',
};

/**
 * Beats after which the rhythm repeats itself exactly (1 for a plain sinus
 * rhythm), or null when the R–R intervals never repeat.
 */
export const beatPatternOf = (rhythm: Rhythm): number | null =>
  isIrregular(rhythm) ? null : rhythm === 'sinus_tachycardia_pvc' ? PVC_EVERY : 1;
