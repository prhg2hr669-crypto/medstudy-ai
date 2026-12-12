import { z } from 'zod';
import { ANATOMY_STRUCTURES } from './anatomy';
import { CARDS } from './cards';
import { SUBJECTS, UNIVERSITIES } from './curriculum';
import { buildGraph, findPrerequisiteCycles } from './graph';
import { ORAL_RUBRICS } from './oral';
import { TOPIC_SYNONYMS } from './glossary';
import { DIAGNOSTIC_QUESTION_IDS, QUESTIONS } from './questions';
import { AnatomyStructure, KnowledgeCard, OralRubric, Question, Source, Subject, Topic, TopicEdge } from './schema';
import { SOURCES } from './sources';
import { TOPIC_EDGES, TOPICS } from './topics';

export * from './schema';
export * from './graph';
export * from './text';
export { TOPICS, TOPIC_EDGES } from './topics';
export { SOURCES, SOURCE_BY_ID } from './sources';
export { CARDS, CARD_BY_TOPIC } from './cards';
export { QUESTIONS, QUESTION_BY_ID, DIAGNOSTIC_QUESTION_IDS } from './questions';
export { ORAL_RUBRICS, ORAL_RUBRIC_BY_ID } from './oral';
export { ANATOMY_STRUCTURES, STRUCTURE_BY_ID, LAYER_LABELS } from './anatomy';
export { UNIVERSITIES, DEGREE_PROGRAMS, SUBJECTS, SUBJECT_BY_ID } from './curriculum';
export { TOPIC_SYNONYMS, glossaryTerms } from './glossary';
export type { GlossaryTerm } from './glossary';
export type { UniversitySeed, DegreeProgramSeed } from './curriculum';

/** The topic graph of the shipped content, built once. */
export const GRAPH = buildGraph(TOPICS, TOPIC_EDGES);

export const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

/** Version of the content bundle; bump when seeded content changes. */
export const CONTENT_VERSION = '2026.12.13';

export interface ContentIssue {
  kind: string;
  id: string;
  message: string;
}

/**
 * Structural validation of every shipped item: schema, unique ids,
 * references to topics and sources, answer keys, prerequisite cycles.
 * Run by the test suite and by the database seed.
 */
export function validateContent(): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const add = (kind: string, id: string, message: string) => issues.push({ kind, id, message });
  const topicIds = new Set(TOPICS.map((t) => t.id));
  const sourceIds = new Set(SOURCES.map((s) => s.id));

  const parse = <I>(kind: string, schema: z.ZodType, items: readonly I[], idOf: (x: I) => string) => {
    const seen = new Set<string>();
    for (const item of items) {
      const id = idOf(item);
      const r = schema.safeParse(item);
      if (!r.success)
        add(kind, id, `schema: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
      if (seen.has(id)) add(kind, id, 'duplicate id');
      seen.add(id);
    }
  };
  parse('topic', Topic, TOPICS, (t) => t.id);
  parse('source', Source, SOURCES, (s) => s.id);
  parse('card', KnowledgeCard, CARDS, (c) => c.id);
  parse('question', Question, QUESTIONS, (q) => q.id);
  parse('oral', OralRubric, ORAL_RUBRICS, (r) => r.id);
  parse('anatomy', AnatomyStructure, ANATOMY_STRUCTURES, (s) => s.id);
  parse('subject', Subject, SUBJECTS, (s) => s.id);
  parse('edge', TopicEdge, TOPIC_EDGES, (e) => `${e.from}->${e.to}:${e.kind}`);
  parse('university', z.object({ id: z.string(), name: z.string(), city: z.string() }), UNIVERSITIES, (u) => u.id);

  for (const t of TOPICS)
    if (t.parentId && !topicIds.has(t.parentId)) add('topic', t.id, `unknown parent ${t.parentId}`);
  for (const e of TOPIC_EDGES) {
    if (!topicIds.has(e.from)) add('edge', `${e.from}->${e.to}`, `unknown topic ${e.from}`);
    if (!topicIds.has(e.to)) add('edge', `${e.from}->${e.to}`, `unknown topic ${e.to}`);
    if (e.from === e.to) add('edge', e.from, 'self loop');
  }
  const checkRefs = (kind: string, id: string, topicId: string, sources: { sourceId: string }[]) => {
    if (!topicIds.has(topicId)) add(kind, id, `unknown topic ${topicId}`);
    for (const s of sources) if (!sourceIds.has(s.sourceId)) add(kind, id, `unknown source ${s.sourceId}`);
  };
  for (const c of CARDS) checkRefs('card', c.id, c.topicId, c.sources);
  for (const q of QUESTIONS) {
    checkRefs('question', q.id, q.topicId, q.sources);
    if (q.type === 'mcq' || q.type === 'clinical') {
      const ids = q.options.map((o) => o.id);
      if (!ids.includes(q.correct)) add('question', q.id, `correct option ${q.correct} missing`);
      if (new Set(ids).size !== ids.length) add('question', q.id, 'duplicate option ids');
    }
  }
  for (const r of ORAL_RUBRICS) {
    checkRefs('oral', r.id, r.topicId, r.sources);
    for (const q of r.questions) {
      if (!topicIds.has(q.topicId)) add('oral', q.id, `unknown topic ${q.topicId}`);
      for (const m of q.misconceptions) {
        for (const p of m.patterns) {
          try {
            new RegExp(p, 'i');
          } catch {
            add('oral', q.id, `invalid pattern ${p}`);
          }
        }
      }
    }
  }
  for (const s of ANATOMY_STRUCTURES) checkRefs('anatomy', s.id, s.topicId, s.sources);
  for (const s of SUBJECTS)
    if (s.rootTopicId && !topicIds.has(s.rootTopicId)) add('subject', s.id, `unknown topic ${s.rootTopicId}`);
  for (const id of DIAGNOSTIC_QUESTION_IDS)
    if (!QUESTIONS.some((q) => q.id === id)) add('diagnostic', id, 'unknown question');
  for (const topicId of Object.keys(TOPIC_SYNONYMS))
    if (!topicIds.has(topicId)) add('glossary', topicId, 'unknown topic');

  for (const cycle of findPrerequisiteCycles(GRAPH))
    add('graph', cycle[0] ?? '?', `prerequisite cycle: ${cycle.join(' → ')}`);
  return issues;
}
