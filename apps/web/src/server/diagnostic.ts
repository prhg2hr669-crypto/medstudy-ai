import { DIAGNOSTIC_QUESTION_IDS, QUESTION_BY_ID } from '@medstudy/content';
import { gradeAnswer, type AnswerResponse, type Outcome } from '@medstudy/learning';
import { publicQuestion } from './quiz';
import { recordEvents } from './learning';
import { reviewMarks } from './review';

/**
 * Entry diagnostic: six curated questions across anatomy, physiology,
 * electrophysiology and clinic. It seeds the learner model so the first
 * recommendations are not blind; "non lo so" is recorded as a gap, not a guess.
 */
export async function diagnosticQuestions() {
  const questions = DIAGNOSTIC_QUESTION_IDS.map((id) => QUESTION_BY_ID.get(id)).flatMap((q) => (q ? [q] : []));
  const marks = await reviewMarks('question', questions.map((q) => q.id));
  return questions.map((q) => publicQuestion(q, marks));
}

type DiagnosticResponse =
  | { type: 'mcq' | 'clinical'; optionId: string }
  | { type: 'true_false'; value: boolean }
  | { type: 'completion'; text: string }
  | { type: 'skip' };

interface DiagnosticResult {
  questionId: string;
  topicId: string;
  outcome: Outcome;
  skipped: boolean;
  correctAnswer: string | null;
  explanation: string;
}

const DIAGNOSTIC = new Set<string>(DIAGNOSTIC_QUESTION_IDS);

export async function submitDiagnostic(userId: string, answers: { questionId: string; response: DiagnosticResponse }[]) {
  const results: DiagnosticResult[] = [];
  for (const { questionId, response } of answers) {
    const q = QUESTION_BY_ID.get(questionId);
    if (!q || !DIAGNOSTIC.has(questionId)) continue;
    if (response.type === 'skip') {
      results.push({ questionId, topicId: q.topicId, outcome: 'incorrect', skipped: true, correctAnswer: null, explanation: q.explanation });
      continue;
    }
    let r: AnswerResponse | null = null;
    if ((q.type === 'mcq' || q.type === 'clinical') && 'optionId' in response) r = { type: q.type, optionId: response.optionId };
    else if (q.type === 'true_false' && response.type === 'true_false') r = response;
    else if (q.type === 'completion' && response.type === 'completion') r = response;
    if (!r) continue;
    const g = gradeAnswer(q, r);
    results.push({ questionId, topicId: q.topicId, outcome: g.outcome, skipped: false, correctAnswer: g.correctAnswer, explanation: q.explanation });
  }
  await recordEvents(
    userId,
    results.map((r) => ({ topicId: r.topicId, kind: 'diagnostic', outcome: r.outcome, weight: r.skipped ? 0.6 : 1, environment: 'onboarding', payload: { questionId: r.questionId, skipped: r.skipped } })),
  );
  return { results };
}
