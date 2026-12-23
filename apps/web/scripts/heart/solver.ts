import { slopes, weights, type LatticeShape } from '../../src/components/heart/motion/lattice';
import { add, dot, type Vec } from './voxels';

/** A displacement on a lattice from what is known of it at some places. */

/** Where a place should go. */
export interface Pull {
  at: Vec;
  to: Vec;
  weight: number;
  /** Only the part of the movement along the surface counts, which has this normal. */
  along?: Vec;
}

/**
 * Least squares on the control points, by conjugate gradients: the known
 * places near where they should go, no change of volume of the muscle, and as
 * little bending as possible.
 */
export class Solver {
  private readonly size: number;
  /** Weight of the volume of the muscle at a place, and of the bending at a control point. */
  private readonly keep = 8;
  private readonly smooth = 0.06;
  private readonly muscle: { first: number; slope: Float32Array }[];

  constructor(
    private readonly lattice: LatticeShape,
    muscle: readonly Vec[],
  ) {
    this.size = lattice.n[0] * lattice.n[1] * lattice.n[2];
    this.muscle = muscle.map((p) => {
      const { first, slope } = this.basis(p, true);
      return { first, slope: slope! };
    });
  }

  /** Weights of the 64 control points around a place, and their slopes along x, y and z. */
  private basis(p: Vec, withSlope = false) {
    const { lo, step, n } = this.lattice;
    const w = [0, 1, 2].map(() => new Float64Array(4));
    const s = [0, 1, 2].map(() => new Float64Array(4));
    const cell = [0, 1, 2].map((k) => {
      const g = (p[k]! - lo[k]!) / step - 1;
      const i = Math.min(n[k]! - 4, Math.max(0, Math.floor(g)));
      weights(g - i, w[k]!);
      slopes(g - i, s[k]!);
      return i;
    });
    const value = new Float32Array(64);
    const slope = withSlope ? new Float32Array(192) : undefined;
    for (let c = 0, k = 0; k < 4; k++)
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++, c++) {
          value[c] = w[0]![i]! * w[1]![j]! * w[2]![k]!;
          if (!slope) continue;
          slope[3 * c] = (s[0]![i]! * w[1]![j]! * w[2]![k]!) / step;
          slope[3 * c + 1] = (w[0]![i]! * s[1]![j]! * w[2]![k]!) / step;
          slope[3 * c + 2] = (w[0]![i]! * w[1]![j]! * s[2]![k]!) / step;
        }
    return { first: cell[0]! + n[0] * (cell[1]! + n[1] * cell[2]!), value, slope };
  }

  solve(pulls: readonly Pull[]) {
    const N = 3 * this.size;
    const [nx, ny, nz] = this.lattice.n;
    const offsets = Array.from({ length: 64 }, (_, c) => (c & 3) + nx * (((c >> 2) & 3) + ny * (c >> 4)));
    const known = pulls.map((p) => ({ ...p, ...this.basis(p.at) }));

    /** What the places ask of a field, back on the control points: the normal matrix times x. */
    const apply = (x: Float64Array, out: Float64Array) => {
      out.fill(0);
      for (const { first, value, weight, along } of known) {
        let [a, b, c] = [0, 0, 0];
        for (let k = 0; k < 64; k++) {
          const i = 3 * (first + offsets[k]!);
          const v = value[k]!;
          a += v * x[i]!;
          b += v * x[i + 1]!;
          c += v * x[i + 2]!;
        }
        if (along) {
          const d = a * along[0] + b * along[1] + c * along[2];
          a -= d * along[0];
          b -= d * along[1];
          c -= d * along[2];
        }
        for (let k = 0; k < 64; k++) {
          const i = 3 * (first + offsets[k]!);
          const v = weight * value[k]!;
          out[i]! += v * a;
          out[i + 1]! += v * b;
          out[i + 2]! += v * c;
        }
      }
      for (const { first, slope } of this.muscle) {
        let d = 0;
        for (let k = 0; k < 64; k++) {
          const i = 3 * (first + offsets[k]!);
          d += slope[3 * k]! * x[i]! + slope[3 * k + 1]! * x[i + 1]! + slope[3 * k + 2]! * x[i + 2]!;
        }
        d *= this.keep;
        for (let k = 0; k < 64; k++) {
          const i = 3 * (first + offsets[k]!);
          out[i]! += d * slope[3 * k]!;
          out[i + 1]! += d * slope[3 * k + 1]!;
          out[i + 2]! += d * slope[3 * k + 2]!;
        }
      }
      // Bending of the lattice along its three directions, and a little preference for no movement at all.
      const strides = [3, 3 * nx, 3 * nx * ny];
      const n = [nx, ny, nz];
      for (let axis = 0; axis < 3; axis++) {
        const s = strides[axis]!;
        for (let k = 0; k < nz; k++)
          for (let j = 0; j < ny; j++)
            for (let i = 0; i < nx; i++) {
              const at = [i, j, k][axis]!;
              if (at === 0 || at === n[axis]! - 1) continue;
              const o = 3 * (i + nx * (j + ny * k));
              for (let c = 0; c < 3; c++) {
                const e = this.smooth * (x[o + c - s]! - 2 * x[o + c]! + x[o + c + s]!);
                out[o + c - s]! += e;
                out[o + c]! -= 2 * e;
                out[o + c + s]! += e;
              }
            }
      }
      for (let i = 0; i < N; i++) out[i]! += 1e-4 * x[i]!;
    };

    const right = new Float64Array(N);
    for (const { first, value, weight, to, along } of known) {
      const t = along ? add(to, along, -dot(to, along)) : to;
      for (let k = 0; k < 64; k++) for (let c = 0; c < 3; c++) right[3 * (first + offsets[k]!) + c]! += weight * value[k]! * t[c]!;
    }
    // Control points differ a lot in how much depends on them: each is weighed by that.
    const ease = new Float64Array(N).fill(18 * this.smooth + 1e-4);
    for (const { first, value, weight } of known)
      for (let k = 0; k < 64; k++) for (let c = 0; c < 3; c++) ease[3 * (first + offsets[k]!) + c]! += weight * value[k]! * value[k]!;
    for (const { first, slope } of this.muscle)
      for (let k = 0; k < 64; k++) for (let c = 0; c < 3; c++) ease[3 * (first + offsets[k]!) + c]! += this.keep * slope[3 * k + c]! ** 2;
    for (let i = 0; i < N; i++) ease[i] = 1 / ease[i]!;

    const x = new Float64Array(N);
    const r = Float64Array.from(right);
    const z = r.map((e, i) => e * ease[i]!);
    const p = Float64Array.from(z);
    const q = new Float64Array(N);
    const product = (a: Float64Array, b: Float64Array) => {
      let s = 0;
      for (let i = 0; i < N; i++) s += a[i]! * b[i]!;
      return s;
    };
    let rho = product(r, z);
    const goal = 1e-6 * rho;
    let rounds = 0;
    for (; rounds < 1500 && rho > goal; rounds++) {
      apply(p, q);
      const step = rho / product(p, q);
      for (let i = 0; i < N; i++) {
        x[i]! += step * p[i]!;
        r[i]! -= step * q[i]!;
        z[i] = r[i]! * ease[i]!;
      }
      const next = product(r, z);
      const beta = next / rho;
      rho = next;
      for (let i = 0; i < N; i++) p[i] = z[i]! + beta * p[i]!;
    }
    let [sum, all] = [0, 0];
    for (const { first, value, weight, to, along } of known) {
      const e: Vec = [-to[0], -to[1], -to[2]];
      for (let k = 0; k < 64; k++) for (let c = 0; c < 3; c++) e[c]! += value[k]! * x[3 * (first + offsets[k]!) + c]!;
      const d = along ? add(e, along, -dot(e, along)) : e;
      sum += weight * dot(d, d);
      all += weight;
    }
    return { values: Float32Array.from(x), rounds, misfit: Math.sqrt(sum / all) };
  }
}

