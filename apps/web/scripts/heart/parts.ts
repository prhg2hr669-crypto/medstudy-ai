import { MeshoptSimplifier } from 'meshoptimizer';
import { add, dist, dot, lerp, sub, unit, type Grid, type Vec } from './voxels';
import { combine, normalsFrom, snap, surfaceOf, type Field } from './field';
import { pointAt, type Mesh } from './mesh';
import { ENDS, SINOTUBULAR, THICKNESS } from './plan';
import type { Store } from './store';
import { cutOff, nearAxis, smoothstep, wallOf } from './tissue';

/**
 * From one piece of tissue to the structures of the lesson. The surface is
 * made lighter first, as a whole, and divided after: neighbours share the
 * points of their border, so no crack shows between them. Where one is taken
 * away, the wall it left open is closed by a seam: the face between the two
 * inside the tissue.
 */

/** Structures the tissue is divided into; the papillary muscles of each side are told apart later. */
export const PARTS = [
  'left_ventricle',
  'right_ventricle',
  'interventricular_septum',
  'left_atrium',
  'right_atrium',
  'aorta',
  'pulmonary_trunk',
  'superior_vena_cava',
  'inferior_vena_cava',
  'pulmonary_veins',
  'papillary-left',
  'papillary-right',
] as const;
export type Part = (typeof PARTS)[number];

/**
 * How little each place belongs to each part: a place is of the part with the
 * lowest value, and borders are smooth. About centimetres near a border.
 */
export function partFields(store: Store): Field[] {
  const { grid } = store;
  const load = (id: string) => store.load(id);
  const aorta = combine(Math.min, load('ao-wall'), load('root-wall'));
  const cava = load('svc-wall');
  // Above the heart the veins give way to the arteries they touch (solids.ts).
  const layer = grid.index(0, 1, 0);
  for (let q = 0; q < cava.length; q++)
    if (grid.lo[1] + (Math.floor(q / layer) % grid.n[1]) * grid.h > 7) cava[q] = Math.max(cava[q]!, 0.02 - aorta[q]!);
  const vessels: Record<string, Field> = { ao: aorta, pt: load('pt-wall'), svc: cava, ivc: load('ivc-wall'), pv: load('pv-wall') };
  // In the atlas a vein goes on beyond its cut, over arteries that go further.
  for (const end of EVERY_END) cutOff(grid, vessels[end.of]!, end, (end.longer ?? 0) + 0.1);
  const parts = [
    load('lv'),
    load('rv'),
    load('sep'),
    load('la'),
    wallOf(load('ra'), THICKNESS.ra),
    vessels.ao!,
    vessels.pt!,
    vessels.svc!,
    vessels.ivc!,
    vessels.pv!,
    load('papillary-left'),
    load('papillary-right'),
  ];
  const lined = parts.map((_, p) => LINING.findIndex((ids) => ids.includes(p)));
  const claims = wallClaims(store, parts);
  for (const { q, less } of claims) parts.forEach((f, p) => (f[q]! += less[lined[p]!] ?? 0));
  smoothBorders(grid, load('tissue'), parts);
  // Again, for the thinnest walls. A part with no tissue near must not get them because those at the wall are even.
  for (const { q, heir, less } of claims) {
    const most = Math.max(...less);
    parts.forEach((f, p) => {
      if (p !== heir) f[q]! += f[q]! < ABSENT ? (less[lined[p]!] ?? 0) : most;
    });
  }
  return parts;
}

/** Steps to the voxels within `r` voxels, with their length in voxels. */
function ball(grid: Grid, r: number): { step: number; length: number }[] {
  const out: { step: number; length: number }[] = [];
  const m = Math.floor(r);
  for (let k = -m; k <= m; k++)
    for (let j = -m; j <= m; j++)
      for (let i = -m; i <= m; i++) {
        const length = Math.hypot(i, j, k);
        if (length <= r) out.push({ step: grid.index(i, j, k), length });
      }
  return out;
}

