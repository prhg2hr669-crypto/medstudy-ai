import { QUESTIONS, TOPICS, TOPIC_BY_ID, TOPIC_EDGES } from '@medstudy/content';
import { areaOf, layoutUniverse, type Vec3 } from '@/components/universe/layout';
import { assessmentsFor } from '@/server/learning';
import { topicLinks, type TopicLink } from '@/server/catalog';

/** One star of the Knowledge Universe, with what the side panel needs. */
export interface UniverseTopic {
  id: string;
  parentId: string | null;
  title: string;
  kind: string;
  summary: string;
  state: string;
  /** Why the topic is in that state (learning profile), null when never studied. */
  explanation: string | null;
  area: string;
  p: Vec3;
  links: TopicLink[];
  /** The question bank has questions on exactly this topic (quiz deep link). */
  quiz: boolean;
}

const ROOT = 'cv';
let LAYOUT: Map<string, Vec3> | null = null;

/** The layout is deterministic and depends only on the syllabus: computed once per server process. */
function layout(): Map<string, Vec3> {
  return (LAYOUT ??= layoutUniverse(
    TOPICS.map((t) => ({ id: t.id, parentId: t.parentId ?? null, kind: t.kind })),
    TOPIC_EDGES,
    ROOT,
  ));
}

export async function universeFor(userId: string): Promise<{ topics: UniverseTopic[]; areaTitles: Record<string, string> }> {
  const assessments = await assessmentsFor(userId);
  const pos = layout();
  const byId = new Map(TOPICS.map((t) => [t.id, { id: t.id, parentId: t.parentId ?? null, kind: t.kind }]));
  const withQuestions = new Set(QUESTIONS.map((q) => q.topicId));
  const topics = TOPICS.map((t): UniverseTopic => {
    const a = assessments.get(t.id);
    const state = a?.state ?? 'not_studied';
    return {
      id: t.id,
      parentId: t.parentId ?? null,
      title: t.titleIt,
      kind: t.kind,
      summary: t.summary,
      state,
      explanation: state === 'not_studied' ? null : (a?.explanation ?? null),
      area: t.id === ROOT ? ROOT : areaOf(t.id, byId, ROOT),
      p: pos.get(t.id) ?? [0, 0, 0],
      links: topicLinks(t.id),
      quiz: withQuestions.has(t.id),
    };
  });
  const areaTitles = Object.fromEntries(
    TOPICS.filter((t) => t.parentId === ROOT || t.id === ROOT).map((t) => [t.id, TOPIC_BY_ID.get(t.id)!.titleIt]),
  );
  return { topics, areaTitles };
}