/** Displacement and its slopes at a place, for the four modes: `d[mode][axis]`, `g[mode][axis][along]`. */
export function displacementAt(lattice: LatticeShape, modes: readonly ArrayLike<number>[], p: Vec) {
  const { lo, step, n } = lattice;
  const w = [0, 1, 2].map(() => new Float64Array(4));
  const s = [0, 1, 2].map(() => new Float64Array(4));
  const cell = [0, 1, 2].map((k) => {
    const g = (p[k]! - lo[k]!) / step - 1;
    const i = Math.min(n[k]! - 4, Math.max(0, Math.floor(g)));
    weights(g - i, w[k]!);
    slopes(g - i, s[k]!);
    return i;
  });
  const d = modes.map(() => [0, 0, 0] as Vec);
  const g = modes.map(() => [[0, 0, 0], [0, 0, 0], [0, 0, 0]] as [Vec, Vec, Vec]);
  for (let k = 0; k < 4; k++)
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 4; i++) {
        const o = 3 * (cell[0]! + i + n[0] * (cell[1]! + j + n[1] * (cell[2]! + k)));
        const v = w[0]![i]! * w[1]![j]! * w[2]![k]!;
        const [gx, gy, gz] = [
          (s[0]![i]! * w[1]![j]! * w[2]![k]!) / step,
          (w[0]![i]! * s[1]![j]! * w[2]![k]!) / step,
          (w[0]![i]! * w[1]![j]! * s[2]![k]!) / step,
        ];
        modes.forEach((m, c) => {
          for (let a = 0; a < 3; a++) {
            const x = m[o + a]!;
            d[c]![a]! += v * x;
            g[c]![a]![0] += gx * x;
            g[c]![a]![1] += gy * x;
            g[c]![a]![2] += gz * x;
          }
        });
      }
  return { d, g };
}
