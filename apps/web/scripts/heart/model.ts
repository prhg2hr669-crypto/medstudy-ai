import { MeshoptSimplifier } from 'meshoptimizer';
import { dist, dot, unit, type Vec } from './voxels';
import { readAtlas } from './atlas';
import { normalsFrom } from './field';
import { pointAt, weld, type Mesh } from './mesh';
import { bordersOf, compact, divide, lightSurface, partFields, PARTS, seamsOf, type Seam } from './parts';
import { OFFSET, PAPILLARY, VALVES, type Side } from './plan';
import { shadeFat, shadeLeaflets, shadeSeam, shadeTissue, type Shaded } from './shade';
import type { Store } from './store';
import { smoothstep } from './tissue';

/** The meshes of the model, one per structure, light enough for a phone. */

/** Triangles for each of the surfaces, before they are divided. */
const BUDGET = { tissue: 104_000, fat: 50_000, valve: 5000 };
/** Where the fat ends: its height over the muscle, cm. */
const EDGE = { over: 0.014, under: -0.06 };

/** A structure's own part of a mesh that several share. */
function pick(all: Shaded, faces: readonly number[]): Shaded {
  const at = new Int32Array(all.positions.length / 3).fill(-1);
  const used: number[] = [];
  const indices = new Uint32Array(3 * faces.length);
  faces.forEach((f, i) => {
    for (let k = 0; k < 3; k++) {
      const v = all.indices[3 * f + k]!;
      if (at[v]! < 0) at[v] = used.push(v) - 1;
      indices[3 * i + k] = at[v]!;
    }
  });
  const take = <T extends Float32Array | Uint8Array>(from: T, size: number): T => {
    const out = new (from.constructor as new (n: number) => T)(size * used.length);
    used.forEach((v, i) => out.set(from.subarray(size * v, size * v + size), size * i));
    return out;
  };
  return { indices, positions: take(all.positions, 3), normals: take(all.normals, 3), tint: take(all.tint, 4), kind: take(all.kind, 4) };
}

/** How far a place is from each papillary muscle of a side. */
export function papillaryDistances(store: Store) {
  const muscles = [...store.loadMeshes<Mesh>('papillaries')].map(([id, m]) => ({
    id,
    side: PAPILLARY[id]!.side,
    at: Array.from({ length: m.positions.length / 3 }, (_, v) => pointAt(m, v)).filter((_, v) => v % 3 === 0),
  }));
  return (side: Side, p: Vec) =>
    muscles
      .filter((muscle) => muscle.side === side)
      .map(({ id, at }) => ({ id, d: at.reduce((least, q) => Math.min(least, dist(p, q)), Infinity) }));
}

/** Which papillary muscle of a side a place belongs to. */
function papillaryAt(store: Store) {
  const distances = papillaryDistances(store);
  return (side: Side, p: Vec) => distances(side, p).reduce((best, x) => (x.d < best.d ? x : best)).id;
}

const middle = (m: Mesh, f: number): Vec => {
  const [a, b, c] = [0, 1, 2].map((k) => pointAt(m, m.indices[3 * f + k]!)) as [Vec, Vec, Vec];
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
};

/** The faces of every structure; those of the papillary muscles are given to the right muscle. */
function sort(m: Mesh, partOf: ArrayLike<number>, papillary: (side: Side, p: Vec) => string): Map<string, number[]> {
  const faces = new Map<string, number[]>();
  for (let f = 0; f < partOf.length; f++) {
    const part = PARTS[partOf[f]!]!;
    const id = part === 'papillary-left' || part === 'papillary-right' ? papillary(part === 'papillary-left' ? 'left' : 'right', middle(m, f)) : part;
    const own = faces.get(id);
    if (own) own.push(f);
    else faces.set(id, [f]);
  }
  return faces;
}

/** The seams by the two structures they are between. */
function nameSeams(seams: readonly Seam[], papillary: (side: Side, p: Vec) => string): Map<string, Shaded> {
  const out = new Map<string, Shaded>();
  for (const { between, mesh, normals } of seams) {
    const shaded = shadeSeam(mesh, normals, between);
    const muscle = PARTS[between[1]] === 'papillary-left' ? 'left' : PARTS[between[1]] === 'papillary-right' ? 'right' : null;
    const groups = new Map<string, number[]>();
    for (let f = 0; f < mesh.indices.length / 3; f++) {
      const other = muscle ? papillary(muscle, middle(mesh, f)) : PARTS[between[1]]!;
      const id = `${PARTS[between[0]]}|${other}`;
      const own = groups.get(id);
      if (own) own.push(f);
      else groups.set(id, [f]);
    }
    for (const [id, faces] of groups) if (faces.length > 8) out.set(id, pick(shaded, faces));
  }
  return out;
}

