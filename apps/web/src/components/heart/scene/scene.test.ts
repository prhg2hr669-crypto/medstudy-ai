import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ANATOMY_STRUCTURES } from '@medstudy/content/anatomy';
import { PATHOLOGIES } from '@medstudy/physio';
import { SAMPLE_DT, computeBeat } from '../beat';
import { HEART_MODEL_URL } from '../model-url';
import { CHAMBERS, volumeAt } from '../motion/volumes';
import { readModelFile } from '../read-file';
import { applyAppearance, pick, type Look } from './appearance';
import { frame, leaveRoom } from './camera';
import { assetOf, buildModel, type HeartModel, type StructureNode } from './model';
import { GHOST_LAYERS } from './palette';
import { derive } from './signals';
import { beat, derived, phase, pose } from './testing';

let source: THREE.Group;
let model: HeartModel;
const node = (id: string) => model.nodes.get(id)!;
const ids = ANATOMY_STRUCTURES.map((s) => s.id);
const whole: Look = { ghost: false, flow: false, selected: null };

beforeAll(async () => {
  source = await readModelFile(HEART_MODEL_URL);
  model = buildModel(source);
});

describe('the impulse', () => {
  const WALLS = ['left_ventricle', 'right_ventricle', 'interventricular_septum'];
  /** When the impulse gets to the first and to the last place of some structures, ms from the P wave. */
  function reached(...structures: string[]) {
    const times = structures.flatMap((id) => {
      const wave = node(id).mesh.geometry.getAttribute('wave');
      const all = Array.from({ length: wave.count }, (_, v) => wave.getX(v));
      return [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))].map((place) => {
        // The clock of the structure passes the time of the place once in a beat.
        for (let u = 0; u < 1000 * beat.period; u += 0.5) {
          const [before, now] = [u - 0.5, u].map((ms) => model.impulse.now(id, derived.tP + ms / 1000, derived)!);
          if (now! >= place && (before! < place || before! > now!)) return u;
        }
        throw new Error(`the impulse never gets to ${id}`);
      });
    });
    return [Math.min(...times), Math.max(...times)] as const;
  }

  it('goes through the heart in the order of the ECG', () => {
    const order = [['sa_node'], ['right_atrium'], ['av_node'], ['his_bundle'], ['left_bundle_branch', 'right_bundle_branch'], ['purkinje_network'], WALLS];
    const starts = order.map((group) => reached(...group)[0]);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts[0]).toBeLessThan(1);
    expect(reached('right_atrium')[0]).toBeLessThan(reached('left_atrium')[0]);
    // Fibres and muscle have a clock of their own: what does not conduct has none.
    for (const id of ['aorta', 'mitral_valve', 'lad', 'epicardial_fat']) expect(model.impulse.now(id, 0.1, derived), id).toBeNull();
  });

  it('takes the times of a healthy heart', () => {
    const [p, qrs] = [reached('right_atrium', 'left_atrium'), reached(...WALLS)];
    // P wave under 120 ms, QRS complex between 70 and 110 ms, first muscle at the end of the PR interval.
    expect(p[1] - p[0]).toBeGreaterThan(70);
    expect(p[1] - p[0]).toBeLessThan(120);
    expect(qrs[1] - qrs[0]).toBeGreaterThan(70);
    expect(qrs[1] - qrs[0]).toBeLessThan(110);
    expect(qrs[0]).toBeCloseTo(1000 * derived.pr, -0.5);
    // From the bundle of His to the muscle: 35 to 55 ms.
    expect(qrs[0] - reached('his_bundle')[0]).toBeGreaterThan(30);
    expect(qrs[0] - reached('his_bundle')[0]).toBeLessThan(60);
  });

  it('waits longer in the node when the PR interval is longer', () => {
    const slow = derive(computeBeat({ pr: 0.28 }));
    const [now, later] = [derived, slow].map((d) => model.impulse.now('av_node', d.tP + 0.12, d)!);
    expect(later).toBeLessThan(now!);
  });
});

