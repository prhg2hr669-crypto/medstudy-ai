import { describe, expect, it } from 'vitest';
import {
  CardioSimulation,
  DEFAULT_PARAMS,
  EXPERIMENTS,
  PATHOLOGIES,
  PHASES,
  REFERENCE_RANGES,
  ecgAt,
  mergeParams,
  runToSteadyState,
  stressedVolumeOf,
  timingFor,
  type CardioParamsPatch,
  type Sample,
  type SimEvent,
} from './index';

const rest = runToSteadyState({}, { sampleEvery: 0.001 });

function aorticNotch(samples: Sample[]): number {
  let close = -1;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1]!.valves.aortic && !samples[i]!.valves.aortic) {
      close = i;
      break;
    }
  }
  if (close < 0) return 0;
  let min = Infinity;
  let minI = close;
  for (let i = Math.max(0, close - 20); i < Math.min(samples.length, close + 25); i++) {
    if (samples[i]!.pao < min) {
      min = samples[i]!.pao;
      minI = i;
    }
  }
  let max = -Infinity;
  for (let i = minI; i < Math.min(samples.length, minI + 60); i++) max = Math.max(max, samples[i]!.pao);
  return max - min;
}

describe('resting adult reference values', () => {
  for (const [key, [lo, hi]] of Object.entries(REFERENCE_RANGES)) {
    it(`${key} is within [${lo}, ${hi}]`, () => {
      const value = rest.metrics[key as keyof typeof rest.metrics] as number;
      expect(value).toBeGreaterThanOrEqual(lo);
      expect(value).toBeLessThanOrEqual(hi);
    });
  }

  it('reaches steady state within 40 beats', () => {
    expect(rest.beatsRun).toBeLessThan(40);
  });

  it('forward stroke volume matches total stroke volume with competent valves (within the closing volume)', () => {
    expect(Math.abs(rest.metrics.forwardSv - rest.metrics.sv)).toBeLessThan(2.5);
  });
});

describe('cardiac cycle phases', () => {
  it('visits all seven phases in the textbook order', () => {
    const seq: string[] = [];
    for (const s of rest.beatSamples) if (seq[seq.length - 1] !== s.phase) seq.push(s.phase);
    // The recorded beat starts at ventricular onset.
    const start = seq.indexOf('isovolumetric_contraction');
    const ordered = [...seq.slice(start), ...seq.slice(0, start)];
    const unique = ordered.filter((p, i) => ordered.indexOf(p) === i);
    expect(unique).toEqual([
      'isovolumetric_contraction',
      'rapid_ejection',
      'reduced_ejection',
      'isovolumetric_relaxation',
      'rapid_filling',
      'diastasis',
      'atrial_systole',
    ]);
    for (const p of PHASES) expect(rest.metrics.phaseDurations[p]).toBeGreaterThan(0.02);
  });

  it('never has the mitral and aortic valves open together (normal heart)', () => {
    for (const s of rest.beatSamples) expect(s.valves.mitral && s.valves.aortic).toBe(false);
  });

  it('never has the tricuspid and pulmonary valves open together (normal heart)', () => {
    for (const s of rest.beatSamples) expect(s.valves.tricuspid && s.valves.pulmonary).toBe(false);
  });

  it('keeps LV volume constant during the isovolumetric phases', () => {
    const iso = rest.beatSamples.filter((s) => s.phase === 'isovolumetric_relaxation');
    const vols = iso.map((s) => s.vlv);
    expect(Math.max(...vols) - Math.min(...vols)).toBeLessThan(1.5);
  });

  it('shows a dicrotic notch after aortic valve closure', () => {
    expect(aorticNotch(rest.beatSamples)).toBeGreaterThan(3);
  });

  it('peaks aortic pressure in the first half of ejection', () => {
    const ej = rest.beatSamples.filter((s) => s.valves.aortic);
    let peak = 0;
    for (let i = 0; i < ej.length; i++) if (ej[i]!.pao > ej[peak]!.pao) peak = i;
    expect(peak / ej.length).toBeLessThan(0.5);
  });

  it('orders the heart sounds and valve events correctly, with S1 at ventricular onset', () => {
    const sim = new CardioSimulation();
    sim.runBeats(10);
    const events: SimEvent[] = [];
    sim.runBeats(2, { onEvent: (e) => events.push(e) });
    const firstS1 = events.findIndex((e) => e.type === 's1');
    const seq = events
      .slice(firstS1)
      .map((e) => e.type)
      .filter((t) => ['s1', 'aortic_open', 's2', 'mitral_open'].includes(t));
    expect(seq.slice(0, 5)).toEqual(['s1', 'aortic_open', 's2', 'mitral_open', 's1']);
    // S1 lies within 30 ms of a ventricular onset (QRS).
    const onsets = events.filter((e) => e.type === 'beat_start').map((e) => e.t);
    for (const s1 of events.filter((e) => e.type === 's1')) {
      const nearest = Math.min(...onsets.map((t) => Math.abs(t - s1.t)));
      expect(nearest).toBeLessThan(0.03);
    }
  });
});

