import type { LatticeShape } from '../../src/components/heart/motion/lattice';
import { dot, lerp, type Vec } from './voxels';
import type { Mesh } from './mesh';
import { warpAt } from './motion';
import { APEX_WARDS } from './plan';
import type { Shaded } from './shade';
import type { Store } from './store';
import { smoothstep } from './tissue';

/** From the heart of the atlas, near the end of systole, to the heart at rest in the app, halfway through the beat. */

export interface Motion {
  lattice: LatticeShape;
  /** The four displacements, control point by control point. */
  modes: number[][];
  volumes: number[][];
  /** The steps from the atlas to the heart at rest. */
  warps: number[][];
  rings: Record<'mitral' | 'aortic' | 'tricuspid' | 'pulmonary', { centre: Vec; out: Vec; area: number }>;
}

/** Where a place of the atlas is at rest, how its surroundings have stretched, and where a direction on a surface turns. */
export function toRest({ lattice, warps }: Motion, p: Vec) {
  let point = p;
  let stretch = 1;
  const turns: ((n: Vec) => Vec)[] = [];
  for (const warp of warps) {
    const step = warpAt(lattice, warp, point);
    point = step.point;
    stretch *= step.stretch;
    turns.push(step.turn);
  }
  return { point, stretch, turn: (n: Vec) => turns.reduce((v, turn) => turn(v), n) };
}

/** Sets of meshes the model is made of, in the frame of the atlas. */
export const SETS = ['tissue', 'fat', 'valves', 'tubes', 'seams', 'tubes-touch', 'blocks'] as const;
type Moving = Mesh & Partial<Pick<Shaded, 'normals' | 'pin' | 'wave'>>;

export function takePose(store: Store) {
  const { grid } = store;
  const motion = store.loadJson<Motion>('motion');
  const waves = { atria: store.load('wave-atria'), ventricles: store.load('wave-ventricles') };
  /** When the impulse gets to a structure, for the walls that conduct it. */
  const waveOf = (id: string) => (/atrium$/.test(id) ? waves.atria : /ventric|^papillary/.test(id) ? waves.ventricles : null);
  const walls = (['lv', 'rv', 'sep'] as const).map((id) => store.load(id));
  const papillary = { l: store.load('papillary-left'), r: store.load('papillary-right') };
  for (const set of SETS) {
    const posed = new Map<string, Moving>();
    for (const [id, m] of store.loadMeshes<Moving>(set)) {
      const n = m.positions.length / 3;
      const at = (from: Float32Array, v: number): Vec => [from[3 * v]!, from[3 * v + 1]!, from[3 * v + 2]!];
      const wave = set === 'tissue' && waveOf(id);
      if (wave) m.wave = Float32Array.from({ length: n }, (_, v) => grid.sample(wave, at(m.positions, v)));
      if (id.startsWith('papillary')) {
        const own = papillary[id['papillary_'.length] as 'l' | 'r'];
        m.pin = alongAxis(m, (p) => Math.min(...walls.map((w) => grid.sample(w, p))) - grid.sample(own, p));
      }
      const pin = m.pin ?? m.positions;
      const next: Moving = { ...m, positions: new Float32Array(3 * n) };
      if (m.normals) next.normals = new Float32Array(3 * n);
      if (m.pin) next.pin = new Float32Array(3 * n);
      for (let v = 0; v < n; v++) {
        const from = at(pin, v);
        const { point, turn } = toRest(motion, from);
        const p = at(m.positions, v);
        for (let k = 0; k < 3; k++) next.positions[3 * v + k] = p[k]! + point[k]! - from[k]!;
        next.pin?.set(point, 3 * v);
        if (m.normals) next.normals!.set(turn(at(m.normals, v)), 3 * v);
      }
      posed.set(id, next);
    }
    store.saveMeshes(`${set}-rest`, posed);
    store.log(set, posed.size, 'meshes at rest');
  }
}

/**
 * The movement of a papillary muscle is that of its axis: when the ventricle
 * fills it gets longer, not thicker. Towards the wall it grows from, it moves
 * as the wall does. `clear`: how much farther the wall is than the muscle, cm.
 */
function alongAxis(m: Mesh, clear: (p: Vec) => number): Float32Array {
  const n = m.positions.length / 3;
  const points = Array.from({ length: n }, (_, v): Vec => [m.positions[3 * v]!, m.positions[3 * v + 1]!, m.positions[3 * v + 2]!]);
  const heights = points.map((p) => dot(p, APEX_WARDS));
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const LEVELS = Math.max(3, Math.round((high - low) / 0.25));
  /** Middle of the muscle at some heights. */
  const middles = Array.from({ length: LEVELS + 1 }, (_, l) => {
    const h = low + ((high - low) * l) / LEVELS;
    const [lo, hi]: [Vec, Vec] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    points.forEach((p, v) => {
      if (Math.abs(heights[v]! - h) > 0.3) return;
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, p[k]!);
        hi[k] = Math.max(hi[k]!, p[k]!);
      }
    });
    return lerp(lo, hi, 0.5);
  });
  const out = new Float32Array(3 * n);
  points.forEach((p, v) => {
    const x = ((heights[v]! - low) / (high - low)) * LEVELS;
    const l = Math.min(LEVELS - 1, Math.floor(x));
    out.set(lerp(p, lerp(middles[l]!, middles[l + 1]!, x - l), smoothstep(0, 0.45, clear(p))), 3 * v);
  });
  return out;
}
