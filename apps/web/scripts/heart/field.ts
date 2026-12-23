import { norm, type Grid, type Triangles } from './voxels';
import type { Mesh } from './mesh';

/**
 * Solids as signed distances on a grid (negative inside, cm): from a mesh to
 * a field, operations between fields, and back from a field to a mesh.
 */

export type Field = Float32Array;

/* ------------------------------------------------------------ from a mesh */

/** Volume enclosed by a mesh; negative when its faces look inwards. */
export function volumeOf({ positions: p, indices: t }: Triangles): number {
  let six = 0;
  for (let f = 0; f < t.length; f += 3) {
    const [a, b, c] = [3 * t[f]!, 3 * t[f + 1]!, 3 * t[f + 2]!];
    six +=
      p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) -
      p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) +
      p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
  }
  return six / 6;
}

/**
 * Voxels inside a surface. Along each axis the faces met count +1 entering
 * and −1 leaving, so parts that overlap still add up to an inside; two axes
 * out of three decide, which forgives small holes.
 */
export function insideOf(grid: Grid, mesh: Triangles): Uint8Array {
  const { positions: p, indices: t } = mesh;
  const { n, lo, h } = grid;
  const outwards = volumeOf(mesh) < 0 ? -1 : 1;
  const votes = new Uint8Array(grid.size);
  const stride = [1, grid.index(0, 1, 0), grid.index(0, 0, 1)];
  // A ray through an edge would count twice: rays are moved off the lattice by less than a micron.
  const nudge = [1.7e-5, 2.3e-5];
  for (let axis = 0; axis < 3; axis++) {
    const [u, w] = [(axis + 1) % 3, (axis + 2) % 3] as [number, number];
    const [nu, nw] = [n[u]!, n[w]!];
    const crossings: number[][] = new Array(nu * nw);
    for (let f = 0; f < t.length; f += 3) {
      const [a, b, c] = [3 * t[f]!, 3 * t[f + 1]!, 3 * t[f + 2]!];
      const [au, aw, bu, bw, cu, cw] = [p[a + u]!, p[a + w]!, p[b + u]!, p[b + w]!, p[c + u]!, p[c + w]!];
      const area = (bu - au) * (cw - aw) - (bw - aw) * (cu - au);
      if (Math.abs(area) < 1e-14) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(au, bu, cu) - lo[u]! - nudge[0]!) / h));
      const i1 = Math.min(nu - 1, Math.floor((Math.max(au, bu, cu) - lo[u]! - nudge[0]!) / h));
      const j0 = Math.max(0, Math.ceil((Math.min(aw, bw, cw) - lo[w]! - nudge[1]!) / h));
      const j1 = Math.min(nw - 1, Math.floor((Math.max(aw, bw, cw) - lo[w]! - nudge[1]!) / h));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = lo[u]! + i * h + nudge[0]!;
          const y = lo[w]! + j * h + nudge[1]!;
          const ka = ((bu - x) * (cw - y) - (bw - y) * (cu - x)) / area;
          const kb = ((cu - x) * (aw - y) - (cw - y) * (au - x)) / area;
          const kc = 1 - ka - kb;
          if (ka < 0 || kb < 0 || kc < 0) continue;
          // The face looks along +axis where the ray leaves the solid.
          const line = (crossings[i + j * nu] ??= []);
          line.push(ka * p[a + axis]! + kb * p[b + axis]! + kc * p[c + axis]!, area * outwards > 0 ? -1 : 1);
        }
    }
    for (let j = 0; j < nw; j++)
      for (let i = 0; i < nu; i++) {
        const line = crossings[i + j * nu];
        if (!line) continue;
        const order = Array.from({ length: line.length / 2 }, (_, k) => k).sort((a, b) => line[2 * a]! - line[2 * b]!);
        const base = i * stride[u]! + j * stride[w]!;
        let depth = 0;
        for (let k = 0; k + 1 < order.length; k++) {
          depth += line[2 * order[k]! + 1]!;
          if (depth < 1) continue;
          const from = Math.max(0, Math.ceil((line[2 * order[k]!]! - lo[axis]!) / h));
          const to = Math.min(n[axis]! - 1, Math.floor((line[2 * order[k + 1]!]! - lo[axis]!) / h));
          for (let q = from; q <= to; q++) votes[base + q * stride[axis]!]!++;
        }
      }
  }
  return votes.map((v) => (v > 1 ? 1 : 0));
}

