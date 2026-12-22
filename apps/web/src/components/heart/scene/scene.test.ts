import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ANATOMY_STRUCTURES } from '@medstudy/content/anatomy';
import { loadRawMeshes } from '@/lib/echo/node-model';
import { computeBeat } from '../beat';
import type { BeatClock } from '../clock';
import { applyAppearance, pick } from './appearance';
import { scaleFor, updateHeart, type FrameInput } from './frame';
import { buildModel, type HeartModel } from './model';
import { shapesOf } from './section';
import { activationGlow, derive } from './signals';

/** The scene without a browser: the shipped model, the healthy beat and the functions that move one with the other. */

const beat = computeBeat();
const derived = derive(beat);
let model: HeartModel;

beforeAll(async () => {
  const source = new THREE.Group();
  for (const [name, raw] of await loadRawMeshes()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(raw.positions), 3));
    geometry.setIndex(Array.from(raw.indices));
    const mesh = new THREE.Mesh(geometry);
    mesh.name = name;
    source.add(mesh);
  }
  model = buildModel(source);
});

/** The heart at an instant of the healthy beat, s from the start of ventricular contraction. */
function at(t: number, over: Partial<FrameInput> = {}, mem: { prevT: number | null } = { prevT: null }) {
  updateHeart(
    model,
    {
      beat,
      clock: { t } as BeatClock,
      derived,
      selected: null,
      hovered: null,
      flash: null,
      flashAge: 0,
      flow: true,
      ...over,
    },
    mem,
  );
  model.root.updateMatrixWorld(true);
}

const phase = (name: string) => beat.phases.find((p) => p.phase === name)!;
const glowOf = (id: string) => model.nodes.get(id)!.material.emissiveIntensity;
const jet = (valve: string) => model.jets.find((j) => j.valve === valve)!;

describe('signals of a beat', () => {
  it('lights the conduction system in ECG order', () => {
    const order = [
      ['sa_node'],
      ['left_atrium', 'right_atrium'],
      ['av_node'],
      ['his_bundle'],
      ['left_bundle_branch', 'right_bundle_branch'],
      ['purkinje_network'],
      ['left_ventricle', 'right_ventricle', 'interventricular_septum'],
    ];
    // First lit instant, counted from the P wave.
    const onsetOf = (id: string) => {
      let u = 0;
      while (u < beat.period && activationGlow(id, (derived.tP + u) % beat.period, derived) <= 0) u += 0.001;
      return u;
    };
    const times = order.map((ids) => ids.map(onsetOf));
    for (const t of times) expect(new Set(t).size).toBe(1);
    for (let i = 1; i < times.length; i++) expect(times[i]![0]!).toBeGreaterThan(times[i - 1]![0]!);
  });

  it('returns to the atria the blood the ventricles eject', () => {
    const mean = (xs: ArrayLike<number>) => Array.from(xs).reduce((a, b) => a + b, 0) / xs.length;
    const output = beat.metrics.forwardSv / beat.period;
    expect(mean(derived.inflowRA) / output).toBeCloseTo(1, 1);
    expect(mean(derived.inflowLA) / output).toBeCloseTo(1, 1);
  });
});

