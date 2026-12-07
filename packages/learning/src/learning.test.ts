import { ORAL_RUBRIC_BY_ID, QUESTION_BY_ID, type Question } from '@medstudy/content';
import { describe, expect, it } from 'vitest';
import {
  assessTopic,
  assessTopics,
  buildOralReport,
  buildReviewQueue,
  buildStudyPlan,
  completionMatches,
  evaluateOralAnswer,
  examReadiness,
  gradeAnswer,
  newCardMemory,
  previewIntervals,
  recallProbability,
  recommend,
  reviewCard,
  summarize,
  weekStart,
  type LearningEventInput,
  type TopicAssessment,
} from './index';

const q = (id: string) => QUESTION_BY_ID.get(id) as Question;
const NOW = new Date('2026-12-01T10:00:00Z');
const daysAgo = (n: number, h = 10) => new Date(Date.UTC(2026, 11, 1 - n, h));
const ev = (
  topicId: string,
  outcome: LearningEventInput['outcome'],
  at: Date,
  kind = 'quiz_answer',
): LearningEventInput => ({ topicId, outcome, at, kind });

describe('grading', () => {
  it('grades multiple choice with the rationale of the chosen option', () => {
    const r = gradeAnswer(q('q.anat.apex'), { type: 'mcq', optionId: 'b' });
    expect(r.outcome).toBe('incorrect');
    expect(r.feedback).toContain('faccia anteriore');
    expect(gradeAnswer(q('q.anat.apex'), { type: 'mcq', optionId: 'a' }).outcome).toBe('correct');
  });

  it('grades true/false', () => {
    expect(gradeAnswer(q('q.anat.mitral_leaflets'), { type: 'true_false', value: false }).outcome).toBe('correct');
    expect(gradeAnswer(q('q.anat.mitral_leaflets'), { type: 'true_false', value: true }).outcome).toBe('incorrect');
  });

  it('accepts completion answers regardless of case, accents, articles and rounding', () => {
    expect(completionMatches('Destro', ['destro'])).toBe(true);
    expect(completionMatches("l'ovale", ['ovale'])).toBe(true);
    expect(completionMatches('58,3 %', ['58'])).toBe(true);
    expect(completionMatches('58.5', ['58.3'])).toBe(true);
    expect(completionMatches('74', ['75'])).toBe(false);
    expect(completionMatches('sinistro', ['destro'])).toBe(false);
    expect(completionMatches('', ['destro'])).toBe(false);
    expect(gradeAnswer(q('q.phys.co_calc'), { type: 'completion', text: '4,9 L/min' }).outcome).toBe('correct');
  });

  it('grades open answers by key-point coverage', () => {
    const open = q('q.open.frank_starling');
    const partial = gradeAnswer(open, {
      type: 'open',
      text: 'Più riempimento in diastole porta a una gittata maggiore.',
    });
    expect(partial.outcome).toBe('incorrect');
    expect(partial.coveredKeyPoints).toHaveLength(1);
    const good = gradeAnswer(open, {
      type: 'open',
      text: 'Un maggiore precarico aumenta la forza di contrazione e la gittata, grazie alla sovrapposizione di actina e miosina e alla sensibilità al calcio; così le gittate del ventricolo destro e sinistro restano uguali. Nello scompenso la curva si appiattisce.',
    });
    expect(good.outcome).toBe('correct');
    expect(good.missingKeyPoints).toEqual([]);
  });
});

