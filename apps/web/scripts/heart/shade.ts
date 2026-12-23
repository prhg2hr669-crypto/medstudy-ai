import type { Grid, Vec } from './voxels';
import type { Field } from './field';
import type { Mesh } from './mesh';
import { PARTS } from './parts';
import { smoothstep } from './tissue';

/**
 * What each point of the surface is made of. `tint` is the colour of the
 * tissue (square root of the linear value, for more steps in the dark) and
 * the light the point receives from around. `kind`: from the wall of a vessel
 * (0) through that of an atrium (128) to muscle with visible fibres (255);
 * the light without the fat that covers the point; how much light comes
 * through the wall; and what the point touches (`TOUCHES`). Light is baked
 * last (light.ts). Colours are those of a fresh specimen, by eye.
 */

/** Fat; nothing; and the blood of a cavity, for a wall, or the muscle, for a thin vessel that runs in it. */
export const TOUCHES = { fat: 0, nothing: 128, inside: 255 };

export interface Shaded extends Mesh {
  normals: Float32Array;
  tint: Uint8Array;
  kind: Uint8Array;
  /** Where the movement of each point is read, when not where it is: the middle of a tube or of a papillary muscle. */
  pin?: Float32Array;
  /** When the impulse of the beat reaches the point, ms. */
  wave?: Float32Array;
}

type Rgb = [number, number, number];
const MUSCLE: Rgb = [0.36, 0.055, 0.04];
const COLOURS: Record<(typeof PARTS)[number], Rgb> = {
  left_ventricle: MUSCLE,
  right_ventricle: [0.35, 0.066, 0.05],
  interventricular_septum: [0.36, 0.055, 0.042],
  left_atrium: [0.44, 0.13, 0.105],
  right_atrium: [0.4, 0.115, 0.1],
  aorta: [0.62, 0.235, 0.18],
  pulmonary_trunk: [0.45, 0.225, 0.27],
  superior_vena_cava: [0.2, 0.17, 0.36],
  inferior_vena_cava: [0.2, 0.17, 0.36],
  pulmonary_veins: [0.52, 0.2, 0.175],
  'papillary-left': [0.42, 0.095, 0.075],
  'papillary-right': [0.42, 0.095, 0.075],
};
const LINING = { vessel: [0.66, 0.36, 0.3], ventricle: [0.5, 0.16, 0.13], atrium: [0.6, 0.3, 0.26] } satisfies Record<string, Rgb>;
const FAT: Rgb = [0.68, 0.42, 0.15];
const FAT_EDGE: Rgb = [0.4, 0.1, 0.065];
const LEAFLET: Rgb = [0.72, 0.5, 0.4];
/** The gold of the textbooks, for the conduction system. */
export const FIBRE: Rgb = [0.78, 0.47, 0.07];

/** Parts whose walls continue each other: there the colour passes smoothly, elsewhere two tissues only touch. */
const CONTINUOUS = new Set(
  [
    ['left_ventricle', 'interventricular_septum'],
    ['right_ventricle', 'interventricular_septum'],
    ['left_ventricle', 'right_ventricle'],
    ['left_ventricle', 'left_atrium'],
    ['right_ventricle', 'right_atrium'],
    ['left_ventricle', 'aorta'],
    ['right_ventricle', 'pulmonary_trunk'],
    ['left_atrium', 'pulmonary_veins'],
    ['right_atrium', 'superior_vena_cava'],
    ['right_atrium', 'inferior_vena_cava'],
    ['left_ventricle', 'papillary-left'],
    ['right_ventricle', 'papillary-right'],
    ['interventricular_septum', 'papillary-right'],
  ].map((pair) => key(...(pair.map((id) => PARTS.indexOf(id as (typeof PARTS)[number])) as [number, number]))),
);
function key(a: number, b: number) {
  return Math.min(a, b) * PARTS.length + Math.max(a, b);
}

const isVentricle = (i: number) => i < 3 || i > 9;
const isAtrium = (i: number) => i === 3 || i === 4;

const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((x, i) => x + (b[i]! - x) * t);
const at = (a: ArrayLike<number>, v: number): Vec => [a[3 * v]!, a[3 * v + 1]!, a[3 * v + 2]!];

const byte = (x: number) => Math.round(255 * Math.min(1, Math.max(0, x)));
export const colourBytes = (colour: readonly number[]) => colour.map((c) => byte(Math.sqrt(c)));
function paint(tint: Uint8Array, v: number, colour: readonly number[]) {
  for (let k = 0; k < 3; k++) tint[4 * v + k] = byte(Math.sqrt(colour[k]!));
  tint[4 * v + 3] = 255;
}

