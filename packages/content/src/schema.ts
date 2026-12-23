import { z } from 'zod';

/** Dotted topic identifier, the shared key across every module. */
export const TopicId = z.string().regex(/^[a-z]+(\.[a-z0-9_]+)*$/);

export const Lens = z.enum(['anatomy', 'physiology', 'clinic', 'exam']);
export type Lens = z.infer<typeof Lens>;

export const ReviewStatus = z.enum(['draft', 'reviewed']);

export const Topic = z.object({
  id: TopicId,
  parentId: TopicId.optional(),
  titleIt: z.string().min(2),
  titleEn: z.string().min(2),
  kind: z.enum(['system', 'organ', 'structure', 'process', 'concept', 'pathology', 'drug_class', 'skill', 'area']),
  discipline: z.enum([
    'anatomy',
    'histology',
    'physiology',
    'electrophysiology',
    'biochemistry',
    'pathology',
    'pharmacology',
    'clinical',
    'semeiotics',
  ]),
  summary: z.string().min(20),
  lenses: z.array(Lens).min(1),
  status: ReviewStatus.default('draft'),
});
export type Topic = z.infer<typeof Topic>;

export const TopicEdge = z.object({
  from: TopicId,
  to: TopicId,
  /** prerequisite: `from` should be understood before `to`. */
  kind: z.enum(['prerequisite', 'related', 'clinical_link']),
});
export type TopicEdge = z.infer<typeof TopicEdge>;

export const Source = z.object({
  id: z.string().regex(/^src\.[a-z0-9_]+$/),
  kind: z.enum(['textbook', 'guideline', 'paper', 'dataset', 'terminology', 'model']),
  citation: z.string().min(10),
  url: z.string().url().optional(),
  licence: z.string().optional(),
});
export type Source = z.infer<typeof Source>;

export const SourceRef = z.object({
  sourceId: z.string(),
  /** Chapter or section, e.g. "cap. 9". To be verified by the reviewer. */
  locator: z.string().optional(),
});
export type SourceRef = z.infer<typeof SourceRef>;

export const KnowledgeCard = z.object({
  id: z.string(),
  topicId: TopicId,
  title: z.string(),
  summary: z.string().min(30),
  keyPoints: z.array(z.string().min(10)).min(2),
  body: z.array(z.string().min(30)).min(1),
  misconceptions: z.array(z.object({ wrong: z.string(), right: z.string() })).default([]),
  clinical: z.string().optional(),
  sources: z.array(SourceRef).min(1),
  status: ReviewStatus.default('draft'),
});
export type KnowledgeCard = z.infer<typeof KnowledgeCard>;

const QuestionBase = z.object({
  id: z.string().regex(/^q\.[a-z0-9_.]+$/),
  topicId: TopicId,
  /** 1 = recall, 2 = understanding, 3 = application/reasoning. */
  difficulty: z.number().int().min(1).max(3),
  stem: z.string().min(10),
  explanation: z.string().min(20),
  reasoning: z.string().min(20),
  sources: z.array(SourceRef).min(1),
  status: ReviewStatus.default('draft'),
});

export const McqOption = z.object({ id: z.string(), text: z.string(), rationale: z.string().min(10) });

export const Question = z.discriminatedUnion('type', [
  QuestionBase.extend({
    type: z.literal('mcq'),
    options: z.array(McqOption).min(3).max(5),
    correct: z.string(),
  }),
  QuestionBase.extend({
    type: z.literal('clinical'),
    vignette: z.string().min(30),
    options: z.array(McqOption).min(3).max(5),
    correct: z.string(),
  }),
  QuestionBase.extend({
    type: z.literal('true_false'),
    correct: z.boolean(),
  }),
  QuestionBase.extend({
    type: z.literal('completion'),
    /** Accepted answers (case and accent insensitive). */
    answers: z.array(z.string()).min(1),
  }),
  QuestionBase.extend({
    type: z.literal('open'),
    modelAnswer: z.string().min(30),
    keyPoints: z.array(z.object({ text: z.string(), keywords: z.array(z.array(z.string())).min(1) })).min(1),
  }),
]);
export type Question = z.infer<typeof Question>;
export type QuestionType = Question['type'];

export const OralKeyPoint = z.object({
  id: z.string(),
  text: z.string(),
  /** Coverage rule: every inner group must match at least one of its variants. */
  keywords: z.array(z.array(z.string()).min(1)).min(1),
  weight: z.number().min(0.5).max(3).default(1),
  followUp: z.string(),
});
export type OralKeyPoint = z.infer<typeof OralKeyPoint>;

export const OralMisconception = z.object({
  /** Regular expressions (case-insensitive) that indicate the error. */
  patterns: z.array(z.string()).min(1),
  correction: z.string(),
});

export const OralRubric = z.object({
  id: z.string(),
  topicId: TopicId,
  title: z.string(),
  intro: z.string(),
  questions: z
    .array(
      z.object({
        id: z.string(),
        prompt: z.string(),
        topicId: TopicId,
        keyPoints: z.array(OralKeyPoint).min(2),
        misconceptions: z.array(OralMisconception).default([]),
      }),
    )
    .min(3),
  sources: z.array(SourceRef).min(1),
  status: ReviewStatus.default('draft'),
});
export type OralRubric = z.infer<typeof OralRubric>;

export const AnatomyLayer = z.enum(['chambers', 'valves', 'subvalvular', 'vessels', 'coronary', 'conduction', 'fat']);
export type AnatomyLayer = z.infer<typeof AnatomyLayer>;

export const AnatomyStructure = z.object({
  /** Stable structure id (also the selection id in the 3D scene). */
  id: z.string().regex(/^[a-z0-9_]+$/),
  topicId: TopicId,
  layer: AnatomyLayer,
  /** Meshes of the HRA atlas the geometry comes from; none for a schematic. */
  atlas: z.array(z.string()).optional(),
  /** true when the geometry is a procedural schematic, not segmented anatomy. */
  schematic: z.boolean(),
  /** What the geometry adds to the atlas, or leaves out. */
  modelNote: z.string().optional(),
  names: z.object({ it: z.string(), en: z.string(), la: z.string() }),
  description: z.string().min(30),
  relations: z.array(z.string()).min(1),
  clinical: z.string().optional(),
  sources: z.array(SourceRef).min(1),
});
export type AnatomyStructure = z.infer<typeof AnatomyStructure>;

export const University = z.object({ id: z.string(), name: z.string(), city: z.string() });
export const Subject = z.object({
  id: z.string(),
  name: z.string(),
  typicalYear: z.number().int().min(1).max(6),
  rootTopicId: TopicId.optional(),
});
export type Subject = z.infer<typeof Subject>;
