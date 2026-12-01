import { matchesKeywordGroups, normalizeText, type OralRubric } from '@medstudy/content';

type RubricQuestion = OralRubric['questions'][number];

export interface OralAnswerEvaluation {
  questionId: string;
  covered: { id: string; text: string; weight: number }[];
  missing: { id: string; text: string; weight: number; followUp: string }[];
  misconceptions: string[];
  /** Weighted coverage 0–1. */
  coverage: number;
  /** Follow-up the examiner asks next, from the most important missing point. */
  followUp: string | null;
  /** Very short answers are flagged: coverage is not meaningful. */
  tooShort: boolean;
}

export function evaluateOralAnswer(q: RubricQuestion, transcript: string): OralAnswerEvaluation {
  const text = normalizeText(transcript);
  const covered: OralAnswerEvaluation['covered'] = [];
  const missing: OralAnswerEvaluation['missing'] = [];
  for (const k of q.keyPoints) {
    if (matchesKeywordGroups(text, k.keywords)) covered.push({ id: k.id, text: k.text, weight: k.weight });
    else missing.push({ id: k.id, text: k.text, weight: k.weight, followUp: k.followUp });
  }
  const misconceptions = q.misconceptions
    .filter((m) => m.patterns.some((p) => new RegExp(p, 'i').test(text)))
    .map((m) => m.correction);
  const total = q.keyPoints.reduce((s, k) => s + k.weight, 0);
  const got = covered.reduce((s, k) => s + k.weight, 0);
  const next = [...missing].sort((a, b) => b.weight - a.weight)[0];
  return {
    questionId: q.id,
    covered,
    missing,
    misconceptions,
    coverage: total ? got / total : 0,
    followUp: next ? next.followUp : null,
    tooShort: text.split(' ').filter(Boolean).length < 8,
  };
}

export interface OralReport {
  rubricId: string;
  questions: OralAnswerEvaluation[];
  coverage: number;
  strengths: string[];
  gaps: string[];
  inaccuracies: string[];
  /** Qualitative band; explicitly not an exam grade. */
  band: 'da_rivedere' | 'parziale' | 'buona' | 'solida';
  summary: string;
}

const BANDS: { min: number; band: OralReport['band']; text: string }[] = [
  { min: 0.85, band: 'solida', text: 'Esposizione solida: hai toccato quasi tutti i punti chiave.' },
  { min: 0.6, band: 'buona', text: 'Buona esposizione, con alcuni punti da completare.' },
  { min: 0.35, band: 'parziale', text: 'Risposte parziali: lavora sui punti mancanti prima di una nuova simulazione.' },
  { min: 0, band: 'da_rivedere', text: 'Argomento da rivedere: riparti dalle schede e dagli esperimenti collegati.' },
];

export function buildOralReport(rubric: OralRubric, evaluations: OralAnswerEvaluation[]): OralReport {
  const weights = rubric.questions.map((q) => q.keyPoints.reduce((s, k) => s + k.weight, 0));
  let got = 0;
  let total = 0;
  rubric.questions.forEach((q, i) => {
    const ev = evaluations.find((e) => e.questionId === q.id);
    total += weights[i]!;
    if (ev) got += ev.coverage * weights[i]!;
  });
  const coverage = total ? got / total : 0;
  const { band, text } = BANDS.find((b) => coverage >= b.min)!;
  const inaccuracies = [...new Set(evaluations.flatMap((e) => e.misconceptions))];
  return {
    rubricId: rubric.id,
    questions: evaluations,
    coverage,
    strengths: evaluations.flatMap((e) => e.covered.map((c) => c.text)),
    gaps: evaluations.flatMap((e) => e.missing.map((m) => m.text)),
    inaccuracies,
    band: inaccuracies.length > 0 && band === 'solida' ? 'buona' : band,
    summary: `${text}${inaccuracies.length ? ' Attenzione alle imprecisioni segnalate.' : ''} Questo resoconto è un allenamento, non un voto d’esame.`,
  };
}
