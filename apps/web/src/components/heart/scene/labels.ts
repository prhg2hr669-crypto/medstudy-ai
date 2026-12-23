import type { RootState } from '@react-three/fiber';
import * as THREE from 'three';
import type { HeartModel, StructureNode } from './model';

/** Where the label of a structure is now, in the scene. */
export function anchorNow({ root, movement }: HeartModel, node: StructureNode, to: THREE.Vector3): THREE.Vector3 {
  return movement.shift(node.anchorMoves, 0, to.copy(node.anchor)).applyMatrix4(root.matrixWorld);
}

const _p = new THREE.Vector3();

/** Move the DOM labels over their structures (a plain overlay: no extra React roots per frame). */
export function placeLabels(state: RootState, model: HeartModel, els: Map<string, HTMLDivElement>) {
  for (const [id, el] of els) {
    const node = model.nodes.get(id);
    if (!node) {
      el.style.visibility = 'hidden';
      continue;
    }
    anchorNow(model, node, _p).project(state.camera);
    if (_p.z > 1) {
      el.style.visibility = 'hidden';
      continue;
    }
    const x = (_p.x * 0.5 + 0.5) * state.size.width;
    const y = (-_p.y * 0.5 + 0.5) * state.size.height;
    el.style.visibility = 'visible';
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
