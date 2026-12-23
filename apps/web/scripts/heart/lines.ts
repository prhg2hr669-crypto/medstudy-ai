import { add, dist, scale, sub, type Vec } from './voxels';
import { readAtlas } from './atlas';
import { centreLines, lengthOf } from './centreline';
import { OFFSET } from './plan';
import type { Store } from './store';

/** The coronary arteries and the cardiac veins as lines, found along the tubes of the atlas. */

export interface VesselLine {
  /** Structure of the lesson it belongs to. */
  structure: string;
  name: string;
  kind: 'artery' | 'vein';
  /** 0 trunk, 1 named branch, 2 and more: small branches, which are not in the atlas. */
  order: number;
  /** At the start and at the end, cm. */
  radius: [number, number];
  points: Vec[];
}

/** Points at the same distance from each other along a line. */
export function resample(points: readonly Vec[], step: number): Vec[] {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1]! + dist(points[i]!, points[i - 1]!));
  const length = at.at(-1)!;
  const n = Math.max(2, Math.round(length / step));
  const out: Vec[] = [];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const s = (length * i) / n;
    while (k < at.length - 2 && at[k + 1]! < s) k++;
    const u = Math.min(1, (s - at[k]!) / (at[k + 1]! - at[k]! || 1));
    out.push(add(points[k]!, sub(points[k + 1]!, points[k]!), u));
  }
  return out;
}

/** The same line without its small bends; the ends stay. */
export function smooth(points: readonly Vec[], rounds: number): Vec[] {
  let p = [...points];
  for (let r = 0; r < rounds; r++)
    p = p.map((q, i) => (i === 0 || i === p.length - 1 ? q : add(scale(q, 0.5), add(p[i - 1]!, p[i + 1]!), 0.25)));
  return p;
}

export const nearestOn = (points: readonly Vec[], p: Vec) =>
  points.reduce((best, q, i) => (dist(q, p) < dist(points[best]!, p) ? i : best), 0);

/** Distance between the points of the lines, cm. */
export const STEP = 0.1;

/**
 * Lines of the vessels in the atlas. Calibres: those of living adults with a
 * right dominant circulation (Dodge et al., Circulation 1992): 4.5 mm the left
 * main, 3.7 the first tract of the LAD, 1.9 its last, 3.4 the circumflex, 3.9
 * the right coronary.
 *
 * In the atlas the circumflex carries the wrong name, "diagonal branch of left
 * anterior descending artery": its course in the left atrioventricular groove
 * tells what it is.
 */
export async function traceVessels(store: Store, file: string) {
  const atlas = await readAtlas(file, OFFSET);
  const line = (mesh: string, from: Vec) => centreLines(atlas.get(mesh)!, from)[0]!.map((s) => s.at);
  const joined = (trunk: Vec[], branch: Vec[]) => [trunk[nearestOn(trunk, branch[0]!)]!, ...branch];

  const main = line('left_coronary_artery', [-0.5, 3.07, -1.14]);
  const fork = main.at(-1)!;
  const lad = line('left_anterior_descending_artery', fork);
  const lcx = line('diagonal_branch_of_left_anterior_descending_artery', fork);
  const rca = line('right_coronary_artery', [-1.4, 2.4, 0.15]);
  const sinus = coronarySinus(line('great_cardiac_vein', [1.96, 2.46, -1.91]));

  const artery = (structure: string, name: string, order: number, radius: [number, number], points: Vec[]): VesselLine => ({
    structure, name, kind: 'artery', order, radius, points,
  });
  const vein = (structure: string, name: string, radius: [number, number], points: Vec[]): VesselLine => ({
    structure, name, kind: 'vein', order: 0, radius, points,
  });
  const lines: VesselLine[] = [
    artery('left_main_coronary', 'left main', 0, [0.225, 0.21], [...main.slice(0, -2), fork]),
    artery('lad', 'lad', 0, [0.185, 0.07], [fork, ...lad.slice(2)]),
    artery('lcx', 'lcx', 0, [0.17, 0.09], [fork, ...lcx.slice(2)]),
    artery('rca', 'rca', 0, [0.195, 0.1], rca),
    artery('pda', 'pda', 0, [0.115, 0.055], joined(rca, line('right_posterior_descending_artery', [-0.84, -3.21, -0.71]))),
    artery('lad', 'first diagonal', 1, [0.105, 0.055], joined(lad, line('diagonal_branch_of_anterior_descending_branch_of_left_coronary_artery', [2.25, 2.36, -0.35]))),
    artery('lcx', 'left marginal', 1, [0.115, 0.06], joined(lcx, line('left_marginal_branch', [2.33, 1.02, -2.99]))),
    artery('rca', 'right marginal', 1, [0.11, 0.055], joined(rca, line('right_marginal_artery', [-4.55, -2.66, 3.02]))),
    vein('coronary_sinus', 'coronary sinus', [0.2, 0.42], sinus.sinus),
    vein('cardiac_veins', 'great cardiac vein', [0.2, 0.075], sinus.great),
    vein('cardiac_veins', 'middle cardiac vein', [0.15, 0.06], [[-1.0, -2.45, -2.75], [-1.1, -3.0, -2.1], ...line('middle_cardiac_vein', [-0.95, -3.38, -1.48])]),
    vein('cardiac_veins', 'small cardiac vein', [0.1, 0.05], [[-1.45, -2.4, -2.5], [-1.6, -3.0, -2.0], ...line('small_cardiac_vein', [-1.58, -3.52, -1.54])]),
    vein('cardiac_veins', 'posterior vein', [0.12, 0.055], line('posterior_vein_of_left_ventricle', [2.65, 0.58, -3.36])),
  ];
  for (const l of lines) {
    l.points = smooth(resample(smooth(l.points, 2), STEP), l.name === 'middle cardiac vein' || l.name === 'small cardiac vein' ? 12 : 6);
    store.log(l.name.padEnd(20), lengthOf(l.points.map((at) => ({ at, radius: 0 }))).toFixed(1), 'cm');
  }
  store.saveJson('lines', lines);
}

/**
 * The great cardiac vein and the coronary sinus are one vessel: the sinus
 * starts where the vein of Marshall and the valve of Vieussens are, behind the
 * left atrial appendage. The atlas has the sinus as a coarse net; its course
 * is read off that net, down to its mouth in the right atrium.
 */
function coronarySinus(great: Vec[]): { great: Vec[]; sinus: Vec[] } {
  const SINUS: Vec[] = [
    [1.7, 2.7, -2.0], [1.85, 2.0, -2.3], [2.3, 1.5, -2.7], [2.3, 0.6, -3.5], [2.05, -0.3, -3.95],
    [1.5, -1.2, -4.3], [0.4, -1.75, -4.2], [-0.6, -1.95, -3.4], [-1.2, -2.05, -2.8], [-1.75, -1.95, -2.35],
  ];
  const START: Vec = [2.3, 1.0, -3.1];
  const whole = smooth(resample([...great.slice(5).reverse(), ...SINUS], STEP), 24);
  const at = nearestOn(whole, START);
  return { great: whole.slice(0, at + 1).reverse(), sinus: whole.slice(at) };
}