export async function makeTissue(store: Store) {
  const { grid } = store;
  const tissue = store.load('tissue');
  const whole = await lightSurface(grid, tissue, BUDGET.tissue, { rims: true });
  store.log('surface', whole.indices.length / 3);
  const parts = partFields(store);
  const n = whole.positions.length / 3;
  const values = parts.map((f) => Float32Array.from({ length: n }, (_, v) => grid.sample(f, pointAt(whole, v))));
  const { mesh, partOf } = divide(whole, values, (p, a, b) => grid.sample(parts[a]!, p) - grid.sample(parts[b]!, p));
  const normals = normalsFrom(grid, tissue, mesh);
  store.log('divided', mesh.indices.length / 3);
  const shaded = shadeTissue(grid, mesh, normals, parts, store.load('outer'), store.load('fat'));
  store.log('shaded');
  const papillary = papillaryAt(store);
  const out = new Map<string, Shaded>();
  for (const [id, faces] of sort(mesh, partOf, papillary)) out.set(id, pick(shaded, faces));
  for (const [id, m] of out) store.log(id.padEnd(28), m.indices.length / 3);
  store.saveMeshes('tissue', out);
  store.saveMeshes('seams', nameSeams(await seamsOf(grid, tissue, parts, bordersOf(mesh, partOf)), papillary));
  store.log('seams');
}

export async function makeFat(store: Store) {
  const { grid } = store;
  const fat = store.load('fat');
  const outer = store.load('outer');
  // Only what comes out of the muscle. Where the two surfaces nearly touch the
  // edge stays clear of it, where they cross it goes a little under.
  const whole = await lightSurface(grid, fat, BUDGET.fat, { keep: (p) => grid.sample(outer, p) > -0.1 });
  const n = whole.positions.length / 3;
  const under = Float32Array.from({ length: n }, (_, v) => {
    const p = pointAt(whole, v);
    const slope = dot(unit(grid.gradient(fat, p)), unit(grid.gradient(outer, p)));
    return EDGE.under + (EDGE.over - EDGE.under) * smoothstep(0.8, 0.95, slope) - grid.sample(outer, p);
  });
  const { mesh: cut, partOf } = divide(whole, [under, new Float32Array(n)]);
  const mesh = compact({ positions: cut.positions, indices: cut.indices.filter((_, i) => partOf[Math.floor(i / 3)] === 0) });
  const normals = normalsFrom(grid, fat, mesh);
  const shaded = shadeFat(grid, mesh, normals, outer);
  store.saveMeshes('fat', new Map([['epicardial_fat', shaded]]));
  store.log('epicardial_fat', mesh.indices.length / 3);
}

/** The valves as they are in the atlas. The wall of the aortic root is in the tissue already: here only its cusps. */
export async function makeValves(store: Store, heartFile: string) {
  const { grid } = store;
  await MeshoptSimplifier.ready;
  const atlas = await readAtlas(heartFile, OFFSET);
  const tissue = store.load('tissue');
  const out = new Map<string, Shaded>();
  for (const [id, name] of Object.entries(VALVES)) {
    let m = weld([atlas.get(name)!]);
    if (id === 'aortic_valve') {
      const free = (v: number) => grid.sample(tissue, pointAt(m, v)) > 0.03;
      m = compact({ positions: m.positions, indices: m.indices.filter((_, i) => [0, 1, 2].some((k) => free(m.indices[i - (i % 3) + k]!))) });
    }
    const [light] = MeshoptSimplifier.simplify(m.indices, m.positions, 3, Math.min(m.indices.length, 3 * BUDGET.valve), 0.02, ['ErrorAbsolute']);
    const mesh = compact({ positions: m.positions, indices: light });
    const normals = smoothNormals(mesh);
    out.set(id, shadeLeaflets(mesh, normals));
    store.log(id, mesh.indices.length / 3);
  }
  store.saveMeshes('valves', out);
}

function smoothNormals(m: Mesh): Float32Array {
  const out = new Float32Array(m.positions.length);
  const { positions: p, indices: t } = m;
  for (let f = 0; f < t.length; f += 3) {
    const [a, b, c] = [3 * t[f]!, 3 * t[f + 1]!, 3 * t[f + 2]!];
    const u = [0, 1, 2].map((k) => p[b + k]! - p[a + k]!) as Vec;
    const v = [0, 1, 2].map((k) => p[c + k]! - p[a + k]!) as Vec;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) out[i + k]! += n[k]!;
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i]!, out[i + 1]!, out[i + 2]!) || 1;
    for (let k = 0; k < 3; k++) out[i + k]! /= l;
  }
  return out;
}
