/**
 * Displacements given on a coarse lattice and smooth in between (uniform
 * cubic B-splines). Model frame, centimetres.
 */

export interface LatticeShape {
  /** Place of the first control point. */
  lo: readonly [number, number, number];
  /** Distance between control points. */
  step: number;
  n: readonly [number, number, number];
}

export const sizeOf = ({ n }: LatticeShape) => n[0] * n[1] * n[2];

/** Weights of the four control points around t, 0 to 1, between the second and the third. */
export function weights(t: number, out: Float64Array, at = 0) {
  const s = 1 - t;
  out[at] = (s * s * s) / 6;
  out[at + 1] = (3 * t * t * t - 6 * t * t + 4) / 6;
  out[at + 2] = (3 * s * s * s - 6 * s * s + 4) / 6;
  out[at + 3] = (t * t * t) / 6;
}

/** How the weights change along t. */
export function slopes(t: number, out: Float64Array, at = 0) {
  const s = 1 - t;
  out[at] = (-s * s) / 2;
  out[at + 1] = (3 * t * t - 4 * t) / 2;
  out[at + 2] = (4 * s - 3 * s * s) / 2;
  out[at + 3] = (t * t) / 2;
}

/** Values on a regular grid, read between its points with straight lines. */
export interface Samples {
  lo: readonly [number, number, number];
  step: number;
  n: readonly [number, number, number];
  /** Numbers for each point of the grid, one point after the other, x first. */
  width: number;
  values: Float32Array;
}

/**
 * The lattice worked out on a finer grid, `parts` steps for each of its own:
 * reading it is then much cheaper, and close enough between smooth values.
 */
export function refine(lattice: LatticeShape, values: ArrayLike<number>, width: number, parts = 2): Samples {
  let { n } = lattice;
  let current = Float32Array.from(values);
  const w = new Float64Array(4);
  for (let axis = 0; axis < 3; axis++) {
    const longer = (n[axis]! - 3) * parts + 1;
    const m = n.map((x, k) => (k === axis ? longer : x)) as [number, number, number];
    const next = new Float32Array(m[0] * m[1] * m[2] * width);
    const strideOf = (d: readonly number[]) => [width, width * d[0]!, width * d[0]! * d[1]!];
    const [from, to] = [strideOf(n), strideOf(m)];
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (let i = 0; i < longer; i++) {
      const cell = Math.min(n[axis]! - 4, Math.floor(i / parts));
      weights(i / parts - cell, w);
      for (let b = 0; b < n[v]!; b++)
        for (let a = 0; a < n[u]!; a++) {
          const source = cell * from[axis]! + a * from[u]! + b * from[v]!;
          const target = i * to[axis]! + a * to[u]! + b * to[v]!;
          for (let c = 0; c < width; c++) {
            let sum = 0;
            for (let k = 0; k < 4; k++) sum += w[k]! * current[source + k * from[axis]! + c]!;
            next[target + c] = sum;
          }
        }
    }
    n = m;
    current = next;
  }
  const { lo, step } = lattice;
  // The first control point only matters for what comes after the second.
  return { lo: [lo[0] + step, lo[1] + step, lo[2] + step], step: step / parts, n, width, values: current };
}

/**
 * Values at a place and, when asked, how they change along x, y and z
 * (`width` numbers for each). Outside the grid: as at its border.
 */
export function read(s: Samples, x: number, y: number, z: number, out: Float64Array | Float32Array, slope?: Float64Array) {
  const { lo, step, n, width, values } = s;
  const place = (p: number, k: number) => Math.min(n[k]! - 1.0001, Math.max(0, (p - lo[k]!) / step));
  const [gx, gy, gz] = [place(x, 0), place(y, 1), place(z, 2)];
  const [i, j, k] = [Math.floor(gx), Math.floor(gy), Math.floor(gz)];
  const [u, v, w] = [gx - i, gy - j, gz - k];
  const [dx, dy, dz] = [width, width * n[0], width * n[0] * n[1]];
  const o = i * dx + j * dy + k * dz;
  for (let c = 0; c < width; c++) {
    const a = o + c;
    const [v000, v100, v010, v110] = [values[a]!, values[a + dx]!, values[a + dy]!, values[a + dx + dy]!];
    const [v001, v101, v011, v111] = [values[a + dz]!, values[a + dx + dz]!, values[a + dy + dz]!, values[a + dx + dy + dz]!];
    const [e00, e10, e01, e11] = [v000 + (v100 - v000) * u, v010 + (v110 - v010) * u, v001 + (v101 - v001) * u, v011 + (v111 - v011) * u];
    const [f0, f1] = [e00 + (e10 - e00) * v, e01 + (e11 - e01) * v];
    out[c] = f0 + (f1 - f0) * w;
    if (!slope) continue;
    slope[c] =
      (((v100 - v000) * (1 - v) + (v110 - v010) * v) * (1 - w) + ((v101 - v001) * (1 - v) + (v111 - v011) * v) * w) / step;
    slope[width + c] = ((e10 - e00) * (1 - w) + (e11 - e01) * w) / step;
    slope[2 * width + c] = (f1 - f0) / step;
  }
}
