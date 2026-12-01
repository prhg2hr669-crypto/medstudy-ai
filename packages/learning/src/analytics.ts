import { GRAPH, TOPIC_BY_ID, prerequisiteClosure, type TopicGraph } from '@medstudy/content';
import type { ExamInput } from './recommend';
import { daysUntil } from './recommend';
import { TOPIC_STATE_LABELS, type Reliability, type TopicAssessment, type TopicStateName } from './states';

export interface AnswerRecord {
  at: Date;
  topicId: string;
  outcome: 'correct' | 'incorrect' | 'partial';
  timeMs?: number | null;
  questionType?: string;
}

export interface ActivityRecord {
  at: Date;
  /** Minutes of activity attributed to this record. */
  minutes: number;
}

export interface LearningSummary {
  answers: { total: number; correct: number; partial: number; incorrect: number };
  byWeek: { week: string; total: number; correct: number }[];
  byDiscipline: { discipline: string; total: number; correct: number }[];
  byType: { type: string; total: number; correct: number }[];
  activeDays: number;
  streakDays: number;
  minutesByDay: { day: string; minutes: number }[];
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Monday of the ISO week, as YYYY-MM-DD. */
export function weekStart(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - dow);
  return dayKey(x);
}

export function summarize(answers: AnswerRecord[], activity: ActivityRecord[], now: Date): LearningSummary {
  const tally = <K extends string>(key: (a: AnswerRecord) => K) => {
    const m = new Map<K, { total: number; correct: number }>();
    for (const a of answers) {
      const k = key(a);
      const v = m.get(k) ?? { total: 0, correct: 0 };
      v.total++;
      if (a.outcome === 'correct') v.correct++;
      m.set(k, v);
    }
    return m;
  };
  const byWeek = [...tally((a) => weekStart(a.at)).entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, v]) => ({ week, ...v }));
  const byDiscipline = [...tally((a) => TOPIC_BY_ID.get(a.topicId)?.discipline ?? 'altro').entries()].map(
    ([discipline, v]) => ({ discipline, ...v }),
  );
  const byType = [...tally((a) => a.questionType ?? 'altro').entries()].map(([type, v]) => ({ type, ...v }));

  const minutes = new Map<string, number>();
  for (const r of activity) minutes.set(dayKey(r.at), (minutes.get(dayKey(r.at)) ?? 0) + r.minutes);
  for (const a of answers) if (!minutes.has(dayKey(a.at))) minutes.set(dayKey(a.at), 0);
  const active = new Set(minutes.keys());

  let streak = 0;
  const cur = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (!active.has(dayKey(cur))) cur.setUTCDate(cur.getUTCDate() - 1); // today not yet active: streak still alive
  while (active.has(dayKey(cur))) {
    streak++;
    cur.setUTCDate(cur.getUTCDate() - 1);
  }

  return {
    answers: {
      total: answers.length,
      correct: answers.filter((a) => a.outcome === 'correct').length,
      partial: answers.filter((a) => a.outcome === 'partial').length,
      incorrect: answers.filter((a) => a.outcome === 'incorrect').length,
    },
    byWeek,
    byDiscipline,
    byType,
    activeDays: active.size,
    streakDays: streak,
    minutesByDay: [...minutes.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, m]) => ({ day, minutes: Math.round(m) })),
  };
}

export type ReadinessLevel = 'not_assessable' | 'to_build' | 'building' | 'good_base' | 'ready_for_simulation';

export const READINESS_LABELS: Record<ReadinessLevel, string> = {
  not_assessable: 'Non ancora valutabile',
  to_build: 'Da costruire',
  building: 'In costruzione',
  good_base: 'Buona base',
  ready_for_simulation: 'Pronto per la simulazione',
};

export interface ExamReadiness {
  examId: string;
  daysLeft: number;
  level: ReadinessLevel;
  reliability: Reliability;
  counts: Record<TopicStateName, number>;
  /** Topics to work on first, weakest and most foundational first. */
  priorities: { topicId: string; state: TopicStateName; reason: string }[];
  explanation: string;
}

/**
 * Exam Intelligence: where the student stands on an exam's programme. A
 * qualitative level with the counts behind it, never a pass probability.
 */
export function examReadiness(
  exam: ExamInput,
  assessments: Map<string, TopicAssessment>,
  now: Date,
  graph: TopicGraph = GRAPH,
): ExamReadiness {
  const counts = Object.fromEntries(Object.keys(TOPIC_STATE_LABELS).map((k) => [k, 0])) as Record<
    TopicStateName,
    number
  >;
  const topics = exam.topicIds;
  let graded = 0;
  for (const id of topics) {
    const a = assessments.get(id);
    counts[a?.state ?? 'not_studied']++;
    graded += a?.evidence.graded ?? 0;
  }
  const n = topics.length || 1;
  const good = counts.consolidated;
  const ok = counts.developing + counts.practised;
  const bad = counts.weak + counts.not_studied + counts.introduced + counts.needs_review;
  let level: ReadinessLevel;
  if (graded < Math.max(3, topics.length)) level = 'not_assessable';
  else if (good / n >= 0.7 && counts.weak === 0) level = 'ready_for_simulation';
  else if ((good + ok) / n >= 0.6) level = 'good_base';
  else if ((good + ok) / n >= 0.3) level = 'building';
  else level = 'to_build';

  const reliability: Reliability =
    graded >= topics.length * 5 ? 'high' : graded >= topics.length * 2 ? 'medium' : 'low';
  const rank: Record<TopicStateName, number> = {
    weak: 0,
    needs_review: 1,
    not_studied: 2,
    introduced: 3,
    practised: 4,
    developing: 5,
    consolidated: 6,
  };
  const depth = (id: string) => prerequisiteClosure(graph, id).length;
  const priorities = topics
    .map((id) => ({ id, state: assessments.get(id)?.state ?? ('not_studied' as TopicStateName) }))
    .filter((x) => x.state !== 'consolidated')
    .sort((a, b) => rank[a.state] - rank[b.state] || depth(a.id) - depth(b.id))
    .slice(0, 5)
    .map((x) => ({
      topicId: x.id,
      state: x.state,
      reason: `${TOPIC_BY_ID.get(x.id)?.titleIt ?? x.id}: ${TOPIC_STATE_LABELS[x.state].toLowerCase()}.`,
    }));

  const daysLeft = daysUntil(exam.date, now);
  const explanation =
    level === 'not_assessable'
      ? `Ci sono ancora poche verifiche sugli argomenti di questo esame (${graded}): la valutazione diventa significativa dopo almeno qualche risposta per argomento.`
      : `Su ${topics.length} argomenti: ${good} consolidati, ${ok} in consolidamento, ${bad} da studiare, ripassare o rinforzare. È una stima basata sulle tue risposte, non una previsione del voto.`;
  return { examId: exam.id, daysLeft, level, reliability, counts, priorities, explanation };
}
