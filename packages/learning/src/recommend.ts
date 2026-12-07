import { GRAPH, TOPIC_BY_ID, prerequisitesOf, topologicalOrder, type TopicGraph } from '@medstudy/content';
import type { TopicAssessment, TopicStateName } from './states';

export type RecommendationKind =
  | 'start_diagnostic'
  | 'review_flashcards'
  | 'fix_prerequisite'
  | 'study_topic'
  | 'practice_quiz'
  | 'review_topic'
  | 'oral_practice'
  | 'heartlab'
  | 'clinical_case';

export interface Recommendation {
  kind: RecommendationKind;
  topicId?: string;
  title: string;
  /** Always shown to the student: why this, why now. */
  reason: string;
  minutes: number;
  priority: number;
  href: string;
}

export interface ExamInput {
  id: string;
  name: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  format?: 'oral' | 'written' | 'mixed';
  topicIds: string[];
}

export interface RecommendInput {
  now: Date;
  assessments: Map<string, TopicAssessment>;
  dueFlashcards: number;
  exams: ExamInput[];
  diagnosticDone: boolean;
  graph?: TopicGraph;
  limit?: number;
}

const title = (id: string) => TOPIC_BY_ID.get(id)?.titleIt ?? id;
const stateOf = (a: Map<string, TopicAssessment>, id: string): TopicStateName => a.get(id)?.state ?? 'not_studied';
const DAY = 86_400_000;

export function daysUntil(date: string, now: Date): number {
  const d = new Date(`${date}T00:00:00Z`).getTime();
  const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((d - today) / DAY);
}

/**
 * Rhythm topics practised by reading tracings in the HeartLab ECG lab, as a
 * guided reading drawn from one group of patterns (the groups of
 * packages/sim/src/ecg-lab.ts; null draws from all of them).
 */
const ECG_READING: Record<string, { group: string | null; title: string }> = {
  'cv.ep.normal_ecg': { group: null, title: 'tutti i quadri' },
  'cv.ep.sinus_rhythms': { group: 'sinus', title: 'ritmo sinusale' },
  'cv.ep.atrial_fibrillation': { group: 'supraventricular', title: 'aritmie sopraventricolari' },
  'cv.ep.atrial_flutter': { group: 'supraventricular', title: 'aritmie sopraventricolari' },
  'cv.ep.av_block': { group: 'av', title: 'conduzione atrioventricolare' },
  'cv.ep.bundle_branch_block': { group: 'branches', title: 'conduzione nelle branche' },
  'cv.ep.ventricular_arrhythmias': { group: 'ventricular', title: 'aritmie ventricolari' },
};

function environmentFor(
  topicId: string,
): (Pick<Recommendation, 'kind' | 'href' | 'title'> & { reason?: string }) | null {
  const ecg = ECG_READING[topicId];
  if (ecg)
    return {
      kind: 'heartlab',
      href: `/heartlab/ecg?mode=lettura${ecg.group ? `&gruppo=${ecg.group}` : ''}`,
      title: `Lettura guidata di ECG: ${ecg.title}`,
      reason: `“${title(topicId)}” è in consolidamento: leggere qualche tracciato con metodo, passo per passo, lo rende un riconoscimento sicuro.`,
    };
  if (
    topicId.startsWith('cv.physio') ||
    topicId === 'cv.path.aortic_stenosis' ||
    topicId === 'cv.path.mitral_regurgitation'
  )
    return {
      kind: 'heartlab',
      href: `/heartlab?topic=${topicId}`,
      title: `Esperimento in HeartLab: ${title(topicId)}`,
    };
  if (
    [
      'cv.path.stemi',
      'cv.path.acs',
      'cv.clin.chest_pain',
      'cv.clin.reperfusion',
      'cv.path.myocardial_infarction',
    ].includes(topicId)
  )
    return {
      kind: 'clinical_case',
      href: '/ospedale/stemi',
      title: 'Caso clinico: dolore toracico in pronto soccorso',
    };
  return null;
}

/**
 * Daily next-best actions. Deterministic rules, each with its reason:
 * diagnostic first, then due flashcards, then weak prerequisites before the
 * topics that depend on them, exam topics by date and prerequisite order,
 * reviews of topics at risk of being forgotten, and practice of topics in
 * consolidation, with the 3D lab or the clinical case when they fit.
 */
