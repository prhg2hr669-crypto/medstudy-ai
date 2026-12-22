import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { applyAppearance, pick } from './appearance';
import type { HeartModel } from './model';
import { beat, loadHeart, phase, pose } from './testing';
import type { HeartTubes } from './vessels';

/** The schematic structures against the walls of the atlas, at rest and while the heart beats. */

let model: HeartModel;
let wall: Record<string, (p: THREE.Vector3) => number>;
const CHAMBERS = ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium'] as const;
const VENTRICLES = ['left_ventricle', 'right_ventricle', 'interventricular_septum'] as const;
/** Full ventricles, mid-ejection, full atria, filling. */
const INSTANTS = [0, phase('rapid_ejection').start + 0.1, phase('isovolumetric_relaxation').start, phase('rapid_filling').start + 0.08];

/** Distance from the wall of a chamber as it is now, negative inside the muscle. */
function distanceTo(mesh: THREE.Mesh): (p: THREE.Vector3) => number {
  const position = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex()!;
  const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i));
  const faces = Array.from({ length: index.count / 3 }, (_, f) => {
    const face = new THREE.Triangle(corner(f * 3), corner(f * 3 + 1), corner(f * 3 + 2));
    const centre = face.getMidpoint(new THREE.Vector3());
    return { face, centre, reach: Math.max(...[face.a, face.b, face.c].map((p) => p.distanceTo(centre))) };
  });
  // Not along an axis, where a ray could run through an edge.
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0.83, 0.41, 0.37).normalize());
  const toLocal = new THREE.Matrix4();
  const local = new THREE.Vector3();
  const near = new THREE.Vector3();
  return (p) => {
    local.copy(p).applyMatrix4(toLocal.copy(mesh.matrixWorld).invert());
    ray.origin.copy(local);
    let best = Infinity;
    let crossings = 0;
    for (const { face, centre, reach } of faces) {
      if (centre.distanceTo(local) - reach < best)
        best = Math.min(best, face.closestPointToPoint(local, near).distanceTo(local));
      if (ray.distanceSqToPoint(centre) <= reach * reach && ray.intersectTriangle(face.a, face.b, face.c, false, near))
        crossings++;
    }
    return (crossings % 2 ? -best : best) * mesh.matrixWorld.getMaxScaleOnAxis();
  };
}

const tubes = (id: string) => model.nodes.get(id)!.meshes[0] as HeartTubes;
/** Every centre line of a structure as it is now, with the radius at each point. */
const lines = (id: string) =>
  tubes(id)
    .axesNow()
    .map((a) => a.points.map((p, i) => ({ p, r: a.radii[i]! })));
const from = (ids: readonly string[], p: THREE.Vector3) => Math.min(...ids.map((id) => wall[id]!(p)));
const lengthOf = (line: { p: THREE.Vector3 }[]) => line.slice(1).reduce((s, q, i) => s + q.p.distanceTo(line[i]!.p), 0);

beforeAll(async () => {
  model = await loadHeart();
  wall = Object.fromEntries(
    [...CHAMBERS, 'interventricular_septum'].map((id) => [id, distanceTo(model.nodes.get(id)!.meshes[0]!)]),
  );
});

