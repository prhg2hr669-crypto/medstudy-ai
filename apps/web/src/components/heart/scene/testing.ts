import * as THREE from 'three';
import { computeBeat } from '../beat';
import type { BeatClock } from '../clock';
import { HEART_MODEL_URL, HEART_SOLIDS_URL } from '../model-url';
import { readModelFile } from '../read-file';
import { updateHeart, type FrameInput } from './frame';
import { buildModel, type HeartModel } from './model';
import { derive } from './signals';

/** The scene without a browser, for unit tests: the shipped model and the healthy beat. */

export const beat = computeBeat();
export const derived = derive(beat);
export const phase = (name: string) => beat.phases.find((p) => p.phase === name)!;

export const loadHeart = async (): Promise<HeartModel> => buildModel(await readModelFile(HEART_MODEL_URL));

/** Puts the heart at an instant of the healthy beat, s from the start of ventricular contraction. */
export function pose(model: HeartModel, t: number, over: Partial<FrameInput> = {}) {
  updateHeart(model, {
    beat,
    clock: { t } as BeatClock,
    derived,
    selected: null,
    hovered: null,
    flash: null,
    flashAge: 0,
    flow: true,
    ...over,
  });
}

const _p = new THREE.Vector3();

/** The walls and the valves as closed solids, that beat with the heart. */
export class Solids {
  private constructor(
    private readonly model: HeartModel,
    private readonly rest: Map<string, { positions: ArrayLike<number>; indices: ArrayLike<number>; moves: Float32Array }>,
  ) {}

  static async load(model: HeartModel): Promise<Solids> {
    const source = await readModelFile(HEART_SOLIDS_URL);
    source.updateMatrixWorld(true);
    const [group] = source.children;
    const { middle, half } = group!.userData.pin as { middle: number[]; half: number };
    const rest = new Map(
      (group!.children as THREE.Mesh<THREE.BufferGeometry>[]).map(({ name, geometry, matrixWorld }) => {
        const places = (key: string) => {
          const from = geometry.getAttribute(key);
          return from && new THREE.BufferAttribute(Float32Array.from({ length: 3 * from.count }, (_, i) => from.getComponent(Math.floor(i / 3), i % 3)), 3);
        };
        const positions = places('position')!.applyMatrix4(matrixWorld).array;
        const pin = places('_pin')?.array.map((x, i) => middle[i % 3]! + half * x);
        return [name, { positions, indices: geometry.getIndex()!.array, moves: model.movement.at(pin ?? positions) }] as const;
      }),
    );
    return new Solids(model, rest);
  }

  get ids() {
    return [...this.rest.keys()];
  }

  /** The surface of a solid where it stands now. */
  now(id: string): Surface {
    const { positions, indices, moves } = this.rest.get(id)!;
    const at = new Float32Array(positions.length);
    for (let v = 0; v < at.length / 3; v++) this.model.movement.shift(moves, v, _p.fromArray(positions, 3 * v)).toArray(at, 3 * v);
    return surfaceOf(at, indices);
  }
}

export interface Surface {
  /** Distance of a point from the surface, negative inside the solid. */
  distance: (p: THREE.Vector3) => number;
}

/**
 * The surface of a closed mesh, for thousands of questions. The faces are grouped in cubes, each with the
 * sphere that holds its faces, and a cube too far away is skipped as a whole.
 */
function surfaceOf(positions: ArrayLike<number>, indices: ArrayLike<number>, size = 0.6): Surface {
  const corner = (i: number) => new THREE.Vector3().fromArray(positions as number[], 3 * indices[i]!);
  const cubes = new Map<string, { faces: THREE.Triangle[]; sphere: THREE.Sphere }>();
  for (let i = 0; i < indices.length; i += 3) {
    const face = new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2));
    const key = face.a.toArray().map((x) => Math.floor(x / size)).join();
    if (!cubes.has(key)) cubes.set(key, { faces: [], sphere: new THREE.Sphere() });
    cubes.get(key)!.faces.push(face);
  }
  for (const { faces, sphere } of cubes.values()) sphere.setFromPoints(faces.flatMap((f) => [f.a, f.b, f.c]));

  const near = new THREE.Vector3();
  const ray = new THREE.Ray();
  // Not along an axis, where a ray could run through an edge. Three, because one of them could still do it.
  const oblique = [
    [0.83, 0.41, 0.37],
    [-0.35, 0.79, -0.5],
    [-0.27, -0.46, 0.85],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
  const inside = (p: THREE.Vector3, direction: THREE.Vector3) => {
    ray.set(p, direction);
    let n = 0;
    for (const { faces, sphere } of cubes.values()) {
      if (ray.distanceSqToPoint(sphere.center) > sphere.radius ** 2) continue;
      for (const { a, b, c } of faces) if (ray.intersectTriangle(a, b, c, false, near)) n++;
    }
    return n % 2 === 1;
  };
  return {
    distance: (p) => {
      let best = Infinity;
      for (const { sphere } of cubes.values()) best = Math.min(best, sphere.center.distanceTo(p) + sphere.radius);
      for (const { faces, sphere } of cubes.values()) {
        if (sphere.distanceToPoint(p) > best) continue;
        for (const face of faces) best = Math.min(best, face.closestPointToPoint(p, near).distanceTo(p));
      }
      const [a, b] = [inside(p, oblique[0]!), inside(p, oblique[1]!)];
      return (a === b ? a : inside(p, oblique[2]!)) ? -best : best;
    },
  };
}