/** Muscle and vessels: colours pass smoothly from one part to the next. */
export function shadeTissue(grid: Grid, m: Mesh, normals: Float32Array, parts: readonly Field[], outer: Field, fat: Field): Shaded {
  const n = m.positions.length / 3;
  const tint = new Uint8Array(4 * n);
  const kind = new Uint8Array(4 * n);
  for (let v = 0; v < n; v++) {
    const p = at(m.positions, v);
    const d = parts.map((f) => grid.sample(f, p));
    const first = d.indexOf(Math.min(...d));
    const weights = d.map((x, i) => {
      if (i === first) return 1;
      const width = CONTINUOUS.has(key(i, first)) ? 0.07 : 0.015;
      return Math.max(0, Math.exp((d[first]! - x) / width) - 0.05);
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    let colour: number[] = [0, 0, 0];
    let [muscle, vessel] = [0, 0];
    weights.forEach((w, i) => {
      const share = w / sum;
      colour = colour.map((c, k) => c + share * COLOURS[PARTS[i]!][k]!);
      if (isVentricle(i)) muscle += share;
      else if (!isAtrium(i)) vessel += share;
    });
    const lining = grid.sample(outer, p) < -0.06;
    if (lining) colour = mix(colour, vessel > 0.5 ? LINING.vessel : muscle > 0.5 ? LINING.ventricle : LINING.atrium, 0.6);
    paint(tint, v, colour);
    kind.set([byte(0.5 + 0.5 * (muscle - vessel)), 255, 0, lining ? TOUCHES.inside : grid.sample(fat, p) < -0.03 ? TOUCHES.fat : TOUCHES.nothing], 4 * v);
  }
  return { ...m, normals, tint, kind };
}

/** Fat lets the muscle show through where it thins out. */
export function shadeFat(grid: Grid, m: Mesh, normals: Float32Array, outer: Field): Shaded {
  const n = m.positions.length / 3;
  const tint = new Uint8Array(4 * n);
  const kind = new Uint8Array(4 * n);
  for (let v = 0; v < n; v++) {
    paint(tint, v, mix(FAT_EDGE, FAT, smoothstep(0, 0.09, grid.sample(outer, at(m.positions, v)))));
    kind.set([128, 255, 0, TOUCHES.nothing], 4 * v);
  }
  return { ...m, normals, tint, kind };
}

const CUT_MUSCLE: Rgb = [0.45, 0.09, 0.07];
/** The blood that fills the thin vessels. */
const BLOOD = { artery: [0.3, 0.012, 0.01], vein: [0.075, 0.03, 0.1] } satisfies Record<string, Rgb>;

/** Colour of the face a structure shows where it is cut, or its neighbour is taken away. */
export function cutColour(id: string): Rgb {
  if (id === 'aorta' || id === 'pulmonary_trunk' || id === 'superior_vena_cava' || id === 'inferior_vena_cava' || id === 'pulmonary_veins') return COLOURS[id];
  if (id === 'left_main_coronary' || id === 'lad' || id === 'lcx' || id === 'rca' || id === 'pda') return BLOOD.artery;
  if (id === 'coronary_sinus' || id === 'cardiac_veins') return BLOOD.vein;
  if (id.endsWith('_node') || id.endsWith('_bundle') || id.endsWith('_branch') || id === 'purkinje_network') return FIBRE;
  return id === 'epicardial_fat' ? FAT : CUT_MUSCLE;
}

/** Faces inside the wall. Each is seen on one structure or on the other: the app gives it the colour of that one (`cutColour`). */
export function shadeSeam(m: Mesh, normals: Float32Array, between: readonly [number, number]): Shaded {
  const n = m.positions.length / 3;
  const tint = new Uint8Array(4 * n);
  const kind = new Uint8Array(4 * n);
  const vessel = between.every((i) => !isVentricle(i) && !isAtrium(i));
  for (let v = 0; v < n; v++) {
    paint(tint, v, vessel ? [0.6, 0.3, 0.25] : CUT_MUSCLE);
    kind.set([vessel ? 0 : 255, 255, 0, TOUCHES.nothing], 4 * v);
  }
  return { ...m, normals, tint, kind };
}

export function shadeLeaflets(m: Mesh, normals: Float32Array): Shaded {
  const n = m.positions.length / 3;
  const tint = new Uint8Array(4 * n);
  const kind = new Uint8Array(4 * n);
  for (let v = 0; v < n; v++) {
    paint(tint, v, LEAFLET);
    kind.set([128, 255, 0, TOUCHES.nothing], 4 * v);
  }
  return { ...m, normals, tint, kind };
}
