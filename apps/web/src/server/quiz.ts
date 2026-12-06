import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { Question, TOPIC_BY_ID, type Question as QuestionT } from '@medstudy/content';
import { gradeAnswer, type AnswerResponse, type TopicAssessment } from '@medstudy/learning';
import type { ReviewMark } from '@/lib/review';
import { getDb, schema as s } from './db';
import { createCards } from './flashcards';
import { assessmentsFor, recordEvents } from './learning';
import { reviewMarks } from './review';
import { reviewItem } from './review-items';

export type QuizMode = 'practice' | 'exam' | 'check';

/** Curated questions plus the student's own document questions, parsed and validated. */
export async function questionPool(userId: string, topicIds: string[] | null): Promise<QuestionT[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.questions)
    .where(
      and(
        or(isNull(s.questions.userId), eq(s.questions.userId, userId)),
        topicIds && topicIds.length ? inArray(s.questions.topicId, topicIds) : undefined,
      ),
    );
  return rows.flatMap((r) => {
    const parsed = Question.safeParse(r.payload);
    return parsed.success ? [parsed.data] : [];
  });
}

const PRIORITY: Record<string, number> = {
  weak: 0,
  needs_review: 1,
  not_studied: 2,
  introduced: 3,
  practised: 4,
  developing: 5,
  consolidated: 6,
};

/**
 * Pick questions: weakest topics first, varied types, no topic more than a
 * third of the quiz unless the pool is small. Shuffled within priority.
 */
export function selectQuestions(pool: QuestionT[], count: number, assessments: Map<string, TopicAssessment>, rnd = Math.random): QuestionT[] {
  const scored = pool.map((q) => ({ q, p: (PRIORITY[assessments.get(q.topicId)?.state ?? 'not_studied'] ?? 3) + rnd() * 2.5 }));
  scored.sort((a, b) => a.p - b.p);
  const perTopic = new Map<string, number>();
  const cap = Math.max(2, Math.ceil(count / 3));
  const out: QuestionT[] = [];
  for (const { q } of scored) {
    if (out.length >= count) break;
    const n = perTopic.get(q.topicId) ?? 0;
    if (n >= cap) continue;
    perTopic.set(q.topicId, n + 1);
    out.push(q);
  }
  for (const { q } of scored) {
    if (out.length >= count) break;
    if (!out.includes(q)) out.push(q);
  }
  return out;
}

/** What the client may see before answering (no answer key). */
export function publicQuestion(q: QuestionT, marks: Record<string, ReviewMark>) {
  // Curated questions carry their medical review; the student's document questions are their own material.
  const curated = reviewItem('question', q.id) !== null;
  const review: ReviewMark | null = curated ? (marks[q.id] ?? { state: 'unreviewed' }) : null;
  const base = { id: q.id, topicId: q.topicId, topicTitle: TOPIC_BY_ID.get(q.topicId)?.titleIt ?? q.topicId, type: q.type, difficulty: q.difficulty, stem: q.stem, status: q.status, review };
  switch (q.type) {
    case 'mcq':
      return { ...base, options: q.options.map((o) => ({ id: o.id, text: o.text })) };
    case 'clinical':
      return { ...base, vignette: q.vignette, options: q.options.map((o) => ({ id: o.id, text: o.text })) };
    default:
      return base;
  }
}
export type PublicQuestion = ReturnType<typeof publicQuestion>;

export async function startQuiz(userId: string, opts: { mode: QuizMode; topicIds: string[] | null; count: number; examId?: string | null }) {
  const [pool, assessments] = await Promise.all([questionPool(userId, opts.topicIds), assessmentsFor(userId)]);
  const questions = selectQuestions(pool, Math.min(opts.count, 40), assessments);
  if (!questions.length) return null;
  const db = await getDb();
  const [attempt] = await db
    .insert(s.quizAttempts)
    .values({
      userId,
      mode: opts.mode,
      config: { topicIds: opts.topicIds, count: opts.count, examId: opts.examId ?? null, minutes: opts.mode === 'exam' ? Math.ceil(questions.length * 1.5) : null },
      questionIds: questions.map((q) => q.id),
    })
    .returning();
  const marks = await reviewMarks('question', questions.map((q) => q.id));
  return {
    attemptId: attempt!.id,
    mode: opts.mode,
    minutes: opts.mode === 'exam' ? Math.ceil(questions.length * 1.5) : null,
    questions: questions.map((q) => publicQuestion(q, marks)),
  };
}

async function loadAttempt(userId: string, attemptId: string) {
  const db = await getDb();
  const [attempt] = await db.select().from(s.quizAttempts).where(and(eq(s.quizAttempts.id, attemptId), eq(s.quizAttempts.userId, userId)));
  return attempt ?? null;
}

