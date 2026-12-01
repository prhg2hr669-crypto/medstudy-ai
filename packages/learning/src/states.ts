/**
 * Topic states of the learning profile (PRODUCT_REQUIREMENTS): every state
 * comes with the evidence it is based on, a reliability level and an
 * Italian explanation. No mastery percentages are shown to the student.
 */

export type EventOutcome = 'correct' | 'incorrect' | 'partial' | 'neutral';

export interface LearningEventInput {
  topicId: string;
  /** quiz_answer, flashcard_review, oral_point, lesson_view, sim_decision, heartlab, diagnostic, … */
  kind: string;
  outcome: EventOutcome;
  /** Relative importance (default 1). */
  weight?: number;
  at: Date;
}

export const TOPIC_STATES = [
  'not_studied',
  'introduced',
  'practised',
  'weak',
  'developing',
  'consolidated',
  'needs_review',
] as const;
export type TopicStateName = (typeof TOPIC_STATES)[number];

export const TOPIC_STATE_LABELS: Record<TopicStateName, string> = {
  not_studied: 'Non ancora studiato',
  introduced: 'Introdotto',
  practised: 'Esercitato',
  weak: 'Debole',
  developing: 'In consolidamento',
  consolidated: 'Consolidato',
  needs_review: 'Da ripassare',
};

export type Reliability = 'low' | 'medium' | 'high';

export interface TopicEvidence {
  graded: number;
  correct: number;
  partial: number;
  incorrect: number;
  exposures: number;
  distinctDays: number;
  /** Recency-weighted accuracy 0–1 (internal; never shown as a percentage). */
  weightedAccuracy: number;
  lastActivity: string | null;
  daysSinceLast: number | null;
}

export interface TopicAssessment {
  topicId: string;
  state: TopicStateName;
  reliability: Reliability;
  evidence: TopicEvidence;
  explanation: string;
}

const DAY = 86_400_000;
/** Half-life of evidence: an answer from 14 days ago counts half as much. */
const HALF_LIFE_DAYS = 14;
/** After this many days without practice a topic needs review. */
const REVIEW_AFTER_DAYS = { developing: 10, consolidated: 30 } as const;

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function assessTopic(topicId: string, events: LearningEventInput[], now: Date): TopicAssessment {
  const mine = events.filter((e) => e.topicId === topicId);
  const graded = mine.filter((e) => e.outcome !== 'neutral');
  const exposures = mine.length - graded.length;
  const correct = graded.filter((e) => e.outcome === 'correct').length;
  const partial = graded.filter((e) => e.outcome === 'partial').length;
  const incorrect = graded.filter((e) => e.outcome === 'incorrect').length;
  const days = new Set(graded.map((e) => dayKey(e.at)));
  const last = mine.reduce<Date | null>((acc, e) => (!acc || e.at > acc ? e.at : acc), null);
  const lastGraded = graded.reduce<Date | null>((acc, e) => (!acc || e.at > acc ? e.at : acc), null);

  let num = 0;
  let den = 0;
  for (const e of graded) {
    const age = Math.max(0, (now.getTime() - e.at.getTime()) / DAY);
    const w = (e.weight ?? 1) * Math.pow(0.5, age / HALF_LIFE_DAYS);
    num += w * (e.outcome === 'correct' ? 1 : e.outcome === 'partial' ? 0.5 : 0);
    den += w;
  }
  const acc = den > 0 ? num / den : 0;
  const daysSince = lastGraded ? Math.floor((now.getTime() - lastGraded.getTime()) / DAY) : null;

  const evidence: TopicEvidence = {
    graded: graded.length,
    correct,
    partial,
    incorrect,
    exposures,
    distinctDays: days.size,
    weightedAccuracy: Math.round(acc * 1000) / 1000,
    lastActivity: last ? last.toISOString() : null,
    daysSinceLast: daysSince,
  };

  const reliability: Reliability =
    graded.length >= 10 && days.size >= 3 ? 'high' : graded.length >= 5 ? 'medium' : 'low';

  const counts = `${plural(graded.length, 'risposta valutata', 'risposte valutate')} in ${plural(days.size, 'giorno', 'giorni')} (${correct} corrette, ${partial} parziali, ${incorrect} errate)`;
  const when =
    daysSince === null
      ? ''
      : daysSince === 0
        ? ' Ultima verifica oggi.'
        : ` Ultima verifica ${plural(daysSince, 'giorno', 'giorni')} fa.`;

  let state: TopicStateName;
  let why: string;
  if (mine.length === 0) {
    state = 'not_studied';
    why = 'Non ci sono ancora attività su questo argomento.';
  } else if (graded.length === 0) {
    state = 'introduced';
    why = `Hai aperto ${plural(exposures, 'contenuto', 'contenuti')} ma non hai ancora risposto a domande: lo stato si aggiornerà con la prima verifica.`;
  } else if (graded.length < 3) {
    state = 'practised';
    why = `Basato su ${counts}. Servono almeno 3 risposte per una stima più affidabile.`;
  } else if (acc < 0.5) {
    state = 'weak';
    why = `Basato su ${counts}: nelle verifiche recenti prevalgono gli errori.`;
  } else if (acc < 0.8) {
    state = 'developing';
    why = `Basato su ${counts}: risposte in maggioranza corrette ma non ancora stabili.`;
  } else if (days.size < 2) {
    state = 'developing';
    why = `Basato su ${counts}: ottimo risultato, ma va confermato in un altro giorno prima di considerarlo consolidato.`;
  } else {
    state = 'consolidated';
    why = `Basato su ${counts}: risposte corrette e stabili in giorni diversi.`;
  }

  if ((state === 'consolidated' || state === 'developing') && daysSince !== null) {
    const limit = REVIEW_AFTER_DAYS[state];
    if (daysSince > limit) {
      why = `${why} Non lo verifichi da più di ${limit} giorni: un ripasso ora costa poco e previene l’oblio.`;
      state = 'needs_review';
    }
  }

  return { topicId, state, reliability, evidence, explanation: `${why}${state === 'needs_review' ? '' : when}`.trim() };
}

export function assessTopics(
  topicIds: string[],
  events: LearningEventInput[],
  now: Date,
): Map<string, TopicAssessment> {
  const byTopic = new Map<string, LearningEventInput[]>();
  for (const e of events) (byTopic.get(e.topicId) ?? byTopic.set(e.topicId, []).get(e.topicId)!).push(e);
  return new Map(topicIds.map((id) => [id, assessTopic(id, byTopic.get(id) ?? [], now)]));
}
