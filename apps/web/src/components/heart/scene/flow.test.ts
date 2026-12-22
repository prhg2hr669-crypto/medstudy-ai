import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { PATHOLOGIES, type Sample } from '@medstudy/physio';
import { SAMPLE_DT, computeBeat, type Beat } from '../beat';
import type { Half } from '../blood';
import type { Bloodstream, Drop } from './flow';
import type { HeartModel } from './model';
import { derive, type Derived } from './signals';
import { beat, derived, loadHeart, phase, pose, surfaceOf } from './testing';
import type { Room } from './way';

/** A drop as it is drawn. */
interface Seen extends Drop {
  at: THREE.Vector3;
  length: number;
}

let model: HeartModel;
let blood: Bloodstream;
const cases: Record<string, { beat: Beat; derived: Derived }> = { healthy: { beat, derived } };

beforeAll(async () => {
  model = await loadHeart();
  blood = model.blood!;
  for (const p of PATHOLOGIES) {
    const sick = computeBeat(p.patch);
    cases[p.id] = { beat: sick, derived: derive(sick) };
  }
});

const everything = () => true;

/** The drops at an instant of a beat. */
function drops(id: string, t: number, shown: (structure: string) => boolean = everything): Seen[] {
  const { beat, derived } = cases[id]!;
  pose(model, t, { beat, derived });
  const seen: Drop[] = [];
  blood.update({ blood: derived.blood, t }, shown, seen);
  const m = new THREE.Matrix4();
  const [x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return seen.map((d, i) => {
    blood.mesh.getMatrixAt(i, m);
    m.extractBasis(x, y, z);
    // The front of the drop goes beyond its place by a radius.
    const at = new THREE.Vector3().setFromMatrixPosition(m).addScaledVector(z.clone().normalize(), -x.length());
    return { ...d, at, length: z.length() };
  });
}
const samplesAt = (id: string, t: number): Sample => cases[id]!.beat.samples[Math.floor(t / SAMPLE_DT)]!;
const inRoom = (all: Seen[], half: Half, room: Room) => all.filter((d) => d.half === half && d.room === room);
/** Speed of the drops of a room, cm/s. */
function speeds(id: string, t: number, half: Half, room: Room): { d: Seen; speed: number }[] {
  const dt = 0.002;
  const before = new Map(inRoom(drops(id, t), half, room).map((d) => [d.number.toFixed(3), d]));
  return inRoom(drops(id, t + dt), half, room).flatMap((d) => {
    const was = before.get(d.number.toFixed(3));
    return was ? [{ d, speed: was.at.distanceTo(d.at) / dt }] : [];
  });
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('the blood in the scene', () => {
  it('fills each chamber with as many drops as its millilitres', () => {
    for (const [id, { beat, derived }] of Object.entries(cases))
      for (const part of [0, 0.2, 0.45, 0.7]) {
        const t = part * beat.period;
        const s = samplesAt(id, t);
        const all = drops(id, t);
        for (const [half, room, volume] of [
          ['left', 'atrium', s.vla],
          ['left', 'ventricle', s.vlv],
          ['right', 'atrium', s.vra],
          ['right', 'ventricle', s.vrv],
        ] as const) {
          const drop = derived.blood[half].stroke / derived.blood[half].drops;
          expect(Math.abs(inRoom(all, half, room).length * drop - volume), `${id}, ${half} ${room}, ${t.toFixed(2)} s`).toBeLessThan(2);
        }
      }
  });

  it('sends the forward stroke volume into the aorta at every beat', () => {
    const { stroke, drops: count } = derived.blood.left;
    const past = (all: Seen[]) => Math.min(...inRoom(all, 'left', 'ventricle').map((d) => d.number));
    const [start, end] = [past(drops('healthy', 0)), past(drops('healthy', beat.period - 1e-6))];
    expect((end - start) / (stroke / count)).toBeCloseTo(count, 3);
    expect(count).toBe(Math.round(beat.metrics.forwardSv));
  });

  it('runs from the veins to the arteries, through both valves of each half', () => {
    for (const half of ['left', 'right'] as const) {
      const all = drops('healthy', 0.13)
        .filter((d) => d.half === half)
        .sort((a, b) => b.number - a.number);
      const order: Room[] = ['vein', 'atrium', 'ventricle', 'artery'];
      expect([...new Set(all.map((d) => d.room))]).toEqual(order);
      expect(all.map((d) => order.indexOf(d.room))).toEqual(all.map((d) => order.indexOf(d.room)).sort());
    }
  });

  it('enters the ventricles through the inlet valves and leaves them through the outlet ones', () => {
    const centreOf = (id: string) => new THREE.Box3().setFromObject(model.nodes.get(id)!.meshes[0]!).getCenter(new THREE.Vector3());
    pose(model, 0, { beat: null });
    for (const [valve, half, room, inward] of [
      ['mitral', 'left', 'ventricle', 1],
      ['tricuspid', 'right', 'ventricle', 1],
      ['aortic', 'left', 'artery', -1],
      ['pulmonary', 'right', 'artery', -1],
    ] as const) {
      const { middle, rooms } = blood.ways[half];
      const at = (i: number) => new THREE.Vector3().fromArray(middle, 3 * (rooms[room] + i));
      const towards = centreOf(`${half}_ventricle`).sub(centreOf(`${valve}_valve`)).normalize().multiplyScalar(inward);
      expect(at(2).sub(at(-2)).normalize().dot(towards), valve).toBeGreaterThan(0.7);
      expect(at(0).distanceTo(centreOf(`${valve}_valve`)), valve).toBeLessThan(1);
    }
  });

  it('has the speeds of a healthy heart', () => {
    const ejection = phase('rapid_ejection').start + 0.06;
    const peak = (key: 'qav' | 'qpv' | 'qmv') => beat.samples.reduce((a, s, i) => (s[key] > beat.samples[a]![key] ? i : a), 0) * SAMPLE_DT;
    const aorta = speeds('healthy', peak('qav'), 'left', 'artery');
    // In the aorta all the drops run alike, as fast as flow over section: about 1.2 m/s at the peak.
    expect(mean(aorta.map((x) => x.speed))).toBeGreaterThan(100);
    expect(mean(aorta.map((x) => x.speed))).toBeLessThan(140);
    const [slow, fast] = [0.15, 0.85].map((part) => aorta.map((x) => x.speed).sort((a, b) => a - b)[Math.floor(part * aorta.length)]!);
    expect(fast! / slow!).toBeLessThan(1.1);
    // Slower in the pulmonary artery, and much slower in the caval veins.
    const trunk = mean(speeds('healthy', peak('qpv'), 'right', 'artery').map((x) => x.speed));
    expect(trunk).toBeGreaterThan(45);
    expect(trunk).toBeLessThan(90);
    expect(mean(speeds('healthy', ejection, 'right', 'vein').map((x) => x.speed))).toBeLessThan(30);
  });

  it('shoots a jet through a narrow or leaking valve', () => {
    const fastest = (id: string, t: number, room: Room) => Math.max(...speeds(id, t, 'left', room).map((x) => x.speed));
    const t = phase('rapid_ejection').start + 0.09;
    expect(fastest('aortic_stenosis', t, 'artery')).toBeGreaterThan(1.8 * fastest('healthy', t, 'artery'));
    expect(fastest('mitral_regurgitation', t, 'atrium')).toBeGreaterThan(200);
    expect(fastest('healthy', t, 'atrium')).toBeLessThan(60);
  });

  it('marks the blood that has come back', () => {
    const back = (id: string, t: number) => drops(id, t).filter((d) => d.back);
    for (const t of [0, 0.15, 0.3, 0.5, 0.7]) expect(back('healthy', t)).toHaveLength(0);
    // Into the atrium in systole, and out of it again in diastole.
    const { beat, derived } = cases.mitral_regurgitation!;
    const systole = back('mitral_regurgitation', 0.3);
    expect(new Set(systole.map((d) => `${d.half} ${d.room}`))).toEqual(new Set(['left atrium']));
    expect(systole.length).toBeGreaterThan(0.8 * derived.blood.left.inlet.leak);
    expect(back('mitral_regurgitation', 0.95 * beat.period)).toHaveLength(0);
    // Into the ventricle in diastole.
    const diastole = back('aortic_regurgitation', 0.9 * cases.aortic_regurgitation!.beat.period);
    expect(new Set(diastole.map((d) => `${d.half} ${d.room}`))).toEqual(new Set(['left ventricle']));
    expect(diastole.length).toBeGreaterThan(40);
  });

  it('depends on the instant only: the beat can be stopped, scrubbed and repeated', () => {
    const [first, , again] = [0.2, 0.61, 0.2].map((t) => drops('healthy', t));
    expect(again!.map((d) => d.at.toArray())).toEqual(first!.map((d) => d.at.toArray()));
    // The end of a beat is the start of the next one.
    const { stroke } = derived.blood.left;
    const end = new Map(inRoom(drops('healthy', beat.period - 1e-9), 'left', 'ventricle').map((d) => [(d.number - stroke).toFixed(2), d.at]));
    for (const d of inRoom(drops('healthy', 0), 'left', 'ventricle')) expect(end.get(d.number.toFixed(2))!.distanceTo(d.at)).toBeLessThan(0.02);
  });

  it('disappears with the structure that holds it', () => {
    const all = drops('healthy', 0.2, (id) => id !== 'left_ventricle' && id !== 'inferior_vena_cava');
    expect(inRoom(all, 'left', 'ventricle')).toHaveLength(0);
    expect(inRoom(all, 'left', 'artery').length).toBeGreaterThan(0);
    // What is left in the veins of the right heart comes down the superior vena cava.
    const top = model.nodes.get('superior_vena_cava')!.anchor.y;
    for (const d of inRoom(all, 'right', 'vein')) expect(d.at.y).toBeGreaterThan(top - 4);
  });

  it('has room for the blood of the fullest heart of the laboratory', () => {
    // Of all the presets with the controls at their ends, the one with most blood.
    const full = computeBeat({ hr: 50, stressedVolume: 1600, lv: { emax: 0.8 }, systemic: { rSys: 2.5 }, valves: { aortic: { rBack: 0.6 } } });
    pose(model, 0, { beat: full, derived: derive(full) });
    expect(blood.mesh.count).toBeGreaterThan(800);
    expect(blood.mesh.count).toBeLessThan(0.75 * blood.mesh.instanceMatrix.count);
  });
});

describe('the way of the blood', () => {
  /** Walls, valves and papillary muscles that have an inside. */
  const CLOSED = [
    'left_ventricle',
    'right_ventricle',
    'left_atrium',
    'right_atrium',
    'interventricular_septum',
    'mitral_valve',
    'tricuspid_valve',
    'pulmonary_valve',
    'papillary_lv_anterolateral',
    'papillary_lv_posteromedial',
  ];
  /** Shells that are open at the base. */
  const OPEN = ['aortic_valve', 'papillary_rv_anterior', 'papillary_rv_posterior', 'papillary_rv_septal'];
  /** The atlas was measured on voxels of 0.8 mm. */
  const VOXEL = 0.08;
  const solids = (ids: string[]) => ids.flatMap((id) => model.nodes.get(id)!.meshes.map((mesh) => ({ id, surface: surfaceOf(mesh) })));

  it('goes through the cavities and the openings of the valves, never through a wall or a leaflet', { timeout: 30_000 }, () => {
    pose(model, 0, { beat: null });
    const [closed, open] = [solids(CLOSED), solids(OPEN)];
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
    for (const way of Object.values(blood.ways))
      for (let line = 0; line < way.lines; line++)
        for (let i = way.rooms.atrium + (line % 3); i < way.rooms.artery + 2; i += 3) {
          a.fromArray(way.points, 3 * (line * way.stations + i));
          b.fromArray(way.points, 3 * (line * way.stations + i + 1));
          a.lerp(b, (line % 4) / 4);
          for (const { id, surface } of closed) expect(surface.distance(a), id).toBeGreaterThan(-VOXEL / 2);
          for (const { id, surface } of open) expect(Math.abs(surface.distance(a)), id).toBeGreaterThan(0.02);
        }
  });

  it('stays there while the heart beats', { timeout: 30_000 }, () => {
    let [inside, total] = [0, 0];
    for (const [id, t] of [
      ['healthy', 0],
      ['healthy', 0.35],
      ['mitral_regurgitation', 0.3],
      ['hemorrhage', 0],
    ] as const) {
      const all = drops(id, t).filter((d) => d.room === 'atrium' || d.room === 'ventricle');
      const walls = solids(CLOSED);
      for (const d of all) {
        const depth = -Math.min(...walls.map(({ surface }) => surface.distance(d.at)));
        // Walls and blood do not move quite alike near the valves: a drop can graze a wall, not go through it.
        expect(depth, `${id}, ${d.half} ${d.room}`).toBeLessThan(0.15);
        if (depth > 0) inside++;
        total++;
      }
    }
    expect(inside / total).toBeLessThan(0.005);
  });
});
