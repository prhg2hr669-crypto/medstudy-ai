import { describe, expect, it } from 'vitest';
import { SOURCE_BY_ID, TOPIC_BY_ID } from '@medstudy/content';
import { ECG_PROFILES, LEADS, beatTiming, ecgTrace, stShift } from './ecg12';
import { UNKNOWN_QUESTION_REPLY, act, debrief, matchFacts, replay, startSession, type SimAction } from './engine';
import { SCENARIOS, STEMI_ANTERIOR as S } from './index';

const ask = (text: string): SimAction => ({ type: 'ask', text });

describe('scenario files', () => {
  it('reference existing topics, sources, ECG profiles and action keys', () => {
    for (const sc of SCENARIOS) {
      const keys = new Set([
        ...sc.facts.map((f) => `ask:${f.id}`),
        ...sc.exam.map((e) => `examine:${e.id}`),
        ...sc.investigations.map((i) => `order:${i.id}`),
        ...sc.treatments.map((t) => `treat:${t.id}`),
        ...sc.diagnoses.flatMap((d) => [`diagnose:${d.id}`, `differential:${d.id}`]),
      ]);
      const topics = [
        ...sc.topicIds,
        ...sc.facts.flatMap((f) => f.topicIds),
        ...sc.exam.flatMap((e) => e.topicIds),
        ...sc.investigations.flatMap((i) => i.topicIds),
        ...sc.treatments.flatMap((t) => t.topicIds),
        ...sc.rubric.flatMap((r) => r.topicIds),
        ...sc.next.map((n) => n.topicId),
      ];
      for (const t of topics) expect(TOPIC_BY_ID.has(t), t).toBe(true);
      for (const s of [...sc.sources, ...sc.rubric.flatMap((r) => r.sources)])
        expect(SOURCE_BY_ID.has(s.sourceId), s.sourceId).toBe(true);
      for (const i of sc.investigations) if (i.kind === 'ecg') expect(ECG_PROFILES[i.ecgProfile ?? '']).toBeDefined();
      const used = [
        ...sc.events.flatMap((e) => e.unless),
        ...sc.treatments.flatMap((t) => t.requires),
        ...sc.rubric.flatMap((r) => {
          const c = r.criterion;
          return c.kind === 'done_within'
            ? [c.key]
            : c.kind === 'gap_within'
              ? [c.from, c.to]
              : c.kind === 'before'
                ? [...c.first, ...c.then]
                : c.any;
        }),
      ];
      for (const k of used) expect(keys.has(k), k).toBe(true);
      expect(sc.diagnoses.some((d) => d.id === sc.correctDiagnosis)).toBe(true);
      expect(new Set(sc.facts.map((f) => f.id)).size).toBe(sc.facts.length);
    }
  });
});

describe('patient dialogue', () => {
  it('answers only from the fact sheet', () => {
    const cases: [string, string][] = [
      ['Quando è iniziato il dolore?', 'onset'],
      ['Che tipo di dolore è?', 'character'],
      ['Il dolore si irradia da qualche parte?', 'radiation'],
      ['Le fa male anche alla schiena?', 'pain_back'],
      ['Peggiora quando respira profondamente?', 'modifiers'],
      ['Fuma?', 'smoking'],
      ['Prende farmaci?', 'medications'],
      ['Ha preso Viagra o Cialis negli ultimi giorni?', 'pde5'],
      ['È allergico a qualcosa?', 'allergies'],
      ['Ci sono malattie di cuore in famiglia?', 'family'],
      ['Ha subito interventi chirurgici di recente o viaggi lunghi?', 'pe_risk'],
    ];
    for (const [q, id] of cases)
      expect(
        matchFacts(S, q).map((f) => f.id),
        q,
      ).toContain(id);
  });

  it('gives a neutral reply to questions outside the fact sheet', () => {
    const r = act(S, startSession(S), ask('Che squadra tifa?'));
    expect(r.events.at(-1)!.text).toBe(UNKNOWN_QUESTION_REPLY);
    expect(Object.keys(r.state.done)).toEqual([]);
  });
});

