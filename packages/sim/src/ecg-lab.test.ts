import { describe, expect, it } from 'vitest';
import { SOURCE_BY_ID, TOPIC_BY_ID } from '@medstudy/content';
import {
  ECG_LAB_GROUPS,
  ECG_PATTERNS,
  ECG_PATTERN_BY_ID,
  READING_STEPS,
  STEP_BY_ID,
  axisCategory,
  defaultValues,
  gradeReading,
  normalizeValues,
  patternFacts,
  readingCase,
  readingKeyFor,
  specFor,
  type ParamValues,
  type ReadingAnswers,
  type StepId,
} from './ecg-lab';
import {
  QRS_DURATION,
  TEMPLATE_LEADS,
  complexesFor,
  ecgFacts,
  ecgLeads,
  ecgSchedule,
  type EcgSpec,
  type Lead,
  type Morphology,
  type RhythmSpec,
} from './ecg12';

const FS = 1000;

/** One beat drawn at 1 kHz with its QRS at 1 s; `win` reads a lead from `from` to `to` s after QRS onset. */
function beat(rhythm: RhythmSpec, extra: Partial<EcgSpec> = {}) {
  const spec: EcgSpec = { rhythm, seconds: 3, sampleRate: FS, startAt: 1, seed: 1, ...extra };
  const leads = ecgLeads(spec);
  const v = ecgSchedule(spec).ventricular.find((x) => Math.abs(x.at - 1) < 1e-9)!;
  const win = (lead: Lead, from: number, to: number) =>
    Array.from(leads[lead].slice(Math.round((v.at + from) * FS), Math.round((v.at + to) * FS)));
  return { win };
}

const ms = (samples: number) => samples * (1000 / FS);
const argMax = (a: number[]) => a.reduce((best, x, i) => (x > a[best]! ? i : best), 0);

/** Local maxima above `min` mV, as sample indices. */
const peaks = (a: number[], min: number) =>
  a.flatMap((x, i) => (i > 0 && i < a.length - 1 && x > min && x >= a[i - 1]! && x > a[i + 1]! ? [i] : []));

/** QRS duration of a morphology's templates: from the first to the last instant any lead's QRS reaches 0.05 mV. */
function templateQrs(morph: Morphology): number {
  const c = complexesFor()[morph];
  const at = (x: number) =>
    Math.max(
      ...TEMPLATE_LEADS.map((l) =>
        Math.abs(c[l].qrs.reduce((s, w) => s + w.a * Math.exp(-((x - w.c) ** 2) / (2 * w.w ** 2)), 0)),
      ),
    );
  const xs = Array.from({ length: 400 }, (_, i) => -0.05 + i / 1000).filter((x) => at(x) >= 0.05);
  return xs[xs.length - 1]! - xs[0]!;
}

