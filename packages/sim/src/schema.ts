import { SourceRef, TopicId } from '@medstudy/content';
import { z } from 'zod';

/**
 * Scenario files are data, validated by these schemas (TECH_ARCHITECTURE,
 * "Simulation architecture"). Every finding, delay event and outcome is
 * authored here and reviewed; the engine only applies them.
 *
 * Action keys, used by events and the rubric:
 *   ask:<factId> · examine:<examId> · order:<investigationId> ·
 *   treat:<treatmentId> · diagnose:<diagnosisId> · differential:<diagnosisId>
 */

export const Vitals = z.object({
  hr: z.number(),
  sbp: z.number(),
  dbp: z.number(),
  spo2: z.number(),
  rr: z.number(),
  temp: z.number(),
  /** Numeric rating scale 0–10 reported by the patient. */
  pain: z.number().min(0).max(10),
});
export type Vitals = z.infer<typeof Vitals>;

/** Changes to vitals: plain numbers, negative allowed. */
export const VitalsDelta = z
  .object({
    hr: z.number(),
    sbp: z.number(),
    dbp: z.number(),
    spo2: z.number(),
    rr: z.number(),
    temp: z.number(),
    pain: z.number(),
  })
  .partial();
export type VitalsDelta = z.infer<typeof VitalsDelta>;

export const Rhythm = z.enum(['sinus', 'sinus_tachycardia', 'sinus_tachycardia_pvc']);
export type Rhythm = z.infer<typeof Rhythm>;

export const Effect = z.object({
  /** Changes added to the current vitals (clamped to physiological limits). */
  vitals: VitalsDelta.optional(),
  rhythm: Rhythm.optional(),
  message: z.string().min(3),
});
export type Effect = z.infer<typeof Effect>;

/**
 * A question intent: every term must appear in the question; a term may list
 * alternatives with "|" and matches at word start ("irradi" ⊂ "irradiato").
 */
const Intent = z.array(z.string().min(2)).min(1);

export const Fact = z.object({
  id: z.string(),
  category: z.enum(['presenting', 'pain', 'associated', 'history', 'risk', 'medications', 'social', 'negatives']),
  /** Short label for the history panel and the debrief. */
  label: z.string(),
  intents: z.array(Intent).min(1),
  /** What the patient says, first person. */
  answer: z.string().min(2),
  /** Missing it is reported in the debrief. */
  important: z.boolean().default(false),
  topicIds: z.array(TopicId).default([]),
});
export type Fact = z.infer<typeof Fact>;

export const ExamItem = z.object({
  id: z.string(),
  label: z.string(),
  minutes: z.number().positive(),
  finding: z.string(),
  important: z.boolean().default(false),
  topicIds: z.array(TopicId).default([]),
});
export type ExamItem = z.infer<typeof ExamItem>;

export const LabValue = z.object({
  name: z.string(),
  value: z.string(),
  unit: z.string(),
  reference: z.string(),
  flag: z.enum(['H', 'L', 'N']).default('N'),
});
export type LabValue = z.infer<typeof LabValue>;

export const Investigation = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(['ecg', 'lab', 'imaging', 'bedside']),
  /** Time the student spends ordering or performing it (the clock moves). */
  minutes: z.number().positive(),
  /** Minutes after ordering until the result is available (0 = immediately after). */
  resultAfter: z.number().min(0),
  /** What the student sees when the result arrives. ECG results do not interpret themselves. */
  result: z.string(),
  values: z.array(LabValue).default([]),
  /** ECG profile to render, for kind "ecg". */
  ecgProfile: z.string().optional(),
  /** Reviewed interpretation, revealed in the debrief. */
  interpretation: z.string(),
  topicIds: z.array(TopicId).default([]),
});
export type Investigation = z.infer<typeof Investigation>;