function feedbackFor(q: QuestionT, response: AnswerResponse) {
  const g = gradeAnswer(q, response);
  const options =
    q.type === 'mcq' || q.type === 'clinical' ? q.options.map((o) => ({ id: o.id, text: o.text, rationale: o.rationale, correct: o.id === q.correct })) : undefined;
  return {
    questionId: q.id,
    outcome: g.outcome,
    correctAnswer: g.correctAnswer,
    feedback: g.feedback,
    explanation: q.explanation,
    reasoning: q.reasoning,
    sources: q.sources,
    options,
    coveredKeyPoints: g.coveredKeyPoints,
    missingKeyPoints: g.missingKeyPoints,
  };
}
export type AnswerFeedback = ReturnType<typeof feedbackFor>;

function emptyResponse(q: QuestionT): AnswerResponse {
  switch (q.type) {
    case 'mcq':
    case 'clinical':
      return { type: q.type, optionId: '' };
    case 'true_false':
      return { type: 'true_false', value: !q.correct };
    case 'completion':
      return { type: 'completion', text: '' };
    case 'open':
      return { type: 'open', text: '' };
  }
}

/** Grade one answer; wrong answers become flashcards (origin quiz_error). */
export async function answerQuestion(userId: string, attemptId: string, questionId: string, response: AnswerResponse, timeMs: number | null) {
  const attempt = await loadAttempt(userId, attemptId);
  if (!attempt || attempt.finishedAt || !attempt.questionIds.includes(questionId)) return null;
  const [q] = (await questionPool(userId, null)).filter((x) => x.id === questionId);
  if (!q) return null;
  const fb = feedbackFor(q, response);
  const db = await getDb();
  await db.delete(s.answers).where(and(eq(s.answers.attemptId, attemptId), eq(s.answers.questionId, questionId)));
  await db.insert(s.answers).values({ attemptId, userId, questionId, response, outcome: fb.outcome, timeMs: timeMs ? Math.round(timeMs) : null });
  await recordEvents(userId, [
    { topicId: q.topicId, kind: attempt.mode === 'exam' ? 'exam_answer' : 'quiz_answer', outcome: fb.outcome, weight: q.difficulty >= 3 ? 1.2 : 1, environment: 'quiz', payload: { questionId } },
  ]);
  if (fb.outcome !== 'correct') {
    const front = q.type === 'true_false' ? `Vero o falso? ${q.stem}` : q.type === 'clinical' ? `${q.stem}` : q.stem;
    await createCards(userId, [
      { topicId: q.topicId, front, back: `${fb.correctAnswer}\n\n${q.explanation}`, origin: 'quiz_error', sourceRef: { questionId: q.id } },
    ]);
  }
  // In exam mode the student sees feedback only at the end.
  return attempt.mode === 'exam' ? { questionId, recorded: true as const } : fb;
}

export async function finishQuiz(userId: string, attemptId: string) {
  const attempt = await loadAttempt(userId, attemptId);
  if (!attempt) return null;
  const db = await getDb();
  const answers = await db.select().from(s.answers).where(eq(s.answers.attemptId, attemptId));
  const correct = answers.filter((a) => a.outcome === 'correct').length;
  if (!attempt.finishedAt)
    await db
      .update(s.quizAttempts)
      .set({ finishedAt: new Date(), correctCount: correct, totalCount: attempt.questionIds.length })
      .where(eq(s.quizAttempts.id, attemptId));
  const pool = await questionPool(userId, null);
  const byId = new Map(pool.map((q) => [q.id, q]));
  const marks = await reviewMarks('question', attempt.questionIds);
  const review = attempt.questionIds.flatMap((id) => {
    const q = byId.get(id);
    if (!q) return [];
    const a = answers.find((x) => x.questionId === id);
    const fb = a
      ? feedbackFor(q, a.response as AnswerResponse)
      : { ...feedbackFor(q, emptyResponse(q)), outcome: 'incorrect' as const, feedback: 'Non hai risposto.' };
    return [{ question: publicQuestion(q, marks), answered: !!a, ...fb }];
  });
  const byTopic = new Map<string, { total: number; correct: number }>();
  for (const r of review) {
    const t = byTopic.get(r.question.topicId) ?? { total: 0, correct: 0 };
    t.total++;
    if (r.outcome === 'correct') t.correct++;
    byTopic.set(r.question.topicId, t);
  }
  return {
    attemptId,
    mode: attempt.mode,
    total: attempt.questionIds.length,
    answered: answers.length,
    correct,
    partial: answers.filter((a) => a.outcome === 'partial').length,
    review,
    byTopic: [...byTopic].map(([topicId, v]) => ({ topicId, title: TOPIC_BY_ID.get(topicId)?.titleIt ?? topicId, ...v })),
  };
}