describe('ECG generator: conduction', () => {
  it('draws QRS complexes as wide as declared: narrow when conducted normally, 120 ms or more otherwise', () => {
    for (const m of Object.keys(QRS_DURATION) as Morphology[])
      expect(Math.abs(templateQrs(m) - QRS_DURATION[m]), m).toBeLessThanOrEqual(0.012);
    expect(QRS_DURATION.normal).toBeLessThan(0.11);
    for (const m of ['rbbb', 'lbbb', 'pvc', 'vt'] as const) expect(QRS_DURATION[m], m).toBeGreaterThanOrEqual(0.12);
  });

  it('meets the AHA/ACCF/HRS 2009 criteria for right bundle branch block', () => {
    const { win } = beat({ type: 'sinus', rate: 60 }, { conduction: 'rbbb' });
    const v1 = win('V1', 0, 0.14);
    const tops = peaks(v1, 0.05);
    // rSR′ in V1: an initial r, a negative S, then a taller R′ peaking after 50 ms.
    expect(tops).toHaveLength(2);
    expect(ms(tops[0]!)).toBeLessThan(35);
    expect(ms(tops[1]!)).toBeGreaterThan(50);
    expect(v1[tops[1]!]!).toBeGreaterThan(v1[tops[0]!]!);
    expect(Math.min(...v1.slice(tops[0]!, tops[1]!))).toBeLessThan(-0.1);
    // Wide terminal S in I and V6, over 40 ms; R peak time normal in V5–V6.
    for (const lead of ['I', 'V6'] as const) {
      const qrs = win(lead, 0, 0.14);
      const r = argMax(qrs);
      expect(ms(qrs.slice(r).filter((x) => x < -0.02).length), lead).toBeGreaterThan(40);
    }
    for (const lead of ['V5', 'V6'] as const) expect(ms(argMax(win(lead, 0, 0.14))), lead).toBeLessThan(50);
  });

  it('meets the AHA/ACCF/HRS 2009 criteria for left bundle branch block', () => {
    const { win } = beat({ type: 'sinus', rate: 60 }, { conduction: 'lbbb' });
    for (const lead of ['I', 'V5', 'V6'] as const) {
      const qrs = win(lead, 0, 0.17);
      const r = argMax(qrs);
      // No septal q, and the R peaks after 60 ms in V5–V6.
      expect(Math.min(...qrs.slice(0, r)), lead).toBeGreaterThan(-0.02);
      if (lead !== 'I') expect(ms(r), lead).toBeGreaterThan(60);
    }
    expect(Math.min(...win('V1', 0, 0.17))).toBeLessThan(-1);
    // ST and T opposite to the QRS: up in V1, down in V6.
    const c = complexesFor().lbbb;
    expect(c.V1.st).toBeGreaterThan(0);
    expect(c.V1.t).toBeGreaterThan(0);
    expect(c.V6.st).toBeLessThan(0);
    expect(c.V6.t).toBeLessThan(0);
  });

  it('draws ventricular tachycardia with a monophasic R in aVR, an extreme axis and AV dissociation', () => {
    const { win } = beat({ type: 'vt', rate: 150 });
    const avr = win('aVR', 0, 0.16);
    expect(Math.min(...avr)).toBeGreaterThan(-0.05);
    expect(Math.max(...avr)).toBeGreaterThan(0.5);
    const f = ecgFacts({ rhythm: { type: 'vt', rate: 170 }, seconds: 10 });
    expect(axisCategory(f.axis)).toBe('extreme');
    expect(f.qrs).toBeGreaterThan(140);
    expect(f.atrialRate).toBeLessThan(f.ventricularRate);
    expect(f.conducted).toBe(0);
  });
});

