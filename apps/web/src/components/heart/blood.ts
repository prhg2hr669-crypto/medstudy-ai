import type { Sample } from '@medstudy/physio';
import { SAMPLE_DT, type Beat } from './beat';

/**
 * Where each millilitre of blood is during a beat, from the volumes and flows
 * of the model alone (the way it takes is in scene/flow.ts).
 *
 * In each half of the heart the blood stands in a queue: what enters the
 * atrium first goes through the valves first. Every drop has a number in the
 * queue, in millilitres, and at every instant each border (veins to atrium,
 * atrium to ventricle, ventricle to artery) has come to a certain number. A
 * drop lies between the two borders whose numbers enclose its own; when a
 * valve leaks, its border goes back over drops that had already passed.
 *
 * So the position of a drop depends on the instant only: the beat can be
 * stopped, scrubbed and repeated, and no blood is lost or created.
 */

export type Half = 'right' | 'left';
type Valve = keyof Sample['valves'];
type Signal = 'qmv' | 'qav' | 'qtv' | 'qpv' | 'pla' | 'plv' | 'pao' | 'pra' | 'prv' | 'ppa' | 'vla' | 'vlv' | 'vra' | 'vrv';

const VALVES: Record<Valve, { flow: Signal; before: Signal; after: Signal }> = {
  tricuspid: { flow: 'qtv', before: 'pra', after: 'prv' },
  pulmonary: { flow: 'qpv', before: 'prv', after: 'ppa' },
  mitral: { flow: 'qmv', before: 'pla', after: 'plv' },
  aortic: { flow: 'qav', before: 'plv', after: 'pao' },
};
export const HALVES: Record<Half, { atrium: Signal; ventricle: Signal; inlet: Valve; outlet: Valve }> = {
  right: { atrium: 'vra', ventricle: 'vrv', inlet: 'tricuspid', outlet: 'pulmonary' },
  left: { atrium: 'vla', ventricle: 'vlv', inlet: 'mitral', outlet: 'aortic' },
};

/** Section of the stream through each valve of the healthy heart of the model, cm². */
export const HEALTHY_SECTION: Record<Valve, number> = { tricuspid: 8.2, pulmonary: 9.3, mitral: 7.5, aortic: 4.4 };

/** Speed that blood takes from a fall in pressure, cm/s: the simplified Bernoulli equation of echocardiography, Δp = 4v². */
export const speedFrom = (mmHg: number) => 50 * Math.sqrt(Math.max(0, mmHg));

/** Less than this comes back also through a healthy valve, while it closes, mL. */
const LEAK = 3;

export interface Passage {
  valve: Valve;
  /** Number of the drop that is in the valve, mL. One value per sample, and one for the end of the beat. */
  edge: Float64Array;
  /** The highest number that has passed in the last beat: the drops between the two have come back. */
  reached: Float64Array;
  /** Blood that comes back through the valve in a beat, mL. Zero for a valve that closes well. */
  leak: number;
  /** Section of the stream on its way, and of the one that comes back, cm²: peak flow over peak speed. */
  forward: number;
  backward: number;
  /** From 1 while the blood is on its way to 0 while it comes back. */
  way: Float64Array;
}

export interface HalfBlood {
  /** Blood that moves on in a beat, mL. */
  stroke: number;
  /** Drops it is divided into: as many as its millilitres. */
  drops: number;
  atrium: Float64Array;
  ventricle: Float64Array;
  inlet: Passage;
  outlet: Passage;
}

/** A signal at any time, also outside the beat; `gain` is what it grows by at every beat. */
export function valueAt(signal: Float64Array, t: number, gain = 0): number {
  const n = signal.length - 1;
  const x = t / SAMPLE_DT;
  const beats = Math.floor(x / n);
  const i = Math.min(n - 1, Math.floor(x - beats * n));
  return signal[i]! + (signal[i + 1]! - signal[i]!) * (x - beats * n - i) + beats * gain;
}

function passage(samples: Sample[], valve: Valve, edge: Float64Array, stroke: number): Passage {
  const n = samples.length;
  const { flow, before, after } = VALVES[valve];
  const back = samples.reduce((a, s) => a + Math.max(0, -s[flow]) * SAMPLE_DT, 0);
  const leak = back > LEAK ? back : 0;
  const section = (sign: 1 | -1) => {
    const peak = samples.reduce((a, s) => (sign * s[flow] > sign * a[flow] ? s : a));
    return (sign * peak[flow]) / Math.max(20, speedFrom(sign * (peak[before] - peak[after])));
  };

  const reached = Float64Array.from(edge);
  for (let i = 1; i <= n; i++) reached[i] = Math.max(reached[i]!, reached[i - 1]!);
  // What passed later than this in the beat before counts too.
  for (let i = n, later = -Infinity; i >= 0; i--) {
    later = Math.max(later, edge[i]! - stroke);
    reached[i] = Math.max(reached[i]!, later);
  }

  const way = new Float64Array(n + 1).fill(1);
  if (leak) {
    const raw = new Float64Array(n);
    // Twice round, so that the start of the beat knows how the beat before ended.
    for (let i = 0, state = 1; i < 2 * n; i++) {
      const q = samples[i % n]![flow];
      if (Math.abs(q) > 1) state = q > 0 ? 1 : 0;
      raw[i % n] = state;
    }
    // The stream changes section in a few hundredths of a second, not at once.
    const sigma = 0.012 / SAMPLE_DT;
    const reach = Math.ceil(3 * sigma);
    for (let i = 0; i <= n; i++) {
      let [sum, weight] = [0, 0];
      for (let d = -reach; d <= reach; d++) {
        const w = Math.exp(-0.5 * (d / sigma) ** 2);
        sum += w * raw[(((i + d) % n) + n) % n]!;
        weight += w;
      }
      way[i] = sum / weight;
    }
  }
  return { valve, edge, reached, leak, forward: section(1), backward: leak ? section(-1) : 0, way };
}

/** The queue of one half of the heart in a steady beat. */
export function bloodOf({ samples }: Pick<Beat, 'samples'>, half: Half): HalfBlood {
  const n = samples.length;
  const { atrium, ventricle, inlet, outlet } = HALVES[half];
  const { flow } = VALVES[inlet];
  const passed = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) passed[i + 1] = passed[i]! + 0.5 * (samples[i]![flow] + samples[(i + 1) % n]![flow]) * SAMPLE_DT;
  const stroke = passed[n]!;
  const volume = (chamber: Signal) => Float64Array.from({ length: n + 1 }, (_, i) => samples[i % n]![chamber]);
  const full = volume(ventricle);
  return {
    stroke,
    drops: Math.max(1, Math.round(stroke)),
    atrium: volume(atrium),
    ventricle: full,
    inlet: passage(samples, inlet, passed, stroke),
    outlet: passage(
      samples,
      outlet,
      passed.map((x, i) => x - full[i]!),
      stroke,
    ),
  };
}
