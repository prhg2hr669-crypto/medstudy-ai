import type * as THREE from 'three';
import type { Derived } from './signals';

/**
 * The impulse of the beat on its way through the heart. The model holds when
 * each place is reached (scripts/heart/conduction.ts): in the atria from the
 * sinus node, in the ventricles from the end of the atrioventricular node.
 * Between the two is the delay of the node, that depends on the PR interval.
 */

const FROM_ATRIA = new Set(['sa_node', 'right_atrium', 'left_atrium']);
const FROM_NODE = new Set([
  'his_bundle',
  'left_bundle_branch',
  'right_bundle_branch',
  'purkinje_network',
  'left_ventricle',
  'right_ventricle',
  'interventricular_septum',
  'papillary_lv_anterolateral',
  'papillary_lv_posteromedial',
  'papillary_rv_anterior',
  'papillary_rv_posterior',
  'papillary_rv_septal',
]);
const MUSCLE = ['left_ventricle', 'right_ventricle', 'interventricular_septum'];

export class Impulse {
  /** From the end of the node to the first muscle of the ventricles, ms: there the QRS complex begins. */
  private readonly toMuscle: number;
  /** When the wave of the atria comes to the atrioventricular node, ms from the P wave, and how long it takes through it in the model. */
  private readonly toNode: number;
  private readonly through: number;

  constructor(structures: ReadonlyMap<string, THREE.BufferGeometry>) {
    const times = (id: string) => structures.get(id)!.getAttribute('wave');
    const every = (id: string) => Array.from({ length: times(id).count }, (_, v) => times(id).getX(v));
    this.toMuscle = Math.min(...MUSCLE.map((id) => every(id).reduce((a, b) => Math.min(a, b), Infinity)));
    this.through = every('av_node').reduce((a, b) => Math.max(a, b), 0);
    const [atrium, node] = [structures.get('right_atrium')!, structures.get('av_node')!];
    this.toNode = every('right_atrium')[nearest(atrium, node)]!;
  }

  /**
   * How long the impulse has been running at an instant of the beat, in the
   * clock of a structure; null for what does not conduct it.
   */
  now(id: string, t: number, { tP, pr, period }: Derived): number | null {
    const since = (start: number) => 1000 * ((((t - start) % period) + period) % period);
    if (FROM_ATRIA.has(id)) return since(tP);
    if (FROM_NODE.has(id)) return since(period - this.toMuscle / 1000);
    if (id !== 'av_node') return null;
    const delay = Math.max(20, 1000 * pr - this.toNode - this.toMuscle);
    return (since(tP + this.toNode / 1000) / delay) * this.through;
  }
}

/** The vertex of a mesh nearest to the middle of another. */
function nearest(of: THREE.BufferGeometry, to: THREE.BufferGeometry): number {
  if (!to.boundingBox) to.computeBoundingBox();
  const middle = to.boundingBox!.min.clone().lerp(to.boundingBox!.max, 0.5);
  const at = of.getAttribute('position');
  let [best, least] = [0, Infinity];
  for (let v = 0; v < at.count; v++) {
    const d = (at.getX(v) - middle.x) ** 2 + (at.getY(v) - middle.y) ** 2 + (at.getZ(v) - middle.z) ** 2;
    if (d < least) [best, least] = [v, d];
  }
  return best;
}