describe('ECG generator: rhythm', () => {
  const spec = (rhythm: RhythmSpec, seed = 1): EcgSpec => ({ rhythm, seconds: 10, seed });
  const inStrip = <T extends { at: number }>(xs: T[]) => xs.filter((x) => x.at >= 0 && x.at < 10);

  it('makes atrial fibrillation irregularly irregular, with no P waves but a moving baseline', () => {
    const s = spec({ type: 'af', rate: 110 }, 11);
    const v = inStrip(ecgSchedule(s).ventricular);
    const rr = v.slice(1).map((x, i) => x.at - v[i]!.at);
    const mean = rr.reduce((a, b) => a + b, 0) / rr.length;
    const sd = Math.sqrt(rr.reduce((a, b) => a + (b - mean) ** 2, 0) / rr.length);
    expect(sd / mean).toBeGreaterThan(0.12);
    expect(new Set(rr.map((x) => Math.round(x * 50))).size).toBeGreaterThan(rr.length * 0.5);
    const f = ecgFacts(s);
    expect(f.atrial).toBe('fibrillation');
    expect(f.atrialRate).toBeNull();
    expect(f.pr).toEqual([]);
    // Fibrillatory waves between the T wave and the next QRS, small but present.
    const v1 = ecgLeads({ ...s, sampleRate: FS }).V1;
    const gap = v.slice(1).flatMap((x, i) => {
      const from = v[i]!.at + 0.5;
      return x.at - 0.05 > from ? Array.from(v1.slice(Math.round(from * FS), Math.round((x.at - 0.05) * FS))) : [];
    });
    expect(gap.length).toBeGreaterThan(200);
    const m = gap.reduce((a, b) => a + b, 0) / gap.length;
    const rms = Math.sqrt(gap.reduce((a, b) => a + (b - m) ** 2, 0) / gap.length);
    expect(rms).toBeGreaterThan(0.01);
    expect(Math.max(...gap.map(Math.abs))).toBeLessThan(0.4);
  });

  it('runs typical flutter at 300 a minute, conducted 2:1, 4:1 or variably', () => {
    const atrial = ecgSchedule(spec({ type: 'flutter', ratio: 2 })).atrial;
    for (let i = 1; i < atrial.length; i++) expect(atrial[i]!.at - atrial[i - 1]!.at).toBeCloseTo(0.2, 6);
    expect(ecgFacts(spec({ type: 'flutter', ratio: 2 })).ventricularRate).toBe(150);
    expect(ecgFacts(spec({ type: 'flutter', ratio: 4 })).ventricularRate).toBe(75);
    const variable = inStrip(ecgSchedule(spec({ type: 'flutter', ratio: 'variable' }, 5)).ventricular);
    const rr = new Set(variable.slice(1).map((x, i) => Math.round((x.at - variable[i]!.at) * 1000)));
    expect([...rr].sort()).toEqual([400, 800]);
    expect(ecgFacts(spec({ type: 'flutter', ratio: 'variable' }, 5)).regularity).toBe('irregularly_irregular');
  });

  it('lengthens the PR before the blocked P in Mobitz I, by less at each beat', () => {
    const s = spec({ type: 'wenckebach', rate: 80, ratio: 4 });
    const { atrial, ventricular } = ecgSchedule(s);
    const pp = 0.75;
    const groups: number[][] = [[]];
    for (const v of ventricular) {
      const pr = v.at - atrial[v.from!]!.at;
      const prev = groups[groups.length - 1]!;
      if (prev.length && atrial[v.from! - 1] && !atrial[v.from! - 1]!.conducted) groups.push([pr]);
      else prev.push(pr);
    }
    expect(groups.filter((x) => x.length === 3).length).toBeGreaterThanOrEqual(3);
    for (const g of groups.filter((x) => x.length === 3)) {
      expect(g[1]! - g[0]!).toBeCloseTo(0.1, 6);
      expect(g[2]! - g[1]!).toBeCloseTo(0.05, 6);
    }
    expect(ecgFacts(s).pr).toEqual([200, 300, 350]);
    // R–R shortens inside the group; the pause lasts less than two P–P intervals.
    const rr = ventricular.slice(1).map((v, i) => v.at - ventricular[i]!.at);
    const pause = Math.max(...rr);
    expect(pause).toBeLessThan(2 * pp);
    const inGroup = rr.filter((x) => x < pause - 1e-6);
    expect(Math.min(...inGroup)).toBeLessThan(Math.max(...inGroup));
  });

  it('keeps the PR constant in Mobitz II, with pauses of exactly two cycles', () => {
    const s = spec({ type: 'mobitz2', rate: 75, ratio: 3 });
    expect(ecgFacts(s).pr).toEqual([160]);
    const v = ecgSchedule(s).ventricular;
    const rr = new Set(v.slice(1).map((x, i) => Math.round((x.at - v[i]!.at) * 1000)));
    expect([...rr].sort((a, b) => a - b)).toEqual([800, 1600]);
  });

  it('dissociates atria and ventricles in complete AV block', () => {
    for (const escape of ['junctional', 'ventricular'] as const) {
      const s = spec({ type: 'avb3', rate: 80, escape, escapeRate: escape === 'junctional' ? 45 : 35 });
      const { atrial, ventricular } = ecgSchedule(s);
      expect(atrial.every((a) => !a.conducted)).toBe(true);
      // The interval from the last P to each QRS keeps changing.
      const pr = inStrip(ventricular).map(
        (v) => v.at - Math.max(...atrial.filter((a) => a.at < v.at).map((a) => a.at)),
      );
      expect(Math.max(...pr) - Math.min(...pr), escape).toBeGreaterThan(0.15);
      const f = ecgFacts(s);
      expect(f.atrialRate!).toBeGreaterThan(f.ventricularRate);
      expect(f.qrs >= 120, escape).toBe(escape === 'ventricular');
    }
  });

  it('follows each premature ventricular beat with a full compensatory pause', () => {
    const s = spec({ type: 'sinus', rate: 75, pvcEvery: 3 });
    const v = ecgSchedule(s).ventricular;
    for (let i = 1; i < v.length - 1; i++) {
      if (v[i]!.morph !== 'pvc') continue;
      expect(v[i]!.from).toBeUndefined();
      expect(v[i + 1]!.at - v[i - 1]!.at).toBeCloseTo(2 * 0.8, 6);
      expect(v[i]!.at - v[i - 1]!.at).toBeLessThan(0.8);
    }
    expect(ecgFacts(s).regularity).toBe('regularly_irregular');
  });

  it('draws the same strip for the same seed, and another for another seed', () => {
    const a = ecgLeads(spec({ type: 'af', rate: 100 }, 3)).II;
    expect(ecgLeads(spec({ type: 'af', rate: 100 }, 3)).II).toEqual(a);
    expect(ecgLeads(spec({ type: 'af', rate: 100 }, 4)).II).not.toEqual(a);
  });
});

