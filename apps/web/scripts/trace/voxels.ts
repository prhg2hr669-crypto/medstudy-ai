/**
 * Distances inside and around the heart, on a regular grid: what a ray cannot
 * give (how far a point is from each wall, where the groove between two walls
 * runs, which space is enclosed). Model frame, centimetres.
 */

export type Vec = [number, number, number];

export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const unit = (a: Vec): Vec => scale(a, 1 / (norm(a) || 1));
export const lerp = (a: Vec, b: Vec, t: number): Vec => add(a, sub(b, a), t);

export interface Triangles {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

export class Grid {
  readonly n: Vec;
  readonly size: number;
  private readonly sy: number;
  private readonly sz: number;

  constructor(
    readonly lo: Vec,
    hi: Vec,
    /** Side of a voxel, cm. */
    readonly h: number,
  ) {
    this.n = [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / h) + 1) as Vec;
    this.sy = this.n[0];
    this.sz = this.n[0] * this.n[1];
    this.size = this.sz * this.n[2];
  }

  index(i: number, j: number, k: number) {
    return i + j * this.sy + k * this.sz;
  }

  at(index: number): Vec {
    const k = Math.floor(index / this.sz);
    const j = Math.floor((index - k * this.sz) / this.sy);
    const i = index - k * this.sz - j * this.sy;
    return [this.lo[0] + i * this.h, this.lo[1] + j * this.h, this.lo[2] + k * this.h];
  }

  nearest(p: Vec): number {
    const c = [0, 1, 2].map((a) =>
      Math.min(this.n[a]! - 1, Math.max(0, Math.round((p[a]! - this.lo[a]!) / this.h))),
    ) as Vec;
    return this.index(...c);
  }

