import { MeshoptSimplifier } from 'meshoptimizer';
import type { Grid } from './voxels';
import { combine, volumeOf, type Field } from './field';
import { weld, type Mesh } from './mesh';
import { papillaryDistances } from './model';
import { compact, lightSurface, partFields, PARTS, type Part } from './parts';
import type { Side } from './plan';
import type { Store } from './store';
import { hollow } from './tubes';

/**
 * Every structure as a solid of its own, closed all around: what the planes of
 * the echocardiogram cut (src/lib/echo). The model that is looked at has one
 * skin for the whole heart, and nothing where two structures meet inside it.
 * The same tissue here, but much lighter: it is cut again at each move of the
 * probe.
 */

/** Triangles for each. */
const BUDGET: Record<Part, number> = {
  left_ventricle: 3200,
  right_ventricle: 3600,
  interventricular_septum: 1600,
  left_atrium: 3000,
  right_atrium: 3000,
  aorta: 3000,
  pulmonary_trunk: 1800,
  superior_vena_cava: 1500,
  inferior_vena_cava: 700,
  pulmonary_veins: 1800,
  'papillary-left': 500,
  'papillary-right': 250,
};
const FAT = 4500;
const VALVE = 1400;
const SINUS = 900;
/** Wall of the coronary sinus, that the model draws full, cm. */
const SINUS_WALL = 0.05;
/** Pieces smaller than this are left out, cm³. */
const CRUMB = 0.004;

export async function makeBlocks(store: Store) {
  const { grid } = store;
  await MeshoptSimplifier.ready;
  const out = new Map<string, Mesh>();
  const put = (id: string, m: Mesh) => {
    out.set(id, m);
    store.log(id.padEnd(28), m.indices.length / 3, 'triangles', volumeOf(m).toFixed(1), 'ml');
  };

  const tissue = store.load('tissue');
  const parts = partFields(store);
  const [lowest, second] = lowestTwo(parts);
  const muscles = papillaryDistances(store);
  for (const [i, part] of PARTS.entries()) {
    const own = parts[i]!;
    for (let q = 0; q < own.length; q++) own[q] = Math.max(tissue[q]!, own[q]! - (own[q]! > lowest[q]! ? lowest[q]! : second[q]!));
    if (part === 'papillary-left' || part === 'papillary-right')
      for (const [id, field] of oneByOne(grid, own, muscles, part === 'papillary-left' ? 'left' : 'right')) put(id, weld(piecesOf(await lightSurface(grid, field, BUDGET[part]))));
    else put(part, weld(piecesOf(await lightSurface(grid, own, BUDGET[part]))));
  }

  const fat = combine((f, o) => Math.max(f, -o), store.load('fat'), store.load('outer'));
  put('epicardial_fat', weld(piecesOf(await lightSurface(grid, fat, FAT))));
  for (const [id, { positions, indices }] of store.loadMeshes('valves')) put(id, fewer({ positions, indices }, VALVE));
  put('coronary_sinus', fewer(hollow(store, 'coronary_sinus', SINUS_WALL), SINUS));
  store.saveMeshes('blocks', out);
}

function fewer(m: Mesh & { pin?: Float32Array }, triangles: number): Mesh {
  const [indices] = MeshoptSimplifier.simplify(m.indices, m.positions, 3, Math.min(m.indices.length, 3 * triangles), 0.04, ['ErrorAbsolute']);
  return compact({ ...m, indices });
}

/** The papillary muscles of a side, that may touch, each on its own. */
function oneByOne(grid: Grid, all: Field, distances: ReturnType<typeof papillaryDistances>, side: Side): Map<string, Field> {
  const out = new Map(distances(side, [0, 0, 0]).map(({ id }) => [id, new Float32Array(all.length).fill(1)]));
  for (let q = 0; q < all.length; q++) {
    if (all[q]! > 3 * grid.h) continue;
    const from = distances(side, grid.at(q));
    for (const { id, d } of from) {
      const other = from.reduce((least, x) => (x.id === id ? least : Math.min(least, x.d)), Infinity);
      out.get(id)![q] = Math.max(all[q]!, d - other);
    }
  }
  return out;
}

/** At each place, the lowest of some fields and the next. */
function lowestTwo(fields: readonly Field[]): [Field, Field] {
  const first = new Float32Array(fields[0]!.length).fill(Infinity);
  const next = new Float32Array(first.length).fill(Infinity);
  for (const f of fields)
    for (let q = 0; q < first.length; q++) {
      const d = f[q]!;
      if (d < first[q]!) {
        next[q] = first[q]!;
        first[q] = d;
      } else if (d < next[q]!) next[q] = d;
    }
  return [first, next];
}

/** The separate parts of a mesh, without the crumbs. */
function piecesOf(m: Mesh): Mesh[] {
  const up = Int32Array.from({ length: m.positions.length / 3 }, (_, v) => v);
  const root = (v: number) => {
    while (up[v] !== v) v = up[v] = up[up[v]!]!;
    return v;
  };
  for (let i = 0; i < m.indices.length; i++) up[root(m.indices[i]!)] = root(m.indices[i - (i % 3)]!);
  const faces = new Map<number, number[]>();
  for (let i = 0; i < m.indices.length; i += 3) {
    const r = root(m.indices[i]!);
    const own = faces.get(r) ?? [];
    own.push(m.indices[i]!, m.indices[i + 1]!, m.indices[i + 2]!);
    faces.set(r, own);
  }
  return [...faces.values()].map((indices) => compact({ positions: m.positions, indices: Uint32Array.from(indices) })).filter((piece) => Math.abs(volumeOf(piece)) > CRUMB);
}
