/**
 * Subscription architecture: plans, quotas and entitlements.
 *
 * Prices are the hypotheses in docs/COST_TRACKER.md ("Pricing to test") and
 * quotas come from its cost model. No payment provider is connected: a plan
 * change happens only through the server (admin or the development switch),
 * never through a checkout. The free local professor, the rubric-evaluated
 * oral simulator, quizzes, flashcards, HeartLab and the Virtual Hospital are
 * never metered; the quotas below apply to the paid model, document
 * processing and oral exams evaluated by the paid model.
 */
export const PLAN_IDS = ['free', 'premium', 'pro'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface PlanQuotas {
  /** Messages answered by the paid model per calendar month (all tasks). */
  aiMessagesPerMonth: number;
  /** Of those, tasks routed to the deeper model (explanations, oral evaluation, debrief). */
  deepTasksPerMonth: number;
  /** Uploaded documents processed per calendar month. */
  documentsPerMonth: number;
  /** Largest document accepted, in pages. */
  documentMaxPages: number;
  /** Oral exams evaluated by the paid model per calendar month (rubric-evaluated orals are unlimited). */
  oralSessionsPerMonth: number;
  /** Voice minutes (speech-to-text and text-to-speech) per calendar month. */
  voiceMinutesPerMonth: number;
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  /** Price hypotheses in euros, VAT included. Nothing is charged. */
  priceMonthlyEur: number;
  priceAnnualEur: number | null;
  quotas: PlanQuotas;
  /** Ceiling on paid AI spend for one user in a month, above the expected quota cost. */
  aiMonthlyEurCap: number;
  features: string[];
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'Per iniziare: professore offline, quiz, flashcard e HeartLab.',
    priceMonthlyEur: 0,
    priceAnnualEur: 0,
    quotas: {
      aiMessagesPerMonth: 40,
      deepTasksPerMonth: 0,
      documentsPerMonth: 3,
      documentMaxPages: 30,
      oralSessionsPerMonth: 1,
      voiceMinutesPerMonth: 0,
    },
    aiMonthlyEurCap: 0.25,
    features: [
      'Professore offline sulle schede curate, senza limiti',
      'HeartLab 3D e simulatore fisiologico',
      'Quiz, flashcard con ripetizione spaziata, piano di studio',
      'Esame orale simulato con griglia di valutazione, senza limiti',
      'Ospedale virtuale: casi clinici con debriefing',
      '3 documenti al mese (fino a 30 pagine)',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    tagline: 'Per chi prepara un esame: più AI, più documenti, più orali.',
    priceMonthlyEur: 9.99,
    priceAnnualEur: 69,
    quotas: {
      aiMessagesPerMonth: 400,
      deepTasksPerMonth: 40,
      documentsPerMonth: 20,
      documentMaxPages: 150,
      oralSessionsPerMonth: 8,
      voiceMinutesPerMonth: 0,
    },
    aiMonthlyEurCap: 3,
    features: [
      'Tutto il piano Free',
      '400 messaggi al mese con il Professore AI',
      '20 documenti al mese (fino a 150 pagine)',
      '8 orali al mese valutati dal Professore AI',
      'Debriefing dei casi clinici con il Professore AI',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'Per la sessione intensiva: quote più alte e voce.',
    priceMonthlyEur: 14.99,
    priceAnnualEur: 109,
    quotas: {
      aiMessagesPerMonth: 800,
      deepTasksPerMonth: 80,
      documentsPerMonth: 30,
      documentMaxPages: 300,
      oralSessionsPerMonth: 20,
      voiceMinutesPerMonth: 60,
    },
    aiMonthlyEurCap: 6,
    features: [
      'Tutto il piano Premium',
      '800 messaggi al mese con il Professore AI',
      '30 documenti al mese (fino a 300 pagine)',
      '20 orali al mese valutati dal Professore AI',
      '60 minuti di voce al mese (quando la voce sarà attiva)',
    ],
  },
};

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === 'string' && (PLAN_IDS as readonly string[]).includes(value);
}

/** First instant of the calendar month (UTC) that contains `now`. */
export function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** `YYYY-MM` of the calendar month (UTC) that contains `now`. */
export function monthKey(now: Date): string {
  return monthStart(now).toISOString().slice(0, 7);
}
