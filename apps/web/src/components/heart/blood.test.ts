import { describe, expect, it } from 'vitest';
import { PATHOLOGIES, type Sample } from '@medstudy/physio';
import { SAMPLE_DT, computeBeat, type Beat } from './beat';
import { HALVES, HEALTHY_SECTION, bloodOf, speedFrom, valueAt, type Half } from './blood';

const beats: Record<string, Beat> = { healthy: computeBeat() };
for (const p of PATHOLOGIES) beats[p.id] = computeBeat(p.patch);
const both: Half[] = ['right', 'left'];
const every = Object.entries(beats).flatMap(([id, beat]) => both.map((half) => ({ name: `${id}, ${half}`, beat, half, blood: bloodOf(beat, half) })));
const volumeAt = (samples: Sample[], key: 'vla' | 'vlv' | 'vra' | 'vrv', i: number) => samples[i % samples.length]![key];

describe('the queue of the blood', () => {
  it('moves on by the forward stroke volume of the model at every beat, in both halves', () => {
    for (const { name, beat, blood } of every) {
      expect(blood.stroke / beat.metrics.forwardSv, name).toBeCloseTo(1, 1);
      expect(blood.stroke / blood.drops, name).toBeCloseTo(1, 1);
      for (const { edge } of [blood.inlet, blood.outlet]) expect(edge.at(-1)! - edge[0]!, name).toBeCloseTo(blood.stroke, 6);
    }
  });

  it('puts in each chamber the volume that the model gives it', () => {
    for (const { name, beat, half, blood } of every) {
      const { atrium, ventricle } = HALVES[half];
      for (let i = 0; i <= beat.samples.length; i += 25) {
        const t = i * SAMPLE_DT;
        const inlet = valueAt(blood.inlet.edge, t, blood.stroke);
        expect(inlet - valueAt(blood.outlet.edge, t, blood.stroke), name).toBeCloseTo(volumeAt(beat.samples, ventricle as 'vlv', i), 6);
        expect(valueAt(blood.atrium, t), name).toBeCloseTo(volumeAt(beat.samples, atrium as 'vla', i), 6);
      }
    }
  });

  it('sends out of the ventricles what goes through their valves', () => {
    for (const { name, beat, half, blood } of every) {
      const flow = half === 'left' ? 'qav' : 'qpv';
      let gone = 0;
      let worst = 0;
      beat.samples.forEach((s, i) => {
        worst = Math.max(worst, Math.abs(blood.outlet.edge[i]! - blood.outlet.edge[0]! - gone));
        gone += 0.5 * (s[flow] + beat.samples[(i + 1) % beat.samples.length]![flow]) * SAMPLE_DT;
      });
      expect(worst, name).toBeLessThan(0.3);
    }
  });

  it('goes on in the beats before and after', () => {
    const { inlet, stroke } = bloodOf(beats.healthy!, 'left');
    const T = beats.healthy!.period;
    for (const t of [0, 0.31, 0.6]) {
      expect(valueAt(inlet.edge, t + T, stroke)).toBeCloseTo(valueAt(inlet.edge, t, stroke) + stroke, 6);
      expect(valueAt(inlet.edge, t - T, stroke)).toBeCloseTo(valueAt(inlet.edge, t, stroke) - stroke, 6);
    }
  });
});

describe('the valves', () => {
  const valves = (id: string) => {
    const [right, left] = both.map((half) => bloodOf(beats[id]!, half));
    return { tricuspid: right!.inlet, pulmonary: right!.outlet, mitral: left!.inlet, aortic: left!.outlet };
  };

  it('let blood back only when they leak, and as much as the model says', () => {
    // The little that comes back while a healthy valve closes is not a leak.
    const leaking = (volume: number) => (volume > 1 ? volume : 0);
    for (const id of Object.keys(beats)) {
      const { tricuspid, pulmonary, mitral, aortic } = valves(id);
      const { mitralRegurgitantVolume, aorticRegurgitantVolume } = beats[id]!.metrics;
      expect(tricuspid.leak, id).toBe(0);
      expect(pulmonary.leak, id).toBe(0);
      expect(Math.abs(mitral.leak - leaking(mitralRegurgitantVolume)), id).toBeLessThan(1);
      expect(Math.abs(aortic.leak - leaking(aorticRegurgitantVolume)), id).toBeLessThan(1);
    }
    expect(valves('mitral_regurgitation').mitral.leak).toBeGreaterThan(40);
    expect(valves('aortic_regurgitation').aortic.leak).toBeGreaterThan(40);
  });

  it('remember which drops had already passed', () => {
    const { mitral } = valves('mitral_regurgitation');
    const back = mitral.edge.map((x, i) => mitral.reached[i]! - x);
    expect(Math.min(...back)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...back)).toBeCloseTo(mitral.leak, 0);
    const healthy = valves('healthy').mitral;
    expect(Math.max(...healthy.edge.map((x, i) => healthy.reached[i]! - x))).toBeLessThan(0.1);
  });

  it('have the section that peak flow and peak gradient imply', () => {
    // 4v² with v in m/s: a gradient of 100 mmHg is 5 m/s.
    expect(speedFrom(100)).toBe(500);
    const healthy = valves('healthy');
    for (const [name, p] of Object.entries(healthy)) expect(p.forward / HEALTHY_SECTION[p.valve], name).toBeCloseTo(1, 1);
    // Near the openings that count as severe or significant: 1 cm² for the aortic valve, 1.5 cm² for the mitral one.
    expect(valves('aortic_stenosis').aortic.forward).toBeLessThan(1.2);
    expect(valves('mitral_stenosis').mitral.forward).toBeLessThan(1.5);
    // And near those of a severe leak: 0.4 cm² for the mitral valve, 0.3 cm² for the aortic one.
    expect(valves('mitral_regurgitation').mitral.backward).toBeCloseTo(0.42, 1);
    expect(valves('aortic_regurgitation').aortic.backward).toBeCloseTo(0.3, 1);
  });
});