describe('the heart in the scene', () => {
  it('draws every structure of the atlas content', () => {
    for (const s of ANATOMY_STRUCTURES) expect(model.nodes.get(s.id)?.meshes.length, s.id).toBeGreaterThan(0);
  });

  it('sizes the chambers by their volume', () => {
    expect(scaleFor(1)).toBe(1);
    expect(scaleFor(1.3)).toBeGreaterThan(scaleFor(0.7));
    expect(scaleFor(100)).toBe(1.16);
    expect(scaleFor(0)).toBe(0.84);
    const width = (id: string) => {
      const box = new THREE.Box3();
      for (const m of model.nodes.get(id)!.meshes) box.expandByObject(m);
      return box.getSize(new THREE.Vector3()).length();
    };
    at(phase('isovolumetric_contraction').start);
    const [fullLv, emptyLa] = [width('left_ventricle'), width('left_atrium')];
    at(phase('isovolumetric_relaxation').start);
    expect(width('left_ventricle')).toBeLessThan(fullLv);
    expect(width('left_atrium')).toBeGreaterThan(emptyLa);
  });

  it('lights the valves that are open, and sends blood through them', () => {
    at(phase('rapid_ejection').start + 0.05);
    expect(glowOf('aortic_valve')).toBeGreaterThan(glowOf('mitral_valve'));
    expect(jet('aortic').mesh.visible).toBe(true);
    expect(jet('mitral').mesh.visible).toBe(false);
    at(phase('rapid_filling').start + 0.05);
    expect(glowOf('mitral_valve')).toBeGreaterThan(glowOf('aortic_valve'));
    expect(jet('aortic').mesh.visible).toBe(false);
    expect(jet('mitral').mesh.visible).toBe(true);
    at(phase('rapid_filling').start + 0.05, { flow: false });
    expect(jet('mitral').mesh.visible).toBe(false);
    expect(model.particles.visible).toBe(false);
  });

  it('aims the jets along the blood: into the ventricles, or out of them', () => {
    at(0);
    const centreOf = (id: string) =>
      new THREE.Box3().setFromObject(model.nodes.get(id)!.meshes[0]!).getCenter(new THREE.Vector3());
    for (const [valve, chamber, inward] of [
      ['mitral', 'left_ventricle', 1],
      ['tricuspid', 'right_ventricle', 1],
      ['aortic', 'left_ventricle', -1],
      ['pulmonary', 'right_ventricle', -1],
    ] as const) {
      const towards = centreOf(chamber).sub(centreOf(`${valve}_valve`)).normalize().multiplyScalar(inward);
      const aim = new THREE.Vector3(0, 1, 0).applyQuaternion(jet(valve).mesh.quaternion);
      expect(aim.dot(towards), valve).toBeGreaterThan(0.999);
    }
  });

  it('moves the blood of the aorta forward during ejection', () => {
    const aorta = model.flows.find((f) => f.id === 'aorta')!;
    const mem = { prevT: null };
    const t = phase('rapid_ejection').start + 0.05;
    at(t, {}, mem);
    const before = model.particleU[aorta.first]!;
    at(t + 0.01, {}, mem);
    const step = (model.particleU[aorta.first]! - before + 1) % 1;
    const flow = beat.samples[Math.floor((t + 0.01) / (beat.period / beat.samples.length))]!.qav;
    expect((step * aorta.length) / 0.01).toBeCloseTo(flow / aorta.area, 0);
  });

  it('marks the selected structure', () => {
    at(0, { selected: 'lad' });
    expect(glowOf('lad')).toBeGreaterThanOrEqual(0.5);
    at(0);
    expect(glowOf('lad')).toBeLessThan(0.3);
  });
});

describe('appearance', () => {
  const shown = (id: string) => model.nodes.get(id)!.meshes[0]!.visible;
  const hit = (id: string) => ({ object: model.nodes.get(id)!.meshes[0]! }) as unknown as THREE.Intersection;

  it('hides layers, isolates structures and turns walls into shells', () => {
    applyAppearance(model, { hiddenLayers: new Set(['coronary']), ghost: true, flow: false, selected: null });
    expect(shown('lad')).toBe(false);
    expect(shown('left_ventricle')).toBe(true);
    expect(model.nodes.get('left_ventricle')!.ghost.value).toBe(1);
    expect(model.nodes.get('mitral_valve')!.ghost.value).toBe(0);
    applyAppearance(model, { isolated: ['aorta'], ghost: false, flow: false, selected: null });
    expect(ANATOMY_STRUCTURES.filter((s) => shown(s.id)).map((s) => s.id)).toEqual(['aorta']);
  });

  it('picks what is visible, through the shells when there is something inside', () => {
    applyAppearance(model, { hiddenLayers: new Set(['coronary']), ghost: true, flow: false, selected: null });
    expect(pick(model, [hit('lad'), hit('left_ventricle'), hit('mitral_valve')], true)).toBe('mitral_valve');
    expect(pick(model, [hit('left_ventricle')], true)).toBe('left_ventricle');
    applyAppearance(model, { ghost: false, flow: false, selected: null });
    expect(pick(model, [hit('lad'), hit('left_ventricle')], false)).toBe('lad');
    expect(pick(model, [], false)).toBeNull();
  });
});

describe('cut faces', () => {
  const square = (size: number, x = 0) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => new THREE.Vector2(x + a! * size, b! * size));

  it('turns the inner outline of a wall into a hole', () => {
    const [ring, ...rest] = shapesOf([square(1), square(3)]);
    expect(rest).toHaveLength(0);
    expect(ring!.holes).toHaveLength(1);
  });

  it('keeps separate outlines apart and drops degenerate ones', () => {
    expect(shapesOf([square(1), square(1, 5), square(1).slice(0, 2)])).toHaveLength(2);
  });
});
