import type { Grid, Vec } from './voxels';

/**
 * The way of the blood through a cavity: the lines of an ideal fluid that
 * enters at some openings and leaves at others, with a given share of the flow
 * through each. No flow crosses a wall, so the lines never do: they spread in
 * the chambers and close up in the valves.
 */

export interface Streamline {
  points: Vec[];
  /** Time to get there with a flow of 1 mL/s, s: the volume that lies behind, cm³. */
  time: number[];
  /** Opening where it leaves, as an index of the list. */
  exit: number;
}

export interface Opening {
  voxels: number[];
  /** Part of the flow, 0–1. */
  share: number;
}

export class PotentialFlow {
  private readonly phi: Float64Array;
  /** Index of the unknown of each voxel, -1 outside. */
  private readonly unknown: Int32Array;
  private readonly strides: Vec;
  /** Opening each voxel leaves by, -1 for none. */
  private readonly exits: Int8Array;

  constructor(
    private readonly grid: Grid,
    open: Uint8Array,
    inlets: Opening[],
    outlets: Opening[],
  ) {
    this.strides = [1, grid.n[0], grid.n[0] * grid.n[1]];
    this.exits = new Int8Array(grid.size).fill(-1);
    outlets.forEach(({ voxels }, k) => voxels.forEach((i) => (this.exits[i] = k)));
    // Only what communicates with an exit.
    const cells = outlets.flatMap((o) => o.voxels);
    this.unknown = new Int32Array(grid.size).fill(-1);
    cells.forEach((i, k) => (this.unknown[i] = k));
    const steps = this.strides.flatMap((s) => [-s, s]);
    for (let k = 0; k < cells.length; k++)
      for (const s of steps) {
        const q = cells[k]! + s;
        if (open[q] && this.unknown[q]! < 0) {
          this.unknown[q] = cells.length;
          cells.push(q);
        }
      }
    const n = cells.length;
    const near = new Int32Array(6 * n);
    const degree = new Float64Array(n);
    for (let k = 0; k < n; k++)
      steps.forEach((s, a) => {
        const q = this.unknown[cells[k]! + s]!;
        near[6 * k + a] = q;
        if (q >= 0) degree[k]!++;
      });
    // What enters is what leaves, so the potential exists; it is known up to a constant, which moves nothing.
    const b = new Float64Array(n);
    for (const [openings, way] of [[inlets, 1], [outlets, -1]] as const)
      for (const { voxels, share } of openings) {
        const inside = voxels.map((i) => this.unknown[i]!).filter((k) => k >= 0);
        if (inside.length < voxels.length / 2) throw new Error('an inlet does not reach the outlets');
        for (const k of inside) b[k]! += (way * share) / inside.length;
      }
    this.phi = solve(n, near, degree, b);
  }

  private value(i: number) {
    const k = this.unknown[i]!;
    return k < 0 ? NaN : this.phi[k]!;
  }

  /**
   * Follows the fluid from a point to the exit. Inside a voxel each component of the velocity changes linearly
   * between two opposite faces, so the way through it has an exact solution (Pollock, Ground Water 1988;26:743)
   * and never crosses a wall.
   */
  line(start: Vec): Streamline | null {
    const { grid, strides } = this;
    const g = [0, 1, 2].map((a) => (start[a]! - grid.lo[a]!) / grid.h) as Vec;
    const c = g.map(Math.round) as Vec;
    let cell = grid.index(...c);
    // From -0.5 to 0.5 across the voxel.
    const x = g.map((v, a) => v - c[a]!) as Vec;
    const out: Streamline = { points: [], time: [], exit: -1 };
    let time = 0;
    for (let n = 0; n < 5000; n++) {
      const here = this.value(cell);
      if (Number.isNaN(here)) return null;
      const growth: number[] = [];
      const speed: number[] = [];
      let leave = Infinity;
      let through = -1;
      for (let a = 0; a < 3; a++) {
        const before = this.value(cell - strides[a]!);
        const after = this.value(cell + strides[a]!);
        const low = Number.isNaN(before) ? 0 : before - here;
        const high = Number.isNaN(after) ? 0 : here - after;
        const k = high - low;
        const v = low + k * (x[a]! + 0.5);
        growth.push(k);
        speed.push(v);
        const exit = v > 0 ? high : low;
        // Against a face without flow in this direction the fluid slows down and never arrives.
        if (v === 0 || exit * v <= 0) continue;
        const dt = Math.abs(k) < 1e-9 * Math.abs(v) ? ((v > 0 ? 0.5 : -0.5) - x[a]!) / v : Math.log(exit / v) / k;
        if (dt < leave) {
          leave = dt;
          through = a;
        }
      }
      out.points.push(grid.at(cell).map((v, a) => v + x[a]! * grid.h) as Vec);
      out.time.push(time);
      if (this.exits[cell]! >= 0) return { ...out, exit: this.exits[cell]! };
      if (through < 0) return null;
      for (let a = 0; a < 3; a++) {
        const k = growth[a]!;
        const v = speed[a]!;
        const moved = Math.abs(k) < 1e-9 * Math.abs(v) ? v * leave : (v * Math.expm1(k * leave)) / k || 0;
        x[a] = Math.min(0.5, Math.max(-0.5, x[a]! + moved));
      }
      const forward = speed[through]! > 0;
      cell += forward ? strides[through]! : -strides[through]!;
      x[through] = forward ? -0.5 : 0.5;
      time += leave * grid.h ** 3;
    }
    return null;
  }
}

/** Conjugate gradients for the potential: what enters each voxel leaves it. */
function solve(n: number, near: Int32Array, degree: Float64Array, b: Float64Array): Float64Array {
  const x = new Float64Array(n);
  const r = new Float64Array(n);
  const p = new Float64Array(n);
  const ap = new Float64Array(n);
  for (let k = 0; k < n; k++) r[k] = b[k]!;
  let rz = 0;
  for (let k = 0; k < n; k++) {
    p[k] = r[k]! / (degree[k]! || 1);
    rz += r[k]! * p[k]!;
  }
  const first = rz;
  for (let round = 0; round < 4000 && rz > first * 1e-14; round++) {
    let pap = 0;
    for (let k = 0; k < n; k++) {
      let sum = degree[k]! * p[k]!;
      for (let a = 6 * k; a < 6 * k + 6; a++) {
        const q = near[a]!;
        if (q >= 0) sum -= p[q]!;
      }
      ap[k] = sum;
      pap += sum * p[k]!;
    }
    const alpha = rz / pap;
    let next = 0;
    for (let k = 0; k < n; k++) {
      x[k]! += alpha * p[k]!;
      r[k]! -= alpha * ap[k]!;
      next += (r[k]! * r[k]!) / (degree[k]! || 1);
    }
    const beta = next / rz;
    rz = next;
    for (let k = 0; k < n; k++) p[k] = r[k]! / (degree[k]! || 1) + beta * p[k]!;
  }
  return x;
}
