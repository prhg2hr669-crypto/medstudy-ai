import { describe, expect, it } from 'vitest';
import { runToSteadyState, type BeatMetrics, type CardioParamsPatch } from '@medstudy/physio';
import { ecgFacts } from './ecg12';
import { beatPatternOf, caseBeats, caseEcgSpec, isIrregular } from './case-ecg';
import { debrief, outcomeOf, replay, type SimAction } from './engine';
import { AF_RVR as F } from './index';

const ask = (text: string): SimAction => ({ type: 'ask', text });

/** Fills the case clock without touching the rhythm: each question costs `minutesPerQuestion`. */
const waste = (minutes: number): SimAction[] =>
  Array.from({ length: Math.ceil(minutes / F.minutesPerQuestion) }, () => ask('Come si sente adesso?'));

describe('atrial fibrillation on the synthetic ECG', () => {
  it('draws an irregularly irregular rhythm with no P waves', () => {
    const facts = ecgFacts(caseEcgSpec({ rhythm: 'af', hr: 148, seconds: 10 }));
    expect(facts.regularity).toBe('irregularly_irregular');
    expect(facts.atrial).toBe('fibrillation');
    expect(facts.atrialRate).toBeNull();
    expect(facts.pr).toEqual([]);
    expect(facts.ventricularRate).toBeGreaterThan(120);
    expect(facts.ventricularRate).toBeLessThan(175);
    expect(facts.qrs).toBeLessThan(120);
  });

  it('varies the R–R intervals, and repeats them for the same seed', () => {
    const opts = { rhythm: 'af', hr: 148, seconds: 12 } as const;
    const beats = caseBeats(opts);
    const rrs = beats.slice(1).map((b) => b.rr);
    expect(Math.max(...rrs) - Math.min(...rrs)).toBeGreaterThan(0.1);
    expect(caseBeats(opts).map((b) => b.at)).toEqual(beats.map((b) => b.at));
    expect(caseBeats({ ...opts, seed: 7 }).map((b) => b.at)).not.toEqual(beats.map((b) => b.at));
  });

  it('keeps the sinus rhythms regular and repeatable, so the monitor can loop them', () => {
    expect(beatPatternOf('sinus')).toBe(1);
    expect(beatPatternOf('sinus_tachycardia_pvc')).toBe(6);
    expect(beatPatternOf('af')).toBeNull();
    expect(isIrregular('sinus_tachycardia')).toBe(false);
    const beats = caseBeats({ rhythm: 'sinus_tachycardia', hr: 120, seconds: 6 });
    const rrs = beats.slice(1).map((b) => b.rr);
    expect(Math.max(...rrs) - Math.min(...rrs)).toBeLessThan(1e-6);
  });
});

