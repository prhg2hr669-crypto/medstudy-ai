import { matchesKeywordGroups, normalizeText, type Question } from '@medstudy/content';

export type AnswerResponse =
  | { type: 'mcq' | 'clinical'; optionId: string }
  | { type: 'true_false'; value: boolean }
  | { type: 'completion'; text: string }
  | { type: 'open'; text: string };

export type Outcome = 'correct' | 'incorrect' | 'partial';

export interface GradeResult {
  outcome: Outcome;
  /** 0–1. */
  score: number;
  /** The right answer in words. */
  correctAnswer: string;
  /** Rationale of the chosen option, or why the answer is (in)complete. */
  feedback: string;
  coveredKeyPoints?: string[];
  missingKeyPoints?: string[];
}

/** Relative tolerance for numeric completion answers (rounding differences). */
const NUMERIC_TOLERANCE = 0.01;

function parseNumber(s: string): number | null {
  const m = s
    .replace(/\s/g, '')
    .replace(/%$/, '')
    .replace(',', '.')
    .match(/^-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function cleanCompletion(s: string): string {
  return normalizeText(s)
    .replace(/[.;:!?"]+$/g, '')
    .replace(/^(il|lo|la|i|gli|le|l')\s*/, '')
    .trim();
}

export function completionMatches(given: string, accepted: string[]): boolean {
  const g = cleanCompletion(given);
  if (!g) return false;
  for (const a of accepted) {
    const c = cleanCompletion(a);
    if (g === c) return true;
    const gn = parseNumber(g);
    const an = parseNumber(c);
    if (gn !== null && an !== null && /^-?[\d.,]+\s*%?\s*([a-z/]+)?$/.test(g)) {
      if (Math.abs(gn - an) <= Math.max(Math.abs(an) * NUMERIC_TOLERANCE, 1e-9)) return true;
    }
  }
  return false;
}

/** Deterministic grading of every question type. Open answers are graded by key-point coverage. */
export function gradeAnswer(q: Question, r: AnswerResponse): GradeResult {
  switch (q.type) {
    case 'mcq':
    case 'clinical': {
      const right = q.options.find((o) => o.id === q.correct)!;
      const chosen = r.type === 'mcq' || r.type === 'clinical' ? q.options.find((o) => o.id === r.optionId) : undefined;
      const ok = chosen?.id === q.correct;
      return {
        outcome: ok ? 'correct' : 'incorrect',
        score: ok ? 1 : 0,
        correctAnswer: right.text,
        feedback: chosen ? chosen.rationale : 'Nessuna opzione selezionata.',
      };
    }
    case 'true_false': {
      const ok = r.type === 'true_false' && r.value === q.correct;
      return {
        outcome: ok ? 'correct' : 'incorrect',
        score: ok ? 1 : 0,
        correctAnswer: q.correct ? 'Vero' : 'Falso',
        feedback: q.explanation,
      };
    }
    case 'completion': {
      const ok = r.type === 'completion' && completionMatches(r.text, q.answers);
      return {
        outcome: ok ? 'correct' : 'incorrect',
        score: ok ? 1 : 0,
        correctAnswer: q.answers[0]!,
        feedback: q.explanation,
      };
    }
    case 'open': {
      const text = r.type === 'open' ? normalizeText(r.text) : '';
      const covered = q.keyPoints.filter((k) => matchesKeywordGroups(text, k.keywords)).map((k) => k.text);
      const missing = q.keyPoints.filter((k) => !covered.includes(k.text)).map((k) => k.text);
      const score = q.keyPoints.length ? covered.length / q.keyPoints.length : 0;
      const outcome: Outcome = score >= 0.75 ? 'correct' : score >= 0.35 ? 'partial' : 'incorrect';
      return {
        outcome,
        score,
        correctAnswer: q.modelAnswer,
        feedback:
          missing.length === 0
            ? 'Hai toccato tutti i punti chiave.'
            : `Punti chiave da aggiungere: ${missing.join('; ')}.`,
        coveredKeyPoints: covered,
        missingKeyPoints: missing,
      };
    }
  }
}