/** The point of a triangle nearest to p (Ericson, Real-Time Collision Detection, 5.1.5), left in `_near`. */
const _near = new Float64Array(3);
function nearestOnTriangle(p: Triangles['positions'], a: number, b: number, c: number, x: number, y: number, z: number): number {
  const [ax, ay, az] = [p[a]!, p[a + 1]!, p[a + 2]!];
  const [abx, aby, abz] = [p[b]! - ax, p[b + 1]! - ay, p[b + 2]! - az];
  const [acx, acy, acz] = [p[c]! - ax, p[c + 1]! - ay, p[c + 2]! - az];
  const [apx, apy, apz] = [x - ax, y - ay, z - az];
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  let [v, w] = [0, 0];
  if (d1 > 0 || d2 > 0) {
    const ab2 = abx * abx + aby * aby + abz * abz;
    const ac2 = acx * acx + acy * acy + acz * acz;
    const abac = abx * acx + aby * acy + abz * acz;
    const [d3, d4] = [d1 - ab2, d2 - abac];
    const [d5, d6] = [d1 - abac, d2 - ac2];
    const vc = d1 * d4 - d3 * d2;
    const vb = d5 * d2 - d1 * d6;
    const va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) v = 1;
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3 || 1);
    else if (d6 >= 0 && d5 <= d6) w = 1;
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6 || 1);
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      w = (d4 - d3) / (d4 - d3 + d5 - d6 || 1);
      v = 1 - w;
    } else {
      const all = va + vb + vc || 1;
      v = vb / all;
      w = vc / all;
    }
  }
  _near[0] = ax + v * abx + w * acx;
  _near[1] = ay + v * aby + w * acy;
  _near[2] = az + v * abz + w * acz;
  return Math.hypot(x - _near[0], y - _near[1], z - _near[2]);
}

/**
 * Distance to a mesh with an inside: near the surface to its triangles; from
 * there on, to the points of the surface found nearby.
 */
export function distanceField(grid: Grid, mesh: Triangles, inside: Uint8Array): Field {
  const { h, lo, n, size } = grid;
  const { positions: p, indices: t } = mesh;
  const reach = 1.5 * h;
  const near = new Float32Array(size).fill(Infinity);
  const point = new Float32Array(3 * size);
  for (let f = 0; f < t.length; f += 3) {
    const [a, b, c] = [3 * t[f]!, 3 * t[f + 1]!, 3 * t[f + 2]!];
    const from = [0, 0, 0];
    const to = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      from[k] = Math.max(0, Math.ceil((Math.min(p[a + k]!, p[b + k]!, p[c + k]!) - reach - lo[k]!) / h));
      to[k] = Math.min(n[k]! - 1, Math.floor((Math.max(p[a + k]!, p[b + k]!, p[c + k]!) + reach - lo[k]!) / h));
    }
    for (let k = from[2]!; k <= to[2]!; k++)
      for (let j = from[1]!; j <= to[1]!; j++)
        for (let i = from[0]!; i <= to[0]!; i++) {
          const q = grid.index(i, j, k);
          const d = nearestOnTriangle(p, a, b, c, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
          if (d >= near[q]!) continue;
          near[q] = d;
          point.set(_near, 3 * q);
        }
  }
  const source = nearestSource(grid, (q) => near[q]! <= reach);
  const out = new Float32Array(size);
  const beside = [0, 1, -1, grid.index(0, 1, 0), -grid.index(0, 1, 0), grid.index(0, 0, 1), -grid.index(0, 0, 1)];
  let q = 0;
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++, q++) {
        let d = near[q]!;
        if (d > reach) {
          const [x, y, z] = [lo[0] + i * h, lo[1] + j * h, lo[2] + k * h];
          d = Infinity;
          for (const step of beside) {
            const s = source[q + step];
            if (s === undefined || s < 0) continue;
            const e = Math.hypot(x - point[3 * s]!, y - point[3 * s + 1]!, z - point[3 * s + 2]!);
            if (e < d) d = e;
          }
        }
        out[q] = inside[q] ? -d : d;
      }
  return out;
}