describe('engine', () => {
  it('is pure: the input state is never changed', () => {
    const s0 = startSession(S);
    const copy = structuredClone(s0);
    act(S, s0, { type: 'order', investigationId: 'ecg12' });
    expect(s0).toEqual(copy);
  });

  it('moves the clock with each action and delivers lab results later', () => {
    let s = startSession(S);
    s = act(S, s, { type: 'order', investigationId: 'troponin' }).state;
    expect(s.minute).toBe(1);
    expect(s.pending).toEqual([{ investigationId: 'troponin', readyAt: 56 }]);
    s = act(S, s, { type: 'wait', minutes: 30 }).state;
    expect(s.results.troponin).toBeUndefined();
    const r = act(S, s, { type: 'wait', minutes: 30 });
    expect(r.state.results.troponin).toBe(56);
    expect(r.events.some((e) => e.kind === 'result' && e.text.includes('85 ng/L'))).toBe(true);
  });

  it('remembers the heart rate and rhythm each tracing was recorded in', () => {
    const early = replay(S, [{ type: 'order', investigationId: 'ecg12' }]);
    expect(early.resultVitals?.ecg12).toEqual({ hr: S.initial.vitals.hr, rhythm: S.initial.rhythm });
    // A repeat ECG after the ectopic beats appear is recorded in the new rhythm.
    const later = act(S, replay(S, [{ type: 'order', investigationId: 'ecg12' }, { type: 'wait', minutes: 20 }]), {
      type: 'order',
      investigationId: 'ecg12',
    }).state;
    expect(later.resultVitals?.ecg12?.rhythm).toBe('sinus_tachycardia_pvc');
    expect(later.results.ecg12).toBeGreaterThan(20);
  });

  it('fires authored events on delay and skips them when the action was done in time', () => {
    const late = replay(S, [{ type: 'wait', minutes: 11 }]);
    expect(late.firedEvents).toContain('pain_worse');
    expect(late.vitals.pain).toBe(9);
    expect(late.log.some((e) => e.ref === 'pain_worse')).toBe(true);
    const early = replay(S, [
      { type: 'order', investigationId: 'ecg12' },
      { type: 'wait', minutes: 10 },
    ]);
    expect(early.log.some((e) => e.ref === 'pain_worse')).toBe(false);
    expect(early.vitals.pain).toBe(8);
  });

  it('blocks treatments whose prerequisites are missing', () => {
    const r = act(S, startSession(S), { type: 'treat', treatmentId: 'activate_cath_lab' });
    expect(r.events[0]!.kind).toBe('warning');
    expect(r.state.status).toBe('running');
    expect(r.state.done['treat:activate_cath_lab']).toBeUndefined();
  });

  it('applies the low-pressure effect of nitrates when the patient is hypotensive', () => {
    let s = startSession(S);
    s = { ...s, vitals: { ...s.vitals, sbp: 92 } };
    const r = act(S, s, { type: 'treat', treatmentId: 'nitro' });
    expect(r.state.vitals.sbp).toBe(70);
    expect(r.events.some((e) => /controindicati/.test(e.text))).toBe(true);
  });

  it('ends at the time limit', () => {
    const s = replay(
      S,
      Array.from({ length: 3 }, () => ({ type: 'wait' as const, minutes: 30 })),
    );
    expect(s.status).toBe('ended');
    expect(s.endReason).toBe('timeout');
    expect(s.minute).toBe(60);
  });
});