describe('coronary vessels', () => {
  // Centimetres of each vessel between the aorta and the surface of the heart.
  const FREE: Record<string, number> = { left_main_coronary: 2, rca: 1.6 };

  it('stay on the surface of the heart for the whole beat', () => {
    for (const t of INSTANTS) {
      pose(model, t);
      for (const id of ['left_main_coronary', 'lad', 'lcx', 'rca', 'pda', 'coronary_sinus']) {
        const [line] = lines(id);
        line!.forEach(({ p, r }, i) => {
          const d = from(CHAMBERS, p);
          const place = `${id}, point ${i} at ${t.toFixed(2)} s`;
          expect(d, `${place}: inside a wall`).toBeGreaterThan(-0.08);
          if (lengthOf(line!.slice(0, i + 1)) > (FREE[id] ?? 0)) expect(d - r, `${place}: off the heart`).toBeLessThan(0.2);
        });
      }
    }
  });

  it('run in the grooves between the chambers', () => {
    pose(model, 0, { beat: null });
    const off = (id: string, one: readonly string[], other: readonly string[]) =>
      lines(id)[0]!.map(({ p }) => Math.abs(from(one, p) - from(other, p)));
    const [ventricles, atria] = [CHAMBERS.slice(0, 2), CHAMBERS.slice(2)];
    for (const id of ['lad', 'pda']) expect(Math.max(...off(id, ['left_ventricle'], ['right_ventricle'])), id).toBeLessThan(0.25);
    for (const id of ['rca', 'lcx', 'coronary_sinus']) {
      const sorted = off(id, atria, ventricles).sort((a, b) => a - b);
      expect(sorted[Math.floor(sorted.length * 0.8)]!, id).toBeLessThan(0.45);
    }
  });

  it('have the lengths of a human heart', () => {
    pose(model, 0, { beat: null });
    const main = lengthOf(lines('left_main_coronary')[0]!);
    expect(main).toBeGreaterThan(0.8);
    expect(main).toBeLessThan(2.2);
    // The anterior descending goes from the division of the left main to the apex.
    const lad = lines('lad')[0]!;
    expect(lad[0]!.p.distanceTo(lines('left_main_coronary')[0]!.at(-1)!.p)).toBeLessThan(0.05);
    const apex = new THREE.Box3().setFromObject(model.nodes.get('left_ventricle')!.meshes[0]!).min.y;
    expect(lad.at(-1)!.p.y - apex).toBeLessThan(1.2);
  });
});

describe('veins', () => {
  const VEINS = { superior_vena_cava: 'right_atrium', inferior_vena_cava: 'right_atrium', pulmonary_veins: 'left_atrium' };

  it('start on the openings of their atrium, and stay there while it moves', () => {
    const p = new THREE.Vector3();
    for (const t of INSTANTS) {
      pose(model, t);
      for (const [id, atrium] of Object.entries(VEINS)) {
        const mesh = tubes(id);
        for (const { first, count } of mesh.openings) {
          expect(count).toBeGreaterThan(8);
          for (let i = first; i < first + count; i++) {
            mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
            expect(wall[atrium]!(p), `${id}, edge ${i - first} at ${t.toFixed(2)} s`).toBeLessThan(0.12);
          }
        }
      }
    }
    expect(tubes('pulmonary_veins').openings).toHaveLength(4);
    expect(tubes('superior_vena_cava').openings).toHaveLength(1);
    expect(tubes('inferior_vena_cava').openings).toHaveLength(1);
  });

  it('lead away from the heart, each its own way', () => {
    pose(model, 0, { beat: null });
    for (const id of Object.keys(VEINS))
      for (const line of lines(id)) expect(from(CHAMBERS, line.at(-1)!.p), id).toBeGreaterThan(1);
    const way = (line: { p: THREE.Vector3 }[]) => line.at(-1)!.p.clone().sub(line[0]!.p).normalize();
    expect(way(lines('superior_vena_cava')[0]!).y).toBeGreaterThan(0.9);
    expect(way(lines('inferior_vena_cava')[0]!).y).toBeLessThan(-0.9);
    // Two pulmonary veins from each lung.
    expect(lines('pulmonary_veins').map((l) => Math.sign(way(l).x)).sort()).toEqual([-1, -1, 1, 1]);
  });
});

