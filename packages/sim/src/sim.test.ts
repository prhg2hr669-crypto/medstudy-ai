import { describe, expect, it } from 'vitest';
import { SOURCE_BY_ID, TOPIC_BY_ID } from '@medstudy/content';
import { runToSteadyState, type BeatMetrics, type CardioParamsPatch } from '@medstudy/physio';
import { ECG_PROFILES, LEADS, beatTiming, ecgTrace, stShift } from './ecg12';
import { UNKNOWN_QUESTION_REPLY, act, debrief, matchFacts, outcomeOf, replay, startSession, type SimAction } from './engine';
import { APO_HYPERTENSIVE as A, SCENARIOS, STEMI_ANTERIOR as S } from './index';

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
      if (sc.physiology) topics.push(...sc.physiology.topicIds);
      for (const t of topics) expect(TOPIC_BY_ID.has(t), t).toBe(true);
      for (const s of [...sc.sources, ...sc.rubric.flatMap((r) => r.sources), ...(sc.physiology?.sources ?? [])])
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
      for (const m of sc.milestones) for (const k of [...(m.from ?? []), ...m.to]) expect(keys.has(k), k).toBe(true);
      // Outcomes are keyed by an action key, an event id or an end reason.
      const ends = new Set([...keys, ...sc.events.map((e) => e.id), 'timeout', 'stopped', 'transferred', 'deteriorated']);
      for (const k of Object.keys(sc.outcomes)) expect(ends.has(k), k).toBe(true);
      expect(sc.diagnoses.some((d) => d.id === sc.correctDiagnosis)).toBe(true);
      expect(new Set(sc.facts.map((f) => f.id)).size).toBe(sc.facts.length);
      expect(new Set(SCENARIOS.map((x) => x.id)).size).toBe(SCENARIOS.length);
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
    const ms = Object.fromEntries(d.milestones.map((m) => [m.id, m]));
    expect(ms.door_to_ecg).toMatchObject({ minutes: 2, at: 2, met: true, fromAction: false });
    expect(ms.ecg_to_reperfusion!.minutes).toBeLessThanOrEqual(10);
    expect(ms.ecg_to_reperfusion!.fromAction).toBe(true);
    expect(d.endedBy).toBe('treat:activate_cath_lab');
    expect(outcomeOf(S, d)?.title).toMatch(/emodinamica/);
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

