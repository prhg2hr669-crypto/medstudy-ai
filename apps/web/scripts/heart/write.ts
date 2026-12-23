import { Document, NodeIO, type Accessor, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { sizeOf } from '../../src/components/heart/motion/lattice';
import type { Vec } from './voxels';
import type { BloodWay } from './blood';
import { lit } from './light';
import type { Mesh } from './mesh';
import { EXTRA } from './motion';
import { compact } from './parts';
import type { Side } from './plan';
import { toRest, type Motion } from './pose';
import { cutColour, type Shaded } from './shade';
import type { Store } from './store';

/**
 * The file of the model, at rest halfway through the beat:
 *
 * - `structures`: one mesh per structure of the lesson;
 * - `touch`: a much lighter one for each, that only answers the pointer;
 * - `seams`: the faces two structures share, to close the wall where one of
 *   them is taken away; the name holds both, and `cut` of each structure
 *   the colour it shows there;
 * - `movement`: the displacement of each chamber on a lattice (motion.ts);
 * - `blood`: its lines through each half of the heart (blood.ts).
 */

/** Part of the triangles kept for the pointer. */
const TOUCH = 0.04;

type Numbers = Float32Array | Uint32Array | Uint16Array | Int16Array | Uint8Array;

/** A glTF file in the making: groups of named meshes. */
function newFile() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('heart');
  const group = (name: string, extras: Record<string, unknown> = {}) => {
    const node = doc.createNode(name).setExtras(extras);
    scene.addChild(node);
    return node;
  };
  const accessor = (type: 'VEC3' | 'VEC4' | 'SCALAR', array: Numbers, normalized = false) =>
    doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
  const add = (parent: Node, name: string, attributes: Record<string, Accessor>, indices?: Uint32Array) => {
    const part = doc.createPrimitive().setMode(indices ? 4 : 0);
    if (indices) part.setIndices(accessor('SCALAR', indices));
    for (const [key, a] of Object.entries(attributes)) part.setAttribute(key, a);
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(part));
    parent.addChild(node);
    return node;
  };
  const save = async (output: string) => {
    doc.getRoot().getAsset().extras = {
      source: 'HuBMAP Human Reference Atlas v1.3: VH_M_Heart, VH_M_Blood_Vasculature',
      licence: 'CC BY 4.0',
      processing:
        'MedStudy AI: walls joined into one tissue, vessels hollowed and cut, epicardial fat, minor branches and conduction system added, brought to the middle of the beat, simplified, divided into structures; centimetres',
    };
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizationVolume: 'scene', quantizePosition: 16, quantizeNormal: 8 }));
    await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(output, doc);
  };
  return { group, accessor, add, save };
}

/** Places that move with the heart, in the box they share: its middle, and half its longest side. */
const inBox = (points: Float32Array, middle: Vec, half: number) => Int16Array.from(points, (x, i) => Math.round((32767 * (x - middle[i % 3]!)) / half));

const count = (meshes: Iterable<Mesh>) => [...meshes].reduce((n, m) => n + m.indices.length / 3, 0);

/** The closed solids of the structures, for the planes of the echocardiogram (blocks.ts). */
export async function writeBlocks(store: Store, output: string) {
  await MeshoptEncoder.ready;
  const { group, accessor, add, save } = newFile();
  const blocks = store.loadMeshes<Mesh & { pin?: Float32Array }>('blocks-rest');
  const [middle, half] = box([...blocks.values()]);
  const all = group('solids', { pin: { middle, half } });
  for (const [id, { positions, indices, pin }] of blocks)
    add(all, id, { POSITION: accessor('VEC3', positions), ...(pin && { _PIN: accessor('VEC3', inBox(pin, middle, half), true) }) }, indices);
  await save(output);
  store.log('written', output, count(blocks.values()), 'triangles');
}

