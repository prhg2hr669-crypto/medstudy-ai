import { add, dist, dot, norm, sub, unit, type Grid, type Vec } from './voxels';
import { combine, distanceField, surfaceOf, type Field } from './field';

/** Shaping solids: balls that roll along them, cuts across vessels, tubes. */

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The lower and the higher of two values, rounded where they are nearly equal. */
export const softMin = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
export const softMax = (a: number, b: number, k: number) => -softMin(-a, -b, k);

/** Where a vessel is cut: a point of its axis, the way out of the heart, and the radius of the cut. */
export interface Cut {
  of: string;
  at: Vec;
  out: Vec;
  radius: number;
}

/** The voxels of a box, with their place. The place is reused: copy it to keep it. */
function* inBox(grid: Grid, lo: Vec, hi: Vec): Generator<{ q: number; p: Vec }> {
  const a = [0, 1, 2].map((k) => Math.max(0, Math.floor((lo[k]! - grid.lo[k]!) / grid.h)));
  const b = [0, 1, 2].map((k) => Math.min(grid.n[k]! - 1, Math.ceil((hi[k]! - grid.lo[k]!) / grid.h)));
  const out = { q: 0, p: [0, 0, 0] as Vec };
  for (let k = a[2]!; k <= b[2]!; k++)
    for (let j = a[1]!; j <= b[1]!; j++)
      for (let i = a[0]!; i <= b[0]!; i++) {
        out.q = grid.index(i, j, k);
        out.p[0] = grid.lo[0] + i * grid.h;
        out.p[1] = grid.lo[1] + j * grid.h;
        out.p[2] = grid.lo[2] + k * grid.h;
        yield out;
      }
}

/** Voxels near the axis of a cut, with their height over its plane and their distance from the axis. */
export function* nearAxis(grid: Grid, cut: Omit<Cut, 'of'>, radius: number, from: number, to: number) {
  const out = unit(cut.out);
  const reach = Math.hypot(radius, Math.max(Math.abs(from), Math.abs(to)));
  const r: Vec = [reach, reach, reach];
  for (const { q, p } of inBox(grid, sub(cut.at, r), add(cut.at, r))) {
    const d = sub(p, cut.at);
    const height = dot(d, out);
    const across = norm(add(d, out, -height));
    if (height >= from && height <= to && across <= radius) yield { q, height, across };
  }
}

/** Voxels near a point, with their distance from it. */
export function* nearPoint(grid: Grid, at: Vec, radius: number) {
  const r: Vec = [radius, radius, radius];
  for (const { q, p } of inBox(grid, sub(at, r), add(at, r))) {
    const d = dist(p, at);
    if (d <= radius) yield { q, d };
  }
}

/** Voxels near a line of points, with their distance from it. */
export function* nearLine(grid: Grid, path: readonly Vec[], reach: number) {
  const lo = [0, 1, 2].map((k) => Math.min(...path.map((p) => p[k]!)) - reach) as Vec;
  const hi = [0, 1, 2].map((k) => Math.max(...path.map((p) => p[k]!)) + reach) as Vec;
  for (const { q, p } of inBox(grid, lo, hi)) {
    let d = Infinity;
    for (let k = 0; k + 1 < path.length; k++) {
      const ab = sub(path[k + 1]!, path[k]!);
      const u = Math.min(1, Math.max(0, dot(sub(p, path[k]!), ab) / dot(ab, ab)));
      d = Math.min(d, dist(p, add(path[k]!, ab, u)));
    }
    if (d <= reach) yield { q, d };
  }
}

/** Removes what lies more than `beyond` past a cut. */
export function cutOff(grid: Grid, field: Field, cut: Cut, beyond = 0) {
  const out = unit(cut.out);
  let q = 0;
  for (let k = 0; k < grid.n[2]; k++)
    for (let j = 0; j < grid.n[1]; j++)
      for (let i = 0; i < grid.n[0]; i++, q++) {
        const d: Vec = [
          grid.lo[0] + i * grid.h - cut.at[0],
          grid.lo[1] + j * grid.h - cut.at[1],
          grid.lo[2] + k * grid.h - cut.at[2],
        ];
        const height = dot(d, out);
        if (height - beyond > field[q]! && norm(add(d, out, -height)) < 4 * cut.radius) field[q] = height - beyond;
      }
}

/** Adds a tube between two points to a solid; the two melt together over a width k. */
export function addTube(grid: Grid, field: Field, from: Vec, to: Vec, radius: readonly [number, number], k: number) {
  const ab = sub(to, from);
  const reach = Math.max(...radius) + k + 0.05;
  const r: Vec = [reach, reach, reach];
  const lo = sub([0, 1, 2].map((a) => Math.min(from[a]!, to[a]!)) as Vec, r);
  const hi = add([0, 1, 2].map((a) => Math.max(from[a]!, to[a]!)) as Vec, r);
  for (const { q, p } of inBox(grid, lo, hi)) {
    const u = Math.min(1, Math.max(0, dot(sub(p, from), ab) / dot(ab, ab)));
    field[q] = softMin(field[q]!, dist(p, add(from, ab, u)) - (radius[0] + (radius[1] - radius[0]) * u), k);
  }
}

/** Space a ball of radius r reaches from some places, as the distance to where its centre can be. */
export function reachOf(grid: Grid, walls: Field, r: number, from: readonly number[]): { distance: Field; reached: Uint8Array } {
  const reached = flood(grid, from, (q) => walls[q]! > r);
  // Voxels next to the reached ones keep their value, so that the surface runs where it should between the two.
  const track = new Float32Array(grid.size);
  for (let q = 0; q < track.length; q++)
    track[q] = reached[q] ? r - walls[q]! : walls[q]! > r ? 1e-3 : Math.max(1e-6, r - walls[q]!);
  return { distance: distanceField(grid, surfaceOf(grid, track), reached), reached };
}

export function flood(grid: Grid, from: readonly number[], open: (q: number) => boolean): Uint8Array {
  const seen = new Uint8Array(grid.size);
  const stack = from.filter((q) => open(q));
  for (const q of stack) seen[q] = 1;
  const [nx, ny, nz] = grid.n;
  const [sy, sz] = [grid.index(0, 1, 0), grid.index(0, 0, 1)];
  while (stack.length) {
    const q = stack.pop()!;
    const k = Math.floor(q / sz);
    const j = Math.floor((q - k * sz) / sy);
    const i = q - k * sz - j * sy;
    const go = (ok: boolean, r: number) => {
      if (ok && !seen[r] && open(r)) {
        seen[r] = 1;
        stack.push(r);
      }
    };
    go(i > 0, q - 1);
    go(i < nx - 1, q + 1);
    go(j > 0, q - sy);
    go(j < ny - 1, q + sy);
    go(k > 0, q - sz);
    go(k < nz - 1, q + sz);
  }
  return seen;
}

/** A wall around a surface: what is within half its thickness, and what the surface encloses. */
export const wallOf = (distance: Field, thickness: number): Field =>
  combine((d) => Math.min(d, Math.abs(d) - thickness / 2), distance);