export function recommend(input: RecommendInput): Recommendation[] {
  const g = input.graph ?? GRAPH;
  const a = input.assessments;
  const out: Recommendation[] = [];
  const seen = new Set<string>();
  const push = (r: Recommendation) => {
    const key = `${r.kind}:${r.topicId ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(r);
  };

  if (!input.diagnosticDone) {
    push({
      kind: 'start_diagnostic',
      title: 'Verifica iniziale (6 domande)',
      reason: 'Serve a costruire la tua mappa di partenza: senza dati ogni consiglio sarebbe un’ipotesi.',
      minutes: 4,
      priority: 100,
      href: '/benvenuto/verifica',
    });
  }

  if (input.dueFlashcards > 0) {
    push({
      kind: 'review_flashcards',
      title: `Ripassa ${input.dueFlashcards} flashcard`,
      reason: 'Sono in scadenza oggi: ripassarle ora, prima che vengano dimenticate, rende il ricordo più stabile.',
      minutes: Math.max(3, Math.ceil(input.dueFlashcards * 0.4)),
      priority: 90,
      href: '/flashcard',
    });
  }

  const upcoming = input.exams
    .map((e) => ({ ...e, days: daysUntil(e.date, input.now) }))
    .filter((e) => e.days >= 0)
    .sort((x, y) => x.days - y.days);

  // Weak topics: fix weak or unseen prerequisites first.
  const weak = [...a.values()].filter((x) => x.state === 'weak').map((x) => x.topicId);
  for (const id of weak) {
    const blockers = prerequisitesOf(g, id).filter((p) =>
      ['weak', 'not_studied', 'introduced'].includes(stateOf(a, p)),
    );
    if (blockers.length) {
      const p = topologicalOrder(g, blockers)[0]!;
      push({
        kind: 'fix_prerequisite',
        topicId: p,
        title: `Rinforza ${title(p)}`,
        reason: `Le difficoltà su “${title(id)}” dipendono probabilmente da “${title(p)}”, che ne è un prerequisito (stato: ${stateOf(a, p) === 'weak' ? 'debole' : 'non ancora studiato'}).`,
        minutes: 20,
        priority: 80,
        href: `/argomenti/${p}`,
      });
    } else {
      push({
        kind: 'practice_quiz',
        topicId: id,
        title: `Esercitati su ${title(id)}`,
        reason: `Nelle ultime verifiche su “${title(id)}” prevalgono gli errori: una sessione mirata con spiegazioni è il modo più rapido per correggere.`,
        minutes: 15,
        priority: 75,
        href: `/quiz?topic=${id}`,
      });
    }
  }

  // Exam topics, nearest exam first, prerequisite order.
  for (const exam of upcoming) {
    const urgency = exam.days <= 7 ? 20 : exam.days <= 21 ? 10 : 0;
    const order = topologicalOrder(g, exam.topicIds);
    for (const id of order) {
      const st = stateOf(a, id);
      if (st === 'not_studied' || st === 'introduced') {
        push({
          kind: 'study_topic',
          topicId: id,
          title: `Studia ${title(id)}`,
          reason: `Fa parte del programma di “${exam.name}” (tra ${exam.days} giorni) e non l’hai ancora verificato.`,
          minutes: 25,
          priority: 60 + urgency,
          href: `/argomenti/${id}`,
        });
        break;
      }
    }
    if (exam.format !== 'written' && exam.days <= 14) {
      push({
        kind: 'oral_practice',
        title: `Simula l’orale di ${exam.name}`,
        reason: `Mancano ${exam.days} giorni: allenare l’esposizione a voce rivela le lacune che i quiz non mostrano.`,
        minutes: 15,
        priority: 55 + urgency,
        href: '/orale',
      });
    }
  }

  for (const x of a.values()) {
    if (x.state === 'needs_review') {
      push({
        kind: 'review_topic',
        topicId: x.topicId,
        title: `Ripassa ${title(x.topicId)}`,
        reason: x.explanation,
        minutes: 10,
        priority: 50,
        href: `/quiz?topic=${x.topicId}&mode=review`,
      });
    }
  }

  for (const x of a.values()) {
    if (x.state === 'developing' || x.state === 'practised') {
      const env = environmentFor(x.topicId);
      if (env)
        push({
          kind: env.kind,
          href: env.href,
          title: env.title,
          topicId: x.topicId,
          reason:
            env.reason ?? `“${title(x.topicId)}” è in consolidamento: vederlo in azione aiuta a fissare il meccanismo.`,
          minutes: 15,
          priority: 40,
        });
      else
        push({
          kind: 'practice_quiz',
          topicId: x.topicId,
          title: `Consolida ${title(x.topicId)}`,
          reason: `Le risposte su “${title(x.topicId)}” sono buone ma non ancora stabili: qualche domanda in più in un giorno diverso lo consolida.`,
          minutes: 10,
          priority: 35,
          href: `/quiz?topic=${x.topicId}`,
        });
    }
  }

  if (out.length < 3) {
    const next = topologicalOrder(g, [...g.topics.keys()]).find(
      (id) => stateOf(a, id) === 'not_studied' && g.topics.get(id)?.kind !== 'area',
    );
    if (next)
      push({
        kind: 'study_topic',
        topicId: next,
        title: `Inizia ${title(next)}`,
        reason: 'È il prossimo argomento del percorso cardiovascolare in ordine di prerequisiti.',
        minutes: 20,
        priority: 20,
        href: `/argomenti/${next}`,
      });
  }

  return out.sort((x, y) => y.priority - x.priority).slice(0, input.limit ?? 6);
}
