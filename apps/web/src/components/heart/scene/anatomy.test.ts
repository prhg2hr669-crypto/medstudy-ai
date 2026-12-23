import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { HeartModel } from './model';
import { loadHeart, phase, pose, Solids, type Surface } from './testing';

/** What an anatomist would check first on the file the app ships, at rest and while the heart beats. */

let model: HeartModel;
let solids: Solids;
const VENTRICLES = ['left_ventricle', 'right_ventricle', 'interventricular_septum'];
const WALLS = [...VENTRICLES, 'left_atrium', 'right_atrium'];
/** Rest, full ventricles, mid-ejection, full atria. */
const INSTANTS = [null, phase('isovolumetric_contraction').start, phase('rapid_ejection').start + 0.1, phase('isovolumetric_relaxation').start];
/** From the middle of the left ventricle to its tip. */
const TO_THE_TIP = new THREE.Vector3(4.4, -4.9, 4.6).normalize();

beforeAll(async () => {
  model = await loadHeart();
  solids = await Solids.load(model);
});

const at = (t: number | null) => pose(model, t ?? 0, t === null ? { beat: null } : {});
/** About `n` points of the surface of a structure, where they are now. */
function pointsOf(id: string, n = 150): THREE.Vector3[] {
  const { geometry } = model.nodes.get(id)!.mesh;
  const rest = geometry.getAttribute('position');
  const pin = geometry.getAttribute('pin') ?? rest;
  const step = Math.max(1, Math.floor(rest.count / n));
  const chosen = Array.from({ length: Math.floor(rest.count / step) }, (_, i) => i * step);
  const moves = model.movement.at(chosen.flatMap((v) => [pin.getX(v), pin.getY(v), pin.getZ(v)]));
  return chosen.map((v, i) => model.movement.shift(moves, i, new THREE.Vector3().fromBufferAttribute(rest, v)));
}
const nearest = (walls: Surface[], p: THREE.Vector3) => Math.min(...walls.map((w) => w.distance(p)));
const middle = (points: THREE.Vector3[]) => points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
/** Points of the stream of blood in a ventricle, at rest. */
const cavity = (side: 'left' | 'right') => {
  const { points, lines, stations, rooms } = model.blood.ways[side];
  return Array.from({ length: lines }, (_, l) =>
    Array.from({ length: rooms.artery - rooms.ventricle }, (_, s) => new THREE.Vector3().fromArray(points, 3 * (l * stations + rooms.ventricle + s))),
  ).flat();
};
/** How much wall a straight line goes through before it comes out of it, cm. */
function thickness(wall: Surface, from: THREE.Vector3, way: THREE.Vector3): number {
  const p = new THREE.Vector3();
  let entered = NaN;
  for (let u = 0; u < 7; u += 0.02) {
    const inside = wall.distance(p.copy(from).addScaledVector(way, u)) < 0;
    if (Number.isNaN(entered) && inside) entered = u;
    else if (!Number.isNaN(entered) && !inside) return u - entered;
  }
  return NaN;
}

describe('the walls', () => {
  /** The outermost point of the left ventricle, where it is now. */
  const tip = () => pointsOf('left_ventricle', 4000).reduce((a, b) => (b.dot(TO_THE_TIP) > a.dot(TO_THE_TIP) ? b : a));

  it('are thinnest at the tip of the left ventricle', () => {
    // A millimetre or two in the living; in the atlas the muscle fills three centimetres.
    for (const t of INSTANTS) {
      at(t);
      const inwards = TO_THE_TIP.clone().negate();
      const wall = thickness(solids.now('left_ventricle'), tip().addScaledVector(TO_THE_TIP, 0.5), inwards);
      expect(wall, `at ${t}`).toBeGreaterThan(0.1);
      expect(wall, `at ${t}`).toBeLessThan(0.6);
    }
  });

  it('get thicker while the left ventricle empties', () => {
    const lateral = (t: number) => {
      at(t);
      const wall = solids.now('left_ventricle');
      // Around the axis, halfway down, where no papillary muscle and no septum is.
      const from = middle(cavity('left')).addScaledVector(TO_THE_TIP, 1);
      const left = new THREE.Vector3(1, 0, 0).addScaledVector(TO_THE_TIP, -TO_THE_TIP.x).normalize();
      return [0, 0.25, 0.5].map((a) => thickness(wall, from, left.clone().applyAxisAngle(TO_THE_TIP, a))).reduce((a, b) => a + b) / 3;
    };
    const [full, empty] = [lateral(INSTANTS[1]!), lateral(INSTANTS[3]!)];
    expect(empty / full).toBeGreaterThan(1.1);
    expect(empty / full).toBeLessThan(1.7);
  });
});

