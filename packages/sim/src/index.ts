import { STEMI_ANTERIOR } from './scenarios/stemi-anterior';
import type { Scenario } from './schema';

export * from './schema';
export * from './engine';
export * from './ecg12';
export { STEMI_ANTERIOR };

export const SCENARIOS: Scenario[] = [STEMI_ANTERIOR];
export const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));
