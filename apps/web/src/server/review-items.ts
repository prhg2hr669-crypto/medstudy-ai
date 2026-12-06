import { createHash } from 'node:crypto';
import { ANATOMY_STRUCTURES, CARDS, ORAL_RUBRICS, QUESTIONS, TOPICS, TOPIC_BY_ID } from '@medstudy/content';
import { DEFAULT_PARAMS, EXPERIMENTS, MODEL_ABOUT, PATHOLOGIES, REFERENCE_RANGES } from '@medstudy/physio';
import { SCENARIOS } from '@medstudy/sim';
import { ECG_PROFILES } from '@medstudy/sim/ecg12';
import { canonical, REVIEW_KINDS, stableJson, type ReviewKind } from '@/lib/review';
import { slugOfScenario } from './catalog';

/** One reviewable piece of curated content, as it is in the shipped files right now. */
export interface ReviewItem {
  kind: ReviewKind;
  id: string;
  title: string;
  topicId: string | null;
  /** The content a reviewer signs, in canonical form (also stored as the snapshot). */
  data: unknown;
  hash: string;
  /** Where students meet it. */
  studentHref: string | null;
}

/**
 * The authoring status in the files ("draft") says nothing about review:
 * decisions live in the database, so it is left out of what a reviewer signs.
 */
function withoutStatus(value: object): object {
  return { ...value, status: undefined };
}

function item(
  kind: ReviewKind,
  id: string,
  title: string,
  topicId: string | null,
  data: object,
  studentHref: string | null,
): ReviewItem {
  const c = canonical(withoutStatus(data));
  return {
    kind,
    id,
    title,
    topicId,
    data: c,
    hash: createHash('sha256').update(stableJson(c)).digest('hex'),
    studentHref,
  };
}

const clip = (s: string, n = 110) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function build(): ReviewItem[] {
  return [
    ...SCENARIOS.map((s) => {
      const slug = slugOfScenario(s.id);
      return item('scenario', s.id, s.title, s.topicIds[0] ?? null, s, slug ? `/ospedale/${slug}` : '/ospedale');
    }),
    ...CARDS.map((c) => item('card', c.id, c.title, c.topicId, c, `/argomenti/${c.topicId}`)),
    ...QUESTIONS.map((q) => item('question', q.id, clip(q.stem), q.topicId, q, `/quiz?topic=${q.topicId}`)),
    ...TOPICS.map((t) => item('topic', t.id, t.titleIt, t.id, t, `/argomenti/${t.id}`)),
    ...ORAL_RUBRICS.map((r) => item('rubric', r.id, r.title, r.topicId ?? null, r, `/orale?rubric=${r.id}`)),
    ...ANATOMY_STRUCTURES.map((s) =>
      item('structure', s.id, s.names.it, s.topicId ?? null, s, `/anatomia?structure=${s.id}`),
    ),
    ...EXPERIMENTS.map((e) => item('experiment', e.id, e.title, e.topicId, e, `/biolab?experiment=${e.id}`)),
    ...PATHOLOGIES.map((p) => item('pathology', p.id, p.title, p.topicId, p, `/biolab?pathology=${p.id}`)),
    ...Object.values(ECG_PROFILES).map((p) => item('ecg', p.id, p.label, null, p, null)),
    item(
      'model',
      'cardio0d',
      MODEL_ABOUT.title,
      'cv.physio.cardiac_cycle',
      // The status line and the "to be verified" note describe the review itself, not the model.
      {
        about: { ...MODEL_ABOUT, status: undefined, referencesNote: undefined },
        parameters: DEFAULT_PARAMS,
        referenceRanges: REFERENCE_RANGES,
      },
      '/heartlab',
    ),
  ];
}

const g = globalThis as unknown as { __medstudyReviewItems?: { list: ReviewItem[]; byKey: Map<string, ReviewItem> } };

/** Every reviewable item, built once per server process (content ships with the code). */
export function reviewItems(): { list: ReviewItem[]; byKey: Map<string, ReviewItem> } {
  if (!g.__medstudyReviewItems) {
    const list = build().sort((a, b) => REVIEW_KINDS.indexOf(a.kind) - REVIEW_KINDS.indexOf(b.kind));
    g.__medstudyReviewItems = { list, byKey: new Map(list.map((i) => [`${i.kind}:${i.id}`, i])) };
  }
  return g.__medstudyReviewItems;
}

export const reviewItem = (kind: ReviewKind, id: string) => reviewItems().byKey.get(`${kind}:${id}`) ?? null;

export const topicTitle = (id: string | null) => (id ? (TOPIC_BY_ID.get(id)?.titleIt ?? id) : null);