/** A place in each of the four spaces of the blood: left atrium, left ventricle with the aorta, right atrium, right ventricle with the pulmonary trunk. */
const SPACES: Vec[][] = [
  [[-1, 2, -3.5]],
  [[3, -1.5, 0.5], SINOTUBULAR, [-2.1, 4.5, -1], [-0.55, 0, -6.9]],
  [[-4, 0, 0], [-4.6, 5.5, -1.7]],
  [[0.5, -2, 2.5], [-0.2, 5, -1.5]],
];
/** The one each cut vessel opens into. */
const SPACE_OF: Record<string, number> = { pv: 0, ao: 1, svc: 2, ivc: 2, pt: 3 };
/** Thin walls that line each of them, by their place in `PARTS`. */
const LINING = ([['left_atrium', 'pulmonary_veins'], ['aorta'], ['right_atrium', 'superior_vena_cava', 'inferior_vena_cava'], ['pulmonary_trunk']] as const).map(
  (ids) => ids.map((id) => PARTS.indexOf(id)),
);
/** A place of a thin wall between two spaces: the part that lines the nearest one there, and how much less the linings of each space belong to it. */
interface Claim {
  q: number;
  heir: number;
  less: number[];
}

/**
 * Of a thin wall between two spaces of the blood each has the side that it
 * lines: the lumens are no longer exactly where the atlas has them, and a
 * vessel shown alone would have a hole.
 */
function wallClaims(store: Store, parts: readonly Field[]): Claim[] {
  const { grid } = store;
  const blood = store.load('blood');
  const [THIN, PUSH, FAR] = [0.3, 4, 0.36];
  // Past its cut a vessel is no more: the lumen goes on only to leave the end open, and lines nothing.
  // By space, how much each place is past a cut, from 0 to 1 over two voxels.
  const past = SPACES.map(() => new Float32Array(grid.size));
  for (const end of EVERY_END) {
    const { longer = 0 } = end;
    for (const { q, height } of nearAxis(grid, end, end.radius + 0.5, longer - grid.h, longer + 1.5))
      past[SPACE_OF[end.of]!]![q] = Math.min(1, (height - longer + grid.h) / (2 * grid.h));
  }
  // Spreads from all the places at once, so that the spaces meet halfway: about at the valves.
  const space = new Uint8Array(grid.size);
  let front: number[] = [];
  for (const [s, places] of [...SPACES.entries(), ...EVERY_END.map((e) => [SPACE_OF[e.of]!, [add(e.at, unit(e.out), -0.3)]] as const)])
    for (const p of places) {
      const q = grid.nearest(p);
      if (blood[q]! >= 0) throw new Error(`${p.join()} is not in the blood`);
      space[q] = s + 1;
      front.push(q);
    }
  const steps = grid.neighbours().filter(({ length }) => length < 1.1 * grid.h);
  while (front.length) {
    const next: number[] = [];
    for (const q of front)
      for (const { step } of steps) {
        const r = q + step;
        if (space[r] !== 0 || blood[r]! >= 0 || past[space[q]! - 1]![r]! > 0.75) continue;
        space[r] = space[q]!;
        next.push(r);
      }
    front = next;
  }
  const around = ball(grid, FAR / grid.h);
  const near = new Float64Array(SPACES.length);
  const claims: Claim[] = [];
  for (let q = 0; q < blood.length; q++) {
    if (blood[q]! < 0 || blood[q]! > THIN) continue;
    near.fill(FAR);
    for (const { step, length } of around) {
      const s = space[q + step];
      if (!s) continue;
      const d = length * grid.h + blood[q + step]! + FAR * past[s - 1]![q]!;
      if (d < near[s - 1]!) near[s - 1] = d;
    }
    const nearest = Math.min(...near);
    if (nearest === FAR) continue;
    const heir = LINING[near.indexOf(nearest)]!.reduce((a, p) => (parts[p]![q]! < parts[a]![q]! ? p : a));
    claims.push({ q, heir, less: Array.from(near, (d) => PUSH * (d - nearest)) });
  }
  return claims;
}

/** Difference of two parts far from their border; a part with this much has no tissue around. */
const DEEP = 0.22;
const ABSENT = DEEP - 1e-6;

/**
 * Each place goes to the part that has the most of the tissue around it: the
 * walls of the atlas cross at small angles, and there its borders are ragged.
 */