describe('conduction system', () => {
  const FIBRES = ['his_bundle', 'left_bundle_branch', 'right_bundle_branch', 'purkinje_network'];

  it('runs inside the walls of the ventricles for the whole beat', () => {
    for (const t of INSTANTS) {
      pose(model, t);
      for (const id of FIBRES)
        lines(id).forEach((line, k) => {
          // The network has hundreds of branches: one in four is enough.
          if (id === 'purkinje_network' && k % 4) return;
          for (const { p } of line) {
            const depth = from(VENTRICLES, p);
            expect(depth, `${id} ${k} at ${t.toFixed(2)} s: out of the wall`).toBeLessThan(0.03);
            expect(depth, `${id} ${k} at ${t.toFixed(2)} s: deep in the wall`).toBeGreaterThan(-0.3);
          }
        });
    }
  });

  it('spreads under the endocardium, not under the outer surface', () => {
    pose(model, 0, { beat: null });
    const muscle = VENTRICLES.map((id) => model.nodes.get(id)!.meshes[0]!);
    const caster = new THREE.Raycaster();
    // Seen from a cavity there is muscle all around; from outside only on one side.
    const directions = Array.from({ length: 14 }, (_, i) => {
      const z = 1 - (2 * (i + 0.5)) / 14;
      return new THREE.Vector3(Math.sqrt(1 - z * z) * Math.cos(i * 2.4), Math.sqrt(1 - z * z) * Math.sin(i * 2.4), z);
    });
    const enclosed = (p: THREE.Vector3) =>
      directions.filter((d) => (caster.set(p, d), caster.intersectObjects(muscle, false).length > 0)).length / directions.length;
    /** The shortest way out of the wall: where the distance grows fastest. */
    const wayOut = (p: THREE.Vector3) => {
      const slope = (axis: THREE.Vector3) =>
        from(VENTRICLES, p.clone().addScaledVector(axis, 0.02)) - from(VENTRICLES, p.clone().addScaledVector(axis, -0.02));
      return new THREE.Vector3(slope(new THREE.Vector3(1, 0, 0)), slope(new THREE.Vector3(0, 1, 0)), slope(new THREE.Vector3(0, 0, 1))).normalize();
    };
    const twigs = lines('purkinje_network').filter((_, i) => i % 4 === 0);
    const inner = twigs.filter((twig) => {
      const { p } = twig[twig.length >> 1]!;
      const beyond = p.clone().addScaledVector(wayOut(p), 0.2 - from(VENTRICLES, p));
      return enclosed(beyond) > 0.7;
    });
    // Between two trabeculae the shortest way out can lead into the next one.
    expect(inner.length / twigs.length).toBeGreaterThan(0.96);
  });

  it('has a branch on each side of the septum', () => {
    pose(model, 0, { beat: null });
    for (const line of lines('left_bundle_branch'))
      for (const { p } of line) expect(wall.left_ventricle!(p)).toBeLessThan(wall.right_ventricle!(p));
    for (const { p } of lines('right_bundle_branch')[0]!.slice(4)) expect(wall.right_ventricle!(p)).toBeLessThan(wall.left_ventricle!(p));
  });
});

describe('tubes in the scene', () => {
  const middle = (id: string) => {
    const line = lines(id)[0]!;
    return line[line.length >> 1]!.p.clone();
  };
  const click = (target: THREE.Vector3, direction: THREE.Vector3, ghost = false) => {
    const caster = new THREE.Raycaster(target.clone().addScaledVector(direction, 40), direction.clone().negate());
    return pick(model, caster.intersectObject(model.root, true), ghost);
  };

  it('move with the chambers, and are still far from them', () => {
    const [full, empty] = [0, phase('isovolumetric_relaxation').start].map((t) => {
      pose(model, t);
      return { lad: middle('lad'), cava: lines('superior_vena_cava')[0]!.at(-1)!.p.clone() };
    });
    expect(full!.lad.distanceTo(empty!.lad)).toBeGreaterThan(0.15);
    expect(full!.cava.distanceTo(empty!.cava)).toBeLessThan(1e-3);
  });

  it('can be picked where they are, at any instant of the beat', () => {
    applyAppearance(model, { ghost: false, flow: false, selected: null });
    for (const t of [0, beat.period / 3]) {
      pose(model, t);
      const outwards = (id: string) => middle(id).sub(model.center).normalize();
      for (const id of ['lad', 'pda', 'rca']) expect(click(middle(id), outwards(id)), `${id} at ${t}`).toBe(id);
      expect(click(middle('superior_vena_cava'), new THREE.Vector3(-1, 0, 0))).toBe('superior_vena_cava');
      // Beside the artery there is the ventricle.
      expect(click(middle('lad').add(new THREE.Vector3(0.6, 0, 0)), new THREE.Vector3(0, 0, 1))).toBe('left_ventricle');
    }
  });

  it('are found through transparent walls', () => {
    pose(model, 0);
    const twig = lines('purkinje_network')[0]!;
    const from = new THREE.Vector3(1, 0, 0);
    expect(click(twig[1]!.p, from)).not.toBe('purkinje_network');
    applyAppearance(model, { ghost: true, flow: false, selected: null });
    expect(['purkinje_network', 'left_bundle_branch']).toContain(click(twig[1]!.p, from, true));
  });
});
