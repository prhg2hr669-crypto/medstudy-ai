import type { Rhythm } from '@medstudy/sim';

/** Premature ventricular beats: one every n beats when the rhythm has them (monitor and 12-lead agree). */
export const PVC_EVERY = 6;

export const pvcEveryFor = (rhythm: Rhythm) => (rhythm === 'sinus_tachycardia_pvc' ? PVC_EVERY : undefined);
