import type { RootState } from '@react-three/fiber';
import * as THREE from 'three';
import type { SceneView, ViewName } from '../views';
import type { HeartModel } from './model';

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
}

/** Distance that fits a sphere of this radius, whichever of width and height is tighter. */
const fitDistance = (radius: number, camera: THREE.PerspectiveCamera) => {
  const v = (camera.fov * Math.PI) / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * camera.aspect);
  return (radius / Math.sin(Math.min(v, h) / 2)) * 0.68;
};
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const _q = new THREE.Quaternion();
const _q0 = new THREE.Quaternion();

export function updateCamera(state: RootState, model: HeartModel, rig: RigState, dt: number) {
  const camera = state.camera as THREE.PerspectiveCamera;
  const controls = state.controls as unknown as Controls | null;
  if (!controls) return;
  if (!rig.placed) {
    camera.position.copy(model.center).addScaledVector(VIEW_DIRS.hero, fitDistance(model.radius, camera));
    controls.target.copy(model.center);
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
    let toTarget = model.center.clone();
    let toDist = fitDistance(model.radius, camera);
    let toDir = fromDir.clone();
    const node = req.focus ? model.nodes.get(req.focus) : undefined;
    if (node) {
      toTarget = node.anchor.clone().applyMatrix4(model.root.matrixWorld);
      toDist = Math.max(10, fitDistance(Math.max(4, node.radius * 1.6), camera));
    }
    if (req.name) toDir = VIEW_DIRS[req.name].clone();
    rig.move = { fromDir, toDir, fromDist, toDist, fromTarget, toTarget, p: 0 };
  }
  const mv = rig.move;
  if (!mv) return;
  mv.p = Math.min(1, mv.p + dt / 0.85);
  const e = ease(mv.p);
  _q.setFromUnitVectors(mv.fromDir, mv.toDir);
  _q0.identity().slerp(_q, e);
  const dir = mv.fromDir.clone().applyQuaternion(_q0);
  controls.target.lerpVectors(mv.fromTarget, mv.toTarget, e);
  camera.position.copy(controls.target).addScaledVector(dir, mv.fromDist + (mv.toDist - mv.fromDist) * e);
  controls.update();
  if (mv.p >= 1) rig.move = null;
}