describe('the heart in the scene', () => {
  it('has every structure of the lesson, to see and to touch', () => {
    applyAppearance(model, whole);
    for (const id of ids) {
      expect(node(id).mesh.visible, id).toBe(true);
      expect(node(id).mesh.geometry.index!.count, id).toBeGreaterThan(100);
      expect(node(id).shape.length, id).toBeGreaterThan(30);
    }
  });

  it('holds in each chamber the blood of the simulation', () => {
    const { volumes, extra } = assetOf(source).displacements.file;
    for (const { id, patch } of [{ id: 'healthy', patch: {} }, ...PATHOLOGIES]) {
      const sick = computeBeat(patch);
      const signals = derive(sick);
      for (let part = 0; part < 1; part += 0.125) {
        const i = Math.floor((part * sick.period) / SAMPLE_DT);
        pose(model, i * SAMPLE_DT, { beat: sick, derived: signals, flow: false });
        const { vlv, vrv, vla, vra } = sick.samples[i]!;
        [vlv, vrv, vla, vra].forEach((ml, c) => {
          const drawn = volumeAt(volumes[c]!, model.movement.amplitudes) - extra[CHAMBERS[c]!];
          expect(Math.abs(drawn - ml), `${id}, ${CHAMBERS[c]}, ${part} of the beat`).toBeLessThan(0.5);
        });
      }
    }
  });

  it('gets narrower in a chamber that empties and wider in one that fills', () => {
    const width = (id: string) => {
      const { shape } = node(id);
      const moves = model.movement.at(shape);
      const box = new THREE.Box3();
      const p = new THREE.Vector3();
      for (let v = 0; v < shape.length / 3; v++) box.expandByPoint(model.movement.shift(moves, v, p.fromArray(shape as number[], 3 * v)));
      return box.getSize(p).length();
    };
    pose(model, phase('isovolumetric_contraction').start);
    const before = ['left_ventricle', 'left_atrium'].map(width);
    pose(model, phase('isovolumetric_relaxation').start);
    const after = ['left_ventricle', 'left_atrium'].map(width);
    expect(after[0]).toBeLessThan(before[0]! - 0.3);
    expect(after[1]).toBeGreaterThan(before[1]! + 0.3);
  });

  it('answers the pointer where the wall is now', () => {
    applyAppearance(model, whole);
    const hitAt = (t: number) => {
      pose(model, t);
      const ray = new THREE.Raycaster(new THREE.Vector3(30, -2, 0), new THREE.Vector3(-1, 0, 0));
      return ray.intersectObject(model.root, true).filter((h) => h.object.userData.structureId === 'left_ventricle')[0]!.point.x;
    };
    expect(hitAt(phase('isovolumetric_relaxation').start)).toBeLessThan(hitAt(phase('isovolumetric_contraction').start) - 0.2);
  });

  const glowOf = (id: string) => node(id).material.tissue.uGlow.value.w;

  it('lights the valves that are open', () => {
    pose(model, phase('rapid_ejection').start + 0.05);
    expect(glowOf('aortic_valve')).toBeGreaterThan(glowOf('mitral_valve'));
    pose(model, phase('rapid_filling').start + 0.05);
    expect(glowOf('mitral_valve')).toBeGreaterThan(glowOf('aortic_valve'));
  });

  it('marks the selected structure', () => {
    pose(model, 0, { selected: 'lad' });
    expect(glowOf('lad')).toBeGreaterThanOrEqual(0.5);
    pose(model, 0);
    expect(glowOf('lad')).toBe(0);
  });

  it('shows the blood only when asked, and only in a beating heart', () => {
    pose(model, 0.1);
    expect(model.blood.mesh.visible).toBe(true);
    pose(model, 0.1, { flow: false });
    expect(model.blood.mesh.visible).toBe(false);
    pose(model, 0.1, { beat: null });
    expect(model.blood.mesh.visible).toBe(false);
  });
});