describe('shape of the curves', () => {
  /** Local maxima that stand out from their surroundings by at least `prominence`. */
  function peaks(values: number[], prominence: number): number[] {
    const found: number[] = [];
    for (let i = 1; i < values.length - 1; i++) {
      const top = values[i]!;
      if (values[i - 1]! >= top || values[i + 1]! > top) continue;
      let left = top;
      for (let j = i - 1; j >= 0 && values[j]! <= top; j--) left = Math.min(left, values[j]!);
      let right = top;
      for (let j = i + 1; j < values.length && values[j]! <= top; j++) right = Math.min(right, values[j]!);
      if (top - Math.max(left, right) >= prominence) found.push(top);
    }
    return found;
  }

  const ejectionOf = (samples: Sample[]) => samples.filter((s) => s.valves.aortic);

  const configurations: [string, CardioParamsPatch][] = [
    ['resting adult', {}],
    ...PATHOLOGIES.map((p): [string, CardioParamsPatch] => [p.title, p.patch]),
    ...EXPERIMENTS.flatMap((e) =>
      [e.control.min, e.suggested, e.control.max].map((v): [string, CardioParamsPatch] => [
        `${e.title}, ${v} ${e.control.unit}`,
        e.control.set(v, DEFAULT_PARAMS),
      ]),
    ),
  ];

  for (const [name, patch] of configurations) {
    it(`has a single ejection peak: ${name}`, () => {
      const ejection = ejectionOf(runToSteadyState(patch, { maxBeats: 40, sampleEvery: 0.001 }).beatSamples);
      expect(peaks(ejection.map((s) => s.plv), 1)).toHaveLength(1);
      expect(peaks(ejection.map((s) => s.pao), 1)).toHaveLength(1);
    });
  }

  it('ejects in a single wave, fastest in the first third', () => {
    const flow = ejectionOf(rest.beatSamples).map((s) => s.qav);
    expect(peaks(flow, 10)).toHaveLength(1);
    expect(flow.indexOf(Math.max(...flow)) / flow.length).toBeLessThan(1 / 3);
  });

  it('lets aortic pressure fall without ripples after the dicrotic wave', () => {
    const close = rest.beatSamples.findIndex((s, i) => i > 0 && rest.beatSamples[i - 1]!.valves.aortic && !s.valves.aortic);
    const runoff = rest.beatSamples.slice(close + 60).map((s) => s.pao);
    for (let i = 1; i < runoff.length; i++) expect(runoff[i]!).toBeLessThan(runoff[i - 1]!);
  });

  it('keeps the aortic segment matched, with the impedance measured in mammals', () => {
    const { cAo, rAo, lAo, rSys } = DEFAULT_PARAMS.systemic;
    expect(rAo / rSys).toBeGreaterThanOrEqual(0.05);
    expect(rAo / rSys).toBeLessThanOrEqual(0.07);
    expect(Math.sqrt(lAo / cAo) / rAo).toBeCloseTo(1, 1);
  });
});

