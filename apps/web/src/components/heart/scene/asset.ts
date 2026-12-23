import * as THREE from 'three';
import type { Half } from '../blood';
import { Impulse } from './impulse';
import { Displacements, type MovementFile } from './movement';

/**
 * The file of the heart (scripts/heart/write.ts), made ready to draw: places
 * in centimetres in the model frame (+x patient's left, +y superior,
 * +z anterior), at rest halfway through the beat.
 */

export interface Seam {
  between: [string, string];
  geometry: THREE.BufferGeometry;
}

/** The way of the blood through half of the heart: lines cut at common stations. */
export interface BloodLines {
  lines: number;
  stations: number;
  /** First station of each room; the veins come before. */
  rooms: { atrium: number; ventricle: number; artery: number };
  /** Vein each line comes from, and artery it goes to. */
  from: number[];
  to: number[];
  /** Length of the stretch after each station, cm, and section of the stream there, cm². In the veins only their product counts. */
  step: number[];
  area: number[];
  /** By line, then by station. */
  points: Float32Array;
  /** Size of the drops, 0 at the cut ends. */
  size: Float32Array;
}

export interface HeartAsset {
  structures: Map<string, THREE.BufferGeometry>;
  /** Colour of the face a structure shows where its neighbour is taken away. */
  cut: Map<string, THREE.Color>;
  /** Lighter shapes that only answer the pointer. */
  touch: Map<string, THREE.BufferGeometry>;
  seams: Seam[];
  displacements: Displacements;
  impulse: Impulse;
  blood: Record<Half, BloodLines>;
  /** Frees the graphics cards that have shown it; it can be drawn again after. */
  dispose(): void;
}

const plain = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array => {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[a.itemSize * i + k] = a.getComponent(i, k);
  return out;
};

export function readHeart(source: THREE.Object3D): HeartAsset {
  source.updateMatrixWorld(true);
  const groups = new Map(source.children.map((g) => [g.name, g]));
  const group = (name: string) => {
    const g = groups.get(name);
    if (!g) throw new Error(`the model of the heart has no ${name}`);
    return g;
  };
  /** The loader changes some names: the original is kept aside. */
  const nameOf = (o: THREE.Object3D) => (o.userData.name as string | undefined) ?? o.name;
  const drawn = (g: THREE.Object3D) => g.children as (THREE.Mesh | THREE.Points)[];

  const geometryOf = (o: THREE.Mesh | THREE.Points, frame: { middle: number[]; half: number }) => {
    const from = o.geometry;
    const to = new THREE.BufferGeometry();
    to.setIndex(from.index);
    const points = plain(from.getAttribute('position'));
    to.setAttribute('position', new THREE.BufferAttribute(points, 3).applyMatrix4(o.matrixWorld));
    for (const name of ['normal', 'tint', 'kind']) {
      const a = from.getAttribute(name === 'normal' ? name : `_${name}`);
      if (a) to.setAttribute(name, a);
    }
    // From tenths of a millisecond.
    const wave = from.getAttribute('_wave');
    if (wave) to.setAttribute('wave', new THREE.BufferAttribute(plain(wave).map((x) => x / 10), 1));
    const pin = from.getAttribute('_pin');
    if (pin) to.setAttribute('pin', new THREE.BufferAttribute(plain(pin).map((x, i) => frame.middle[i % 3]! + frame.half * x), 3));
    return to;
  };
  const read = (name: string) => {
    const g = group(name);
    return new Map(drawn(g).map((o) => [nameOf(o), geometryOf(o, g.userData.pin)]));
  };

  const lattice = group('movement');
  const axes = drawn(lattice)[0]!.geometry;
  const blood = Object.fromEntries(
    drawn(group('blood')).map((o) => {
      const { position } = geometryOf(o, { middle: [], half: 0 }).attributes;
      const way = { ...o.userData, points: position!.array, size: plain(o.geometry.getAttribute('_size')) } as unknown as BloodLines;
      return [nameOf(o).slice('blood:'.length), way];
    }),
  ) as Record<Half, BloodLines>;

  const structures = read('structures');
  const seams = [...read('seams')].map(([name, geometry]) => ({ between: name.slice('seam:'.length).split('|') as [string, string], geometry }));
  const displacements = new Displacements(
    [plain(axes.getAttribute('_dx')), plain(axes.getAttribute('_dy')), plain(axes.getAttribute('_dz'))],
    lattice.userData as unknown as MovementFile,
  );
  return {
    structures,
    cut: new Map(drawn(group('structures')).map((o) => [nameOf(o), new THREE.Color(...(o.userData.cut as [number, number, number]))])),
    touch: new Map([...read('touch')].map(([name, g]) => [name.slice('touch:'.length), g])),
    seams,
    displacements,
    impulse: new Impulse(structures),
    blood,
    dispose: () => {
      for (const g of [...structures.values(), ...seams.map((s) => s.geometry)]) g.dispose();
      for (const t of displacements.textures) t.dispose();
    },
  };
}