export const Treatment = z.object({
  id: z.string(),
  label: z.string(),
  /** Indication and dose as in the cited guideline, shown before the student confirms. */
  detail: z.string(),
  minutes: z.number().positive(),
  /** Action keys that must be done first; otherwise `blockedMessage` is shown and nothing happens. */
  requires: z.array(z.string()).default([]),
  blockedMessage: z.string().optional(),
  effect: Effect,
  /** Effect used instead when the systolic pressure is below this value (e.g. nitrates). */
  lowPressure: z.object({ belowSbp: z.number(), effect: Effect }).optional(),
  /** The case ends after this action (e.g. transfer to the cath lab). */
  ends: z.boolean().default(false),
  topicIds: z.array(TopicId).default([]),
});
export type Treatment = z.infer<typeof Treatment>;

export const DiagnosisOption = z.object({
  id: z.string(),
  label: z.string(),
  topicIds: z.array(TopicId).default([]),
});
export type DiagnosisOption = z.infer<typeof DiagnosisOption>;

export const TimedEvent = z.object({
  id: z.string(),
  atMinute: z.number().min(0),
  /** The event does not fire if any of these action keys was done before it. */
  unless: z.array(z.string()).default([]),
  effect: Effect,
  ends: z.boolean().default(false),
});
export type TimedEvent = z.infer<typeof TimedEvent>;

export const Criterion = z.discriminatedUnion('kind', [
  /** The action was done within `minutes` of arrival. */
  z.object({ kind: z.literal('done_within'), key: z.string(), minutes: z.number() }),
  /** Any of the actions was done. */
  z.object({ kind: z.literal('done'), any: z.array(z.string()).min(1) }),
  /** None of the actions was done. */
  z.object({ kind: z.literal('not_done'), any: z.array(z.string()).min(1) }),
  /**
   * One of `first` happened before the first of `then`. When none of `then`
   * happened: "first_done" → met if any of `first` was done; "na" → not applicable.
   */
  z.object({
    kind: z.literal('before'),
    first: z.array(z.string()).min(1),
    then: z.array(z.string()).min(1),
    otherwise: z.enum(['first_done', 'na']),
  }),
  /** `to` was done within `minutes` after `from` (missed if `to` never happened). */
  z.object({ kind: z.literal('gap_within'), from: z.string(), to: z.string(), minutes: z.number() }),
]);
export type Criterion = z.infer<typeof Criterion>;

export const RubricItem = z.object({
  id: z.string(),
  label: z.string(),
  category: z.enum(['critical', 'important', 'avoid']),
  criterion: Criterion,
  /** Feedback when met and when missed, explained for the student. */
  met: z.string(),
  missed: z.string(),
  topicIds: z.array(TopicId).min(1),
  sources: z.array(SourceRef).min(1),
});
export type RubricItem = z.infer<typeof RubricItem>;

export const Scenario = z.object({
  id: z.string(),
  version: z.string(),
  title: z.string(),
  subtitle: z.string(),
  setting: z.string(),
  disclaimer: z.string(),
  status: z.enum(['draft', 'reviewed']),
  review: z.object({ clinician: z.string().nullable(), date: z.string().nullable() }),
  sources: z.array(SourceRef).min(1),
  patient: z.object({
    label: z.string(),
    age: z.number(),
    sex: z.enum(['M', 'F']),
    arrival: z.string(),
    chiefComplaint: z.string(),
  }),
  initial: z.object({ vitals: Vitals, rhythm: Rhythm }),
  /** Minutes the clock moves for each question to the patient. */
  minutesPerQuestion: z.number().positive(),
  timeLimit: z.number().positive(),
  facts: z.array(Fact).min(1),
  exam: z.array(ExamItem).min(1),
  investigations: z.array(Investigation).min(1),
  treatments: z.array(Treatment).min(1),
  diagnoses: z.array(DiagnosisOption).min(2),
  correctDiagnosis: z.string(),
  events: z.array(TimedEvent),
  rubric: z.array(RubricItem).min(1),
  topicIds: z.array(TopicId).min(1),
  /** Where the debrief sends the student next (another lens of the same topic). */
  next: z.array(z.object({ label: z.string(), href: z.string(), topicId: TopicId })),
});
export type Scenario = z.infer<typeof Scenario>;
/** What authors write: defaults (important, values, requires…) may be omitted. */
export type ScenarioInput = z.input<typeof Scenario>;