export async function writeModel(store: Store, output: string) {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const { group, accessor, add, save } = newFile();
  const structures = lit(store);
  const seams = store.loadMeshes('seams-rest');
  const wide = store.loadMeshes('tubes-touch-rest');
  const [middle, half] = box([...structures.values()]);
  const shared = (points: Float32Array) => inBox(points, middle, half);
  const looks = (m: Shaded) => ({
    POSITION: accessor('VEC3', m.positions),
    NORMAL: accessor('VEC3', m.normals),
    _TINT: accessor('VEC4', m.tint, true),
    _KIND: accessor('VEC4', m.kind, true),
    ...(m.pin && { _PIN: accessor('VEC3', shared(m.pin), true) }),
    // Tenths of a millisecond.
    ...(m.wave && { _WAVE: accessor('SCALAR', Uint16Array.from(m.wave, (t) => Math.round(10 * t))) }),
  });

  const all = group('structures', { pin: { middle, half } });
  const touch = group('touch', { pin: { middle, half } });
  for (const [id, m] of structures) {
    add(all, id, looks(m), m.indices).setExtras({ cut: cutColour(id) });
    const tube = wide.get(id);
    const light: Mesh & { pin?: Float32Array } = tube ?? coarse(m);
    add(touch, `touch:${id}`, { POSITION: accessor('VEC3', light.positions), ...(light.pin && { _PIN: accessor('VEC3', shared(light.pin), true) }) }, light.indices);
  }
  const between = group('seams', { pin: { middle, half } });
  for (const [id, m] of seams) add(between, `seam:${id}`, looks(m), m.indices);

  const motion = store.loadJson<Motion>('motion');
  const { lattice, modes, volumes } = motion;
  const largest = modes.flat().reduce((a, x) => Math.max(a, Math.abs(x)), 0);
  const along = (axis: number) =>
    accessor('VEC4', Int16Array.from({ length: 4 * sizeOf(lattice) }, (_, i) => Math.round((32767 * modes[i % 4]![3 * (i >> 2) + axis]!) / largest)), true);
  const { lo, step, n } = lattice;
  const places = Float32Array.from({ length: 3 * sizeOf(lattice) }, (_, i) => {
    const q = Math.floor(i / 3);
    return lo[i % 3]! + step * [q % n[0], Math.floor(q / n[0]) % n[1], Math.floor(q / (n[0] * n[1]))][i % 3]!;
  });
  const round = (x: number, digits = 4) => Number(x.toFixed(digits));
  add(group('movement', {
    lattice,
    scale: largest,
    /** Volume of each drawn chamber from the four amplitudes (motion/volumes.ts), and what it holds beyond the chamber of the simulation, ml. */
    volumes: volumes.map((v) => v.map((x) => round(x))),
    extra: EXTRA,
    rings: Object.fromEntries(
      Object.entries(motion.rings).map(([name, { centre, out, area }]) => {
        const { point, turn } = toRest(motion, centre);
        return [name, { centre: point.map((x) => round(x, 3)), out: turn(out).map((x) => round(x, 3)), area: round(area, 1) }];
      }),
    ),
  }), 'lattice', { POSITION: accessor('VEC3', places), _DX: along(0), _DY: along(1), _DZ: along(2) });

  const blood = group('blood');
  for (const [side, { points, size, ...way }] of Object.entries(store.loadJson<Record<Side, BloodWay>>('blood')))
    add(blood, `blood:${side}`, {
      POSITION: accessor('VEC3', Float32Array.from(points)),
      _SIZE: accessor('SCALAR', Uint8Array.from(size, (x) => Math.round(255 * x)), true),
    }).setExtras({ ...way });

  await save(output);
  store.log('written', output, count(structures.values()), 'triangles, and', count(seams.values()), 'of seams');
}

/** Middle of what the meshes fill, and half its longest side. */
function box(meshes: readonly Mesh[]): [Vec, number] {
  const [lo, hi]: [Vec, Vec] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const { positions } of meshes)
    positions.forEach((x, i) => {
      lo[i % 3] = Math.min(lo[i % 3]!, x);
      hi[i % 3] = Math.max(hi[i % 3]!, x);
    });
  return [lo.map((x, k) => (x + hi[k]!) / 2) as Vec, Math.max(...lo.map((x, k) => (hi[k]! - x) / 2))];
}

function coarse(mesh: Mesh): Mesh {
  const target = Math.max(3 * 60, 3 * Math.round((TOUCH * mesh.indices.length) / 3));
  const [indices] = MeshoptSimplifier.simplify(mesh.indices, mesh.positions, 3, Math.min(target, mesh.indices.length), 0.5, ['ErrorAbsolute']);
  return compact({ positions: mesh.positions, indices });
}