  /** Offsets to the 26 neighbours with their length, cm. Valid away from the border. */
  neighbours(): { step: number; length: number }[] {
    const out: { step: number; length: number }[] = [];
    for (let k = -1; k <= 1; k++)
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++)
          if (i || j || k) out.push({ step: this.index(i, j, k), length: this.h * Math.hypot(i, j, k) });
    return out;
  }

  /** Voxels inside a closed surface, by counting crossings along x. */
  solid(mesh: Triangles): Uint8Array {
    const { positions: p, indices: t } = mesh;
    const [nx, ny, nz] = this.n;
    const { lo, h } = this;
    // A ray through an edge would count twice: rays are moved off the lattice by less than a micron.
    const ey = 1.7e-5;
    const ez = 2.3e-5;
    const hits: number[][] = Array.from({ length: ny * nz }, () => []);
    for (let f = 0; f < t.length; f += 3) {
      const [a, b, c] = [t[f]! * 3, t[f + 1]! * 3, t[f + 2]! * 3];
      const [ay, az, by, bz, cy, cz] = [p[a + 1]!, p[a + 2]!, p[b + 1]!, p[b + 2]!, p[c + 1]!, p[c + 2]!];
      const area = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
      if (Math.abs(area) < 1e-12) continue;
      const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - lo[1] - ey) / h));
      const j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - lo[1] - ey) / h));
      const k0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - lo[2] - ez) / h));
      const k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - lo[2] - ez) / h));
      for (let k = k0; k <= k1; k++)
        for (let j = j0; j <= j1; j++) {
          const y = lo[1] + j * h + ey;
          const z = lo[2] + k * h + ez;
          const u = ((by - y) * (cz - z) - (bz - z) * (cy - y)) / area;
          const v = ((cy - y) * (az - z) - (cz - z) * (ay - y)) / area;
          const w = 1 - u - v;
          if (u < 0 || v < 0 || w < 0) continue;
          hits[j + k * ny]!.push(u * p[a]! + v * p[b]! + w * p[c]!);
        }
    }
    const out = new Uint8Array(this.size);
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++) {
        const xs = hits[j + k * ny]!.sort((a, b) => a - b);
        for (let s = 0; s + 1 < xs.length; s += 2) {
          const i0 = Math.max(0, Math.ceil((xs[s]! - lo[0]) / h));
          const i1 = Math.min(nx - 1, Math.floor((xs[s + 1]! - lo[0]) / h));
          for (let i = i0; i <= i1; i++) out[this.index(i, j, k)] = 1;
        }
      }
    return out;
  }

  /** Voxels that a surface goes through: also a sheet too thin to have an inside here. */
  shell(mesh: Triangles): Uint8Array {
    const out = new Uint8Array(this.size);
    const { positions: p, indices: t } = mesh;
    const corner = (i: number): Vec => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
    for (let f = 0; f < t.length; f += 3) {
      const [a, b, c] = [corner(t[f]!), corner(t[f + 1]!), corner(t[f + 2]!)];
      const n = Math.max(1, Math.ceil((2 * Math.max(dist(a, b), dist(b, c), dist(a, c))) / this.h));
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) out[this.nearest(add(add(scale(a, 1 - (i + j) / n), b, i / n), c, j / n))] = 1;
    }
    return out;
  }

  /** Adds the tube around a line, with a radius that may change along it. */
  addTube(set: Uint8Array, line: Vec[], radius: (u: number) => number) {
    const { h, lo, n } = this;
    for (let s = 0; s < line.length; s++) {
      const c = line[s]!;
      const r = radius(s / (line.length - 1));
      const from = [0, 1, 2].map((a) => Math.max(0, Math.floor((c[a]! - r - lo[a]!) / h)));
      const to = [0, 1, 2].map((a) => Math.min(n[a]! - 1, Math.ceil((c[a]! + r - lo[a]!) / h)));
      for (let k = from[2]!; k <= to[2]!; k++)
        for (let j = from[1]!; j <= to[1]!; j++)
          for (let i = from[0]!; i <= to[0]!; i++)
            if (Math.hypot(lo[0] + i * h - c[0], lo[1] + j * h - c[1], lo[2] + k * h - c[2]) <= r)
              set[this.index(i, j, k)] = 1;
    }
  }

  /** Distance from every voxel to the nearest one of the set, cm (Felzenszwalb and Huttenlocher, exact). */
  distanceTo(set: Uint8Array): Float32Array {
    const { n, h } = this;
    const INF = 1e20;
    const out = new Float32Array(this.size);
    for (let i = 0; i < this.size; i++) out[i] = set[i] ? 0 : INF;
    const longest = Math.max(...n);
    const f = new Float64Array(longest);
    const v = new Int32Array(longest);
    const z = new Float64Array(longest + 1);
    const strides = [1, this.sy, this.sz];
    for (let axis = 0; axis < 3; axis++) {
      const len = n[axis]!;
      const step = strides[axis]!;
      const [u, w] = [0, 1, 2].filter((a) => a !== axis) as [number, number];
      for (let b = 0; b < n[w]!; b++)
        for (let a = 0; a < n[u]!; a++) {
          const base = a * strides[u]! + b * strides[w]!;
          for (let q = 0; q < len; q++) f[q] = out[base + q * step]!;
          let k = 0;
          v[0] = 0;
          z[0] = -INF;
          z[1] = INF;
          for (let q = 1; q < len; q++) {
            let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
            while (s <= z[k]!) {
              k--;
              s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
            }
            k++;
            v[k] = q;
            z[k] = s;
            z[k + 1] = INF;
          }
          k = 0;
          for (let q = 0; q < len; q++) {
            while (z[k + 1]! < q) k++;
            out[base + q * step] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!;
          }
        }
    }
    for (let i = 0; i < this.size; i++) out[i] = Math.sqrt(out[i]!) * h;
    return out;
  }

  /** Distance to the surface of the set: negative inside. */
  signed(set: Uint8Array): Float32Array {
    const outside = this.distanceTo(set);
    const inside = this.distanceTo(invert(set));
    // The surface runs between a voxel inside and one outside.
    for (let i = 0; i < this.size; i++) outside[i] = outside[i]! > 0 ? outside[i]! - this.h / 2 : this.h / 2 - inside[i]!;
    return outside;
  }

  /** Voxels reachable from a corner of the grid through those where `open` holds. */
  reach(open: (index: number) => boolean): Uint8Array {
    const seen = new Uint8Array(this.size);
    const stack = [0];
    seen[0] = 1;
    const [nx, ny, nz] = this.n;
    while (stack.length) {
      const q = stack.pop()!;
      const k = Math.floor(q / this.sz);
      const j = Math.floor((q - k * this.sz) / this.sy);
      const i = q - k * this.sz - j * this.sy;
      const go = (ok: boolean, r: number) => {
        if (ok && !seen[r] && open(r)) {
          seen[r] = 1;
          stack.push(r);
        }
      };
      go(i > 0, q - 1);
      go(i < nx - 1, q + 1);
      go(j > 0, q - this.sy);
      go(j < ny - 1, q + this.sy);
      go(k > 0, q - this.sz);
      go(k < nz - 1, q + this.sz);
    }
    return seen;
  }

  /** Gaussian blur (three passes of a box), to take the steps of the voxels out of a distance. */
  blur(field: Float32Array, sigma: number): Float32Array {
    const r = Math.max(1, Math.round((sigma / this.h) * 0.98));
    let a = Float32Array.from(field);
    const strides = [1, this.sy, this.sz];
    for (let pass = 0; pass < 3; pass++)
      for (let axis = 0; axis < 3; axis++) {
        const b = new Float32Array(this.size);
        const len = this.n[axis]!;
        const step = strides[axis]!;
        const [u, w] = [0, 1, 2].filter((x) => x !== axis) as [number, number];
        for (let y = 0; y < this.n[w]!; y++)
          for (let x = 0; x < this.n[u]!; x++) {
            const base = x * strides[u]! + y * strides[w]!;
            const get = (q: number) => a[base + Math.min(len - 1, Math.max(0, q)) * step]!;
            let sum = 0;
            for (let q = -r; q <= r; q++) sum += get(q);
            for (let q = 0; q < len; q++) {
              b[base + q * step] = sum / (2 * r + 1);
              sum += get(q + r + 1) - get(q - r);
            }
          }
        a = b;
      }
    return a;
  }

  /** Value of a field between the voxels. */
  sample(field: Float32Array, p: Vec): number {
    const { lo, h, n } = this;
    const g = [0, 1, 2].map((a) => Math.min(n[a]! - 1.001, Math.max(0, (p[a]! - lo[a]!) / h))) as Vec;
    const [i, j, k] = g.map(Math.floor) as Vec;
    const [x, y, z] = [g[0] - i, g[1] - j, g[2] - k];
    const o = this.index(i, j, k);
    const { sy, sz } = this;
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    return mix(
      mix(mix(field[o]!, field[o + 1]!, x), mix(field[o + sy]!, field[o + sy + 1]!, x), y),
      mix(mix(field[o + sz]!, field[o + sz + 1]!, x), mix(field[o + sz + sy]!, field[o + sz + sy + 1]!, x), y),
      z,
    );
  }

  /** Direction in which a field grows fastest. */
  gradient(field: Float32Array, p: Vec): Vec {
    const e = this.h;
    return [0, 1, 2].map((a) => {
      const d: Vec = [0, 0, 0];
      d[a] = e;
      return (this.sample(field, add(p, d)) - this.sample(field, sub(p, d))) / (2 * e);
    }) as Vec;
  }

  /** Moves a point to where the field has the value `level`. */
  project(field: Float32Array, p: Vec, level = 0, steps = 6): Vec {
    let q = p;
    for (let s = 0; s < steps; s++) {
      const g = this.gradient(field, q);
      const g2 = Math.max(0.05, dot(g, g));
      q = add(q, g, (level - this.sample(field, q)) / g2);
    }
    return q;
  }
}

