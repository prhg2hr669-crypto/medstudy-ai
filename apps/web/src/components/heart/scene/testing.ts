import * as THREE from 'three';
import { loadRawMeshes } from '@/lib/echo/node-model';
import { computeBeat } from '../beat';
import type { BeatClock } from '../clock';
import { updateHeart, type FrameInput } from './frame';
import { buildModel, type HeartModel } from './model';
import { derive } from './signals';

/** The scene without a browser, for unit tests: the shipped model and the healthy beat. */

export const beat = computeBeat();
export const derived = derive(beat);
export const phase = (name: string) => beat.phases.find((p) => p.phase === name)!;

export async function loadHeart(): Promise<HeartModel> {
  const source = new THREE.Group();
  for (const [name, raw] of await loadRawMeshes()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(raw.positions), 3));
    geometry.setIndex(Array.from(raw.indices));
    const mesh = new THREE.Mesh(geometry);
    mesh.name = name;
    source.add(mesh);
  }
  return buildModel(source);
}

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
  model.root.updateMatrixWorld(true);
}

export interface Surface {
  /** Distance of a point from the surface as it is now, negative inside the solid. */
  distance: (p: THREE.Vector3) => number;
  /** Whether a ray from a point meets the surface. */
  meets: (p: THREE.Vector3, direction: THREE.Vector3) => boolean;
}

/**
 * The surface of a closed mesh, for thousands of questions. The faces are grouped in cubes, each with the
 * sphere that holds its faces, and a cube too far away is skipped as a whole.
 */
export function surfaceOf(mesh: THREE.Mesh, size = 0.6): Surface {
  const position = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex()!;
  const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i));
  const cubes = new Map<string, { faces: THREE.Triangle[]; sphere: THREE.Sphere }>();
  for (let i = 0; i < index.count; i += 3) {
    const face = new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2));
    const key = face.a.toArray().map((x) => Math.floor(x / size)).join();
    if (!cubes.has(key)) cubes.set(key, { faces: [], sphere: new THREE.Sphere() });
    cubes.get(key)!.faces.push(face);
  }
  for (const { faces, sphere } of cubes.values()) sphere.setFromPoints(faces.flatMap((f) => [f.a, f.b, f.c]));

  const toLocal = new THREE.Matrix4();
  const local = new THREE.Vector3();
  const near = new THREE.Vector3();
  const ray = new THREE.Ray();
  // Not along an axis, where a ray could run through an edge. Three, because some surfaces of the atlas have a small hole.
  const oblique = [
    [0.83, 0.41, 0.37],
    [-0.35, 0.79, -0.5],
    [-0.27, -0.46, 0.85],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());

  /** Times a ray goes through the surface; it stops at `most`. */
  const crossings = (ray: THREE.Ray, most = Infinity) => {
    let n = 0;
    for (const { faces, sphere } of cubes.values()) {
      if (ray.distanceSqToPoint(sphere.center) > sphere.radius ** 2) continue;
      for (const { a, b, c } of faces) if (ray.intersectTriangle(a, b, c, false, near) && ++n >= most) return n;
    }
    return n;
  };
  return {
    distance: (p) => {
      local.copy(p).applyMatrix4(toLocal.copy(mesh.matrixWorld).invert());
      let best = Infinity;
      for (const { sphere } of cubes.values()) best = Math.min(best, sphere.center.distanceTo(local) + sphere.radius);
      for (const { faces, sphere } of cubes.values()) {
        if (sphere.distanceToPoint(local) > best) continue;
        for (const face of faces) best = Math.min(best, face.closestPointToPoint(local, near).distanceTo(local));
      }
      const [one, two, three] = oblique.map((d) => () => crossings(ray.set(local, d)) % 2 === 1);
      const [a, b] = [one!(), two!()];
      return ((a === b ? a : three!()) ? -best : best) * mesh.matrixWorld.getMaxScaleOnAxis();
    },
    meets: (p, direction) => {
      return crossings(ray.set(p, direction).applyMatrix4(toLocal.copy(mesh.matrixWorld).invert()), 1) > 0;
    },
  };
}