/** For every voxel, the nearest of those where `is` holds (exact, Felzenszwalb and Huttenlocher); −1 without any. */
export function nearestSource(grid: Grid, is: (q: number) => boolean): Int32Array {
  const { n, size } = grid;
  const FAR = 1e12;
  const f = new Float32Array(size);
  const source = new Int32Array(size);
  for (let q = 0; q < size; q++) {
    const s = is(q);
    f[q] = s ? 0 : FAR;
    source[q] = s ? q : -1;
  }
  const strides = [1, grid.index(0, 1, 0), grid.index(0, 0, 1)];
  const longest = Math.max(...n);
  const line = new Float64Array(longest);
  const from = new Int32Array(longest);
  const v = new Int32Array(longest);
  const z = new Float64Array(longest + 1);
  for (let axis = 0; axis < 3; axis++) {
    const len = n[axis]!;
    const step = strides[axis]!;
    const [u, w] = [0, 1, 2].filter((a) => a !== axis) as [number, number];
    for (let b = 0; b < n[w]!; b++)
      for (let a = 0; a < n[u]!; a++) {
        const base = a * strides[u]! + b * strides[w]!;
        let k = -1;
        for (let q = 0; q < len; q++) {
          line[q] = f[base + q * step]!;
          from[q] = source[base + q * step]!;
          if (from[q]! < 0) continue;
          let s = -Infinity;
          while (k >= 0) {
            s = (line[q]! + q * q - (line[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
            if (s > z[k]!) break;
            k--;
          }
          k++;
          v[k] = q;
          z[k] = k === 0 ? -Infinity : s;
          z[k + 1] = Infinity;
        }
        if (k < 0) continue;
        let m = 0;
        for (let q = 0; q < len; q++) {
          while (z[m + 1]! < q) m++;
          f[base + q * step] = (q - v[m]!) * (q - v[m]!) + line[v[m]!]!;
          source[base + q * step] = from[v[m]!]!;
        }
      }
  }
  return source;
}

/* --------------------------------------------------------- between fields */

/** Union of two solids that melt into each other over a width k, which may change from place to place. */
export function melt(a: Field, b: Field, k: number | Field): Field {
  const out = new Float32Array(a.length);
  const fixed = typeof k === 'number' ? k : 0;
  for (let i = 0; i < out.length; i++) {
    const width = typeof k === 'number' ? fixed : k[i]!;
    const h = Math.max(0, width - Math.abs(a[i]! - b[i]!)) / (width || 1);
    out[i] = Math.min(a[i]!, b[i]!) - (h * h * width) / 4;
  }
  return out;
}

export const combine = (f: (...x: number[]) => number, ...fields: Field[]): Field => {
  const out = new Float32Array(fields[0]!.length);
  const x = new Array<number>(fields.length);
  for (let i = 0; i < out.length; i++) {
    for (let k = 0; k < fields.length; k++) x[k] = fields[k]![i]!;
    out[i] = f(...x);
  }
  return out;
};
export const both = (a: Field, b: Field) => combine(Math.min, a, b);

/* ------------------------------------------------------------- to a mesh */

/** The surface where a field is zero (naive surface nets): one vertex per voxel it goes through. */
export function surfaceOf(grid: Grid, field: Field, keep?: (q: number) => boolean): Mesh {
  const [nx, ny, nz] = grid.n;
  const { h, lo } = grid;
  const at = new Int32Array(grid.size).fill(-1);
  const positions: number[] = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1] as const);
  const step = corners.map(([i, j, k]) => grid.index(i, j, k));
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const q = grid.index(i, j, k);
        const first = field[q]! < 0;
        let same = true;
        for (let c = 1; c < 8 && same; c++) same = field[q + step[c]!]! < 0 === first;
        if (same || (keep && !keep(q))) continue;
        let [x, y, z, n] = [0, 0, 0, 0];
        for (const [a, b] of edges) {
          const u = field[q + step[a]!]!;
          const v = field[q + step[b]!]!;
          if (u < 0 === v < 0) continue;
          const s = u / (u - v);
          const [ca, cb] = [corners[a]!, corners[b]!];
          x += ca[0] + (cb[0] - ca[0]) * s;
          y += ca[1] + (cb[1] - ca[1]) * s;
          z += ca[2] + (cb[2] - ca[2]) * s;
          n++;
        }
        at[q] = positions.length / 3;
        positions.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
      }
  const indices: number[] = [];
  const strides = [1, grid.index(0, 1, 0), grid.index(0, 0, 1)];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const q = grid.index(i, j, k);
        const s = field[q]! < 0;
        for (let axis = 0; axis < 3; axis++) {
          if (s === field[q + strides[axis]!]! < 0) continue;
          const [u, v] = [strides[(axis + 1) % 3]!, strides[(axis + 2) % 3]!];
          const [a, b, c, d] = [at[q]!, at[q - u]!, at[q - u - v]!, at[q - v]!];
          if (a < 0 || b < 0 || c < 0 || d < 0) continue;
          if (s) indices.push(a, b, c, a, c, d);
          else indices.push(a, c, b, a, d, c);
        }
      }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

/** Direction in which a field grows, at the vertices of a mesh. */
export function normalsFrom(grid: Grid, field: Field, m: Mesh): Float32Array {
  const out = new Float32Array(m.positions.length);
  for (let i = 0; i < out.length; i += 3) {
    const g = grid.gradient(field, [m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!]);
    const l = norm(g) || 1;
    for (let k = 0; k < 3; k++) out[i + k] = g[k]! / l;
  }
  return out;
}

/** Moves the vertices onto the surface where the field is zero. */
export function snap(grid: Grid, field: Field, m: Mesh, steps = 3): Mesh {
  const positions = Float32Array.from(m.positions);
  for (let i = 0; i < positions.length; i += 3) {
    const p = grid.project(field, [positions[i]!, positions[i + 1]!, positions[i + 2]!], 0, steps);
    for (let k = 0; k < 3; k++) positions[i + k] = p[k]!;
  }
  return { positions, indices: m.indices };
}