function smoothBorders(grid: Grid, tissue: Field, parts: readonly Field[]) {
  const { h } = grid;
  const NONE = 255;
  const label = new Uint8Array(grid.size).fill(NONE);
  for (let q = 0; q < label.length; q++) {
    if (tissue[q]! > 2.5 * h) continue;
    let best = 0;
    for (let p = 1; p < parts.length; p++) if (parts[p]![q]! < parts[best]![q]!) best = p;
    label[q] = best;
    for (let p = 0; p < parts.length; p++) parts[p]![q] = p === best ? 0 : DEEP;
  }
  const around = ball(grid, 3.2).map(({ step, length }) => ({ step, weight: Math.exp(-(length ** 2) / (2 * 1.4 ** 2)) }));
  const mixed = new Uint8Array(grid.size);
  const strides = [1, grid.index(0, 1, 0), grid.index(0, 0, 1)];
  for (let q = 0; q < label.length; q++)
    for (const s of strides) {
      const [a, b] = [label[q]!, label[q + s] ?? NONE];
      if (a === b || a === NONE || b === NONE) continue;
      for (const { step } of around) mixed[q + step] = 1;
    }
  const share = new Float64Array(parts.length);
  for (let q = 0; q < label.length; q++) {
    if (!mixed[q] || label[q] === NONE) continue;
    share.fill(0);
    let all = 0;
    for (const { step, weight } of around) {
      const r = q + step;
      const of = label[r] ?? NONE;
      if (of === NONE) continue;
      // Where there is no tissue the place counts nearly nothing.
      const w = weight * (0.01 + Math.min(1, Math.max(0, 0.5 - tissue[r]! / h)));
      share[of]! += w;
      all += w;
    }
    for (let p = 0; p < parts.length; p++) parts[p]![q] = DEEP * (1 - share[p]! / all);
  }
}

const EVERY_END = Object.values(ENDS).flat();
/** How far a place on the end of a cut vessel is from the plane of the cut; infinite elsewhere. */
function offCut(p: Vec): number {
  let least = Infinity;
  for (const { at, out, radius, longer = 0 } of EVERY_END) {
    const d = sub(p, at);
    const height = dot(d, unit(out));
    if (Math.hypot(...d) ** 2 - height ** 2 < (radius + 0.4) ** 2) least = Math.min(least, Math.abs(height - longer));
  }
  return least;
}

/**
 * Takes the steps of the voxels out of the rims of the cut vessels, sharper
 * than the grid can hold: each point goes towards the middle of those around
 * it, then nearly as much away from it, so that nothing shrinks (Taubin).
 */
function evenRims(m: Mesh): Mesh {
  const positions = Float32Array.from(m.positions);
  const weight = new Map<number, number>();
  for (let v = 0; v < positions.length / 3; v++) {
    const off = offCut(pointAt(m, v));
    if (off < 0.2) weight.set(v, 1 - smoothstep(0.1, 0.2, off));
  }
  const around = new Map([...weight.keys()].map((v) => [v, new Set<number>()]));
  m.indices.forEach((v, i) => {
    const f = i - (i % 3);
    for (let k = 0; k < 3; k++) if (m.indices[f + k] !== v) around.get(v)?.add(m.indices[f + k]!);
  });
  for (let round = 0; round < 12; round++)
    for (const step of [0.5, -0.53]) {
      const moved = [...around].map(([v, others]): [number, Vec] => {
        const p = pointAt({ positions, indices: m.indices }, v);
        let middle: Vec = [0, 0, 0];
        for (const o of others) middle = add(middle, pointAt({ positions, indices: m.indices }, o), 1 / others.size);
        return [v, lerp(p, middle, step * weight.get(v)!)];
      });
      for (const [v, p] of moved) positions.set(p, 3 * v);
    }
  return { positions, indices: m.indices };
}

/**
 * Surface of a solid with about `triangles` triangles, each vertex on it, denser where it bends.
 * `keep`: only the part near these places. `rims`: those of the cut vessels, lines the eye follows, are
 * evened out and keep all their points.
 */
export async function lightSurface(
  grid: Grid,
  field: Field,
  triangles: number,
  { keep, rims = false }: { keep?: (p: Vec) => boolean; rims?: boolean } = {},
): Promise<Mesh> {
  await MeshoptSimplifier.ready;
  const snapped = snap(grid, field, surfaceOf(grid, field), 3);
  const fine = rims ? evenRims(snapped) : snapped;
  const normals = normalsFrom(grid, field, fine);
  let indices = fine.indices;
  if (keep) {
    const kept = new Uint8Array(fine.positions.length / 3);
    for (let v = 0; v < kept.length; v++) kept[v] = keep(pointAt(fine, v)) ? 1 : 0;
    indices = indices.filter((_, i) => {
      const f = i - (i % 3);
      return kept[fine.indices[f]!]! + kept[fine.indices[f + 1]!]! + kept[fine.indices[f + 2]!]! > 0;
    });
  }
  const locked = rims ? Uint8Array.from({ length: fine.positions.length / 3 }, (_, v) => (offCut(pointAt(fine, v)) < 0.1 ? 1 : 0)) : null;
  const [light] = MeshoptSimplifier.simplifyWithAttributes(
    indices, fine.positions, 3, normals, 3, [0.35, 0.35, 0.35], locked, 3 * triangles, 1, ['Regularize', 'ErrorAbsolute'],
  );
  return compact({ positions: fine.positions, indices: light });
}