describe('ECG lab catalogue', () => {
  it('has unique patterns, in known groups, on existing topics, with every claim cited', () => {
    const ids = ECG_PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set(ECG_LAB_GROUPS.map((g) => g.id));
    for (const p of ECG_PATTERNS) {
      expect(groups.has(p.group), p.id).toBe(true);
      expect(TOPIC_BY_ID.has(p.topicId), `${p.id}: ${p.topicId}`).toBe(true);
      expect(p.criteria.length, p.id).toBeGreaterThan(0);
      for (const c of p.criteria) expect(c.sources.length, `${p.id}: ${c.text}`).toBeGreaterThan(0);
      for (const s of [...p.sources, ...p.criteria.flatMap((c) => c.sources)])
        expect(SOURCE_BY_ID.has(s.sourceId), `${p.id}: ${s.sourceId}`).toBe(true);
      // Every source a criterion cites is in the pattern's bibliography.
      const listed = new Set(p.sources.map((s) => s.sourceId));
      for (const s of p.criteria.flatMap((c) => c.sources))
        expect(listed.has(s.sourceId), `${p.id}: ${s.sourceId}`).toBe(true);
      expect(p.status).toBe('draft');
    }
  });

  it('keeps parameters inside their ranges and reading keys inside the options of each step', () => {
    const optionsOf = (step: StepId) => new Set(STEP_BY_ID.get(step)!.options!.map((o) => o.value));
    for (const p of ECG_PATTERNS) {
      for (const param of p.params) {
        if (param.kind === 'range') {
          expect(param.default, `${p.id}.${param.id}`).toBeGreaterThanOrEqual(param.min);
          expect(param.default, `${p.id}.${param.id}`).toBeLessThanOrEqual(param.max);
          expect(param.reading[0]).toBeGreaterThanOrEqual(param.min);
          expect(param.reading[1]).toBeLessThanOrEqual(param.max);
          expect(param.reading[0]).toBeLessThanOrEqual(param.reading[1]);
        } else {
          const values = param.options.map((o) => o.value);
          expect(values, `${p.id}.${param.id}`).toContain(param.default);
          for (const r of param.reading) expect(values, `${p.id}.${param.id}`).toContain(r);
        }
      }
      for (const key of [
        p.reading,
        ...(p.readingWhen ?? []).map((w) => readingKeyFor(p, { ...defaultValues(p), [w.param]: w.value })),
      ]) {
        for (const step of ['p', 'pr', 'qrs', 'st'] as const) {
          const accepted = key[step] as string[];
          const partial = (key.partial?.[step] ?? []) as string[];
          expect(accepted.length, `${p.id}.${step}`).toBeGreaterThan(0);
          for (const a of [...accepted, ...partial]) expect(optionsOf(step).has(a), `${p.id}.${step}: ${a}`).toBe(true);
          expect(
            accepted.filter((a) => partial.includes(a)),
            `${p.id}.${step}`,
          ).toEqual([]);
        }
        for (const d of key.partial?.diagnosis ?? []) expect(ECG_PATTERN_BY_ID.has(d), `${p.id}: ${d}`).toBe(true);
      }
    }
  });

  it('respects the definitions it teaches in its parameter ranges', () => {
    const range = (id: string, param: string) => {
      const x = ECG_PATTERN_BY_ID.get(id)!.params.find((q) => q.id === param)!;
      if (x.kind !== 'range') throw new Error(`${id}.${param} is not a range`);
      return x;
    };
    expect(range('sinus_brady', 'rate').max).toBeLessThan(50);
    expect(range('sinus_tachy', 'rate').min).toBeGreaterThan(100);
    expect(range('sinus_normal', 'rate').min).toBeGreaterThanOrEqual(50);
    expect(range('sinus_normal', 'rate').max).toBeLessThanOrEqual(100);
    expect(range('avb1', 'pr').min).toBeGreaterThan(200);
    expect(range('vt', 'rate').min).toBeGreaterThan(100);
  });

  it('draws what its key says, at every value a reading can draw', () => {
    for (let seed = 1; seed <= 240; seed++) {
      const c = readingCase(seed);
      const p = ECG_PATTERN_BY_ID.get(c.patternId)!;
      const f = patternFacts(p, c.values, seed);
      const key = readingKeyFor(p, c.values);
      const where = `${p.id} ${JSON.stringify(c.values)} seed ${seed}`;
      if (key.qrs.some((q) => q.startsWith('narrow'))) expect(f.qrs, where).toBeLessThan(110);
      else expect(f.qrs, where).toBeGreaterThanOrEqual(120);
      if (key.pr[0] === 'pr_long') expect(Math.min(...f.pr), where).toBeGreaterThan(200);
      if (key.pr[0] === 'pr_normal')
        expect(
          f.pr.every((x) => x >= 120 && x <= 200),
          where,
        ).toBe(true);
      if (key.pr[0] === 'pr_lengthening') expect(f.pr.length, where).toBeGreaterThan(1);
      if (key.pr[0] === 'pr_dropped' || key.pr[0] === 'pr_2to1') expect(f.pr.length, where).toBe(1);
      expect(f.atrial === 'fibrillation', where).toBe(key.p[0] === 'p_fibrillation');
      expect(f.atrial === 'flutter', where).toBe(key.p[0] === 'p_flutter');
      if (key.p.includes('p_more')) expect(f.blocked, where).toBeGreaterThan(0);
      if (p.id === 'sinus_brady') expect(f.ventricularRate, where).toBeLessThan(50);
      if (p.id === 'sinus_tachy' || p.id === 'vt') expect(f.ventricularRate, where).toBeGreaterThan(100);
    }
  });
});