export const invert = (set: Uint8Array) => Uint8Array.from(set, (x) => (x ? 0 : 1));
export function union(sets: Uint8Array[]): Uint8Array {
  const out = Uint8Array.from(sets[0]!);
  for (const s of sets.slice(1)) for (let i = 0; i < out.length; i++) if (s[i]) out[i] = 1;
  return out;
}

/** Cheapest path over a set of voxels: `cost` multiplies the length of the steps into a voxel. */
export function shortestPath(
  grid: Grid,
  allowed: (index: number) => boolean,
  cost: (index: number) => number,
  from: number,
  to: (index: number) => boolean,
): Vec[] | null {
  const best = new Map<number, number>([[from, 0]]);
  const previous = new Map<number, number>();
  const done = new Set<number>();
  const heap: [number, number][] = [[0, from]];
  const push = (item: [number, number]) => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (heap[parent]![0] <= heap[i]![0]) break;
      [heap[parent], heap[i]] = [heap[i]!, heap[parent]!];
      i = parent;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  const steps = grid.neighbours();
  while (heap.length) {
    const [d, q] = pop();
    if (done.has(q)) continue;
    done.add(q);
    if (to(q)) {
      const path = [q];
      while (previous.has(path[path.length - 1]!)) path.push(previous.get(path[path.length - 1]!)!);
      return path.reverse().map((i) => grid.at(i));
    }
    const here = cost(q);
    for (const { step, length } of steps) {
      const r = q + step;
      if (done.has(r) || !allowed(r)) continue;
      const next = d + length * (0.5 * (here + cost(r)));
      if (next < (best.get(r) ?? Infinity)) {
        best.set(r, next);
        previous.set(r, q);
        push([next, r]);
      }
    }
  }
  return null;
}

/** Points at equal distances along a line. */
export function resample(line: Vec[], step: number): Vec[] {
  const s = [0];
  for (let i = 1; i < line.length; i++) s.push(s[i - 1]! + dist(line[i]!, line[i - 1]!));
  const total = s[s.length - 1]!;
  const n = Math.max(2, Math.round(total / step) + 1);
  const out: Vec[] = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const u = (total * i) / (n - 1);
    while (k < line.length - 2 && s[k + 1]! < u) k++;
    const span = s[k + 1]! - s[k]! || 1;
    out.push(lerp(line[k]!, line[k + 1]!, Math.min(1, Math.max(0, (u - s[k]!) / span))));
  }
  return out;
}

export const lengthOf = (line: Vec[]) => line.slice(1).reduce((a, p, i) => a + dist(p, line[i]!), 0);

/** Smooths a line, keeping its ends. */
export function smooth(line: Vec[], sigma: number, step = 0.05): Vec[] {
  const p = resample(line, step);
  const r = Math.ceil((3 * sigma) / step);
  return p.map((point, i) => {
    if (i === 0 || i === p.length - 1) return point;
    // Shorter towards the ends, so the line still arrives where it should.
    const reach = Math.min(r, i, p.length - 1 - i);
    let sum: Vec = [0, 0, 0];
    let weight = 0;
    for (let q = -reach; q <= reach; q++) {
      const w = Math.exp(-0.5 * ((q * step) / sigma) ** 2);
      sum = add(sum, p[i + q]!, w);
      weight += w;
    }
    return scale(sum, 1 / weight);
  });
}
