import * as THREE from 'three';
import { GROUPS, followAt, radiusAt, tubeShape, type Group, type SchematicPiece } from '../tubes';

/**
 * Vessels and conduction system in the beating heart. Each ring of a tube
 * follows the parts of the heart it lies on, in the shares computed with its
 * course (scripts/trace-heart.ts): a coronary artery rides on the ventricles,
 * a vein starts with its atrium and is still further on. One mesh per
 * structure, moved on the graphics card.
 */

/** Added to the radius when pointing at a structure: a coronary artery is 2 to 4 mm wide. */
const EASE = 0.07;
const SPACING = 0.25;

interface Axis {
  points: THREE.Vector3[];
  radii: number[];
  follow: number[][];
}

const _ray = new THREE.Ray();
const _onRay = new THREE.Vector3();
const _onAxis = new THREE.Vector3();
const _point = new THREE.Vector3();

export class HeartTubes extends THREE.SkinnedMesh {
  /** For each vessel that continues an opening of the heart, the vertices on its edge. */
  readonly openings: { first: number; count: number }[] = [];
  private readonly axes: Axis[];

  constructor(pieces: SchematicPiece[]) {
    const fine = pieces.every((p) => p.radius < 0.06);
    const positions: number[] = [];
    const indices: number[] = [];
    const which: number[] = [];
    const weight: number[] = [];
    const openings: { first: number; count: number }[] = [];
    for (const piece of pieces) {
      const base = positions.length / 3;
      const around = fine ? 5 : piece.radius < 0.3 ? 12 : 20;
      const shape = tubeShape(piece, { around });
      if (piece.rim) openings.push({ first: base, count: around });
      for (const x of shape.positions) positions.push(x);
      for (const i of shape.indices) indices.push(base + i);
      for (const f of shape.follow) {
        // The graphics card mixes at most four groups per vertex.
        const top = f
          .map((w, g) => [g, w] as const)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4);
        const sum = top.reduce((a, [, w]) => a + w, 0);
        for (const [g, w] of top) {
          which.push(g);
          weight.push(w / sum);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(which, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    super(geometry);
    this.openings = openings;
    // The bounds are those at rest, and the heart is always in view.
    this.frustumCulled = false;
    this.axes = pieces.map((piece) => {
      const n = piece.node ? 1 : Math.max(2, Math.ceil(piece.curve.getLength() / SPACING) + 1);
      const at = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1)));
      return {
        points: at.map((u) => (piece.node ? piece.curve.getPoint(0) : piece.curve.getPointAt(u))),
        radii: at.map((u) => radiusAt(piece, u)),
        follow: at.map((u) => followAt(piece, u)),
      };
    });
  }

  /** Centre lines at this instant, in the world. */
  axesNow(): { points: THREE.Vector3[]; radii: number[] }[] {
    const moves = this.skeleton.bones.map((bone, g) =>
      new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, this.skeleton.boneInverses[g]!).multiply(this.bindMatrix),
    );
    const now = (rest: THREE.Vector3, follow: readonly number[]) => {
      const p = new THREE.Vector3();
      follow.forEach((w, g) => {
        if (w > 1e-3) p.addScaledVector(_point.copy(rest).applyMatrix4(moves[g]!), w);
      });
      return p;
    };
    return this.axes.map((a) => ({ points: a.points.map((p, i) => now(p, a.follow[i]!)), radii: a.radii }));
  }

  /** Against the centre lines, not the triangles: exact while the heart moves, and quick. */
  override raycast(raycaster: THREE.Raycaster, hits: THREE.Intersection[]) {
    _ray.copy(raycaster.ray);
    const size = this.matrixWorld.getMaxScaleOnAxis();
    let best: { distance: number; point: THREE.Vector3 } | null = null;
    for (const { points, radii } of this.axesNow())
      for (let i = 0; i < Math.max(1, points.length - 1); i++) {
        const [a, b] = [points[i]!, points[i + 1] ?? points[i]!];
        const r = (Math.max(radii[i]!, radii[i + 1] ?? 0) + EASE) * size;
        const d2 = _ray.distanceSqToSegment(a, b, _onRay, _onAxis);
        if (d2 > r * r) continue;
        const distance = _onRay.distanceTo(_ray.origin) - Math.sqrt(r * r - d2);
        if (distance < raycaster.near || distance > raycaster.far || (best && distance >= best.distance)) continue;
        best = { distance, point: _onRay.clone() };
      }
    if (best) hits.push({ ...best, object: this });
  }
}

/** Handles of the skeleton: one per group, moving with it. */
export function skeletonOf(groups: Record<Group, THREE.Object3D>): THREE.Skeleton {
  const bones = GROUPS.map((g) => {
    const bone = new THREE.Bone();
    bone.name = `follow-${g}`;
    groups[g].add(bone);
    bone.updateWorldMatrix(true, false);
    return bone;
  });
  return new THREE.Skeleton(bones);
}
