import { GRAPH, TOPIC_BY_ID, prerequisitesOf, topologicalOrder, type TopicGraph } from '@medstudy/content';
import { daysUntil, type ExamInput } from './recommend';
import type { TopicAssessment, TopicStateName } from './states';

export type PlanActivity = 'study' | 'practice' | 'review' | 'flashcards' | 'exam_sim' | 'oral_sim';

export interface PlanItem {
  day: string;
  topicId: string;
  activity: PlanActivity;
  minutes: number;
  reason: string;
  examId?: string;
}

export interface PlanInput {
  now: Date;
  exams: ExamInput[];
  dailyMinutes: number;
  assessments: Map<string, TopicAssessment>;
  graph?: TopicGraph;
  /** Horizon when there is no exam. */
  defaultDays?: number;
}

const ACTIVITY_LABELS: Record<PlanActivity, string> = {
  study: 'Studio',
  practice: 'Esercizi',
  review: 'Ripasso',
  flashcards: 'Flashcard',
  exam_sim: 'Simulazione d’esame',
  oral_sim: 'Simulazione orale',
};
export { ACTIVITY_LABELS };

const title = (id: string) => TOPIC_BY_ID.get(id)?.titleIt ?? id;
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Work each state still needs, in minutes. */
function workFor(state: TopicStateName): { activity: PlanActivity; minutes: number }[] {
  switch (state) {
    case 'not_studied':
    case 'introduced':
      return [
        { activity: 'study', minutes: 30 },
        { activity: 'practice', minutes: 15 },
      ];
    case 'weak':
      return [
        { activity: 'study', minutes: 20 },
        { activity: 'practice', minutes: 20 },
      ];
    case 'practised':
    case 'developing':
      return [{ activity: 'practice', minutes: 15 }];
    case 'needs_review':
      return [{ activity: 'review', minutes: 15 }];
    case 'consolidated':
      return [];
  }
}

/**
 * Day-by-day plan up to each exam. Topics are taken in prerequisite order
 * (unseen prerequisites are added), the work depends on each topic's state,
 * every study session gets spaced reviews (+1, +3, +7 days) and the last
 * days before an exam are kept for simulations. The plan never exceeds the
 * daily minutes; what does not fit is reported in `overflow`.
 */
export function buildStudyPlan(input: PlanInput): {
  days: { day: string; items: PlanItem[]; minutes: number }[];
  overflow: PlanItem[];
} {
  const g = input.graph ?? GRAPH;
  const today = input.now.toISOString().slice(0, 10);
  const exams = input.exams
    .map((e) => ({ ...e, days: daysUntil(e.date, input.now) }))
    .filter((e) => e.days >= 1)
    .sort((a, b) => a.days - b.days);
  const horizon = Math.min(60, exams.length ? Math.max(...exams.map((e) => e.days)) : (input.defaultDays ?? 14));
  const budget = Math.max(15, input.dailyMinutes);
  const days = Array.from({ length: horizon + 1 }, (_, i) => ({
    day: addDays(today, i),
    items: [] as PlanItem[],
    minutes: 0,
  }));
  const overflow: PlanItem[] = [];
  const stateOf = (id: string) => input.assessments.get(id)?.state ?? 'not_studied';

  const place = (item: Omit<PlanItem, 'day'>, from: number, to: number): boolean => {
    for (let i = Math.max(0, from); i <= Math.min(to, horizon); i++) {
      const d = days[i]!;
      if (d.minutes + item.minutes <= budget) {
        d.items.push({ ...item, day: d.day });
        d.minutes += item.minutes;
        return true;
      }
    }
    return false;
  };

  const planned = new Set<string>();
  for (const exam of exams) {
    // Reserve the final days: exam simulation the day before, oral simulation two days before.
    const last = exam.days - 1;
    if (exam.format !== 'written') {
      place(
        {
          topicId: exam.topicIds[0] ?? 'cv',
          activity: 'oral_sim',
          minutes: 20,
          reason: `Simulazione dell’orale di “${exam.name}”: esponi a voce e ricevi un resoconto dei punti mancanti.`,
          examId: exam.id,
        },
        last - 1,
        last,
      );
    }
    place(
      {
        topicId: exam.topicIds[0] ?? 'cv',
        activity: 'exam_sim',
        minutes: 30,
        reason: `Simulazione d’esame di “${exam.name}” su tutto il programma, a tempo.`,
        examId: exam.id,
      },
      last,
      last,
    );

    const withPrereqs = new Set(exam.topicIds);
    for (const id of exam.topicIds)
      for (const p of prerequisitesOf(g, id)) if (['not_studied', 'weak'].includes(stateOf(p))) withPrereqs.add(p);
    const order = topologicalOrder(g, [...withPrereqs]).filter((id) => !planned.has(id));
    const lastStudyDay = Math.max(0, exam.days - 3);
    let cursor = 0;
    for (const id of order) {
      planned.add(id);
      const isPrereq = !exam.topicIds.includes(id);
      const work = workFor(stateOf(id));
      if (work.length === 0) {
        place(
          {
            topicId: id,
            activity: 'review',
            minutes: 10,
            reason: `“${title(id)}” è consolidato: un ripasso breve vicino all’esame lo mantiene fresco.`,
            examId: exam.id,
          },
          Math.max(0, exam.days - 5),
          lastStudyDay + 1,
        );
        continue;
      }
      for (const w of work) {
        const reason =
          w.activity === 'study'
            ? isPrereq
              ? `Prerequisito di argomenti di “${exam.name}”: va capito prima.`
              : `Argomento di “${exam.name}” (${stateOf(id) === 'weak' ? 'debole' : 'non ancora studiato'}).`
            : w.activity === 'practice'
              ? `Verifica di “${title(id)}” dopo lo studio, per consolidare.`
              : `“${title(id)}” non viene verificato da tempo.`;
        if (
          !place(
            { topicId: id, activity: w.activity, minutes: w.minutes, reason, examId: exam.id },
            cursor,
            lastStudyDay,
          )
        ) {
          overflow.push({
            day: days[Math.min(lastStudyDay, horizon)]!.day,
            topicId: id,
            activity: w.activity,
            minutes: w.minutes,
            reason,
            examId: exam.id,
          });
        }
      }
      // Spaced reviews after the first study session.
      for (const gap of [1, 3, 7]) {
        const at = cursor + gap;
        if (at < exam.days - 1)
          place(
            {
              topicId: id,
              activity: 'review',
              minutes: 10,
              reason: `Ripasso a distanza di ${gap} ${gap === 1 ? 'giorno' : 'giorni'} dallo studio: è il momento in cui il ricordo si fissa meglio.`,
              examId: exam.id,
            },
            at,
            at + 1,
          );
      }
      // Advance the cursor when today is getting full.
      while (cursor < lastStudyDay && days[cursor]!.minutes >= budget * 0.7) cursor++;
    }
  }

  if (!exams.length) {
    const next = topologicalOrder(g, [...g.topics.keys()]).filter(
      (id) => ['not_studied', 'weak', 'needs_review'].includes(stateOf(id)) && g.topics.get(id)?.kind !== 'area',
    );
    let i = 0;
    for (const id of next.slice(0, horizon * 2)) {
      const w = workFor(stateOf(id))[0]!;
      place(
        {
          topicId: id,
          activity: w.activity,
          minutes: w.minutes,
          reason: 'Prossimo argomento del percorso, in ordine di prerequisiti.',
        },
        i,
        horizon,
      );
      if (days[i]!.minutes >= budget * 0.7) i++;
    }
  }

  return { days: days.filter((d) => d.items.length > 0), overflow };
}