describe('conservation and determinism', () => {
  it('conserves stressed blood volume', () => {
    const sim = new CardioSimulation();
    const v0 = stressedVolumeOf(sim.state, sim.params);
    sim.runBeats(10);
    const v1 = stressedVolumeOf(sim.state, sim.params);
    expect(Math.abs(v1 - v0)).toBeLessThan(1e-6 * v0);
  });

  it('is deterministic', () => {
    const a = runToSteadyState({ hr: 80 });
    const b = runToSteadyState({ hr: 80 });
    expect(a.metrics.edv).toBe(b.metrics.edv);
    expect(a.metrics.map).toBe(b.metrics.map);
  });

  it('adds exactly the infused volume when stressed volume changes', () => {
    const sim = new CardioSimulation();
    sim.runBeats(3);
    const before = stressedVolumeOf(sim.state, sim.params);
    sim.setParams({ stressedVolume: sim.params.stressedVolume + 250 });
    const after = stressedVolumeOf(sim.state, sim.params);
    expect(after - before).toBeCloseTo(250, 6);
  });

  it('applies heart-rate changes at the next beat', () => {
    const sim = new CardioSimulation();
    sim.runBeats(2);
    sim.setParams({ hr: 120 });
    expect(sim.timing.period).toBeCloseTo(60 / 72, 6);
    sim.runBeats(1);
    expect(sim.timing.period).toBeCloseTo(0.5, 6);
  });

  // A CPU-bound sweep (15 configurations, up to 40 beats each at a 0.5 ms step): about 3 s alone, longer on a
  // shared CI runner while the other packages' tests run in parallel, so it gets its own time budget.
  it('stays numerically stable across the experiment ranges', { timeout: 30_000 }, () => {
    const grid = [
      { hr: 50 },
      { hr: 180 },
      { stressedVolume: 600 },
      { stressedVolume: 1600 },
      { lv: { emax: 0.8 } },
      { lv: { emax: 4.5 } },
      { systemic: { rSys: 0.5 } },
      { systemic: { rSys: 2.5 } },
      ...PATHOLOGIES.map((p) => p.patch),
    ];
    for (const patch of grid) {
      const r = runToSteadyState(patch, { maxBeats: 40 });
      for (const s of r.beatSamples) {
        for (const v of [s.plv, s.pao, s.pla, s.prv, s.ppa, s.vlv, s.vla]) {
          expect(Number.isFinite(v)).toBe(true);
          expect(v).toBeGreaterThan(-20);
          expect(v).toBeLessThan(400);
        }
      }
    }
  });
});

describe('BioLab experiments behave as the textbook predicts', () => {
  it('Frank–Starling: more preload → higher EDV and stroke volume', () => {
    const r = runToSteadyState({ stressedVolume: 1300 });
    expect(r.metrics.edv).toBeGreaterThan(rest.metrics.edv + 10);
    expect(r.metrics.sv).toBeGreaterThan(rest.metrics.sv + 5);
  });

  it('Afterload: higher resistance → higher pressure, higher ESV, lower SV', () => {
    const r = runToSteadyState({ systemic: { rSys: 1.6 } });
    expect(r.metrics.aorticSystolic).toBeGreaterThan(rest.metrics.aorticSystolic);
    expect(r.metrics.esv).toBeGreaterThan(rest.metrics.esv);
    expect(r.metrics.sv).toBeLessThan(rest.metrics.sv);
  });

  it('Contractility: higher Emax → lower ESV, higher SV and EF', () => {
    const r = runToSteadyState({ lv: { emax: 3.6 } });
    expect(r.metrics.esv).toBeLessThan(rest.metrics.esv);
    expect(r.metrics.sv).toBeGreaterThan(rest.metrics.sv);
    expect(r.metrics.ef).toBeGreaterThan(rest.metrics.ef);
  });

  it('Heart rate: diastasis shortens more than any other phase', () => {
    const r = runToSteadyState({ hr: 100 });
    const shortening = Object.fromEntries(
      PHASES.map((p) => [p, rest.metrics.phaseDurations[p] - r.metrics.phaseDurations[p]]),
    ) as Record<string, number>;
    const max = Math.max(...Object.values(shortening));
    expect(shortening.diastasis).toBe(max);
    expect(shortening.diastasis).toBeGreaterThan(0.05);
  });

  it('Heart rate: very high rates reduce filling (EDV)', () => {
    const r = runToSteadyState({ hr: 150 });
    expect(r.metrics.edv).toBeLessThan(rest.metrics.edv);
  });

  it('every experiment control round-trips through parameters', () => {
    for (const e of EXPERIMENTS) {
      const patched = mergeParams(DEFAULT_PARAMS, e.control.set(e.suggested, DEFAULT_PARAMS));
      expect(e.control.get(patched)).toBe(e.suggested);
      expect(e.suggested).toBeGreaterThanOrEqual(e.control.min);
      expect(e.suggested).toBeLessThanOrEqual(e.control.max);
    }
  });
});

