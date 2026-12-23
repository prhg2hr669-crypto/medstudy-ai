import {
  add,
  boxCenter,
  cross,
  deg,
  dot,
  length,
  normalize,
  rad,
  reject,
  rotate,
  scale,
  signedAngle,
  sub,
  wrapDeg,
  type MeshData,
  type Vec3,
} from './geometry';
import type { EchoScene } from './scene';

/**
 * The transducer: where it sits on the chest (one point per acoustic
 * window), where the beam points and which way its index marker faces.
 *
 * Conventions (all used by the tests):
 * - the marker side of the transducer is drawn on the right of the screen,
 *   the convention of adult echocardiography, which reproduces the layout
 *   the ASE 2019 guideline describes for each view (left heart on the right
 *   in the apical four-chamber view, right ventricle at the top left of the
 *   parasternal short axis);
 * - rotation is about the beam, positive clockwise for the examiner, who
 *   looks along the beam into the patient;
 * - tilt rocks the beam about the transducer's long side (the image's
 *   lateral axis), so the plane sweeps through the heart.
 */

export interface ProbeFrame {
  /** Centre of the transducer face, in the model frame (cm). */
  position: Vec3;
  /** Unit vector along the centre of the beam, into the patient: image depth, top to bottom. */
  beam: Vec3;
  /** Unit vector towards the index marker: image left to right. */
  lateral: Vec3;
}

export type EchoWindowId = 'parasternal' | 'apical' | 'subcostal';

export interface EchoLandmarks {
  mitral: Vec3;
  aortic: Vec3;
  tricuspid: Vec3;
  pulmonary: Vec3;
  /** In the middle of the pulmonary trunk, a little past its valve. */
  pulmonaryTrunk: Vec3;
  apex: Vec3;
  /** Between the two papillary muscles of the left ventricle. */
  lvPapillary: Vec3;
  /** Unit long axis of the left ventricle, apex to mitral valve. */
  axis: Vec3;
  lvLength: number;
  /** Corners of the box around chambers and valves, without the vessels. */
  min: Vec3;
  max: Vec3;
}

/** Middle of the ring of a vessel at some distance from a place, cm. */
function ringAt({ positions }: MeshData, from: Vec3, distance: number): Vec3 {
  let sum: Vec3 = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const p: Vec3 = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
    if (Math.abs(length(sub(p, from)) - distance) > 0.4) continue;
    sum = add(sum, p);
    n++;
  }
  return scale(sum, 1 / n);
}

/** From the pulmonary valve to where the short axis of the great vessels cuts the trunk, cm. */
const ALONG_TRUNK = 2.2;

export function echoLandmarks(scene: EchoScene): EchoLandmarks {
  const one = (id: string) => {
    const m = scene.byId.get(id);
    if (!m) throw new Error(`Echo scene: ${id} missing`);
    return m;
  };
  const mitral = boxCenter(one('mitral_valve'));
  const pulmonary = boxCenter(one('pulmonary_valve'));
  const lv = one('left_ventricle').positions;
  let apex: Vec3 = [lv[0]!, lv[1]!, lv[2]!];
  let far = 0;
  for (let i = 0; i < lv.length; i += 3) {
    const p: Vec3 = [lv[i]!, lv[i + 1]!, lv[i + 2]!];
    const d = length(sub(p, mitral));
    if (d > far) {
      far = d;
      apex = p;
    }
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const m of scene.meshes) {
    if (m.kind === 'vessel' || m.kind === 'fat') continue;
    for (let i = 0; i < m.positions.length; i += 3)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k]!, m.positions[i + k]!);
        max[k] = Math.max(max[k]!, m.positions[i + k]!);
      }
  }
  return {
    mitral,
    aortic: boxCenter(one('aortic_valve')),
    tricuspid: boxCenter(one('tricuspid_valve')),
    pulmonary,
    pulmonaryTrunk: ringAt(one('pulmonary_trunk'), pulmonary, ALONG_TRUNK),
    apex,
    lvPapillary: scale(
      add(boxCenter(one('papillary_lv_anterolateral')), boxCenter(one('papillary_lv_posteromedial'))),
      0.5,
    ),
    axis: normalize(sub(mitral, apex)),
    lvLength: far,
    min,
    max,
  };
}

/** How far in front of the heart, along a line, the transducer must sit to touch no structure. */
function clearance(scene: EchoScene, from: Vec3, dir: Vec3, radius = 1.5): number {
  let best = 0;
  for (const m of scene.meshes) {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3) {
      const r = sub([p[i]!, p[i + 1]!, p[i + 2]!], from);
      const t = dot(r, dir);
      if (t > best && length(reject(r, dir)) < radius) best = t;
    }
  }
  return best;
}

