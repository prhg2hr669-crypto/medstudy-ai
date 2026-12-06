import type { Metadata } from 'next';
import { actionsForTopic, type SceneAction } from '@medstudy/ai';
import { STRUCTURE_BY_ID, TOPIC_BY_ID } from '@medstudy/content';
import { PHASES, type Phase } from '@medstudy/physio';
import { requireStudent } from '@/server/session';
import { cardTopics } from '@/server/content';
import { reviewMark, reviewMarks } from '@/server/review';
import { HeartLab } from './HeartLab';

export const metadata: Metadata = { title: 'HeartLab' };

const DIAGRAMS = ['wiggers', 'pv_loop', 'ecg'] as const;
const SCENE_ACTIONS = new Set(['highlight', 'isolate', 'set_view', 'play_phase', 'set_param', 'open_diagram']);

export default async function HeartLabPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string; diagram?: string; phase?: string; structure?: string }>;
}) {
  await requireStudent();
  const sp = await searchParams;
  const topicId = sp.topic && TOPIC_BY_ID.has(sp.topic) ? sp.topic : undefined;
  // A topic link sets the scene up the same way the professor would (D-012: whitelisted actions only).
  const actions: SceneAction[] = topicId ? actionsForTopic(topicId, 'heartlab').filter((a) => SCENE_ACTIONS.has(a.type)) : [];
  if (sp.structure && STRUCTURE_BY_ID.has(sp.structure)) actions.push({ type: 'highlight', structureId: sp.structure } as SceneAction);
  if (sp.phase && (PHASES as readonly string[]).includes(sp.phase)) actions.push({ type: 'play_phase', phase: sp.phase as Phase } as SceneAction);
  if (sp.diagram && (DIAGRAMS as readonly string[]).includes(sp.diagram))
    actions.push({ type: 'open_diagram', diagram: sp.diagram as (typeof DIAGRAMS)[number] } as SceneAction);

  const [modelReview, structureMarks] = await Promise.all([reviewMark('model', 'cardio0d'), reviewMarks('structure')]);
  return (
    <HeartLab
      topicId={topicId}
      topicTitle={topicId ? TOPIC_BY_ID.get(topicId)!.titleIt : undefined}
      initialActions={actions}
      cardTopics={cardTopics()}
      modelReview={modelReview}
      structureMarks={structureMarks}
    />
  );
}