describe('FSRS scheduling', () => {
  it('schedules a new card in learning steps and grows intervals with success', () => {
    let m = newCardMemory(NOW);
    expect(m.state).toBe(0);
    let t = NOW;
    const intervals: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = reviewCard(m, 3, t);
      intervals.push((r.memory.due.getTime() - t.getTime()) / 3600_000);
      m = r.memory;
      t = m.due;
    }
    for (let i = 2; i < intervals.length; i++) expect(intervals[i]!).toBeGreaterThan(intervals[i - 1]!);
    expect(m.state).toBe(2);
    expect(m.reps).toBe(5);
  });

  it('counts lapses and shortens the interval on Again', () => {
    let m = newCardMemory(NOW);
    let t = NOW;
    let interval = 0;
    for (let i = 0; i < 4; i++) {
      m = reviewCard(m, 3, t).memory;
      interval = m.due.getTime() - t.getTime();
      t = m.due;
    }
    const lapse = reviewCard(m, 1, t).memory;
    expect(lapse.lapses).toBe(1);
    expect(lapse.state).toBe(3);
    expect(lapse.due.getTime() - t.getTime()).toBeLessThan(interval);
  });

  it('previews one interval per rating in increasing order', () => {
    const p = previewIntervals(newCardMemory(NOW), NOW);
    expect(p[1].due.getTime()).toBeLessThanOrEqual(p[2].due.getTime());
    expect(p[3].due.getTime()).toBeLessThanOrEqual(p[4].due.getTime());
    expect(p[1].label).toMatch(/min|h|g/);
  });

  it('puts the cards most at risk first and caps new cards', () => {
    const seen = reviewCard(newCardMemory(NOW), 3, NOW).memory;
    const graduated = reviewCard(seen, 3, seen.due).memory;
    const later = new Date(graduated.due.getTime() + 20 * 86_400_000);
    const veryLate = new Date(later.getTime() + 60 * 86_400_000);
    const queue = buildReviewQueue(
      [
        { id: 'a', memory: graduated },
        { id: 'b', memory: { ...graduated, lastReview: new Date(graduated.lastReview!.getTime() - 40 * 86_400_000) } },
        ...Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, memory: newCardMemory(NOW) })),
      ],
      veryLate,
      { newLimit: 5 },
    );
    expect(queue.map((c) => c.id).slice(0, 2)).toEqual(['b', 'a']);
    expect(queue).toHaveLength(7);
    expect(recallProbability(graduated, veryLate)).toBeLessThan(recallProbability(graduated, later));
  });
});

describe('topic states', () => {
  const T = 'cv.physio.cardiac_cycle';
  it('moves from not studied to introduced to practised', () => {
    expect(assessTopic(T, [], NOW).state).toBe('not_studied');
    expect(assessTopic(T, [ev(T, 'neutral', daysAgo(1), 'lesson_view')], NOW).state).toBe('introduced');
    const p = assessTopic(T, [ev(T, 'correct', daysAgo(1)), ev(T, 'correct', daysAgo(1))], NOW);
    expect(p.state).toBe('practised');
    expect(p.reliability).toBe('low');
    expect(p.explanation).toContain('almeno 3 risposte');
  });

  it('detects weak and developing topics', () => {
    const weak = [
      ev(T, 'incorrect', daysAgo(2)),
      ev(T, 'incorrect', daysAgo(1)),
      ev(T, 'correct', daysAgo(1)),
      ev(T, 'incorrect', daysAgo(0)),
    ];
    expect(assessTopic(T, weak, NOW).state).toBe('weak');
    const oneDay = [ev(T, 'correct', daysAgo(0)), ev(T, 'correct', daysAgo(0)), ev(T, 'correct', daysAgo(0))];
    const dev = assessTopic(T, oneDay, NOW);
    expect(dev.state).toBe('developing');
    expect(dev.explanation).toContain('altro giorno');
  });

  it('consolidates over different days and asks for review after a long gap', () => {
    const good = [
      ev(T, 'correct', daysAgo(5)),
      ev(T, 'correct', daysAgo(5)),
      ev(T, 'correct', daysAgo(2)),
      ev(T, 'partial', daysAgo(2)),
      ev(T, 'correct', daysAgo(1)),
    ];
    const c = assessTopic(T, good, NOW);
    expect(c.state).toBe('consolidated');
    expect(c.reliability).toBe('medium');
    const old = good.map((e) => ({ ...e, at: new Date(e.at.getTime() - 40 * 86_400_000) }));
    const r = assessTopic(T, old, NOW);
    expect(r.state).toBe('needs_review');
    expect(r.explanation).toContain('30 giorni');
  });

  it('weights recent evidence more than old evidence', () => {
    const history = [
      ...Array.from({ length: 6 }, () => ev(T, 'incorrect', daysAgo(60))),
      ev(T, 'correct', daysAgo(2)),
      ev(T, 'correct', daysAgo(1)),
      ev(T, 'correct', daysAgo(0)),
    ];
    expect(['consolidated', 'developing']).toContain(assessTopic(T, history, NOW).state);
  });
});

