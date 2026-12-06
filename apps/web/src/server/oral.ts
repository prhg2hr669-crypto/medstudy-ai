import { and, desc, eq } from 'drizzle-orm';
import { ORAL_RUBRICS, ORAL_RUBRIC_BY_ID, TOPIC_BY_ID } from '@medstudy/content';
import { buildOralReport, evaluateOralAnswer, type OralAnswerEvaluation, type OralReport } from '@medstudy/learning';
import { getDb, schema as s } from './db';
import { recordEvents } from './learning';
import { reviewMarks } from './review';

/**
 * Oral exam simulator, evaluated locally against the curated rubrics: the
 * examiner asks, follows up once on the most important missing point,
 * corrects known misconceptions and closes with a formative report.
 * Free and unlimited on every plan; the plan quota applies only to orals
 * evaluated by the paid model (not active while paid AI is off).
 */
export interface OralTurn {
  role: 'examiner' | 'student';
  text: string;
  questionId?: string;
  kind?: 'question' | 'follow_up' | 'correction' | 'transition' | 'closing';
}

export interface OralState {
  rubricId: string;
  index: number;
  followUpAsked: boolean;
  transcript: OralTurn[];
  /** Everything the student said per question (answer + follow-up). */
  answers: Record<string, string>;
  evaluations: OralAnswerEvaluation[];
}

const COVERAGE_OK = 0.8;

export async function listRubrics() {
  const marks = await reviewMarks('rubric');
  return ORAL_RUBRICS.map((r) => ({
    id: r.id,
    title: r.title,
    intro: r.intro,
    topicId: r.topicId,
    topicTitle: TOPIC_BY_ID.get(r.topicId)?.titleIt ?? r.topicId,
    questions: r.questions.length,
    status: r.status,
    review: marks[r.id] ?? null,
  }));
}

export async function startOral(userId: string, rubricId: string) {
  const rubric = ORAL_RUBRIC_BY_ID.get(rubricId);
  if (!rubric) return null;
  const first = rubric.questions[0]!;
  const state: OralState = {
    rubricId,
    index: 0,
    followUpAsked: false,
    transcript: [
      { role: 'examiner', kind: 'transition', text: 'Buongiorno. Cominciamo: si prenda il tempo per organizzare la risposta.' },
      { role: 'examiner', kind: 'question', questionId: first.id, text: first.prompt },
    ],
    answers: {},
    evaluations: [],
  };
  const db = await getDb();
  const [row] = await db
    .insert(s.oralSessions)
    .values({ userId, rubricId, topicId: rubric.topicId, state })
    .returning({ id: s.oralSessions.id });
  return { sessionId: row!.id, state: publicState(state) };
}

/** What the student sees: never the key points of a question still open. */
export function publicState(state: OralState) {
  const rubric = ORAL_RUBRIC_BY_ID.get(state.rubricId)!;
  return {
    rubricId: state.rubricId,
    title: rubric.title,
    index: state.index,
    total: rubric.questions.length,
    finished: state.index >= rubric.questions.length,
    transcript: state.transcript,
  };
}

async function load(userId: string, sessionId: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(s.oralSessions)
    .where(and(eq(s.oralSessions.id, sessionId), eq(s.oralSessions.userId, userId)));
  return row ?? null;
}

function outcomeOf(coverage: number): 'correct' | 'partial' | 'incorrect' {
  return coverage >= 0.75 ? 'correct' : coverage >= 0.4 ? 'partial' : 'incorrect';
}

