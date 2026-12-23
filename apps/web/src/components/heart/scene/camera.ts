import type { RootState } from '@react-three/fiber';
import * as THREE from 'three';
import type { SceneView, ViewName } from '../views';
import type { HeartModel, StructureNode } from './model';

/** The camera: from where it looks, and how far it has to be for what it shows to fill the frame. */

/* Model frame: cm, +x patient's left, +y superior, +z anterior. */
const VIEW_DIRS: Record<ViewName, THREE.Vector3> = {
  hero: new THREE.Vector3(0.45, 0.2, 1).normalize(),
  anterior: new THREE.Vector3(0, 0, 1),
  posterior: new THREE.Vector3(0, 0, -1),
  left: new THREE.Vector3(1, 0, 0),
  right: new THREE.Vector3(-1, 0, 0),
  superior: new THREE.Vector3(0, 1, 0.12).normalize(),
  inferior: new THREE.Vector3(0, -1, 0.12).normalize(),
};

/** Room left around the heart, and around one structure in it, where what is near tells where it is. */
const ROOM = { heart: 1.08, structure: 1.9 };
/** Nearer than this to a small structure the rest of the heart is lost, cm. */
const NEAREST = 11;
/** How long a flight lasts, s. */
const FLIGHT = 0.85;

/** Strips of the picture that buttons and credits cover, px. */
export interface Margins {
  top: number;
  bottom: number;
}

interface CameraMove {
  fromDir: THREE.Vector3;
  toDir: THREE.Vector3;
  fromDist: number;
  toDist: number;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  p: number;
}
interface Controls {
  target: THREE.Vector3;
  update(): void;
}
/** What the page asked the camera to do, and the flight under way. */
export interface RigState {
  request: SceneView | null;
  move: CameraMove | null;
  placed: boolean;
  /** How the heart is turned, or is about to be; null as in the patient. */
  turn: THREE.Quaternion | null;
  /** Places to keep in the frame besides the heart, model frame. */
  also: ArrayLike<number> | null;
  margins: Margins;
}
export const newRig = (margins: Margins): RigState => ({ request: null, move: null, placed: false, turn: null, also: null, margins });

const _p = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

/**
 * Middle of some shapes, and the distance from which they fill the frame of a
 * camera that looks from `dir`; `free`: how much of its height they can take.
 */
export function frame(
  shapes: readonly ArrayLike<number>[],
  dir: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  model: HeartModel,
  turn: THREE.Quaternion | null,
  free = 1,
) {
  const place = (shape: ArrayLike<number>, i: number) => {
    _p.set(shape[i]!, shape[i + 1]!, shape[i + 2]!);
    return turn ? _p.sub(model.center).applyQuaternion(turn).add(model.center) : _p;
  };
  const box = new THREE.Box3();
  for (const s of shapes) for (let i = 0; i < s.length; i += 3) box.expandByPoint(place(s, i));
  const target = box.getCenter(new THREE.Vector3());
  _right.set(0, 1, 0).cross(dir).normalize();
  _up.copy(dir).cross(_right);
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const [tall, wide] = [half * free, half * camera.aspect];
  let distance = 0;
  for (const s of shapes)
    for (let i = 0; i < s.length; i += 3) {
      place(s, i).sub(target);
      const near = _p.dot(dir);
      distance = Math.max(distance, near + Math.abs(_p.dot(_right)) / wide, near + Math.abs(_p.dot(_up)) / tall);
    }
  return { target, distance };
}

/** What the camera looks at goes to the middle of the free part of the picture. Returns how much of the height is free. */
export function leaveRoom(camera: THREE.PerspectiveCamera, { width, height }: { width: number; height: number }, { top, bottom }: Margins): number {
  // In a low picture the heart comes first.
  const most = height / 5;
  const [above, below] = [Math.min(top, most), Math.min(bottom, most)];
  const down = (below - above) / 2;
  const { view } = camera;
  if (view?.fullWidth !== width || view.fullHeight !== height || view.offsetY !== down)
    camera.setViewOffset(width, height, 0, down, width, height);
  return 1 - (above + below) / height;
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const _q = new THREE.Quaternion();
const _q0 = new THREE.Quaternion();
export const wantsNoMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves the camera towards what was asked; true while it is on its way. */
export function updateCamera(state: RootState, model: HeartModel, rig: RigState, dt: number): boolean {
  const camera = state.camera as THREE.PerspectiveCamera;
  const controls = state.controls as unknown as Controls | null;
  if (!controls) return true;
  const free = leaveRoom(camera, state.size, rig.margins);
  const shown = (n: StructureNode) => n.mesh.visible;
  const whole = (dir: THREE.Vector3) => {
    const shapes = [...model.nodes.values()].filter(shown).map((n) => n.shape);
    const { target, distance } = frame(rig.also ? [...shapes, rig.also] : shapes, dir, camera, model, rig.turn, free);
    return { target, distance: ROOM.heart * distance };
  };
  if (!rig.placed) {
    const { target, distance } = whole(VIEW_DIRS.hero);
    camera.position.copy(target).addScaledVector(VIEW_DIRS.hero, distance);
    controls.target.copy(target);
    controls.update();
    rig.placed = true;
  }
  if (rig.request) {
    const req = rig.request;
    rig.request = null;
    const fromTarget = controls.target.clone();
    const offset = camera.position.clone().sub(fromTarget);
    const fromDist = offset.length();
    const fromDir = offset.normalize();
    const toDir = req.name ? VIEW_DIRS[req.name].clone() : fromDir.clone();
    const node = req.focus ? model.nodes.get(req.focus) : undefined;
    const to = node ? frame([node.shape], toDir, camera, model, rig.turn, free) : whole(toDir);
    rig.move = {
      fromDir,
      toDir,
      fromDist,
      toDist: node ? Math.max(NEAREST, Math.min(ROOM.structure * to.distance, whole(toDir).distance)) : to.distance,
      fromTarget,
      toTarget: to.target,
      p: 0,
    };
  }
  const mv = rig.move;
  if (!mv) return false;
  mv.p = wantsNoMotion() ? 1 : Math.min(1, mv.p + dt / FLIGHT);
  const e = ease(mv.p);
  _q.setFromUnitVectors(mv.fromDir, mv.toDir);
  _q0.identity().slerp(_q, e);
  const dir = mv.fromDir.clone().applyQuaternion(_q0);
  controls.target.lerpVectors(mv.fromTarget, mv.toTarget, e);
  camera.position.copy(controls.target).addScaledVector(dir, mv.fromDist + (mv.toDist - mv.fromDist) * e);
  controls.update();
  if (mv.p >= 1) rig.move = null;
  return rig.move !== null;
}
