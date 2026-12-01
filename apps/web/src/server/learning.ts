import { and, asc, count, desc, eq, inArray, lte } from 'drizzle-orm';
import { GRAPH, SUBJECT_BY_ID, TOPICS, subtreeOf } from '@medstudy/content';
import {
  assessTopics,
  buildStudyPlan,
  examReadiness,
  recommend,
  type ExamInput,
  type LearningEventInput,
  type TopicAssessment,
} from '@medstudy/learning';
import { getDb, schema as s } from './db';

export const ALL_TOPIC_IDS = TOPICS.map((t) => t.id);

export interface NewEvent {
  topicId: string;
  kind: string;
  outcome: 'correct' | 'incorrect' | 'partial' | 'neutral';
  weight?: number;
  environment: string;
  payload?: Record<string, unknown>;
}

const KNOWN_TOPICS = new Set(ALL_TOPIC_IDS);

/** Every graded or exposure event feeds the learner model. Unknown topics are ignored. */
export async function recordEvents(userId: string, events: NewEvent[], at = new Date()): Promise<void> {
  const rows = events
    .filter((e) => KNOWN_TOPICS.has(e.topicId))
    .map((e) => ({
      userId,
      topicId: e.topicId,
      kind: e.kind,
      outcome: e.outcome,
      weight: e.weight ?? 1,
      environment: e.environment,
      payload: e.payload ?? null,
      createdAt: at,
    }));
  if (!rows.length) return;
  const db = await getDb();
  await db.insert(s.learningEvents).values(rows);
}

export async function loadEvents(userId: string): Promise<LearningEventInput[]> {
  const db = await getDb();
  const rows = await db
    .select({ topicId: s.learningEvents.topicId, kind: s.learningEvents.kind, outcome: s.learningEvents.outcome, weight: s.learningEvents.weight, at: s.learningEvents.createdAt })
    .from(s.learningEvents)
    .where(eq(s.learningEvents.userId, userId))
    .orderBy(asc(s.learningEvents.createdAt));
  return rows;
}

export async function assessmentsFor(userId: string, now = new Date()): Promise<Map<string, TopicAssessment>> {
  return assessTopics(ALL_TOPIC_IDS, await loadEvents(userId), now);
}

export async function diagnosticDone(userId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(s.learningEvents)
    .where(and(eq(s.learningEvents.userId, userId), eq(s.learningEvents.kind, 'diagnostic')));
  return (row?.n ?? 0) > 0;
}

/** Topics an exam covers: the subject's root topic and everything under it. */
export function topicsForSubject(subjectId: string | null): string[] {
  const root = subjectId ? SUBJECT_BY_ID.get(subjectId)?.rootTopicId : undefined;
  return root ? subtreeOf(GRAPH, root) : [];
}

export async function examsFor(userId: string, opts: { includePast?: boolean } = {}): Promise<(ExamInput & { subjectId: string | null; status: string })[]> {
  const db = await getDb();
  const exams = await db
    .select()
    .from(s.userExams)
    .where(and(eq(s.userExams.userId, userId), eq(s.userExams.status, 'planned')))
    .orderBy(asc(s.userExams.examDate));
  if (!exams.length) return [];
  const links = await db
    .select()
    .from(s.examTopics)
    .where(inArray(s.examTopics.examId, exams.map((e) => e.id)));
  const today = new Date().toISOString().slice(0, 10);
  return exams
    .filter((e) => opts.includePast || !e.examDate || e.examDate >= today)
    .map((e) => ({
      id: e.id,
      name: e.name,
      date: e.examDate ?? '',
      format: e.format,
      subjectId: e.subjectId,
      status: e.status,
      topicIds: links.filter((l) => l.examId === e.id).map((l) => l.topicId),
    }))
    .filter((e) => e.date);
}

export async function addExam(
  userId: string,
  input: { subjectId: string | null; name: string; date: string; format: 'oral' | 'written' | 'mixed' },
): Promise<string> {
  const db = await getDb();
  const [exam] = await db
    .insert(s.userExams)
    .values({ userId, subjectId: input.subjectId, name: input.name, examDate: input.date, format: input.format })
    .returning({ id: s.userExams.id });
  const topicIds = topicsForSubject(input.subjectId);
  if (topicIds.length) await db.insert(s.examTopics).values(topicIds.map((topicId) => ({ examId: exam!.id, topicId })));
  return exam!.id;
}

export async function removeExam(userId: string, examId: string): Promise<void> {
  const db = await getDb();
  await db.delete(s.userExams).where(and(eq(s.userExams.id, examId), eq(s.userExams.userId, userId)));
}

export async function dueFlashcardCount(userId: string, now = new Date()): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(s.flashcards)
    .where(and(eq(s.flashcards.userId, userId), eq(s.flashcards.suspended, false), lte(s.flashcards.due, now)));
  return row?.n ?? 0;
}

export async function recommendationsFor(userId: string, now = new Date(), limit = 5) {
  const [assessments, exams, due, diag] = await Promise.all([
    assessmentsFor(userId, now),
    examsFor(userId),
    dueFlashcardCount(userId, now),
    diagnosticDone(userId),
  ]);
  return {
    assessments,
    exams,
    dueFlashcards: due,
    diagnosticDone: diag,
    recommendations: recommend({ now, assessments, dueFlashcards: due, exams, diagnosticDone: diag, limit }),
  };
}

export async function readinessFor(userId: string, now = new Date()) {
  const [assessments, exams] = await Promise.all([assessmentsFor(userId, now), examsFor(userId)]);
  return exams.map((exam) => ({ exam, readiness: examReadiness(exam, assessments, now) }));
}

/** Regenerate the study plan from today; done items in the past are kept. */
export async function regeneratePlan(userId: string, dailyMinutes: number, now = new Date()) {
  const [assessments, exams] = await Promise.all([assessmentsFor(userId, now), examsFor(userId)]);
  const plan = buildStudyPlan({ now, exams, dailyMinutes, assessments, defaultDays: 14 });
  const db = await getDb();
  const today = now.toISOString().slice(0, 10);
  const existing = await db.select().from(s.studyPlanItems).where(eq(s.studyPlanItems.userId, userId));
  const toDelete = existing.filter((i) => i.day >= today && !i.doneAt).map((i) => i.id);
  if (toDelete.length) await db.delete(s.studyPlanItems).where(inArray(s.studyPlanItems.id, toDelete));
  const rows = plan.days.flatMap((d) =>
    d.items.map((i) => ({
      userId,
      examId: i.examId ?? null,
      day: i.day,
      topicId: i.topicId,
      activity: i.activity,
      minutes: i.minutes,
      reason: i.reason,
    })),
  );
  if (rows.length) await db.insert(s.studyPlanItems).values(rows);
  return { overflow: plan.overflow, items: rows.length };
}

export async function planItems(userId: string, from: string, to: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.studyPlanItems)
    .where(eq(s.studyPlanItems.userId, userId))
    .orderBy(asc(s.studyPlanItems.day), desc(s.studyPlanItems.minutes));
  return rows.filter((r) => r.day >= from && r.day <= to);
}

export async function setPlanItemDone(userId: string, itemId: string, done: boolean): Promise<void> {
  const db = await getDb();
  await db
    .update(s.studyPlanItems)
    .set({ doneAt: done ? new Date() : null })
    .where(and(eq(s.studyPlanItems.id, itemId), eq(s.studyPlanItems.userId, userId)));
}
