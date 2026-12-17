import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Two-handed manipulation, as pure geometry.
 *
 * Holding an object with one hand moves and turns it with that hand.
 * Holding it with both moves it with the midpoint between them, turns it
 * with the line between them, and scales it by how far apart they are:
 * the gesture every headset user already knows from pinching a photo.
 *
 * Nothing here touches three.js's scene graph or React, so the behaviour
 * can be tested without a headset, which is the only way it can be tested
 * at all today.
 */

/** Where a hand (or controller) is, in world space. */
export interface Grip {
  position: Vector3;
  quaternion: Quaternion;
}

/** Where the held object is, in world space. Scale is uniform. */
export interface Pose {
  position: Vector3;
  quaternion: Quaternion;
  scale: number;
}

/** The grips and the object's pose at the moment the grab began. */
export interface Grab {
  grips: Grip[];
  pose: Pose;
  /** Where each grip was on the last frame, to tell a moving hand from a tracking jump. */
  last: Vector3[];
}

export interface GrabLimits {
  /** Smallest and largest scale the object may reach. */
  minScale: number;
  maxScale: number;
}

export const clonePose = (p: Pose): Pose => ({
  position: p.position.clone(),
  quaternion: p.quaternion.clone(),
  scale: p.scale,
});

export const cloneGrip = (g: Grip): Grip => ({ position: g.position.clone(), quaternion: g.quaternion.clone() });

/** The grab to remember when `grips` take hold of an object at `pose`. */
export const beginGrab = (grips: readonly Grip[], pose: Pose): Grab => ({
  grips: grips.map(cloneGrip),
  pose: clonePose(pose),
  last: grips.map((g) => g.position.clone()),
});

/**
 * How far a hand can plausibly travel between two frames: ten centimetres,
 * or four metres a second over a long frame. A grip that moves further has
 * lost tracking and found it again (a controller out of the cameras' view
 * snaps back), or an emulator has teleported it.
 */
export const maxGripStep = (dt: number): number => Math.max(0.1, 4 * dt);

/**
 * The grab to use on this frame, given the grips squeezing now.
 *
 * No grip: nothing is held. A hand joins or leaves: the grab starts again
 * from the object's present pose, so nothing jumps. A grip that leaps
 * further than `maxStep` since the last frame: the grab also starts again
 * from where the hands are now, rather than throwing the object across the
 * room after a tracking glitch, or measuring a two-handed stretch from a
 * place the hand never really was.
 */
export function followGrab(grab: Grab | null, grips: readonly Grip[], pose: Pose, maxStep: number): Grab | null {
  if (grips.length === 0) return null;
  if (!grab || grab.grips.length !== grips.length) return beginGrab(grips, pose);
  for (let i = 0; i < grips.length; i++) {
    if (grab.last[i]!.distanceTo(grips[i]!.position) > maxStep) return beginGrab(grips, pose);
  }
  for (let i = 0; i < grips.length; i++) grab.last[i]!.copy(grips[i]!.position);
  return grab;
}

const EPS = 1e-6;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Scratch, so a frame of dragging allocates nothing. */
const _a = new Vector3();
const _b = new Vector3();
const _axis = new Vector3();
const _mid0 = new Vector3();
const _mid1 = new Vector3();
const _q = new Quaternion();
const _qi = new Quaternion();
const _m = new Matrix4();

/**
 * The twist the two grips have turned through about the line between them,
 * averaged. Without it a two-handed hold cannot roll the object about that
 * line, which is the one rotation the line itself cannot express.
 */
const _tq = new Quaternion();
const _tqi = new Quaternion();
const _tv = new Vector3();

function twist(grab: Grab, grips: readonly Grip[], axis: Vector3): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < 2; i++) {
    const from = grab.grips[i];
    const to = grips[i];
    if (!from || !to) continue;
    // The rotation this hand has made, as an angle about the axis.
    _tq.copy(to.quaternion).multiply(_tqi.copy(from.quaternion).invert());
    // Project it onto the axis (the twist of a swing–twist decomposition).
    _tv.set(_tq.x, _tq.y, _tq.z);
    const angle = 2 * Math.atan2(axis.dot(_tv), _tq.w);
    sum += Math.atan2(Math.sin(angle), Math.cos(angle));
    n++;
  }
  return n ? sum / n : 0;
}

/**
 * Where the object is now, given where it was when the grab began and
 * where the grips are at this moment. One grip moves it rigidly; two move,
 * turn and scale it. `out` is written in place and returned.
 */
export function grabbedPose(grab: Grab, grips: readonly Grip[], limits: GrabLimits, out: Pose): Pose {
  const g0 = grips[0];
  const s0 = grab.grips[0];
  if (!g0 || !s0) {
    out.position.copy(grab.pose.position);
    out.quaternion.copy(grab.pose.quaternion);
    out.scale = grab.pose.scale;
    return out;
  }

  const g1 = grips[1];
  const s1 = grab.grips[1];
  if (!g1 || !s1) {
    // One hand: the object keeps its place in that hand's frame.
    _q.copy(g0.quaternion).multiply(_qi.copy(s0.quaternion).invert());
    out.quaternion.copy(_q).multiply(grab.pose.quaternion);
    out.position.copy(grab.pose.position).sub(s0.position).applyQuaternion(_q).add(g0.position);
    out.scale = grab.pose.scale;
    return out;
  }

  // Two hands: the line between them carries the scale and the rotation.
  _a.copy(s1.position).sub(s0.position);
  _b.copy(g1.position).sub(g0.position);
  const was = _a.length();
  const now = _b.length();
  const factor = was > EPS && now > EPS ? now / was : 1;
  const wanted = grab.pose.scale * factor;
  out.scale = clamp(wanted, limits.minScale, limits.maxScale);
  // A scale held at its limit must not keep stretching the position.
  const applied = grab.pose.scale > EPS ? out.scale / grab.pose.scale : 1;

  if (was > EPS && now > EPS) {
    _a.divideScalar(was);
    _b.divideScalar(now);
    _q.setFromUnitVectors(_a, _b);
    const t = twist(grab, grips, _axis.copy(_b));
    if (Math.abs(t) > EPS) _q.premultiply(_qi.setFromAxisAngle(_axis, t));
  } else {
    _q.identity();
  }
  out.quaternion.copy(_q).multiply(grab.pose.quaternion);

  _mid0.copy(s0.position).add(s1.position).multiplyScalar(0.5);
  _mid1.copy(g0.position).add(g1.position).multiplyScalar(0.5);
  out.position.copy(grab.pose.position).sub(_mid0).multiplyScalar(applied).applyQuaternion(_q).add(_mid1);
  return out;
}

/** The pose as a matrix, for a group that is driven by this module rather than by React. */
const _sv = new Vector3();

export function poseMatrix(pose: Pose, out: Matrix4): Matrix4 {
  return out.compose(pose.position, pose.quaternion, _sv.setScalar(pose.scale));
}

/**
 * A point of the world, in the frame of an object at `pose`. The model
 * frame of the heart is centimetres, so this is what turns a controller
 * held in the room into a transducer on the chest.
 */
export function worldToPose(pose: Pose, point: Vector3, out: Vector3): Vector3 {
  poseMatrix(pose, _m).invert();
  return out.copy(point).applyMatrix4(_m);
}

/** A direction of the world, in the frame of an object at `pose` (scale does not turn a direction). */
export function worldDirToPose(pose: Pose, dir: Vector3, out: Vector3): Vector3 {
  return out.copy(dir).applyQuaternion(_qi.copy(pose.quaternion).invert()).normalize();
}