describe('debrief', () => {
  const expert: SimAction[] = [
    { type: 'order', investigationId: 'ecg12' },
    ask('Quando è iniziato il dolore e che tipo di dolore è?'),
    ask('Si irradia? Le fa male anche alla schiena?'),
    { type: 'examine', itemId: 'bp_both_arms' },
    { type: 'examine', itemId: 'lungs' },
    { type: 'diagnose', diagnosisId: 'stemi_anterior' },
    { type: 'differential', diagnosisIds: ['aortic_dissection', 'pulmonary_embolism', 'pericarditis'] },
    ask('Ha preso farmaci per la disfunzione erettile? È allergico a qualcosa?'),
    { type: 'treat', treatmentId: 'aspirin' },
    { type: 'treat', treatmentId: 'ufh' },
    { type: 'treat', treatmentId: 'activate_cath_lab' },
  ];

  it('recognises a good management', () => {
    const s = replay(S, expert);
    expect(s.endReason).toBe('transferred');
    const d = debrief(S, s);
    expect(d.counts.criticalMet).toBe(d.counts.critical);
    expect(d.counts.errors).toBe(0);
    expect(d.diagnosis.right).toBe(true);
    expect(d.timings.doorToEcg).toBe(2);
    expect(d.timings.ecgToReperfusion).toBeLessThanOrEqual(10);
    expect(d.items.find((i) => i.id === 'pde5_before_nitrates')!.status).toBe('na');
    expect(d.summary).toMatch(/non un voto/);
    expect(d.learningEvents.every((e) => TOPIC_BY_ID.has(e.topicId))).toBe(true);
  });

  it('explains delays and errors line by line', () => {
    const poor: SimAction[] = [
      ask('Quando è iniziato il dolore?'),
      { type: 'examine', itemId: 'general' },
      { type: 'examine', itemId: 'heart' },
      { type: 'order', investigationId: 'troponin' },
      { type: 'treat', treatmentId: 'oxygen' },
      { type: 'treat', treatmentId: 'aspirin' },
      { type: 'treat', treatmentId: 'nitro' },
      { type: 'wait', minutes: 5 },
      { type: 'order', investigationId: 'ecg12' },
      { type: 'diagnose', diagnosisId: 'nste_acs' },
      { type: 'treat', treatmentId: 'wait_troponin' },
      { type: 'treat', treatmentId: 'activate_cath_lab' },
    ];
    const s = replay(S, poor);
    const d = debrief(S, s);
    const status = Object.fromEntries(d.items.map((i) => [i.id, i.status]));
    expect(status).toMatchObject({
      ecg_10: 'missed',
      dx_stemi: 'missed',
      dissection_first: 'missed',
      pde5_before_nitrates: 'missed',
      no_oxygen: 'missed',
      no_waiting_troponin: 'missed',
      ecg_to_cathlab: 'missed',
      reperfusion: 'met',
    });
    expect(d.counts.errors).toBe(2);
    expect(d.missedFacts.map((f) => f.id)).toEqual(expect.arrayContaining(['pde5', 'pain_back', 'smoking']));
    expect(d.missedExam.map((e) => e.id)).toEqual(expect.arrayContaining(['lungs', 'bp_both_arms', 'pulses']));
    expect(d.items.find((i) => i.id === 'ecg_10')!.feedback).toMatch(/10 minuti/);
    expect(d.learningEvents.some((e) => e.topicId === 'cv.path.stemi' && e.outcome === 'incorrect')).toBe(true);
  });

  it('is reproducible: the same actions give the same debrief', () => {
    expect(debrief(S, replay(S, expert))).toEqual(debrief(S, replay(S, expert)));
  });
});

describe('synthetic 12-lead ECG', () => {
  const opts = { hr: 75, seconds: 2.4, sampleRate: 500 };

  it('keeps the limb leads consistent (Einthoven and Goldberger)', () => {
    const I = ecgTrace('I', opts);
    const II = ecgTrace('II', opts);
    const III = ecgTrace('III', opts);
    const aVR = ecgTrace('aVR', opts);
    for (let i = 0; i < I.length; i += 37) {
      expect(III[i]).toBeCloseTo(II[i]! - I[i]!, 5);
      expect(aVR[i]).toBeCloseTo(-(I[i]! + II[i]!) / 2, 5);
    }
  });

  it('draws the anterior STEMI pattern with reciprocal changes', () => {
    for (const lead of ['V1', 'V2', 'V3', 'V4', 'I', 'aVL'] as const)
      expect(stShift(lead, 'stemi_anterior'), lead).toBeGreaterThan(0.05);
    for (const lead of ['III', 'aVF'] as const) expect(stShift(lead, 'stemi_anterior'), lead).toBeLessThan(-0.04);
    for (const lead of LEADS) expect(Math.abs(stShift(lead, 'normal')), lead).toBeLessThan(1e-9);
    // Measured on the trace: J + 60 ms in V2 is clearly above the PR baseline.
    const tm = beatTiming(75);
    const v2 = ecgTrace('V2', { ...opts, profile: 'stemi_anterior', startAt: 0.4 });
    const at = (s: number) => v2[Math.round(s * 500)]!;
    expect(at(0.4 + 0.15) - at(0.4 - tm.pr + 0.12)).toBeGreaterThan(0.25);
  });

  it('has a normal-looking lead II: R wave about 1 mV, rate as requested', () => {
    const ii = ecgTrace('II', { hr: 60, seconds: 5, sampleRate: 250 });
    const max = Math.max(...ii);
    expect(max).toBeGreaterThan(0.8);
    expect(max).toBeLessThan(1.4);
    let peaks = 0;
    for (let i = 1; i < ii.length - 1; i++) if (ii[i]! > 0.6 && ii[i]! >= ii[i - 1]! && ii[i]! > ii[i + 1]!) peaks++;
    expect(peaks).toBe(5);
  });

  it('inserts premature ventricular beats when asked', () => {
    const normal = ecgTrace('II', { hr: 90, seconds: 6 });
    const ectopic = ecgTrace('II', { hr: 90, seconds: 6, pvcEvery: 4 });
    expect(ectopic).not.toEqual(normal);
  });
});