describe('acute pulmonary oedema case', () => {
  it('answers from its own fact sheet, with a hint fitting the case', () => {
    const cases: [string, string][] = [
      ['Da quanto tempo ha l’affanno?', 'onset'],
      ['Si è svegliata di notte senza fiato?', 'onset'],
      ['Riesce a stare sdraiata?', 'orthopnoea'],
      ['Quanti cuscini usa per dormire?', 'orthopnoea'],
      ['Come stava nei giorni precedenti?', 'weeks'],
      ['Ha le caviglie gonfie?', 'weeks'],
      ['Ha tosse o espettorato?', 'sputum'],
      ['Ha dolore al petto?', 'chest_pain'],
      ['Ha la febbre?', 'fever'],
      ['Prende farmaci?', 'medications'],
      ['Li prende regolarmente?', 'medications'],
      ['Prende antinfiammatori o altri farmaci da banco?', 'nsaid'],
      ['Ha mai avuto asma o bronchite? Fuma?', 'lungs'],
      ['Ha subito interventi di recente o viaggi lunghi?', 'pe_risk'],
      ['Soffre di pressione alta?', 'hypertension'],
      ['È allergica a qualcosa?', 'allergies'],
    ];
    for (const [q, id] of cases)
      expect(
        matchFacts(A, q).map((f) => f.id),
        q,
      ).toContain(id);
    const r = act(A, startSession(A), ask('Che squadra tifa?'));
    expect(r.events.at(-1)!.text).toBe(A.unknownReply);
    expect(A.unknownReply).not.toBe(UNKNOWN_QUESTION_REPLY);
  });

  const good: SimAction[] = [
    { type: 'treat', treatmentId: 'oxygen' },
    ask('Da quanto tempo ha l’affanno? Riesce a stare sdraiata?'),
    { type: 'examine', itemId: 'lungs' },
    { type: 'examine', itemId: 'heart' },
    { type: 'examine', itemId: 'perfusion' },
    { type: 'treat', treatmentId: 'niv' },
    ask('Prende farmaci regolarmente? Anche antinfiammatori o farmaci da banco?'),
    { type: 'treat', treatmentId: 'nitrates_iv' },
    { type: 'order', investigationId: 'ecg12' },
    { type: 'treat', treatmentId: 'furosemide' },
    { type: 'order', investigationId: 'lung_us' },
    { type: 'order', investigationId: 'ntprobnp' },
    ask('Ha la febbre? Ha avuto interventi o viaggi lunghi?'),
    { type: 'diagnose', diagnosisId: 'apo_hypertensive' },
    { type: 'differential', diagnosisIds: ['pneumonia', 'pe', 'acs_hf'] },
    { type: 'order', investigationId: 'echo' },
    { type: 'wait', minutes: 10 },
    { type: 'treat', treatmentId: 'admit_ccu' },
  ];

  it('recognises a good management, with delayed effects arriving on the case clock', () => {
    const s = replay(A, good);
    expect(s.endReason).toBe('transferred');
    expect(s.endedBy).toBe('treat:admit_ccu');
    // Nitrates titrated 10 minutes after the start (minute 8.5 → 18.5), diuresis 20 minutes after furosemide (12.5 → 32.5).
    expect(s.log.find((e) => e.ref === 'later:nitrates_iv')?.minute).toBe(18.5);
    expect(s.log.find((e) => e.ref === 'later:furosemide')?.minute).toBe(32.5);
    // None of the deterioration events reached the patient.
    for (const id of ['hypoxia_worse', 'tiring', 'exhausted']) expect(s.log.some((e) => e.ref === id), id).toBe(false);
    expect(s.vitals.sbp).toBeLessThan(150);
    expect(s.vitals.spo2).toBeGreaterThanOrEqual(95);
    expect(s.vitals.rr).toBeLessThan(22);

    const d = debrief(A, s);
    expect(d.counts.criticalMet).toBe(d.counts.critical);
    expect(d.counts.importantMet).toBe(d.counts.important);
    expect(d.counts.errors).toBe(0);
    expect(d.diagnosis.right).toBe(true);
    expect(outcomeOf(A, d)?.title).toMatch(/UTIC/);
    const ms = Object.fromEntries(d.milestones.map((m) => [m.id, m]));
    expect(ms.oxygen).toMatchObject({ minutes: 0, met: true });
    expect(ms.vasodilator).toMatchObject({ minutes: 8.5, met: true });
    expect(ms.diuretic).toMatchObject({ minutes: 12.5, met: null, target: null });
    // Never intubated: the "never before NIV" item is met, not "not applicable".
    expect(d.items.find((i) => i.id === 'niv_before_intubation')!.status).toBe('met');
    expect(d.learningEvents.every((e) => TOPIC_BY_ID.has(e.topicId))).toBe(true);
  });

  it('lets the patient tire and end the case when neither ventilation nor vasodilators arrive', () => {
    const s = replay(A, [
      { type: 'treat', treatmentId: 'oxygen' },
      { type: 'wait', minutes: 30 },
    ]);
    expect(s.firedEvents).toEqual(expect.arrayContaining(['hypoxia_worse', 'tiring', 'exhausted']));
    expect(s.log.some((e) => e.ref === 'hypoxia_worse')).toBe(false); // oxygen came first
    expect(s.log.some((e) => e.ref === 'tiring')).toBe(true);
    expect(s.status).toBe('ended');
    expect(s.endReason).toBe('deteriorated');
    expect(s.endedBy).toBe('exhausted');
    expect(s.minute).toBe(25);
    const d = debrief(A, s);
    expect(d.outcome).toBe('deteriorated');
    expect(outcomeOf(A, d)?.title).toMatch(/esaurita/);
    expect(d.items.find((i) => i.id === 'niv')!.status).toBe('missed');
    expect(d.items.find((i) => i.id === 'o2_10')!.status).toBe('met');
  });

  it('skips the delayed effect when the low-pressure effect was used, and drops it when the case ends', () => {
    let s = startSession(A);
    s = { ...s, vitals: { ...s.vitals, sbp: 100 } };
    const r = act(A, s, { type: 'treat', treatmentId: 'nitrates_iv' });
    expect(r.state.vitals.sbp).toBe(75);
    expect(r.state.scheduled).toEqual([]);
    expect(r.events.some((e) => /110 mmHg/.test(e.text))).toBe(true);

    const ended = replay(A, [
      { type: 'order', investigationId: 'ecg12' },
      { type: 'treat', treatmentId: 'furosemide' },
      { type: 'treat', treatmentId: 'admit_ccu' },
    ]);
    expect(ended.status).toBe('ended');
    expect(ended.scheduled).toEqual([]);
    expect(ended.log.some((e) => e.ref === 'later:furosemide')).toBe(false);
  });

  it('explains a poor management line by line', () => {
    const s = replay(A, [
      { type: 'order', investigationId: 'cxr' },
      { type: 'treat', treatmentId: 'fluids' },
      { type: 'treat', treatmentId: 'morphine' },
      { type: 'treat', treatmentId: 'oxygen' },
      { type: 'treat', treatmentId: 'beta_iv' },
      { type: 'diagnose', diagnosisId: 'pneumonia' },
      { type: 'treat', treatmentId: 'intubation' },
    ]);
    expect(s.log.some((e) => e.ref === 'hypoxia_worse')).toBe(true);
    expect(s.log.some((e) => e.ref === 'tiring')).toBe(true);
    expect(s.endedBy).toBe('treat:intubation');
    const d = debrief(A, s);
    const status = Object.fromEntries(d.items.map((i) => [i.id, i.status]));
    expect(status).toMatchObject({
      o2_10: 'missed',
      niv: 'missed',
      vasodilator: 'missed',
      dx_apo: 'missed',
      nitrate_safety: 'na',
      no_fluids: 'missed',
      no_routine_opioids: 'missed',
      no_iv_beta: 'missed',
      niv_before_intubation: 'missed',
    });
    expect(d.items.find((i) => i.id === 'o2_10')!.minute).toBe(13);
    expect(d.counts.errors).toBe(4);
    expect(outcomeOf(A, d)?.title).toMatch(/intubata/);
    expect(d.milestones.find((m) => m.id === 'vasodilator')).toMatchObject({ minutes: null, met: false });
    expect(d.missedFacts.map((f) => f.id)).toEqual(expect.arrayContaining(['medications', 'nsaid', 'orthopnoea']));
  });

  it('describes the nitrate effect with two states of the cardiovascular model', { timeout: 30_000 }, () => {
    const ph = A.physiology!;
    const before = runToSteadyState(ph.before.patch as CardioParamsPatch).metrics;
    const after = runToSteadyState(ph.after.patch as CardioParamsPatch).metrics;
    for (const k of ph.watch) expect(typeof before[k as keyof BeatMetrics], k).toBe('number');
    // Only resistance and stressed volume change between the two states.
    const flat = (p: object, pre = ''): Record<string, unknown> =>
      Object.fromEntries(
        Object.entries(p).flatMap(([k, v]) => (typeof v === 'object' ? Object.entries(flat(v, `${pre}${k}.`)) : [[`${pre}${k}`, v]])),
      );
    const a = flat(ph.before.patch);
    const b = flat(ph.after.patch);
    expect(Object.keys(a).filter((k) => a[k] !== b[k]).sort()).toEqual(['stressedVolume', 'systemic.rSys']);
    // The crisis looks like the patient on arrival; nitrates bring the pressure under 140 mmHg (ESC/ESH target).
    expect(before.aorticSystolic).toBeGreaterThan(180);
    expect(after.aorticSystolic).toBeLessThan(140);
    // Left atrial pressure (the index of pulmonary capillary pressure) and filling pressure fall.
    expect(after.laMean).toBeLessThan(before.laMean - 3);
    expect(after.lvedp).toBeLessThan(before.lvedp - 3);
    expect(after.edv).toBeLessThan(before.edv);
    // Lower afterload: the ventricle empties better.
    expect(after.ef).toBeGreaterThan(before.ef);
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

  it('draws left ventricular hypertrophy with strain, measured on the trace', () => {
    const fs = 500;
    const beat = { hr: 75, seconds: 1.2, sampleRate: fs, startAt: 0.4, profile: 'lvh_strain' };
    // QRS window of the first beat: 0.37–0.50 s.
    const qrs = (lead: (typeof LEADS)[number]) => Array.from(ecgTrace(lead, beat).slice(Math.round(0.37 * fs), Math.round(0.5 * fs)));
    const sV1 = -Math.min(...qrs('V1'));
    const rV5 = Math.max(...qrs('V5'));
    const rAVL = Math.max(...qrs('aVL'));
    const sV3 = -Math.min(...qrs('V3'));
    expect(sV1 + rV5, 'Sokolow-Lyon ≥ 3.5 mV').toBeGreaterThan(3.5);
    expect(rAVL + sV3, 'Cornell (women) > 2.0 mV').toBeGreaterThan(2.0);
    // Strain: lateral ST depression; the discordant elevation in V1–V2 stays below the STEMI threshold.
    for (const lead of ['I', 'aVL', 'V5', 'V6'] as const) expect(stShift(lead, 'lvh_strain'), lead).toBeLessThan(-0.05);
    for (const lead of ['V2', 'V3'] as const) expect(stShift(lead, 'lvh_strain'), lead).toBeLessThan(0.15);
    // Normal voltages stay below the criterion.
    const normal = { ...beat, profile: 'normal' };
    const n = (lead: (typeof LEADS)[number], f: (a: number[]) => number) => f(Array.from(ecgTrace(lead, normal).slice(Math.round(0.37 * fs), Math.round(0.5 * fs))));
    expect(-n('V1', (a) => Math.min(...a)) + n('V5', (a) => Math.max(...a))).toBeLessThan(3.5);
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
