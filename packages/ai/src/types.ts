import { ANATOMY_STRUCTURES, TopicId } from '@medstudy/content';
import { EXPERIMENTS, PHASES } from '@medstudy/physio';
import { z } from 'zod';

export const TEACHING_STRATEGIES = ['patient', 'socratic', 'examiner', 'rapid'] as const;
export type TeachingStrategy = (typeof TEACHING_STRATEGIES)[number];

export const AI_TASKS = ['tutor_chat', 'deep_explanation', 'oral_evaluation', 'case_debrief'] as const;
export type AiTask = (typeof AI_TASKS)[number];

export const ENVIRONMENTS = [
  'today',
  'professor',
  'heartlab',
  'anatomy',
  'hospital',
  'biolab',
  'universe',
  'quiz',
  'flashcards',
  'oral',
  'documents',
  'planner',
] as const;
export type EnvironmentId = (typeof ENVIRONMENTS)[number];

const structureIds = ANATOMY_STRUCTURES.map((s) => s.id) as [string, ...string[]];
const experimentIds = EXPERIMENTS.map((e) => e.id) as [string, ...string[]];

export const VIEWS = ['anterior', 'posterior', 'left', 'right', 'superior', 'inferior'] as const;
export const DIAGRAMS = ['wiggers', 'pv_loop', 'ecg'] as const;

/**
 * The only visual actions the professor may request. Each one is something
 * the scene really supports; anything else is dropped before it reaches the
 * client (TECH_ARCHITECTURE, "Visual actions, not generated pictures").
 */
export const SceneAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('highlight'), structureId: z.enum(structureIds) }),
  z.object({ type: z.literal('isolate'), structureIds: z.array(z.enum(structureIds)).min(1).max(8) }),
  z.object({ type: z.literal('set_view'), view: z.enum(VIEWS) }),
  z.object({ type: z.literal('play_phase'), phase: z.enum(PHASES) }),
  z.object({ type: z.literal('set_param'), experimentId: z.enum(experimentIds), value: z.number() }),
  z.object({ type: z.literal('open_diagram'), diagram: z.enum(DIAGRAMS) }),
  z.object({
    type: z.literal('create_flashcards'),
    topicId: TopicId,
    cards: z
      .array(z.object({ front: z.string().min(3).max(300), back: z.string().min(1).max(600) }))
      .min(1)
      .max(10),
  }),
  z.object({ type: z.literal('quiz_me'), topicId: TopicId, count: z.number().int().min(1).max(10) }),
]);
export type SceneAction = z.infer<typeof SceneAction>;

/** Keep only actions that pass the schema and the experiment ranges. */
export function sanitizeActions(raw: unknown[]): SceneAction[] {
  const out: SceneAction[] = [];
  for (const r of raw) {
    const parsed = SceneAction.safeParse(r);
    if (!parsed.success) continue;
    const a = parsed.data;
    if (a.type === 'set_param') {
      const exp = EXPERIMENTS.find((e) => e.id === a.experimentId)!;
      if (a.value < exp.control.min || a.value > exp.control.max) continue;
    }
    out.push(a);
  }
  return out.slice(0, 6);
}

export type Uncertainty = 'low' | 'medium' | 'high';

/** A retrievable item the answer may cite. IDs are the only citations allowed. */
export interface RetrievedItem {
  /** `card:<cardId>`, `topic:<topicId>` or `doc:<documentId>#p<page>`. */
  id: string;
  kind: 'card' | 'topic' | 'document';
  topicId?: string;
  title: string;
  text: string;
  /** Human-readable source line (book chapter, document page). */
  source: string;
  score: number;
  /** Share of the query's specific terms the item matches (1 when the query names its topic). */
  coverage?: number;
}

export interface AiContext {
  environment: EnvironmentId;
  topicId?: string;
  /** Selected 3D structure, phase, parameters… whatever the environment exposes. */
  selection?: Record<string, unknown>;
  /** Learner states for the topics in play, e.g. {"cv.physio.cardiac_cycle": "developing"}. */
  learner?: Record<string, string>;
  exam?: { name: string; date: string; format?: string };
}

export interface ConversationTurn {
  role: 'student' | 'professor';
  text: string;
}

/** State the local professor keeps between turns (pending question). */
export interface TutorState {
  pending?:
    | { kind: 'question'; questionId: string }
    | { kind: 'oral'; rubricId: string; questionIndex: number; followUpAsked: boolean };
}

export interface TutorRequest {
  userId: string;
  task: AiTask;
  strategy: TeachingStrategy;
  message: string;
  context: AiContext;
  history: ConversationTurn[];
  state?: TutorState;
  /** Chunks retrieved from the student's own documents (server-side full-text search). */
  documentChunks?: RetrievedItem[];
}

export interface TutorReply {
  text: string;
  citations: { id: string; title: string; source: string }[];
  actions: SceneAction[];
  uncertainty: Uncertainty;
  followUp: string | null;
  state: TutorState;
  /** Which provider produced the reply, shown to the student. */
  provider: { id: 'local' | 'anthropic'; label: string; model?: string };
  /** Why a cheaper path was used (budget, kill switch, quota), when relevant. */
  notice?: string;
  refused?: boolean;
  /** Evaluation of the student's answer to a pending question, when there was one. */
  evaluation?: { outcome: 'correct' | 'incorrect' | 'partial'; topicId: string; questionId: string };
}

export interface ProviderUsage {
  provider: 'local' | 'anthropic';
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costEur: number;
  latencyMs: number;
}