/** Without the vertices no face uses. */
export function compact(m: Mesh & { pin?: Float32Array }): Mesh & { pin?: Float32Array } {
  const at = new Int32Array(m.positions.length / 3).fill(-1);
  const used: number[] = [];
  const indices = m.indices.map((i) => {
    if (at[i]! < 0) at[i] = used.push(i) - 1;
    return at[i]!;
  });
  const take = (from: Float32Array) => {
    const out = new Float32Array(3 * used.length);
    used.forEach((v, i) => out.set(from.subarray(3 * v, 3 * v + 3), 3 * i));
    return out;
  };
  return { positions: take(m.positions), indices, ...(m.pin && { pin: take(m.pin) }) };
}

/**
 * Divides a mesh between parts, each point going to the part with the lowest
 * value there. Triangles across a border are cut along it. `values`: at the
 * vertices; `difference`: how much more a place belongs to the second of two
 * parts than to the first, for borders finer than the triangles.
 */
export function divide(m: Mesh, values: readonly Float32Array[], difference?: (p: Vec, a: number, b: number) => number): { mesh: Mesh; partOf: Uint8Array } {
  const positions = Array.from(m.positions);
  const indices: number[] = [];
  const partOf: number[] = [];
  const n = m.positions.length / 3;
  const label = new Uint8Array(n);
  for (let v = 0; v < n; v++) for (let p = 1; p < values.length; p++) if (values[p]![v]! < values[label[v]!]![v]!) label[v] = p;

  type Corner = { id: number; at: Vec; d: number[] };
  const cuts = new Map<string, Corner>();
  const between = (a: Corner, b: Corner, x: number, y: number): Corner => {
    // The same edge is met by two triangles: the point is worked out once.
    const [p, q] = a.id < b.id ? [a, b] : [b, a];
    const key = `${p.id},${q.id},${Math.min(x, y)},${Math.max(x, y)}`;
    let c = cuts.get(key);
    if (!c) {
      const [u, v] = [p.d[x]! - p.d[y]!, q.d[x]! - q.d[y]!];
      let t = Math.min(1, Math.max(0, u / (u - v || 1)));
      if (difference) {
        let [lo, hi] = [0, 1];
        for (let round = 0; round < 7; round++) {
          if (difference(lerp(p.at, q.at, t), x, y) > 0 === u > 0) lo = t;
          else hi = t;
          t = (lo + hi) / 2;
        }
      }
      const mix = (i: number, j: number) => i + (j - i) * t;
      c = { id: positions.length / 3, at: [0, 1, 2].map((k) => mix(p.at[k]!, q.at[k]!)) as Vec, d: p.d.map((e, i) => mix(e, q.d[i]!)) };
      positions.push(...c.at);
      cuts.set(key, c);
    }
    return c;
  };
  for (let f = 0; f < m.indices.length; f += 3) {
    const corners = [m.indices[f]!, m.indices[f + 1]!, m.indices[f + 2]!];
    const here = [...new Set(corners.map((v) => label[v]!))].sort((a, b) => a - b);
    if (here.length === 1) {
      indices.push(...corners);
      partOf.push(here[0]!);
      continue;
    }
    const whole = corners.map((v): Corner => ({ id: v, at: pointAt(m, v), d: values.map((e) => e[v]!) }));
    for (const part of here) {
      let polygon = whole;
      for (const other of here) {
        if (other === part) continue;
        const next: Corner[] = [];
        polygon.forEach((c, i) => {
          const e = polygon[(i + 1) % polygon.length]!;
          const [inC, inE] = [c.d[part]! <= c.d[other]!, e.d[part]! <= e.d[other]!];
          if (inC) next.push(c);
          if (inC !== inE) next.push(between(c, e, part, other));
        });
        polygon = next;
      }
      for (let i = 1; i + 1 < polygon.length; i++) {
        const [a, b, c] = [polygon[0]!.id, polygon[i]!.id, polygon[i + 1]!.id];
        if (a === b || b === c || c === a) continue;
        indices.push(a, b, c);
        partOf.push(part);
      }
    }
  }
  return { mesh: { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) }, partOf: Uint8Array.from(partOf) };
}

