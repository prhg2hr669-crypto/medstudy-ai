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

export const Rhythm = z.enum(['sinus', 'sinus_tachycardia', 'sinus_tachycardia_pvc', 'af']);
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
  /** "symptom" describes the main complaint when it is not pain (e.g. dyspnoea). */
  category: z.enum([
    'presenting',
    'pain',
    'symptom',
    'associated',
    'history',
    'risk',
    'medications',
    'social',
    'negatives',
  ]),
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
  /**
   * A second effect that arrives later on the case clock (e.g. the diuresis
   * after a loop diuretic, the titration of an infusion). Not scheduled when
   * the low-pressure effect was used instead.
   */
  later: z.object({ afterMinutes: z.number().positive(), effect: Effect }).optional(),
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
  /** The patient deteriorates and the case ends here (end reason "deteriorated"). */
  ends: z.boolean().default(false),
});
export type TimedEvent = z.infer<typeof TimedEvent>;

export const Criterion = z.discriminatedUnion('kind', [
  /** The action was done within `minutes` of arrival. */
  z.object({ kind: z.literal('done_within'), key: z.string(), minutes: z.number() }),
  /** Any of the actions was done within `minutes` of arrival. */
  z.object({ kind: z.literal('any_within'), any: z.array(z.string()).min(1), minutes: z.number() }),
  /** Any of the actions was done. */
  z.object({ kind: z.literal('done'), any: z.array(z.string()).min(1) }),
  /** None of the actions was done. */
  z.object({ kind: z.literal('not_done'), any: z.array(z.string()).min(1) }),
  /**
   * One of `first` happened before the first of `then`. When none of `then`
   * happened: "first_done" → met if any of `first` was done; "na" → not
   * applicable; "met" → met (for "never do `then` before `first`").
   */
  z.object({
    kind: z.literal('before'),
    first: z.array(z.string()).min(1),
    then: z.array(z.string()).min(1),
    otherwise: z.enum(['first_done', 'na', 'met']),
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

/**
 * A time interval the debrief measures and draws, e.g. "first contact → ECG".
 * The target is the case's teaching objective; `hint` says where it comes from.
 */
export const Milestone = z.object({
  id: z.string(),
  label: z.string(),
  /** Start: arrival when omitted, otherwise the first of these action keys. */
  from: z.array(z.string()).min(1).optional(),
  /** End: the first of these action keys. */
  to: z.array(z.string()).min(1),
  /** Target in minutes from the start. */
  target: z.number().positive().optional(),
  hint: z.string(),
  /** Shown when the end action never happened. */
  missing: z.string(),
});
export type Milestone = z.infer<typeof Milestone>;

/** How the debrief opens: a title and one sentence. */
export const Outcome = z.object({ title: z.string().min(5), text: z.string() });
export type Outcome = z.infer<typeof Outcome>;

/** Changes to the teaching model's parameters (a @medstudy/physio CardioParamsPatch, checked by the sim tests). */
const ModelPatch = z.record(z.string(), z.union([z.number(), z.record(z.string(), z.number())]));

/**
 * "Why the treatment works", computed: two states of the 0D cardiovascular
 * model that the debrief draws as pressure–volume loops. Only the parameters
 * the treatment changes differ between the two states.
 */
export const CasePhysiology = z.object({
  title: z.string(),
  text: z.array(z.string().min(30)).min(1),
  before: z.object({ label: z.string(), patch: ModelPatch }),
  after: z.object({ label: z.string(), patch: ModelPatch }),
  /** Model metrics to compare (keys of BeatMetrics). */
  watch: z.array(z.string()).min(1),
  /** What the model leaves out, shown next to the result. */
  limit: z.string().min(20),
  /** Where to explore it further (BioLab, HeartLab). */
  links: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
  topicIds: z.array(TopicId).min(1),
  sources: z.array(SourceRef).min(1),
});
export type CasePhysiology = z.infer<typeof CasePhysiology>;

export const Scenario = z.object({
  id: z.string(),
  version: z.string(),
  title: z.string(),
  subtitle: z.string(),
  setting: z.string(),
  disclaimer: z.string(),
  /** Authoring status only: medical sign-off is recorded per version in the review console (content_reviews). */
  status: z.enum(['draft', 'reviewed']),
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
  /** What the patient says to a question outside the fact sheet (with a hint fitting this case). */
  unknownReply: z.string().min(10).optional(),
  facts: z.array(Fact).min(1),
  exam: z.array(ExamItem).min(1),
  investigations: z.array(Investigation).min(1),
  treatments: z.array(Treatment).min(1),
  diagnoses: z.array(DiagnosisOption).min(2),
  correctDiagnosis: z.string(),
  events: z.array(TimedEvent),
  rubric: z.array(RubricItem).min(1),
  /** Time intervals the debrief measures (at most four tiles). */
  milestones: z.array(Milestone).max(4).default([]),
  /**
   * How the debrief opens, by what ended the case: an action key
   * ("treat:admit_ccu"), an event id, or an end reason ("timeout",
   * "stopped", "transferred", "deteriorated"). The first match wins.
   */
  outcomes: z.record(z.string(), Outcome).default({}),
  physiology: CasePhysiology.optional(),
  topicIds: z.array(TopicId).min(1),
  /** Where the debrief sends the student next (another lens of the same topic). */
  next: z.array(z.object({ label: z.string(), href: z.string(), topicId: TopicId })),
});
export type Scenario = z.infer<typeof Scenario>;
/** What authors write: defaults (important, values, requires…) may be omitted. */
export type ScenarioInput = z.input<typeof Scenario>;