/** The answers a careful reader gives: the first accepted option of each step, the measured rate and axis. */
function perfect(patternId: string, values: ParamValues, seed: number): ReadingAnswers {
  const p = ECG_PATTERN_BY_ID.get(patternId)!;
  const f = patternFacts(p, values, seed);
  const key = readingKeyFor(p, values);
  return {
    rate: f.ventricularRate,
    rhythm: f.regularity,
    p: key.p[0],
    pr: key.pr[0],
    qrs: key.qrs[0],
    axis: axisCategory(f.axis),
    st: key.st[0],
    diagnosis: p.id,
  };
}

describe('guided reading', () => {
  it('gives full marks to a careful reader, for every pattern and for drawn cases', () => {
    for (const p of ECG_PATTERNS) {
      const r = gradeReading(p.id, defaultValues(p), 1, perfect(p.id, defaultValues(p), 1))!;
      expect(r.score, p.id).toBe(READING_STEPS.length);
      expect(r.steps.map((s) => s.step)).toEqual(READING_STEPS.map((s) => s.id));
    }
    for (let seed = 1; seed <= 200; seed++) {
      const c = readingCase(seed);
      expect(
        gradeReading(c.patternId, c.values, seed, perfect(c.patternId, c.values, seed))!.score,
        `${c.patternId} ${seed}`,
      ).toBe(8);
    }
  });

  it('gives half a point when on the right track, nothing when wrong, and counts missing answers as skipped', () => {
    const values = { rate: 80, ratio: '4' };
    const best = perfect('wenckebach', values, 1);
    const r = gradeReading('wenckebach', values, 1, {
      ...best,
      pr: 'pr_dropped',
      diagnosis: 'mobitz2',
      qrs: 'lbbb',
      st: undefined,
    })!;
    const by = Object.fromEntries(r.steps.map((s) => [s.step, s]));
    expect(by.pr!.outcome).toBe('partial');
    expect(by.diagnosis!.outcome).toBe('partial');
    expect(by.qrs!.outcome).toBe('wrong');
    expect(by.st!.outcome).toBe('skipped');
    expect(by.st!.expected).toBe('Nessuna alterazione');
    expect(r.score).toBe(4 + 0.5 + 0.5);
    // Ventricular tachycardia read as a bundle branch block is wrong, not partial.
    const vt = gradeReading('vt', {}, 1, { ...perfect('vt', {}, 1), qrs: 'lbbb' })!;
    expect(vt.steps.find((s) => s.step === 'qrs')!.outcome).toBe('wrong');
  });

  it('accepts a rate within 10% (at least 5 a minute), half within 20%', () => {
    const grade = (rate: number | string | null) =>
      gradeReading('sinus_normal', { rate: 80 }, 1, { rate })!.steps.find((s) => s.step === 'rate')!.outcome;
    expect(grade(80)).toBe('correct');
    expect(grade(88)).toBe('correct');
    expect(grade(72)).toBe('correct');
    expect(grade(94)).toBe('partial');
    expect(grade(100)).toBe('wrong');
    expect(grade('85')).toBe('correct');
    expect(grade(null)).toBe('skipped');
    expect(grade('')).toBe('skipped');
  });

  it('grades the ventricular rate, not the atrial one, in complete AV block', () => {
    const values = { rate: 80, escape: 'ventricular' };
    const step = (rate: number) => gradeReading('avb3', values, 1, { rate })!.steps.find((s) => s.step === 'rate')!;
    expect(step(35).outcome).toBe('correct');
    expect(step(80).outcome).toBe('wrong');
    expect(step(80).explanation).toContain('80 al minuto');
  });

  it('changes the key with the escape rhythm', () => {
    const narrow = readingKeyFor(ECG_PATTERN_BY_ID.get('avb3')!, { escape: 'junctional' });
    const wide = readingKeyFor(ECG_PATTERN_BY_ID.get('avb3')!, { escape: 'ventricular' });
    expect(narrow.qrs).toEqual(['narrow']);
    expect(narrow.st).toEqual(['normal']);
    expect(wide.qrs).toEqual(['wide_ventricular']);
    expect(wide.st).toEqual(['secondary']);
    expect(specFor(ECG_PATTERN_BY_ID.get('avb3')!, { escape: 'junctional' }).rhythm).toMatchObject({
      escape: 'junctional',
      escapeRate: 45,
    });
  });

  it('forgives a neighbouring axis category only near a border', () => {
    // The ventricular escape beats point at about +80°, 10° from the right-axis border.
    const values = { rate: 80, escape: 'ventricular' };
    const outcome = (axis: string) =>
      gradeReading('avb3', values, 1, { axis })!.steps.find((s) => s.step === 'axis')!.outcome;
    expect(outcome('normal')).toBe('correct');
    expect(outcome('right')).toBe('partial');
    expect(outcome('left')).toBe('wrong');
    expect(gradeReading('sinus_normal', {}, 1, { axis: 'right' })!.steps.find((s) => s.step === 'axis')!.outcome).toBe(
      'wrong',
    );
  });

  it('cleans parameters from any input and refuses unknown patterns', () => {
    const avb1 = ECG_PATTERN_BY_ID.get('avb1')!;
    expect(normalizeValues(avb1, { rate: '300', pr: 263 })).toEqual({ rate: 95, pr: 260 });
    expect(normalizeValues(avb1, { rate: 'abc' })).toEqual({ rate: 70, pr: 280 });
    expect(normalizeValues(ECG_PATTERN_BY_ID.get('flutter')!, { ratio: '3' })).toEqual({ ratio: '2' });
    expect(normalizeValues(ECG_PATTERN_BY_ID.get('flutter')!, { ratio: 4 })).toEqual({ ratio: '4' });
    expect(gradeReading('torsades', {}, 1, {})).toBeNull();
  });

  it('draws reproducible cases, from the chosen groups only', () => {
    expect(readingCase(42)).toEqual(readingCase(42));
    const ids = new Set(Array.from({ length: 60 }, (_, i) => readingCase(i + 1, ['av']).patternId));
    expect([...ids].every((id) => ECG_PATTERN_BY_ID.get(id)!.group === 'av')).toBe(true);
    expect(ids.size).toBeGreaterThan(3);
    const all = new Set(Array.from({ length: 400 }, (_, i) => readingCase(i + 1).patternId));
    expect(all.size).toBe(ECG_PATTERNS.length);
  });
});