describe('appearance', () => {
  const shown = () => ids.filter((id) => node(id).mesh.visible);
  const inLayers = (layers: ReadonlySet<string>) => ids.filter((id) => layers.has(node(id).layer));

  it('hides layers and shows structures alone', () => {
    applyAppearance(model, { ...whole, hiddenLayers: new Set(['coronary', 'fat']) });
    expect(shown()).toEqual(ids.filter((id) => !['coronary', 'fat'].includes(node(id).layer)));
    applyAppearance(model, { ...whole, isolated: ['aorta'] });
    expect(shown()).toEqual(['aorta']);
  });

  it('turns walls into shells, without the fat that would hide what is inside', () => {
    applyAppearance(model, { ...whole, ghost: true });
    for (const id of inLayers(GHOST_LAYERS)) expect(node(id).ghost, id).toBe(1);
    expect(node('mitral_valve').ghost).toBe(0);
    expect(node('epicardial_fat').mesh.visible).toBe(false);
    applyAppearance(model, { ...whole, ghost: true, selected: 'epicardial_fat' });
    expect(node('epicardial_fat').mesh.visible).toBe(true);
  });

  it('opens the walls of a few parts only for what they hold', () => {
    const ghosts = (isolated: string[], flow = false) => {
      applyAppearance(model, { ...whole, ghost: true, flow, isolated });
      return isolated.filter((id) => node(id).ghost > 0);
    };
    expect(ghosts(['left_ventricle'])).toEqual([]);
    expect(ghosts(['left_ventricle'], true)).toEqual(['left_ventricle']);
    expect(ghosts(['papillary_lv_anterolateral'])).toEqual([]);
    expect(ghosts(['left_ventricle', 'papillary_lv_anterolateral', 'mitral_valve'])).toEqual(['left_ventricle']);
  });

  it('closes a wall only where its neighbour is taken away, or the heart is cut', () => {
    const drawn = () => model.seams.filter((s) => s.mesh.visible).map((s) => s.between.map((n) => n.id));
    applyAppearance(model, whole);
    expect(drawn()).toHaveLength(0);
    applyAppearance(model, { ...whole, isolated: ['left_ventricle'] });
    expect(drawn().length).toBeGreaterThan(0);
    for (const pair of drawn()) expect(pair).toContain('left_ventricle');
    // Inside a cut wall a face tells muscle from vessel, and muscle from muscle only by the colours of the lesson.
    const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    const seams = (colours: boolean) => {
      applyAppearance(model, { ...whole, cut, colours });
      return drawn().map((pair) => pair.join(' '));
    };
    expect(seams(false)).toContain('left_ventricle aorta');
    expect(seams(false)).not.toContain('left_ventricle right_ventricle');
    expect(seams(true)).toContain('left_ventricle right_ventricle');
  });

  it('picks what is visible, through the shells when there is something inside', () => {
    const hit = (id: string, z = 0) => ({ object: { userData: { structureId: id } }, point: new THREE.Vector3(0, 0, z) }) as unknown as THREE.Intersection;
    applyAppearance(model, { ...whole, hiddenLayers: new Set(['coronary']), ghost: true });
    expect(pick(model, [hit('lad'), hit('left_ventricle'), hit('mitral_valve')])).toBe('mitral_valve');
    expect(pick(model, [hit('left_ventricle')])).toBe('left_ventricle');
    applyAppearance(model, whole);
    expect(pick(model, [hit('lad'), hit('left_ventricle')])).toBe('lad');
    expect(pick(model, [])).toBeNull();
    // What the cut has taken away is not there.
    const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    expect(pick(model, [hit('lad', 3), hit('mitral_valve', -1)], cut)).toBe('mitral_valve');
  });
});

describe('the camera', () => {
  /** What some shapes take of the picture, from 0 to 1 from its middle to its edges. */
  const inPicture = (shapes: ArrayLike<number>[], dir: THREE.Vector3, camera: THREE.PerspectiveCamera, turn: THREE.Quaternion | null, free = 1) => {
    const { target, distance } = frame(shapes, dir, camera, model, turn, free);
    camera.position.copy(target).addScaledVector(dir, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const taken = new THREE.Box2();
    const p = new THREE.Vector3();
    for (const s of shapes)
      for (let i = 0; i < s.length; i += 3) {
        p.fromArray(s as number[], i);
        if (turn) p.sub(model.center).applyQuaternion(turn).add(model.center);
        p.project(camera);
        taken.expandByPoint(new THREE.Vector2(p.x, p.y));
      }
    return taken;
  };

  it('fills the picture with what it shows, on any screen and from any side', () => {
    const shapeOf = (n: StructureNode) => n.shape;
    const heart = [...model.nodes.values()].map(shapeOf);
    const turned = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.3));
    for (const aspect of [0.5, 1, 1.8])
      for (const dir of [new THREE.Vector3(0.45, 0.2, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0.12)])
        for (const [shapes, turn] of [
          [heart, null],
          [heart, turned],
          [[node('lad').shape], null],
        ] as const) {
          const { min, max } = inPicture([...shapes], dir.clone().normalize(), new THREE.PerspectiveCamera(35, aspect, 0.1, 500), turn);
          const edge = Math.max(-min.x, -min.y, max.x, max.y);
          expect(edge).toBeLessThan(1.001);
          expect(edge).toBeGreaterThan(0.98);
        }
  });

  it('keeps the heart between the buttons over the scene', () => {
    const heart = [...model.nodes.values()].map((n) => n.shape);
    const [width, height, top, bottom] = [500, 640, 48, 64];
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 500);
    const free = leaveRoom(camera, { width, height }, { top, bottom });
    const { min, max } = inPicture(heart, new THREE.Vector3(0, 0, 1), camera, null, free);
    // From the edges of the picture to those of the heart, px.
    expect(((1 - max.y) / 2) * height).toBeGreaterThan(top - 1);
    expect(((1 + min.y) / 2) * height).toBeGreaterThan(bottom - 1);
    expect(((max.y - min.y) / 2) * height).toBeGreaterThan(0.9 * (height - top - bottom));
    // A low picture is not left to the buttons.
    expect(leaveRoom(camera, { width, height: 200 }, { top, bottom })).toBeCloseTo(0.6);
  });
});