const assess = (map: Record<string, LearningEventInput['outcome'][]>): Map<string, TopicAssessment> => {
  const events: LearningEventInput[] = [];
  for (const [topic, outcomes] of Object.entries(map))
    outcomes.forEach((o, i) => events.push(ev(topic, o, daysAgo(i % 3))));
  return assessTopics(Object.keys(map), events, NOW);
};

describe('recommendations', () => {
  it('starts with the diagnostic and due flashcards, each with a reason', () => {
    const r = recommend({ now: NOW, assessments: new Map(), dueFlashcards: 12, exams: [], diagnosticDone: false });
    expect(r[0]!.kind).toBe('start_diagnostic');
    expect(r[1]!.kind).toBe('review_flashcards');
    expect(r.every((x) => x.reason.length > 20)).toBe(true);
  });

  it('sends the student to a weak prerequisite before the dependent topic', () => {
    const a = assess({
      'cv.physio.pv_loop': ['incorrect', 'incorrect', 'incorrect', 'correct'],
      'cv.physio.afterload': ['incorrect', 'incorrect', 'incorrect'],
    });
    const r = recommend({ now: NOW, assessments: a, dueFlashcards: 0, exams: [], diagnosticDone: true });
    const fix = r.find((x) => x.kind === 'fix_prerequisite');
    expect(fix?.topicId).toBeDefined();
    expect(fix!.reason).toContain('prerequisito');
  });

  it('proposes exam topics in prerequisite order and oral practice close to an oral exam', () => {
    const r = recommend({
      now: NOW,
      assessments: new Map(),
      dueFlashcards: 0,
      diagnosticDone: true,
      exams: [
        {
          id: 'e1',
          name: 'Fisiologia',
          date: '2026-12-10',
          format: 'oral',
          topicIds: ['cv.physio.pv_loop', 'cv.physio.cardiac_cycle'],
        },
      ],
    });
    const study = r.find((x) => x.kind === 'study_topic');
    expect(study?.topicId).toBe('cv.physio.cardiac_cycle');
    expect(r.some((x) => x.kind === 'oral_practice')).toBe(true);
  });

  it('practises a rhythm topic in consolidation with a guided ECG reading of its group', () => {
    const a = assess({
      'cv.ep.av_block': ['correct', 'incorrect', 'correct', 'correct'],
      'cv.ep.normal_ecg': ['correct', 'correct'],
    });
    const r = recommend({ now: NOW, assessments: a, dueFlashcards: 0, exams: [], diagnosticDone: true });
    const av = r.find((x) => x.topicId === 'cv.ep.av_block');
    expect(av).toMatchObject({ kind: 'heartlab', href: '/heartlab/ecg?mode=lettura&gruppo=av' });
    expect(av!.reason).toContain('tracciato');
    expect(r.find((x) => x.topicId === 'cv.ep.normal_ecg')?.href).toBe('/heartlab/ecg?mode=lettura');
  });
});