/** The lines on the surface along which two parts meet, as pairs of points, by `pairOf` the two parts. */
export type Borders = Record<number, number[]>;
const pairOf = (a: number, b: number) => 256 * Math.min(a, b) + Math.max(a, b);

export function bordersOf(m: Mesh, partOf: Uint8Array): Borders {
  const borders: Borders = {};
  const seen = new Map<number, number>();
  const n = m.positions.length / 3;
  m.indices.forEach((a, i) => {
    const f = Math.floor(i / 3);
    const b = m.indices[3 * f + ((i + 1) % 3)]!;
    const edge = Math.min(a, b) * n + Math.max(a, b);
    const other = seen.get(edge);
    if (other === undefined) seen.set(edge, partOf[f]!);
    else if (other !== partOf[f]) (borders[pairOf(other, partOf[f]!)] ??= []).push(...pointAt(m, a), ...pointAt(m, b));
  });
  return borders;
}

/** The nearest point of some segments, if it is within `reach`. */
function nearestOn(segments: readonly number[], p: Vec, reach: number): Vec | null {
  let best: Vec | null = null;
  for (let i = 0; i < segments.length; i += 6) {
    const [a, ab] = [segments.slice(i, i + 3) as Vec, [0, 1, 2].map((k) => segments[i + 3 + k]! - segments[i + k]!) as Vec];
    const u = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
    const at = add(a, ab, u);
    const d = dist(at, p);
    if (d < reach) [best, reach] = [at, d];
  }
  return best;
}

export interface Seam {
  between: [number, number];
  mesh: Mesh;
  /** Out of the first part, into the second. */
  normals: Float32Array;
}