/** The plane through a line (point, unit direction) that contains a point: its beam, from the line. */
const beamTowards = (target: Vec3, from: Vec3, about: Vec3) => normalize(reject(sub(target, from), about));

/**
 * The reference pose of each window (rotation 0, tilt 0): the parasternal
 * long axis, the apical four-chamber view and the subcostal four-chamber view.
 */
export function windowFrames(scene: EchoScene, L = echoLandmarks(scene)): Record<EchoWindowId, ProbeFrame> {
  const a = L.axis;

  /* Parasternal: the plane of the left ventricular long axis through the aortic valve, from the front. */
  const nLong = normalize(cross(sub(L.mitral, L.apex), sub(L.aortic, L.apex)));
  let anterior = normalize(cross(nLong, a));
  if (anterior[2] < 0) anterior = scale(anterior, -1);
  const over = sub(L.mitral, scale(a, 0.22 * L.lvLength));
  const pPos = add(over, scale(anterior, clearance(scene, over, anterior) + 1.2));
  // The marker points to the right shoulder: towards the base of the heart.
  const toRightShoulder = normalize([-1, 1, 0]);
  const pLat = dot(a, toRightShoulder) >= 0 ? a : scale(a, -1);
  const parasternal: ProbeFrame = { position: pPos, beam: scale(anterior, -1), lateral: pLat };

  /* Apical: at the apex, beam along the long axis, plane through the tricuspid valve. */
  const aPos = sub(L.apex, scale(a, 1.6));
  const aLat = scale(beamTowards(L.tricuspid, aPos, a), -1); // marker on the left heart
  const apical: ProbeFrame = { position: aPos, beam: a, lateral: aLat };

  /* Subcostal: below the heart, beam up towards the atrioventricular valves, plane through both. */
  const centre = scale(add(L.min, L.max), 0.5);
  const sPos: Vec3 = [centre[0] - 2.5, L.min[1] - 2.5, L.max[2] - 1.5];
  const target = scale(add(L.mitral, L.tricuspid), 0.5);
  const sBeam = normalize(sub(target, sPos));
  const sLat = normalize(reject(sub(L.mitral, L.tricuspid), sBeam)); // marker to the patient's left
  const subcostal: ProbeFrame = { position: sPos, beam: sBeam, lateral: sLat };

  return { parasternal, apical, subcostal };
}

export interface ProbePose {
  window: EchoWindowId;
  /** Degrees about the beam from the window's reference, clockwise for the examiner. */
  rotation: number;
  /** Degrees of rocking about the lateral axis. */
  tilt: number;
}

/** The transducer after rotating, then tilting, from the window's reference. */
export function frameFor(ref: ProbeFrame, rotation: number, tilt: number): ProbeFrame {
  const lateral = rotate(ref.lateral, ref.beam, rad(rotation));
  const beam = normalize(rotate(ref.beam, lateral, rad(tilt)));
  return { position: ref.position, beam, lateral: normalize(lateral) };
}

/** Normal of the image plane, pointing into the half of the heart the 3D view keeps (away from the viewer). */
export const planeNormal = (f: ProbeFrame): Vec3 => normalize(cross(f.lateral, f.beam));

/** Image coordinates in cm: x to the right of the screen (marker side), y = depth. */
export const toImage = (f: ProbeFrame, p: Vec3): [number, number] => {
  const r = sub(p, f.position);
  return [dot(r, f.lateral), dot(r, f.beam)];
};

/** The tilt from a pose's beam to the plane through its lateral axis and a target point. */
export function tiltTo(ref: ProbeFrame, rotation: number, target: Vec3): number {
  const f = frameFor(ref, rotation, 0);
  return deg(signedAngle(f.beam, beamTowards(target, f.position, f.lateral), f.lateral));
}

/** The rotation that brings the plane through a target point, turning the given way (+1 clockwise, −1 counterclockwise). */
export function rotationTo(ref: ProbeFrame, target: Vec3, turn: 1 | -1): number {
  const u = beamTowards(target, ref.position, ref.beam);
  const r1 = wrapDeg(deg(signedAngle(ref.lateral, u, ref.beam)));
  const r2 = wrapDeg(r1 + 180);
  return turn < 0 ? Math.min(r1, r2) : Math.max(r1, r2);
}
