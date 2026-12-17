import { Quaternion, Vector3 } from 'three';
import type { ProbeFrame } from '@/lib/echo/probe';
import type { Pose } from './xr-grab';
import { worldDirToPose, worldToPose } from './xr-grab';

/**
 * The room around the heart.
 *
 * The heart's geometry is in centimetres and a WebXR scene is in metres,
 * so the group that holds it carries a scale of 0.01 for a heart of life
 * size. Everything here is pure arithmetic on poses, so the placement and
 * the hand-held transducer can be tested without a headset.
 */

/** Scale of the heart group for a heart of life size (centimetres to metres). */
export const LIFE_SIZE = 0.01;

/** The heart may be shrunk to a third of life size and blown up to six times. */
export const SCALE_LIMITS = { minScale: LIFE_SIZE / 3, maxScale: LIFE_SIZE * 6 };

export type XrMode = 'immersive-vr' | 'immersive-ar' | 'screen';

/**
 * Where the heart waits when a session opens: in front of the viewer, at
 * the height of their own heart, turned as a patient facing them (the
 * model's +x is the patient's left, which from the front is on the
 * viewer's right — that is the identity orientation of the scene).
 */
export function startPose(mode: XrMode): Pose {
  // Twice life size standing: a real heart at arm's length is small, and the
  // point of the room is to see the valves and the conduction system.
  const scale = mode === 'immersive-ar' ? LIFE_SIZE * 1.5 : LIFE_SIZE * 2;
  const distance = mode === 'immersive-ar' ? 0.75 : 0.62;
  const height = mode === 'screen' ? 0 : 1.3;
  return { position: new Vector3(0, height, -distance), quaternion: new Quaternion(), scale };
}

const _p = new Vector3();
const _d = new Vector3();
const _l = new Vector3();
const FORWARD = new Vector3(0, 0, -1);
const RIGHT = new Vector3(1, 0, 0);
const v3 = (v: Vector3): [number, number, number] => [v.x, v.y, v.z];

/**
 * How far ahead of the fist the transducer's face sits, metres: a probe is
 * held by its body, with the face beyond the fingers, and the grip space
 * of a controller is centred in the fist.
 */
export const PROBE_TIP = 0.07;

/**
 * The controller as a transducer, in the heart's own frame.
 *
 * A controller points along its local −z, which becomes the beam, and its
 * local +x becomes the index-marker side, so turning the wrist rotates the
 * image exactly as it does on a real machine. The face is `PROBE_TIP`
 * ahead of the grip, along the beam.
 *
 * `origin` is the model point that sits at the pose's origin: the room
 * holds the heart by its centre, while the echo scene keeps the model's
 * own coordinates, so positions are shifted back by it.
 */
export function probeFrameOf(
  heart: Pose,
  grip: { position: Vector3; quaternion: Quaternion },
  origin: Vector3 | null = null,
): ProbeFrame {
  _d.copy(FORWARD).applyQuaternion(grip.quaternion);
  _l.copy(RIGHT).applyQuaternion(grip.quaternion);
  worldToPose(heart, _p.copy(grip.position).addScaledVector(_d, PROBE_TIP), _p);
  if (origin) _p.add(origin);
  return {
    position: v3(_p),
    beam: v3(worldDirToPose(heart, _d, _d)),
    lateral: v3(worldDirToPose(heart, _l, _l)),
  };
}

/**
 * Whether the hand holding the probe is close enough to the heart for a
 * section to be worth computing: beyond this the plane misses everything
 * and the image is black. Centimetres in the model frame.
 */
export const PROBE_REACH = 26;

export const probeInReach = (frame: ProbeFrame, centre: readonly [number, number, number]): boolean =>
  Math.hypot(frame.position[0] - centre[0], frame.position[1] - centre[1], frame.position[2] - centre[2]) <=
  PROBE_REACH;

/**
 * A pose ahead of the viewer, used to bring the heart back when it has
 * been pushed out of reach. `head` is the viewer's world pose.
 */
export function inFrontOf(head: { position: Vector3; quaternion: Quaternion }, distance: number, out: Pose): Pose {
  out.position.copy(FORWARD).applyQuaternion(head.quaternion);
  out.position.y = 0;
  if (out.position.lengthSq() < 1e-8) out.position.set(0, 0, -1);
  out.position.normalize().multiplyScalar(distance).add(head.position);
  out.position.y = head.position.y - 0.25;
  // Face the viewer, upright: only the turn about the vertical is kept.
  const yaw = Math.atan2(2 * (head.quaternion.w * head.quaternion.y), 1 - 2 * head.quaternion.y * head.quaternion.y);
  out.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), yaw);
  return out;
}

/** How far the heart has drifted from the viewer, metres. */
export const reachOf = (heart: Pose, headPosition: Vector3): number => heart.position.distanceTo(headPosition);
