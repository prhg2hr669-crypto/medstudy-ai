import * as THREE from 'three';

/**
 * A schematic structure as a line with a thickness, and its shape: used by the
 * 3D heart and by the echo planes, so the two always agree.
 */

/** What moves during the beat, and what a schematic structure can follow. */
export const GROUPS = ['still', 'ventricles', 'lv', 'rv', 'la', 'ra'] as const;
export type Group = (typeof GROUPS)[number];

export interface SchematicPiece {
  structureId: string;
  curve: THREE.Curve<THREE.Vector3>;
  /** At the start of the curve, cm. */
  radius: number;
  /** At its end, when it changes. */
  endRadius?: number;
  /** Edge of the opening the vessel continues: the first ring of the tube. */
  rim?: THREE.Vector3[];
  /** Rendered as a small ellipsoid instead of a tube (nodes). */
  node?: boolean;
  /** Share of each group, in the order of GROUPS, at equal distances along the curve. */
  follow: readonly (readonly number[])[];
}

/** The smooth line through some points. */
export const through = (points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points, false, 'centripetal');

export interface TubeShape {
  positions: number[];
  indices: number[];
  /** For every vertex, the share of each group it follows (in the order of GROUPS, sum 1). */
  follow: number[][];
}

/** Share of each group at a place along the curve, 0 to 1. */
export function followAt(piece: SchematicPiece, u: number): number[] {
  const rows = piece.follow;
  const x = u * (rows.length - 1);
  const i = Math.min(rows.length - 1, Math.floor(x));
  const [a, b] = [rows[i]!, rows[Math.min(rows.length - 1, i + 1)]!];
  const mixed = GROUPS.map((_, g) => a[g]! + (b[g]! - a[g]!) * (x - i));
  const sum = mixed.reduce((s, w) => s + w, 0);
  return mixed.map((w) => w / sum);
}

export const radiusAt = (piece: SchematicPiece, u: number) =>
  piece.radius + ((piece.endRadius ?? piece.radius) - piece.radius) * u;

const NODE_SHAPE = new THREE.Vector3(1.15, 0.8, 1);
/** Length over which a vessel goes from the outline of its opening to a round section, cm. */
const ROUNDING = 1.1;
/** The first ring goes this far into the wall around the opening, so that no light passes between the two, cm. */
const OVERLAP = 0.09;

/**
 * A tube along a piece, with round ends. When the piece continues an opening
 * of the heart its first ring is the edge of that opening, and stays open.
 */
export function tubeShape(piece: SchematicPiece, { around = 14, caps = true } = {}): TubeShape {
  if (piece.node) return nodeShape(piece);
  const length = piece.curve.getLength();
  const along = Math.max(3, Math.ceil(length / Math.max(0.16, 0.22 * piece.radius)));
  const { tangents, normals, binormals } = piece.curve.computeFrenetFrames(along, false);
  const out: TubeShape = { positions: [], indices: [], follow: [] };
  const [p, c, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let rings = 0;

  const ring = (i: number, u: number, place: (angle: number, to: THREE.Vector3) => void) => {
    const follow = followAt(piece, u);
    for (let k = 0; k < around; k++) {
      place((2 * Math.PI * k) / around, p);
      out.positions.push(p.x, p.y, p.z);
      out.follow.push(follow);
      if (rings > 0) {
        const a = (rings - 1) * around + k;
        const b = (rings - 1) * around + ((k + 1) % around);
        out.indices.push(a, b, a + around, b, b + around, a + around);
      }
    }
    rings++;
  };
  const radial = (i: number, angle: number, to: THREE.Vector3) =>
    to.set(0, 0, 0).addScaledVector(normals[i]!, Math.cos(angle)).addScaledVector(binormals[i]!, Math.sin(angle));
  /** A round end: rings that close on the tip. */
  const cap = (i: number, u: number, sign: 1 | -1) => {
    const steps = piece.radius < 0.06 ? 1 : 4;
    piece.curve.getPointAt(u, c);
    const size = radiusAt(piece, u);
    const angles = Array.from({ length: steps }, (_, s) => (Math.PI / 2) * ((s + 1) / steps) * 0.999);
    for (const a of sign < 0 ? angles.reverse() : angles)
      ring(i, u, (angle, to) =>
        radial(i, angle, to)
          .multiplyScalar(size * Math.cos(a))
          .addScaledVector(tangents[i]!, sign * size * Math.sin(a))
          .add(c),
      );
  };

  const opening = piece.rim ? outlineOf(piece.rim, piece.curve.getPointAt(0), normals[0]!, binormals[0]!, tangents[0]!) : null;
  if (caps && !opening) cap(0, 0, -1);
  for (let i = 0; i <= along; i++) {
    const u = i / along;
    piece.curve.getPointAt(u, c);
    const size = radiusAt(piece, u);
    const round = opening ? THREE.MathUtils.smoothstep(u * length, 0, ROUNDING) : 1;
    ring(i, u, (angle, to) => {
      radial(i, angle, to).multiplyScalar(size);
      if (round < 1) {
        const [n, b, t] = opening!(angle);
        r.set(0, 0, 0).addScaledVector(normals[i]!, n).addScaledVector(binormals[i]!, b).addScaledVector(tangents[i]!, t);
        to.lerp(r, 1 - round);
      }
      to.add(c);
    });
  }
  if (caps) cap(along, 1, 1);
  return out;
}

/** Edge of an opening, by angle, in the frame of the start of the vessel. */
function outlineOf(rim: THREE.Vector3[], start: THREE.Vector3, n: THREE.Vector3, b: THREE.Vector3, t: THREE.Vector3) {
  const points = rim
    .map((q) => {
      const d = q.clone().sub(start);
      const local = [d.dot(n), d.dot(b), d.dot(t)] as const;
      const wider = 1 + OVERLAP / Math.hypot(local[0], local[1]);
      return {
        angle: (Math.atan2(local[1], local[0]) + 2 * Math.PI) % (2 * Math.PI),
        local: [local[0] * wider, local[1] * wider, local[2] - OVERLAP] as [number, number, number],
      };
    })
    .sort((x, y) => x.angle - y.angle);
  return (angle: number): [number, number, number] => {
    const next = points.findIndex((q) => q.angle > angle);
    const b1 = points[next < 0 ? 0 : next]!;
    const a1 = points[(next < 0 ? points.length : next || points.length) - 1]!;
    const span = (b1.angle - a1.angle + 2 * Math.PI) % (2 * Math.PI) || 1;
    const k = ((angle - a1.angle + 2 * Math.PI) % (2 * Math.PI)) / span;
    return a1.local.map((x, i) => x + (b1.local[i]! - x) * k) as [number, number, number];
  };
}

function nodeShape(piece: SchematicPiece): TubeShape {
  const sphere = new THREE.SphereGeometry(piece.radius, 18, 12);
  sphere.scale(NODE_SHAPE.x, NODE_SHAPE.y, NODE_SHAPE.z);
  const at = piece.curve.getPoint(0);
  sphere.translate(at.x, at.y, at.z);
  const follow = followAt(piece, 0);
  const shape = {
    positions: Array.from(sphere.getAttribute('position').array),
    indices: Array.from(sphere.getIndex()!.array),
    follow: Array.from({ length: sphere.getAttribute('position').count }, () => follow),
  };
  sphere.dispose();
  return shape;
}
