import { describe, expect, it } from 'vitest';
import {
  ANATOMY_STRUCTURES,
  CARDS,
  DIAGNOSTIC_QUESTION_IDS,
  GRAPH,
  ORAL_RUBRICS,
  QUESTIONS,
  SOURCES,
  TOPICS,
  containsTerm,
  matchesKeywordGroups,
  normalizeText,
  pathTo,
  prerequisiteClosure,
  topologicalOrder,
  validateContent,
} from './index';

describe('content bundle', () => {
  it('passes structural validation (schema, ids, references, cycles)', () => {
    expect(validateContent()).toEqual([]);
  });

  it('has the V1 scope: cardiovascular topics, cards, questions, rubrics, structures', () => {
    expect(TOPICS.length).toBeGreaterThanOrEqual(80);
    expect(CARDS.length).toBeGreaterThanOrEqual(40);
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(60);
    expect(ORAL_RUBRICS.length).toBeGreaterThanOrEqual(4);
    expect(ANATOMY_STRUCTURES.length).toBeGreaterThanOrEqual(30);
    expect(TOPICS.every((t) => t.id === 'cv' || t.id.startsWith('cv.'))).toBe(true);
  });

  it('marks every item as draft until a physician reviews it', () => {
    expect(CARDS.every((c) => c.status === 'draft')).toBe(true);
    expect(QUESTIONS.every((q) => q.status === 'draft')).toBe(true);
    expect(ORAL_RUBRICS.every((r) => r.status === 'draft')).toBe(true);
  });

  it('cites only sources in the bibliography, and the HRA model with its licence', () => {
    const hra = SOURCES.find((s) => s.id === 'src.hra_heart');
    expect(hra?.licence).toBe('CC BY 4.0');
    for (const s of ANATOMY_STRUCTURES) {
      const cited = s.sources.some((r) => r.sourceId === 'src.hra_heart');
      if (s.schematic) expect([s.id, s.atlas, cited]).toEqual([s.id, undefined, false]);
      else expect([s.id, !!s.atlas?.length && s.atlas.every((m) => m.startsWith('VH_M_')), cited]).toEqual([s.id, true, true]);
    }
    const layers = (schematic: boolean) => new Set(ANATOMY_STRUCTURES.filter((s) => s.schematic === schematic).map((s) => s.layer));
    expect(layers(false)).toEqual(new Set(['chambers', 'valves', 'subvalvular', 'vessels', 'coronary']));
    expect(layers(true)).toEqual(new Set(['conduction', 'fat']));
  });

  it('gives every MCQ option a rationale and exactly one key', () => {
    for (const q of QUESTIONS) {
      if (q.type !== 'mcq' && q.type !== 'clinical') continue;
      expect(q.options.filter((o) => o.id === q.correct)).toHaveLength(1);
      for (const o of q.options) expect(o.rationale.length).toBeGreaterThan(5);
    }
  });

  it('has a six-question diagnostic spanning different topics', () => {
    expect(DIAGNOSTIC_QUESTION_IDS).toHaveLength(6);
    const topics = new Set(DIAGNOSTIC_QUESTION_IDS.map((id) => QUESTIONS.find((q) => q.id === id)!.topicId));
    expect(topics.size).toBe(6);
  });
});

describe('topic graph', () => {
  it('builds breadcrumbs from the root', () => {
    expect(pathTo(GRAPH, 'cv.coronary.lad').map((t) => t.id)).toEqual(['cv', 'cv.coronary', 'cv.coronary.lad']);
  });

  it('finds transitive prerequisites of STEMI including ECG and coronary anatomy', () => {
    const closure = prerequisiteClosure(GRAPH, 'cv.path.stemi').map((p) => p.id);
    expect(closure).toContain('cv.path.myocardial_infarction');
    expect(closure).toContain('cv.ep.normal_ecg');
    expect(closure).toContain('cv.coronary');
  });

  it('orders topics so that prerequisites come first', () => {
    const order = topologicalOrder(GRAPH, ['cv.physio.pv_loop', 'cv.physio.cardiac_cycle', 'cv.physio.preload']);
    expect(order.indexOf('cv.physio.cardiac_cycle')).toBeLessThan(order.indexOf('cv.physio.pv_loop'));
    expect(order.indexOf('cv.physio.preload')).toBeLessThan(order.indexOf('cv.physio.pv_loop'));
  });
});

describe('text matching', () => {
  it('normalises accents, case and typographic quotes', () => {
    expect(normalizeText('  L’Atrio  DESTRO è  ')).toBe("l'atrio destro e");
  });

  it('matches stems at word starts and short terms as whole words', () => {
    expect(containsTerm('la contrazione isovolumetrica', 'isovolum')).toBe(true);
    expect(containsTerm('prima della sistole', 'pr')).toBe(false);
    expect(containsTerm('il pr e lungo', 'pr')).toBe(true);
    expect(containsTerm('s1 e s2', 's1')).toBe(true);
  });

  it('requires every keyword group to match', () => {
    const text = normalizeText('Nella contrazione isovolumetrica tutte le valvole sono chiuse');
    expect(matchesKeywordGroups(text, [['isovolum'], ['chius']])).toBe(true);
    expect(matchesKeywordGroups(text, [['isovolum'], ['apert']])).toBe(false);
  });

  it('recognises the key points of a good oral answer', () => {
    const rubric = ORAL_RUBRICS.find((r) => r.id === 'oral.cardiac_cycle')!;
    const q = rubric.questions[0]!;
    const answer = normalizeText(
      'Il ciclo inizia con la contrazione isovolumetrica, a valvole chiuse; quando la pressione supera quella aortica la valvola si apre e inizia l’eiezione. ' +
        'Poi il rilasciamento isovolumetrico, quindi il riempimento rapido, la diastasi e la sistole atriale.',
    );
    const covered = q.keyPoints.filter((k) => matchesKeywordGroups(answer, k.keywords)).map((k) => k.id);
    expect(covered).toEqual(expect.arrayContaining(['ivc', 'ejection', 'ivr', 'filling', 'valves']));
  });

  it('flags the classic S1 misconception', () => {
    const rubric = ORAL_RUBRICS.find((r) => r.id === 'oral.cardiac_cycle')!;
    const m = rubric.questions[0]!.misconceptions[0]!;
    const wrong = normalizeText('S1 è dovuto alla chiusura delle valvole semilunari');
    expect(m.patterns.some((p) => new RegExp(p, 'i').test(wrong))).toBe(true);
  });
});