describe('pathology presets', () => {
  const get = (id: string) => PATHOLOGIES.find((p) => p.id === id)!.patch;

  it('aortic stenosis creates a systolic LV–aorta gradient', () => {
    const r = runToSteadyState(get('aortic_stenosis'));
    expect(r.metrics.lvSystolic - r.metrics.aorticSystolic).toBeGreaterThan(25);
  });

  it('mitral regurgitation sends blood back to the atrium and lowers forward flow', () => {
    const r = runToSteadyState(get('mitral_regurgitation'));
    expect(r.metrics.mitralRegurgitantVolume).toBeGreaterThan(10);
    expect(r.metrics.forwardSv).toBeLessThan(r.metrics.sv - 10);
    expect(r.metrics.laMean).toBeGreaterThan(rest.metrics.laMean);
  });

  it('aortic regurgitation widens pulse pressure', () => {
    const r = runToSteadyState(get('aortic_regurgitation'));
    const pp = r.metrics.aorticSystolic - r.metrics.aorticDiastolic;
    const pp0 = rest.metrics.aorticSystolic - rest.metrics.aorticDiastolic;
    expect(r.metrics.aorticRegurgitantVolume).toBeGreaterThan(10);
    expect(pp).toBeGreaterThan(pp0 + 10);
  });

  it('states the share of blood that leaks back as the model computes it', () => {
    const stated = (id: string) => Number(/(\d+)% della gittata/.exec(PATHOLOGIES.find((p) => p.id === id)!.description)![1]);
    const mitral = runToSteadyState(get('mitral_regurgitation')).metrics;
    expect(Math.abs((100 * mitral.mitralRegurgitantVolume) / mitral.sv - stated('mitral_regurgitation'))).toBeLessThan(2.5);
    const aortic = runToSteadyState(get('aortic_regurgitation')).metrics;
    expect(Math.abs((100 * aortic.aorticRegurgitantVolume) / aortic.sv - stated('aortic_regurgitation'))).toBeLessThan(2.5);
  });

  it('aortic regurgitation blunts the dicrotic notch', () => {
    const r = runToSteadyState(get('aortic_regurgitation'), { sampleEvery: 0.001 });
    expect(aorticNotch(r.beatSamples)).toBeLessThan(aorticNotch(rest.beatSamples) / 2);
  });

  it('systolic failure lowers ejection fraction', () => {
    const r = runToSteadyState(get('systolic_failure'));
    expect(r.metrics.ef).toBeLessThan(0.45);
  });

  it('haemorrhage lowers cardiac output', () => {
    const r = runToSteadyState(get('hemorrhage'));
    expect(r.metrics.co).toBeLessThan(rest.metrics.co);
  });
});

describe('synthetic ECG', () => {
  const timing = timingFor(72, 0.16);

  it('has an R wave above 1 mV near ventricular onset', () => {
    let peak = 0;
    let peakT = 0;
    for (let t = 0; t < timing.period; t += 0.001) {
      const v = ecgAt(t, timing);
      if (v > peak) {
        peak = v;
        peakT = t;
      }
    }
    expect(peak).toBeGreaterThan(1);
    expect(peakT).toBeLessThan(0.05);
  });

  it('places the P wave before the QRS and the T wave after it', () => {
    const pT = timing.period - timing.pr + 0.05 * timing.scale;
    expect(ecgAt(pT, timing)).toBeGreaterThan(0.1);
    const tT = timing.qt - 0.1 * timing.scale;
    expect(ecgAt(tT, timing)).toBeGreaterThan(0.2);
  });

  it('is continuous across the cycle boundary', () => {
    const a = ecgAt(timing.period - 1e-6, timing);
    const b = ecgAt(0, timing);
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });
});
