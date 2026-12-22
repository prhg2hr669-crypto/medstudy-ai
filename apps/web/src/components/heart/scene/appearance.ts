import type * as THREE from 'three';
import type { AnatomyLayer } from '../views';
import type { HeartModel } from './model';
import { GHOST_LAYERS } from './palette';

/** What is drawn, how see-through it is, and what the pointer picks. */

function isShown(o: THREE.Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}

/** First visible structure under the pointer; through ghost shells when possible. */
export function pick(model: HeartModel, hits: THREE.Intersection[], ghost: boolean): string | null {
  let fallback: string | null = null;
  for (const h of hits) {
    const id = h.object.userData.structureId as string | undefined;
    if (!id || !isShown(h.object)) continue;
    const layer = model.nodes.get(id)?.layer;
    if (ghost && layer && GHOST_LAYERS.has(layer)) {
      fallback ??= id;
      continue;
    }
    return id;
  }
  return fallback;
}

export function applyAppearance(
  model: HeartModel,
  o: {
    hiddenLayers?: ReadonlySet<AnatomyLayer>;
    isolated?: readonly string[] | null;
    ghost: boolean;
    flow: boolean;
    selected: string | null;
  },
) {
  for (const n of model.nodes.values()) {
    const shown = !o.hiddenLayers?.has(n.layer) && (!o.isolated?.length || o.isolated.includes(n.id));
    let g = 0;
    if (o.ghost && GHOST_LAYERS.has(n.layer)) g = o.selected === n.id ? 0.45 : 1;
    else if (o.flow && n.layer === 'vessels') g = 0.8;
    const transparent = g > 0;
    if (n.material.transparent !== transparent) {
      n.material.transparent = transparent;
      n.material.depthWrite = !transparent;
      n.material.needsUpdate = true;
    }
    n.ghost.value = g;
    for (const m of n.meshes) {
      m.visible = shown;
      m.renderOrder = transparent ? 2 : 0;
    }
  }
}
