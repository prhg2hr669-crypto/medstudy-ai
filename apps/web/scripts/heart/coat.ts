import type { Vec } from './voxels';
import { add, sub } from './voxels';
import { nearestSource, type Field } from './field';
import type { VesselLine } from './lines';
import { lobules, noise } from './noise';
import { FAT_PADS, FREE_OF_FAT } from './plan';
import type { Store } from './store';
import { reachOf, smoothstep, softMin } from './tissue';

/**
 * The fat under the epicardium: it fills the grooves where the coronary
 * vessels run, thins out along their branches and gathers around the roots of
 * the great arteries. The atlas has none: its place follows the grooves and
 * the vessels, its outline and lobules are made up.
 */

/** Distance from the nearest of some lines. */
export function distanceToLines({ grid }: Store, lines: readonly VesselLine[]): Field {
  const seeds = new Map<number, Vec>();
  for (const { points } of lines)
    for (let i = 0; i + 1 < points.length; i++)
      for (let u = 0; u < 1; u += 0.34) {
        const p = add(points[i]!, sub(points[i + 1]!, points[i]!), u);
        const q = grid.nearest(p);
        if (!seeds.has(q)) seeds.set(q, p);
      }
  const source = nearestSource(grid, (q) => seeds.has(q));
  const out = new Float32Array(grid.size);
  let q = 0;
  for (let k = 0; k < grid.n[2]; k++)
    for (let j = 0; j < grid.n[1]; j++)
      for (let i = 0; i < grid.n[0]; i++, q++) {
        const p = seeds.get(source[q]!)!;
        out[q] = Math.hypot(grid.lo[0] + i * grid.h - p[0], grid.lo[1] + j * grid.h - p[1], grid.lo[2] + k * grid.h - p[2]);
      }
  return out;
}

export function layFat(store: Store) {
  const { grid } = store;
  const lines = store.loadJson<VesselLine[]>('lines');
  const outer = store.load('outer');
  const isMinor = (l: VesselLine) => l.order > 0 || l.name === 'posterior vein';
  const trunks = distanceToLines(store, lines.filter((l) => !isMinor(l)));
  const branches = distanceToLines(store, lines.filter(isMinor));
  store.log('distances from the vessels');

  /** What a ball of this radius cannot touch is a groove. */
  const LEVEL = 1.3;
  const reached = reachOf(grid, outer, LEVEL, [0]).distance;
  store.log('grooves');

  const fat = new Float32Array(grid.size).fill(1);
  let q = 0;
  for (let k = 0; k < grid.n[2]; k++)
    for (let j = 0; j < grid.n[1]; j++)
      for (let i = 0; i < grid.n[0]; i++, q++) {
        const over = outer[q]!;
        if (over > 0.9 || over < -0.4) continue;
        const [x, y, z] = [grid.lo[0] + i * grid.h, grid.lo[1] + j * grid.h, grid.lo[2] + k * grid.h];
        let root = Infinity;
        for (const [c, r] of FAT_PADS) root = Math.min(root, Math.hypot(x - c[0], y - c[1], z - c[2]) - r);
        if (trunks[q]! > 2 && branches[q]! > 0.8 && root > 1) continue;
        const ragged = 0.22 * noise(1.1 * x, 1.1 * y, 1.1 * z) + 0.12 * noise(3 * x, 3 * y, 3 * z, 3);
        const near = trunks[q]! + 1.2 * ragged;
        const groove = LEVEL - reached[q]! + 0.55 * smoothstep(0.75, 1.5, Math.min(near, root + 0.9));
        const pad = over - 0.26 * (1 - smoothstep(0.1, 0.95, near)) + 0.03;
        const streak = over - 0.13 * (1 - smoothstep(0.05, 0.36, branches[q]! + 0.5 * ragged)) + 0.03;
        const f = softMin(groove, softMin(pad, streak, 0.1), 0.18) - 0.045 * (0.55 - lobules(3.1 * x, 3.1 * y, 3.1 * z));
        let bare = 0;
        for (const [c, r] of FREE_OF_FAT) bare = Math.max(bare, 1 - smoothstep(r, r + 0.5, Math.hypot(x - c[0], y - c[1], z - c[2])));
        // Only a skirt of it goes down into the muscle.
        fat[q] = Math.max(f + 0.8 * bare, -0.35 - over);
      }
  const soft = grid.blur(fat, 0.04);
  store.save('fat', soft);
  // The surface the vessels lie on.
  for (let v = 0; v < soft.length; v++) outer[v] = Math.min(outer[v]!, soft[v]!);
  store.save('surface', outer);
  store.log('fat');
}