describe('case: atrial fibrillation with a rapid ventricular response', () => {
  it('rewards the recommended line: ECG, rate control, anticoagulation, aspirin stopped', () => {
    const s = replay(F, [
      { type: 'order', investigationId: 'ecg12' },
      ask('Quando è iniziato il cardiopalmo?'),
      ask('Che malattie ha avuto?'),
      ask('Che farmaci prende?'),
      { type: 'examine', itemId: 'pulse' },
      { type: 'treat', treatmentId: 'beta_iv' },
      { type: 'order', investigationId: 'echo_bedside' },
      { type: 'order', investigationId: 'labs' },
      { type: 'treat', treatmentId: 'anticoag_doac' },
      { type: 'treat', treatmentId: 'stop_aspirin' },
      { type: 'treat', treatmentId: 'risk_factors' },
      { type: 'diagnose', diagnosisId: 'af_rapid' },
      { type: 'treat', treatmentId: 'admit_observation' },
    ]);
    expect(s.status).toBe('ended');
    expect(s.endedBy).toBe('treat:admit_observation');
    // Rate control slows the ventricles without restoring sinus rhythm.
    expect(s.rhythm).toBe('af');
    expect(s.vitals.hr).toBeLessThan(110);
    const d = debrief(F, s);
    const status = Object.fromEntries(d.items.map((i) => [i.id, i.status]));
    expect(status).toMatchObject({
      ecg_early: 'met',
      rate_control: 'met',
      oac_started: 'met',
      onset_asked: 'met',
      tia_history: 'met',
      medications_asked: 'met',
      irregular_pulse: 'met',
      echo_done: 'met',
      labs_done: 'met',
      aspirin_stopped: 'met',
      risk_factor_plan: 'met',
      no_early_cardioversion: 'met',
      no_antiplatelet_alone: 'met',
    });
    expect(d.counts.errors).toBe(0);
    expect(d.diagnosis.right).toBe(true);
    expect(outcomeOf(F, d)?.title).toMatch(/osservazione/);
    expect(d.milestones.find((m) => m.id === 'rate')?.met).toBe(true);
  });

  it('flags cardioversion without anticoagulation, aspirin alone and discharge without an anticoagulant', () => {
    const s = replay(F, [
      { type: 'order', investigationId: 'ecg12' },
      { type: 'treat', treatmentId: 'cardiovert_now' },
      { type: 'treat', treatmentId: 'aspirin_only' },
      { type: 'diagnose', diagnosisId: 'atrial_flutter' },
      { type: 'treat', treatmentId: 'discharge_no_oac' },
    ]);
    expect(s.rhythm).toBe('sinus');
    const d = debrief(F, s);
    const status = Object.fromEntries(d.items.map((i) => [i.id, i.status]));
    expect(status).toMatchObject({
      rate_control: 'missed',
      oac_started: 'missed',
      onset_asked: 'missed',
      no_early_cardioversion: 'missed',
      no_antiplatelet_alone: 'missed',
      aspirin_stopped: 'missed',
    });
    expect(d.counts.errors).toBeGreaterThanOrEqual(2);
    expect(d.diagnosis.right).toBe(false);
    expect(d.diagnosis.chosen).toBe('atrial_flutter');
    expect(outcomeOf(F, d)?.title).toMatch(/senza anticoagulante/);
    expect(d.missedFacts.map((f) => f.id)).toEqual(expect.arrayContaining(['onset', 'history', 'medications']));
  });

  it('blocks diltiazem until the ejection fraction is known', () => {
    const blocked = replay(F, [{ type: 'treat', treatmentId: 'diltiazem_iv' }]);
    expect(blocked.vitals.hr).toBe(F.initial.vitals.hr);
    expect(blocked.log.some((e) => /frazione di eiezione/.test(e.text))).toBe(true);

    const allowed = replay(F, [
      { type: 'order', investigationId: 'echo_bedside' },
      { type: 'treat', treatmentId: 'diltiazem_iv' },
    ]);
    expect(allowed.vitals.hr).toBeLessThan(120);
  });

  it('deteriorates when the rate is left untreated, and the case ends', () => {
    const s = replay(F, [{ type: 'order', investigationId: 'ecg12' }, ...waste(52)]);
    expect(s.log.some((e) => e.ref === 'more_symptoms')).toBe(true);
    expect(s.log.some((e) => e.ref === 'congestion')).toBe(true);
    expect(s.status).toBe('ended');
    expect(s.endedBy).toBe('instability');
    expect(s.vitals.sbp).toBeLessThan(90);
    expect(outcomeOf(F, debrief(F, s))?.title).toMatch(/instabilizzata/);
  });

  it('does not deteriorate from the rate once the rhythm has been restored', () => {
    const s = replay(F, [
      { type: 'order', investigationId: 'ecg12' },
      { type: 'treat', treatmentId: 'anticoag_doac' },
      { type: 'treat', treatmentId: 'toe_cardiovert' },
      ...waste(18),
    ]);
    expect(s.rhythm).toBe('sinus');
    expect(s.log.some((e) => e.ref === 'instability')).toBe(false);
    expect(s.status).toBe('running');
  });

  it('explains rate control with two states of the cardiovascular model', () => {
    const ph = F.physiology!;
    const before = runToSteadyState(ph.before.patch as CardioParamsPatch).metrics;
    const after = runToSteadyState(ph.after.patch as CardioParamsPatch).metrics;
    for (const k of ph.watch) expect(typeof before[k as keyof BeatMetrics], k).toBe('number');
    // Only the heart rate changes between the two states: that is what rate control does.
    const flat = (p: object, pre = ''): Record<string, unknown> =>
      Object.fromEntries(
        Object.entries(p).flatMap(([k, v]) =>
          typeof v === 'object' ? Object.entries(flat(v, `${pre}${k}.`)) : [[`${pre}${k}`, v]],
        ),
      );
    const a = flat(ph.before.patch);
    const b = flat(ph.after.patch);
    expect(Object.keys(a).filter((k) => a[k] !== b[k])).toEqual(['hr']);
    // A longer diastole fills the ventricle more, so the stroke volume rises.
    expect(after.edv).toBeGreaterThan(before.edv + 5);
    expect(after.sv).toBeGreaterThan(before.sv * 1.2);
    expect(after.ef).toBeGreaterThan(before.ef);
    // The model has no atrial contraction in either state (atrial fibrillation).
    const la = (p: object) => (p as { la: { emax: number } }).la.emax;
    expect(la(ph.before.patch)).toBe(la(ph.after.patch));
  });
});