describe('the structures', () => {
  /** The pieces of a mesh that share no point, largest first. */
  function piecesOf(id: string): THREE.Vector3[][] {
    const { geometry } = model.nodes.get(id)!.mesh;
    const [position, index] = [geometry.getAttribute('position'), geometry.getIndex()!];
    const points = Array.from({ length: position.count }, (_, v) => new THREE.Vector3().fromBufferAttribute(position, v));
    // Points in the same place are one: along an edge the mesh keeps two, with a normal each.
    const first = new Map<string, number>();
    const root = points.map((p, v) => first.get(p.toArray().join()) ?? (first.set(p.toArray().join(), v), v));
    const find = (v: number): number => (root[v] === v ? v : (root[v] = find(root[v]!)));
    for (let i = 0; i < index.count; i += 3) for (const k of [1, 2]) root[find(index.getX(i + k))] = find(index.getX(i));
    const pieces = new Map<number, THREE.Vector3[]>();
    points.forEach((p, v) => pieces.set(find(v), [...(pieces.get(find(v)) ?? []), p]));
    return [...pieces.values()].sort((a, b) => b.length - a.length);
  }

  it('are each in one place', () => {
    // A few faces given to the wrong structure show as a stain on another one.
    for (const id of ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium', 'aorta', 'pulmonary_trunk', 'superior_vena_cava', 'inferior_vena_cava']) {
      // The outer and the inner side of the wall, then what its borders leave apart.
      const [outer, inner, ...small] = piecesOf(id);
      const body = [...outer!, ...(inner ?? [])];
      for (const piece of small) {
        const gap = Math.min(...piece.map((p) => Math.min(...body.map((q) => p.distanceTo(q)))));
        expect(gap, `${id}: ${piece.length} points at ${piece[0]!.toArray().map((x) => x.toFixed(1)).join()}`).toBeLessThan(1.5);
      }
    }
  });
});

describe('the papillary muscles of the left ventricle', () => {
  it('lean on the lateral wall and on the lower one near the septum', () => {
    at(null);
    const [septum, wall] = [solids.now('interventricular_septum'), [solids.now('left_ventricle'), solids.now('interventricular_septum')]];
    const [lateral, lower] = ['papillary_lv_anterolateral', 'papillary_lv_posteromedial'].map((id) => pointsOf(id));
    expect(middle(lateral!).y).toBeGreaterThan(middle(lower!).y + 1.5);
    expect(septum.distance(middle(lower!))).toBeLessThan(septum.distance(middle(lateral!)) - 0.5);
    for (const muscle of [lateral!, lower!]) {
      const held = muscle.filter((p) => nearest(wall, p) < 0.06).length / muscle.length;
      expect(held).toBeGreaterThan(0.2);
      expect(held).toBeLessThan(0.8);
    }
  });
});

describe('the coronary vessels', () => {
  const VESSELS = ['left_main_coronary', 'lad', 'lcx', 'rca', 'pda', 'coronary_sinus', 'cardiac_veins'];

  it('stay on the heart for the whole beat', () => {
    for (const t of INSTANTS) {
      at(t);
      const walls = WALLS.map((id) => solids.now(id));
      for (const id of VESSELS) {
        const off = pointsOf(id).map((p) => nearest(walls, p)).sort((a, b) => a - b);
        expect(off[0], `${id} at ${t}: inside a wall`).toBeGreaterThan(-0.4);
        expect(off.at(-1), `${id} at ${t}: off the heart`).toBeLessThan(0.8);
        expect(off[off.length >> 1], `${id} at ${t}: far from the wall`).toBeLessThan(0.4);
      }
    }
  });

  it('are as long as in a human heart', () => {
    at(null);
    const main = pointsOf('left_main_coronary');
    const length = Math.max(...main.map((p) => Math.max(...main.map((q) => p.distanceTo(q)))));
    expect(length).toBeGreaterThan(0.8);
    expect(length).toBeLessThan(2.2);
    // The anterior descending goes down to the tip of the heart.
    const down = Math.max(...pointsOf('lad', 600).map((p) => p.dot(TO_THE_TIP)));
    const end = Math.max(...pointsOf('left_ventricle', 4000).map((p) => p.dot(TO_THE_TIP)));
    expect(end - down).toBeLessThan(1.5);
  });
});

describe('the conduction system', () => {
  const FIBRES = ['his_bundle', 'left_bundle_branch', 'right_bundle_branch', 'purkinje_network'];

  it('runs inside the walls for the whole beat', () => {
    for (const t of INSTANTS) {
      at(t);
      const walls = WALLS.map((id) => solids.now(id));
      for (const id of FIBRES)
        for (const p of pointsOf(id)) {
          const depth = nearest(walls, p);
          expect(depth, `${id} at ${t}: out of the wall`).toBeLessThan(0.12);
          expect(depth, `${id} at ${t}: deep in the wall`).toBeGreaterThan(-0.3);
        }
    }
  });

  it('spreads under the endocardium, not under the outer surface', () => {
    const points = VENTRICLES.flatMap((id) => {
      const { geometry } = model.nodes.get(id)!.mesh;
      const [place, kind] = ['position', 'kind'].map((name) => geometry.getAttribute(name));
      return Array.from({ length: place!.count }, (_, v) => ({ p: new THREE.Vector3().fromBufferAttribute(place!, v), inner: kind!.getW(v) > 0.9 }));
    });
    at(null);
    const twigs = pointsOf('purkinje_network', 300);
    const inner = twigs.filter((twig) => points.reduce((a, b) => (b.p.distanceToSquared(twig) < a.p.distanceToSquared(twig) ? b : a)).inner);
    expect(inner.length / twigs.length).toBeGreaterThan(0.96);
  });

  it('has a branch on each side of the septum', () => {
    at(null);
    const [left, right] = (['left', 'right'] as const).map(cavity);
    const from = (cloud: THREE.Vector3[], p: THREE.Vector3) => Math.min(...cloud.map((q) => q.distanceTo(p)));
    const onTheLeft = (id: string) => {
      const points = pointsOf(id);
      return points.filter((p) => from(left!, p) < from(right!, p)).length / points.length;
    };
    expect(onTheLeft('left_bundle_branch')).toBeGreaterThan(0.95);
    // It starts on the crest of the septum and crosses it.
    expect(onTheLeft('right_bundle_branch')).toBeLessThan(0.35);
  });
});
