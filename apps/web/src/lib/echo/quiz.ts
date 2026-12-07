import { STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import { prng } from './geometry';
import { ECHO_VIEWS, ECHO_VIEW_BY_ID, type EchoViewId } from './views';

/**
 * "Riconosci la vista": an unlabelled echo image of a standard view with an
 * arrow on one structure. The student names the view and the structure.
 * The case follows from the seed alone, so the server grades the answers
 * again without the 3D model: the structures asked about are the ones each
 * view's definition lists, which the unit tests check on the model.
 */

export interface EchoQuizCase {
  seed: number;
  viewId: EchoViewId;
  /** Structure under the arrow. */
  target: string;
  /** The choices for the structure, target included, in a stable order. */
  structureOptions: string[];
}

/** Distractors that make sense on any view. */
const COMMON = [
  'left_ventricle',
  'right_ventricle',
  'left_atrium',
  'right_atrium',
  'interventricular_septum',
  'mitral_valve',
  'tricuspid_valve',
  'aortic_valve',
  'pulmonary_valve',
];

function shuffle<T>(xs: T[], rnd: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function echoQuizCase(seed: number): EchoQuizCase {
  const rnd = prng(seed ^ 0x5eca);
  const view = ECHO_VIEWS[Math.floor(rnd() * ECHO_VIEWS.length)]!;
  const target = view.structures[Math.floor(rnd() * view.structures.length)]!;
  const others = shuffle(
    [...new Set([...view.structures, ...COMMON])].filter((id) => id !== target && STRUCTURE_BY_ID.has(id)),
    rnd,
  ).slice(0, 4);
  return { seed, viewId: view.id, target, structureOptions: shuffle([target, ...others], rnd) };
}

export interface EchoQuizAnswers {
  view?: string | null;
  structure?: string | null;
}

export type EchoOutcome = 'correct' | 'partial' | 'wrong' | 'skipped';

export interface EchoQuizStep {
  step: 'view' | 'structure';
  answer: string | null;
  key: string;
  outcome: EchoOutcome;
}

export interface EchoQuizResult {
  seed: number;
  viewId: EchoViewId;
  target: string;
  steps: EchoQuizStep[];
  score: number;
  max: number;
}

const POINTS: Record<EchoOutcome, number> = { correct: 1, partial: 0.5, wrong: 0, skipped: 0 };

/** Grades the answers to the case of a seed: the right window with the wrong view earns half. */
export function gradeEchoQuiz(seed: number, answers: EchoQuizAnswers): EchoQuizResult {
  const c = echoQuizCase(seed);
  const view = answers.view ?? null;
  const structure = answers.structure ?? null;
  const viewOutcome: EchoOutcome = !view
    ? 'skipped'
    : view === c.viewId
      ? 'correct'
      : ECHO_VIEW_BY_ID.get(view as EchoViewId)?.window === ECHO_VIEW_BY_ID.get(c.viewId)!.window
        ? 'partial'
        : 'wrong';
  const structureOutcome: EchoOutcome = !structure ? 'skipped' : structure === c.target ? 'correct' : 'wrong';
  const steps: EchoQuizStep[] = [
    { step: 'view', answer: view, key: c.viewId, outcome: viewOutcome },
    { step: 'structure', answer: structure, key: c.target, outcome: structureOutcome },
  ];
  return {
    seed,
    viewId: c.viewId,
    target: c.target,
    steps,
    score: steps.reduce((s, x) => s + POINTS[x.outcome], 0),
    max: steps.length,
  };
}