describe('study planner', () => {
  const exam = {
    id: 'e1',
    name: 'Fisiologia',
    date: '2026-12-15',
    format: 'oral' as const,
    topicIds: ['cv.physio.pv_loop', 'cv.physio.cardiac_cycle', 'cv.physio.frank_starling', 'cv.physio.preload'],
  };

  it('never exceeds the daily budget and ends with simulations', () => {
    const { days } = buildStudyPlan({ now: NOW, exams: [exam], dailyMinutes: 60, assessments: new Map() });
    for (const d of days) expect(d.minutes).toBeLessThanOrEqual(60);
    const sim = days.flatMap((d) => d.items).find((i) => i.activity === 'exam_sim');
    expect(sim?.day).toBe('2026-12-14');
    expect(days.flatMap((d) => d.items).some((i) => i.activity === 'oral_sim')).toBe(true);
  });

  it('studies prerequisites before dependents and schedules spaced reviews', () => {
    const { days } = buildStudyPlan({ now: NOW, exams: [exam], dailyMinutes: 90, assessments: new Map() });
    const items = days.flatMap((d) => d.items);
    const firstStudy = (id: string) => items.findIndex((i) => i.topicId === id && i.activity === 'study');
    expect(firstStudy('cv.physio.cardiac_cycle')).toBeLessThan(firstStudy('cv.physio.pv_loop'));
    expect(firstStudy('cv.physio.preload')).toBeLessThan(firstStudy('cv.physio.frank_starling'));
    expect(items.filter((i) => i.activity === 'review').length).toBeGreaterThan(3);
    expect(items.every((i) => i.reason.length > 10)).toBe(true);
  });

  it('only lightly reviews consolidated topics', () => {
    const a = assess({ 'cv.physio.preload': ['correct', 'correct', 'correct', 'correct', 'correct'] });
    const { days } = buildStudyPlan({
      now: NOW,
      exams: [{ ...exam, topicIds: ['cv.physio.preload'] }],
      dailyMinutes: 60,
      assessments: a,
    });
    const items = days
      .flatMap((d) => d.items)
      .filter((i) => i.topicId === 'cv.physio.preload' && i.activity !== 'exam_sim' && i.activity !== 'oral_sim');
    expect(items.every((i) => i.activity === 'review')).toBe(true);
  });
});

describe('analytics and exam readiness', () => {
  it('summarises answers by week and computes the streak', () => {
    const answers = [0, 1, 2, 9].map((n) => ({ at: daysAgo(n), topicId: 'cv.heart', outcome: 'correct' as const }));
    const s = summarize(answers, [{ at: daysAgo(0), minutes: 25 }], NOW);
    expect(s.streakDays).toBe(3);
    expect(s.answers.total).toBe(4);
    expect(s.byWeek.map((w) => w.week)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
    expect(weekStart(new Date('2026-12-03T12:00:00Z'))).toBe('2026-11-30');
  });

  it('reports readiness qualitatively, with counts and without probabilities', () => {
    const exam = {
      id: 'e1',
      name: 'Fisiologia',
      date: '2026-12-20',
      topicIds: ['cv.physio.preload', 'cv.physio.afterload'],
    };
    const none = examReadiness(exam, new Map(), NOW);
    expect(none.level).toBe('not_assessable');
    const a = assessTopics(
      exam.topicIds,
      exam.topicIds.flatMap((t) => [
        ev(t, 'correct', daysAgo(3)),
        ev(t, 'correct', daysAgo(2)),
        ev(t, 'correct', daysAgo(1)),
      ]),
      NOW,
    );
    const r = examReadiness(exam, a, NOW);
    expect(r.level).toBe('ready_for_simulation');
    expect(r.explanation).toContain('non una previsione del voto');
    expect(r.daysLeft).toBe(19);
  });
});

describe('oral exam evaluation', () => {
  const rubric = ORAL_RUBRIC_BY_ID.get('oral.cardiac_cycle')!;
  it('finds covered and missing points and asks the most important follow-up', () => {
    const e = evaluateOralAnswer(
      rubric.questions[0]!,
      'Il ciclo inizia con il riempimento rapido, poi la diastasi; segue la contrazione isovolumetrica e infine l’eiezione dalla valvola aortica.',
    );
    expect(e.covered.map((c) => c.id)).toEqual(expect.arrayContaining(['ivc', 'ejection', 'filling']));
    expect(e.missing.map((m) => m.id)).toContain('ivr');
    expect(e.followUp).toContain('rilasciamento isovolumetrico');
  });

  it('flags misconceptions and keeps the report explicitly non-official', () => {
    const e = evaluateOralAnswer(
      rubric.questions[1]!,
      'Il primo tono, S1, è dovuto alla chiusura delle valvole semilunari aortica e polmonare.',
    );
    expect(e.misconceptions.length).toBe(1);
    const report = buildOralReport(rubric, [e]);
    expect(report.inaccuracies).toHaveLength(1);
    expect(report.summary).toContain('non un voto');
  });
});
