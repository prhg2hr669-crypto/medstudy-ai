import { cross, deg, dot, length, normalize, reject, scale, sub, type Vec3 } from './geometry';
import type { ProbeFrame } from './probe';
import type { EchoScene } from './scene';
import { ECHO_VIEWS, rigFrame, type EchoRig, type EchoViewId } from './views';

/**
 * A transducer that is not on a rail.
 *
 * In the echo laboratory the probe moves by rotation and tilt within a
 * window, so a pose is three numbers and the nearest standard view is a
 * distance in degrees (`nearestView`). A probe held in the hand, in virtual
 * reality, has six degrees of freedom and no window, so "which view is
 * this?" has to be asked of the plane itself.
 */

/** The unit normal of the image plane: the plane holds the beam and the lateral axis. */
export const planeNormal = (f: ProbeFrame): Vec3 => normalize(cross(f.beam, f.lateral));

export interface FreeViewMatch {
  id: EchoViewId;
  /** Angle between the two image planes, degrees. */
  plane: number;
  /** Angle between the two beams within the plane (how the image is rotated), degrees. */
  beam: number;
  /** How far the transducer is from the standard one, centimetres. */
  distance: number;
  /** The three above in one number, in degrees, for ranking. */
  score: number;
}

/**
 * How far a free-held probe is from each standard view, nearest first.
 * A centimetre of transducer displacement counts for three degrees: moving
 * the probe a centimetre along the chest changes the image about as much
 * as rocking it a few degrees.
 */
export function rankViews(rig: EchoRig, frame: ProbeFrame): FreeViewMatch[] {
  const n = planeNormal(frame);
  const out = ECHO_VIEWS.map((v) => {
    const std = rigFrame(rig, rig.poses[v.id]);
    // A plane has no side: the normal and its opposite describe the same cut.
    const plane = deg(Math.acos(Math.min(1, Math.abs(dot(n, planeNormal(std))))));
    const beam = deg(Math.acos(Math.max(-1, Math.min(1, dot(frame.beam, std.beam)))));
    const distance = length(sub(frame.position, std.position));
    return { id: v.id, plane, beam, distance, score: plane + beam * 0.5 + distance * 3 };
  });
  out.sort((a, b) => a.score - b.score);
  return out;
}

/** Within this score the image is close enough to be named as that view. */
export const FREE_VIEW_TOLERANCE = 26;

export const nearestFreeView = (rig: EchoRig, frame: ProbeFrame): FreeViewMatch | null => {
  const best = rankViews(rig, frame)[0];
  return best && best.score <= FREE_VIEW_TOLERANCE ? best : null;
};

/** The first surface of the heart along a ray: model frame, centimetres. */
export interface SurfaceHit {
  point: Vec3;
  /** Along the ray from its origin. */
  distance: number;
  /** The structure the ray met first. */
  id: string;
}

/**
 * Where a ray first meets the heart (Möller–Trumbore over every triangle).
 * It runs once per click, not per frame, so it needs no acceleration
 * structure: about ten milliseconds for the whole model.
 */
export function firstHit(scene: EchoScene, origin: Vec3, direction: Vec3): SurfaceHit | null {
  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = normalize(direction);
  let best = Infinity;
  let bestId = '';
  for (const m of scene.meshes) {
    const p = m.positions;
    const ix = m.indices;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t]! * 3;
      const b = ix[t + 1]! * 3;
      const c = ix[t + 2]! * 3;
      const ax = p[a]!,
        ay = p[a + 1]!,
        az = p[a + 2]!;
      const e1x = p[b]! - ax,
        e1y = p[b + 1]! - ay,
        e1z = p[b + 2]! - az;
      const e2x = p[c]! - ax,
        e2y = p[c + 1]! - ay,
        e2z = p[c + 2]! - az;
      const px = dy * e2z - dz * e2y,
        py = dz * e2x - dx * e2z,
        pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det;
      const tx = ox - ax,
        ty = oy - ay,
        tz = oz - az;
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y,
        qy = tz * e1x - tx * e1z,
        qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (dist > 1e-6 && dist < best) {
        best = dist;
        bestId = m.id;
      }
    }
  }
  if (!Number.isFinite(best)) return null;
  return { point: [ox + dx * best, oy + dy * best, oz + dz * best], distance: best, id: bestId };
}

/**
 * How far short of the heart's surface a transducer placed by pointing
 * sits, in centimetres: about where the standard windows sit (1.2 cm off
 * the anterior wall for the parasternal window, 1.6 cm past the apex for
 * the apical one), standing in for the chest wall the model does not have.
 */
export const POINTED_STANDOFF = 1.5;

/**
 * A transducer placed by pointing at the heart, as on a screen: on the
 * line of sight just short of the surface it hit, the beam along the line,
 * the index marker towards `right` (the screen's right, before any
 * rotation). Turning and tilting then work as in the echo laboratory.
 */
export function pointedFrame(hit: Vec3, direction: Vec3, right: Vec3, standoff = POINTED_STANDOFF): ProbeFrame {
  const beam = normalize(direction);
  let lateral = reject(right, beam);
  if (length(lateral) < 1e-6) lateral = reject(Math.abs(beam[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], beam);
  return { position: sub(hit, scale(beam, standoff)), beam, lateral: normalize(lateral) };
}