export async function answerOral(userId: string, sessionId: string, text: string) {
  const row = await load(userId, sessionId);
  if (!row || row.finishedAt) return null;
  const state = structuredClone(row.state as OralState);
  const rubric = ORAL_RUBRIC_BY_ID.get(state.rubricId);
  if (!rubric) return null;
  const q = rubric.questions[state.index];
  if (!q) return null;
  const answer = text.trim().slice(0, 4000);
  if (!answer) return { state: publicState(state), report: null };

  state.transcript.push({ role: 'student', text: answer, questionId: q.id });
  state.answers[q.id] = `${state.answers[q.id] ?? ''} ${answer}`.trim();
  const ev = evaluateOralAnswer(q, state.answers[q.id]!);

  const corrections = ev.misconceptions.filter(
    (c) => !state.transcript.some((t) => t.kind === 'correction' && t.text.includes(c)),
  );
  for (const c of corrections) state.transcript.push({ role: 'examiner', kind: 'correction', questionId: q.id, text: `Attenzione: ${c}` });

  if (ev.coverage < COVERAGE_OK && !state.followUpAsked && ev.followUp && !ev.tooShort) {
    state.followUpAsked = true;
    state.transcript.push({ role: 'examiner', kind: 'follow_up', questionId: q.id, text: ev.followUp });
  } else if (ev.tooShort && !state.followUpAsked) {
    state.followUpAsked = true;
    state.transcript.push({
      role: 'examiner',
      kind: 'follow_up',
      questionId: q.id,
      text: 'Può essere più preciso? Provi a strutturare la risposta: definizione, meccanismo, conseguenze.',
    });
  } else {
    state.evaluations = [...state.evaluations.filter((e) => e.questionId !== q.id), ev];
    state.index += 1;
    state.followUpAsked = false;
    const next = rubric.questions[state.index];
    if (next) {
      state.transcript.push({ role: 'examiner', kind: 'transition', text: ev.coverage >= COVERAGE_OK ? 'Bene.' : 'Va bene, andiamo avanti.' });
      state.transcript.push({ role: 'examiner', kind: 'question', questionId: next.id, text: next.prompt });
    } else {
      state.transcript.push({ role: 'examiner', kind: 'closing', text: 'Grazie, abbiamo finito. Le preparo il resoconto.' });
    }
  }

  const db = await getDb();
  let report: OralReport | null = null;
  if (state.index >= rubric.questions.length) {
    report = buildOralReport(rubric, state.evaluations);
    await db.update(s.oralSessions).set({ state, report, finishedAt: new Date() }).where(eq(s.oralSessions.id, sessionId));
    await recordEvents(
      userId,
      state.evaluations.map((e) => {
        const question = rubric.questions.find((x) => x.id === e.questionId)!;
        return {
          topicId: question.topicId,
          kind: 'oral_answer',
          outcome: outcomeOf(e.coverage),
          weight: 1.5,
          environment: 'oral',
          payload: { rubricId: rubric.id, questionId: e.questionId, coverage: Math.round(e.coverage * 100) / 100 },
        };
      }),
    );
  } else {
    await db.update(s.oralSessions).set({ state }).where(eq(s.oralSessions.id, sessionId));
  }
  return { state: publicState(state), report };
}

/** Stop early: unanswered questions count as not covered in the report. */
export async function finishOral(userId: string, sessionId: string) {
  const row = await load(userId, sessionId);
  if (!row) return null;
  if (row.finishedAt && row.report) return { state: publicState(row.state as OralState), report: row.report as OralReport };
  const state = structuredClone(row.state as OralState);
  const rubric = ORAL_RUBRIC_BY_ID.get(state.rubricId)!;
  for (const q of rubric.questions.slice(state.index)) {
    const said = state.answers[q.id];
    if (said) state.evaluations.push(evaluateOralAnswer(q, said));
  }
  state.index = rubric.questions.length;
  state.transcript.push({ role: 'examiner', kind: 'closing', text: 'Chiudiamo qui. Le preparo il resoconto.' });
  const report = buildOralReport(rubric, state.evaluations);
  const db = await getDb();
  await db.update(s.oralSessions).set({ state, report, finishedAt: new Date() }).where(eq(s.oralSessions.id, sessionId));
  if (state.evaluations.length)
    await recordEvents(
      userId,
      state.evaluations.map((e) => ({
        topicId: rubric.questions.find((x) => x.id === e.questionId)!.topicId,
        kind: 'oral_answer',
        outcome: outcomeOf(e.coverage),
        weight: 1.5,
        environment: 'oral',
        payload: { rubricId: rubric.id, questionId: e.questionId },
      })),
    );
  return { state: publicState(state), report };
}

export async function getOral(userId: string, sessionId: string) {
  const row = await load(userId, sessionId);
  if (!row) return null;
  return { state: publicState(row.state as OralState), report: (row.report as OralReport | null) ?? null };
}

export async function recentOrals(userId: string, limit = 10) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.oralSessions)
    .where(eq(s.oralSessions.userId, userId))
    .orderBy(desc(s.oralSessions.startedAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    rubricId: r.rubricId,
    title: ORAL_RUBRIC_BY_ID.get(r.rubricId)?.title ?? r.rubricId,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    band: (r.report as OralReport | null)?.band ?? null,
  }));
}
