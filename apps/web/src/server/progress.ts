import { and, eq, gte } from 'drizzle-orm';
import { TOPICS } from '@medstudy/content';
import { READINESS_LABELS, TOPIC_STATE_LABELS, examReadiness, summarize, type AnswerRecord, type ActivityRecord } from '@medstudy/learning';
import { getDb, schema as s } from './db';
import { assessmentsFor, examsFor } from './learning';

/** Learning Analytics: activity, accuracy by week and area, topic states, exam readiness. */
export async function progressFor(userId: string, now = new Date()) {
  const db = await getDb();
  const since = new Date(now.getTime() - 120 * 86_400_000);
  const [assessments, exams, events, answerRows] = await Promise.all([
    assessmentsFor(userId, now),
    examsFor(userId),
    db
      .select({ at: s.learningEvents.createdAt, kind: s.learningEvents.kind, outcome: s.learningEvents.outcome, topicId: s.learningEvents.topicId, environment: s.learningEvents.environment })
      .from(s.learningEvents)
      .where(and(eq(s.learningEvents.userId, userId), gte(s.learningEvents.createdAt, since))),
    db
      .select({ at: s.answers.createdAt, outcome: s.answers.outcome, timeMs: s.answers.timeMs, topicId: s.questions.topicId, type: s.questions.type })
      .from(s.answers)
      .innerJoin(s.questions, eq(s.questions.id, s.answers.questionId))
      .where(and(eq(s.answers.userId, userId), gte(s.answers.createdAt, since))),
  ]);
  const answers: AnswerRecord[] = answerRows.map((a) => ({ at: a.at, topicId: a.topicId, outcome: a.outcome, timeMs: a.timeMs, questionType: a.type }));
  // Rough activity: each graded event ≈ 1.5 min, each exposure ≈ 3 min (no tracking of time on page).
  const activity: ActivityRecord[] = events.map((e) => ({ at: e.at, minutes: e.outcome === 'neutral' ? 3 : 1.5 }));
  const summary = summarize(answers, activity, now);
  const states = TOPICS.map((t) => {
    const a = assessments.get(t.id);
    return {
      topicId: t.id,
      title: t.titleIt,
      discipline: t.discipline,
      kind: t.kind,
      state: a?.state ?? 'not_studied',
      stateLabel: TOPIC_STATE_LABELS[a?.state ?? 'not_studied'],
      reliability: a?.reliability ?? 'low',
      explanation: a?.explanation ?? 'Nessuna attività registrata su questo argomento.',
    };
  });
  const byEnvironment = new Map<string, number>();
  for (const e of events) byEnvironment.set(e.environment, (byEnvironment.get(e.environment) ?? 0) + 1);
  return {
    summary,
    states,
    environments: [...byEnvironment].map(([environment, n]) => ({ environment, n })).sort((a, b) => b.n - a.n),
    readiness: exams.map((exam) => {
      const r = examReadiness(exam, assessments, now);
      return { exam: { id: exam.id, name: exam.name, date: exam.date }, ...r, levelLabel: READINESS_LABELS[r.level] };
    }),
  };
}
