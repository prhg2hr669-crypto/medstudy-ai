import { AF_RVR } from './scenarios/af-rvr';
import { APO_HYPERTENSIVE } from './scenarios/apo-hypertensive';
import { STEMI_ANTERIOR } from './scenarios/stemi-anterior';
import type { Scenario } from './schema';

export * from './schema';
export * from './engine';
export * from './ecg12';
export * from './case-ecg';
export { AF_RVR, APO_HYPERTENSIVE, STEMI_ANTERIOR };

export const SCENARIOS: Scenario[] = [STEMI_ANTERIOR, APO_HYPERTENSIVE, AF_RVR];
export const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));