/** The faces between two parts inside a solid, up to the lines where the two meet on its surface. */
export async function seamsOf(grid: Grid, solid: Field, parts: readonly Field[], borders: Borders): Promise<Seam[]> {
  await MeshoptSimplifier.ready;
  const MARGIN = 2.5 * grid.h;
  const NONE = 255;
  const label = new Uint8Array(grid.size).fill(NONE);
  for (let q = 0; q < label.length; q++) {
    if (solid[q]! > MARGIN) continue;
    let best = 0;
    for (let p = 1; p < parts.length; p++) if (parts[p]![q]! < parts[best]![q]!) best = p;
    label[q] = best;
  }
  const strides = [1, grid.index(0, 1, 0), grid.index(0, 0, 1)];
  const [nx, ny, nz] = grid.n;

  /**
   * The point a cell gives to all the borders in it, so that three parts meet
   * without gaps: the middle of the places where its edges pass from one part
   * to another.
   */
  const pointIn = (cell: number): Vec | null => {
    let [x, y, z, n] = [0, 0, 0, 0];
    for (let axis = 0; axis < 3; axis++)
      for (let c = 0; c < 4; c++) {
        const [u, w] = [(axis + 1) % 3, (axis + 2) % 3];
        const from = cell + (c & 1) * strides[u]! + (c >> 1) * strides[w]!;
        const to = from + strides[axis]!;
        const [a, b] = [label[from]!, label[to]!];
        if (a === b || a === NONE || b === NONE) continue;
        const [s, t] = [parts[a]![from]! - parts[b]![from]!, parts[a]![to]! - parts[b]![to]!];
        const at = [0, 0, 0];
        at[axis] = s / (s - t || 1);
        at[u] = c & 1;
        at[w] = c >> 1;
        x += at[0]!;
        y += at[1]!;
        z += at[2]!;
        n++;
      }
    if (!n) return null;
    const o = grid.at(cell);
    return [o[0] + (x / n) * grid.h, o[1] + (y / n) * grid.h, o[2] + (z / n) * grid.h];
  };
  const points: Vec[] = [];
  /** Whether three parts or more meet at a point. */
  const corner: boolean[] = [];
  const ids = new Map<number, number>();
  const idOf = (cell: number): number => {
    let id = ids.get(cell);
    if (id !== undefined) return id;
    const p = pointIn(cell);
    id = p ? points.push(p) - 1 : -1;
    ids.set(cell, id);
    if (p) corner.push(new Set([0, 1, 2, 3, 4, 5, 6, 7].map((c) => label[cell + (c & 1) + ((c >> 1) & 1) * strides[1]! + (c >> 2) * strides[2]!]!).filter((l) => l !== NONE)).size > 2);
    return id;
  };

  const faces = new Map<number, number[]>();
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const q = grid.index(i, j, k);
        const here = label[q]!;
        if (here === NONE) continue;
        for (let axis = 0; axis < 3; axis++) {
          const there = label[q + strides[axis]!]!;
          if (there === NONE || there === here) continue;
          const [u, v] = [strides[(axis + 1) % 3]!, strides[(axis + 2) % 3]!];
          const ring = [q, q - u, q - u - v, q - v].map(idOf);
          if (ring.includes(-1)) continue;
          const [a, b] = here < there ? [here, there] : [there, here];
          let face = faces.get(pairOf(a, b));
          if (!face) faces.set(pairOf(a, b), (face = []));
          // Facing the second part.
          const [r0, r1, r2, r3] = ring as [number, number, number, number];
          if (here === a) face.push(r0, r1, r2, r0, r2, r3);
          else face.push(r0, r2, r1, r0, r3, r2);
        }
      }

  // The lines where three parts meet go from cell to cell in steps: pulled straight, within their cells.
  const next = new Map<number, Set<number>>();
  for (const face of faces.values())
    face.forEach((a, i) => {
      const b = face[i - (i % 3) + ((i + 1) % 3)]!;
      if (!corner[a] || !corner[b]) return;
      for (const [x, y] of [[a, b], [b, a]] as const) next.set(x, (next.get(x) ?? new Set()).add(y));
    });
  const start = points.map((p) => p);
  for (let round = 0; round < 12; round++) {
    const moved = [...next].map(([a, beside]): [number, Vec] => {
      const middle = [0, 1, 2].map((k) => [...beside].reduce((sum, b) => sum + points[b]![k]!, 0) / beside.size) as Vec;
      const to = lerp(points[a]!, middle, 0.5);
      return [a, dist(to, start[a]!) < 0.8 * grid.h ? to : points[a]!];
    });
    for (const [a, p] of moved) points[a] = p;
  }

  const seams: Seam[] = [];
  const everywhere = Float32Array.from(points.flat());
  for (const [key, indices] of faces) {
    const [a, b] = [key >> 8, key & 255];
    const raw = compact({ positions: everywhere, indices: Uint32Array.from(indices) });
    const depth = new Float32Array(raw.positions.length / 3);
    for (let v = 0; v < depth.length; v++) depth[v] = grid.sample(solid, pointAt(raw, v));
    const zero = new Float32Array(depth.length);
    const { mesh, partOf } = divide(raw, [depth, zero]);
    const inside = compact({ positions: mesh.positions, indices: mesh.indices.filter((_, i) => partOf[Math.floor(i / 3)] === 0) });
    if (inside.indices.length < 3 * 24) continue;
    const line = borders[key];
    for (let v = 0; line && v < inside.positions.length / 3; v++) {
      const p = pointAt(inside, v);
      if (Math.abs(grid.sample(solid, p)) > 0.1 * grid.h) continue;
      const at = nearestOn(line, p, 2 * grid.h);
      if (at) inside.positions.set(at, 3 * v);
    }
    const [light] = MeshoptSimplifier.simplify(inside.indices, inside.positions, 3, Math.min(inside.indices.length, 3 * 60), 0.012, ['ErrorAbsolute']);
    const seam = compact({ positions: inside.positions, indices: light });
    const difference = (p: Vec) => grid.sample(parts[a]!, p) - grid.sample(parts[b]!, p);
    const normals = new Float32Array(seam.positions.length);
    const e = 1.5 * grid.h;
    for (let v = 0; v < normals.length; v += 3) {
      const p: Vec = [seam.positions[v]!, seam.positions[v + 1]!, seam.positions[v + 2]!];
      const g = [0, 1, 2].map((k) => {
        const d: Vec = [0, 0, 0];
        d[k] = e;
        return difference([p[0] + d[0], p[1] + d[1], p[2] + d[2]]) - difference([p[0] - d[0], p[1] - d[1], p[2] - d[2]]);
      });
      const l = Math.hypot(...g) || 1;
      for (let k = 0; k < 3; k++) normals[v + k] = g[k]! / l;
    }
    seams.push({ between: [a, b], mesh: seam, normals });
  }
  return seams;
}
