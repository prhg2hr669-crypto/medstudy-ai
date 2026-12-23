import { add, cross, dist, dot, norm, scale, sub, unit, type Vec } from './voxels';
import type { Field } from './field';
import { nearestOn, smooth, STEP, type VesselLine } from './lines';
import { noise, sequence } from './noise';
import { APEX_WARDS } from './plan';
import type { Store } from './store';
import { smoothstep } from './tissue';

/**
 * The coronary tree laid on the heart. Trunks and named branches keep the
 * course they have in the atlas and only move up or down to the surface;
 * the atlas stops there, so the usual smaller branches are grown on the
 * muscle, towards the apex, each keeping clear of the others. The app calls
 * these schematic.
 */

/** Which side of its parent a branch leaves from: 1 is the left, looking along the parent from outside the heart. */
type Side = 1 | -1;

/** Usual branches: parent, where they leave it (cm from its start), side, length and calibre in cm, pull towards the apex. */
const USUAL: [string, number, Side, number, number, number][] = [
  // Diagonals over the left ventricle, short branches over the right one.
  ['lad', 4.6, 1, 5.2, 0.085, 0.045],
  ['lad', 7.4, 1, 3.4, 0.062, 0.04],
  ['lad', 3.2, -1, 2.6, 0.05, 0.03],
  ['lad', 5.9, -1, 2.4, 0.045, 0.03],
  ['lad', 8.6, -1, 2.2, 0.04, 0.03],
  // Marginals of the circumflex.
  ['lcx', 3.6, -1, 5.2, 0.085, 0.1],
  ['lcx', 5.2, -1, 4.6, 0.07, 0.1],
  // Right coronary: conus branch, branches to the right ventricle, posterolateral branches.
  ['rca', 2.3, 1, 2.6, 0.055, 0],
  ['rca', 4.4, 1, 3.8, 0.07, 0.02],
  ['rca', 5.8, 1, 3.6, 0.065, 0.02],
  ['rca', 14.9, 1, 4, 0.07, 0.1],
  ['rca', 16.4, 1, 3.6, 0.065, 0.1],
  // Septal side of the posterior descending artery.
  ['pda', 2.2, 1, 1.8, 0.042, 0.03],
  ['pda', 3.2, -1, 1.8, 0.042, 0.03],
  ['pda', 4.6, 1, 1.6, 0.036, 0.03],
  ['pda', 5.6, -1, 1.5, 0.034, 0.03],
];
/** The vein keeps to this side of the artery it runs with. */
const BESIDE: [vein: string, artery: string, side: Side, from: number, to: number][] = [
  ['great cardiac vein', 'lad', 1, 12, Infinity],
  ['middle cardiac vein', 'pda', 1, 8, Infinity],
  ['coronary sinus', 'lcx', 1, 0, 60],
];

/** Where two vessels cross, the vein lies over the artery. */
const PASSES_OVER: Record<string, string[]> = { 'great cardiac vein': ['lcx', 'left main', 'first diagonal'] };

export const radiusAt = (l: VesselLine, i: number) => l.radius[0] + (l.radius[1] - l.radius[0]) * (i / (l.points.length - 1));

export function layVessels(store: Store) {
  const { grid } = store;
  const lines = store.loadJson<VesselLine[]>('lines');
  const surface = store.load('surface');
  const tissue = store.load('tissue');
  const lumen = store.load('cavity-left');
  const ventricles = (['lv', 'rv', 'sep'] as const).map((id) => store.load(id));
  const named = (name: string) => lines.find((l) => l.name === name)!;
  const arteries = lines.filter((l) => l.kind === 'artery');
  const outward = (p: Vec) => unit(grid.gradient(surface, p));

  const main = named('left main');
  // They begin in the wall of the aorta, and not in its lumen.
  for (const l of [main, named('rca')])
    l.points = l.points.slice(l.points.findIndex((p, i) => grid.sample(lumen, p) > 0.9 * radiusAt(l, i)));
  seat(main, 25);
  for (const l of arteries) {
    if (l === main) continue;
    if (l.name === 'lad' || l.name === 'lcx') l.points[0] = main.points.at(-1)!;
    else if (l.name !== 'rca') {
      const parent = named(l.name === 'first diagonal' ? 'lad' : l.name === 'left marginal' ? 'lcx' : 'rca').points;
      l.points[0] = parent[nearestOn(parent, l.points[0]!)]!;
    }
    seat(l, 30);
  }
  for (const l of lines) {
    if (l.kind === 'artery') continue;
    if (l.name === 'great cardiac vein') l.points[0] = named('coronary sinus').points[0]!;
    const rule = BESIDE.find(([vein]) => vein === l.name);
    if (rule) runBeside(l, named(rule[1]), rule[2], rule[3], rule[4]);
    seat(l, 30, arteries);
  }
  store.log('vessels of the atlas laid on the surface');

  const twigs = growBranches();
  store.log(twigs.length, 'small branches,', twigs.reduce((s, l) => s + (l.points.length - 1) * STEP, 0).toFixed(0), 'cm');
  store.saveJson('tree', [...lines, ...twigs]);

  /**
   * Moves a vessel up or down until it lies on the surface, beside the
   * arteries it runs with. Where the atlas has an artery deep in the fat,
   * between the roots of the great vessels, it stays there and only comes out
   * of the walls.
   */
  function seat(l: VesselLine, rounds: number, avoid: VesselLine[] = []) {
    const last = l.points.length - 1;
    const over = PASSES_OVER[l.name] ?? [];
    // Arteries stand out of the fat a little more than veins do.
    const lift = l.kind === 'vein' ? -0.05 : 0.15;
    let deep = l.points.map((p) => (l.kind === 'vein' ? 0 : smoothstep(0.34, 0.46, -grid.sample(surface, p))));
    for (let r = 0; r < 12; r++) deep = deep.map((x, i) => (2 * x + (deep[i - 1] ?? x) + (deep[i + 1] ?? x)) / 4);
    const fromWall = l === main || l.name === 'rca';
    /** How free a point is: the coronary arteries start inside the wall of the aorta, and the sinus ends inside the atrium. */
    const free = (i: number) =>
      (fromWall ? smoothstep(0.1, 0.9, i * STEP) : 1) * (l.name === 'coronary sinus' ? 1 - smoothstep(last - 13, last - 2, i) : 1);
    for (let r = 0; r < rounds; r++) {
      const p = l.points;
      l.points = p.map((q, i) => (i === 0 || i === last ? q : add(scale(q, 0.4), add(p[i - 1]!, p[i + 1]!), 0.3)));
      l.points = l.points.map((q, i) => {
        const radius = radiusAt(l, i);
        let v = q;
        let height = lift * radius;
        for (const a of avoid)
          for (let k = 0; k < a.points.length; k += 2) {
            const away = sub(v, a.points[k]!);
            const need = radius + radiusAt(a, k) + 0.03;
            if (norm(away) >= need + 0.3) continue;
            const n = outward(v);
            const along = add(away, n, -dot(away, n));
            const beside = norm(along);
            if (beside >= need) continue;
            if (over.includes(a.name)) height = Math.max(height, grid.sample(surface, a.points[k]!) + Math.sqrt(need * need - beside * beside));
            else if (norm(away) < need) v = add(v, unit(beside < 0.02 ? [n[1], -n[0], 0.1] : along), 0.6 * (need - norm(away)));
          }
        const rise = Math.max(-0.15, Math.min(0.15, height - grid.sample(surface, v)));
        const clear = Math.max(0, Math.min(0.1, radius + 0.02 - grid.sample(tissue, v)));
        v = add(v, outward(v), rise * free(i) * (1 - deep[i]!));
        return clear * deep[i]! > 0 ? add(v, unit(grid.gradient(tissue, v)), clear * free(i) * deep[i]!) : v;
      });
    }
  }

  /** A vein beside an artery keeps to the same side of it, instead of weaving over it. */
  function runBeside(vein: VesselLine, artery: VesselLine, side: Side, from: number, to: number) {
    const moved = vein.points.map((q, i) => {
      if (i < from || i > to) return q;
      const k = nearestOn(artery.points, q);
      const a = artery.points[k]!;
      if (dist(q, a) > 0.9) return q;
      const along = unit(sub(artery.points[Math.min(artery.points.length - 1, k + 3)]!, artery.points[Math.max(0, k - 3)]!));
      const across = scale(cross(outward(a), along), side);
      const off = dot(sub(q, a), across);
      const touching = radiusAt(artery, k) + 0.09 + radiusAt(vein, i);
      return add(q, across, Math.max(touching, Math.min(off, 0.42)) - off);
    });
    vein.points = smooth(moved, 12);
  }

  function growBranches(): VesselLine[] {
    const random = sequence(7);
    const grown: VesselLine[] = [];
    const taken = lines.flatMap((of) => of.points.map((p) => ({ p, of })));
    const muscle = (p: Vec) => Math.min(...ventricles.map((f: Field) => grid.sample(f, p)));
    const clearance = (p: Vec, parent: VesselLine) => {
      let d = Infinity;
      for (const t of taken) if (t.of !== parent && t.of.kind === parent.kind) d = Math.min(d, dist(t.p, p));
      return d;
    };
    const sidewards = (n: Vec, along: Vec) => unit(cross(n, along));

    const grow = (parent: VesselLine, i: number, side: Side, radius: number, reach: number, order: number, pull: number) => {
      const before = parent.points[Math.max(0, i - 2)]!;
      const after = parent.points[Math.min(parent.points.length - 1, i + 2)]!;
      let p = parent.points[i]!;
      const along = unit(sub(after, before));
      let heading = unit(add(scale(along, 0.95), sidewards(outward(p), along), side));
      const bend = 0.07 * (random() - 0.5);
      const points: Vec[] = [p];
      for (let s = STEP; s < reach; s += STEP) {
        const n = outward(p);
        const wander =
          0.6 * noise(1.3 * p[0], 1.3 * p[1], 1.3 * p[2], 11 + order) + 0.4 * noise(3.1 * p[0], 3.1 * p[1], 3.1 * p[2], 17 + order);
        heading = add(add(heading, add(APEX_WARDS, n, -dot(APEX_WARDS, n)), pull), cross(n, heading), 0.28 * (wander + bend));
        heading = unit(add(heading, n, -dot(heading, n)));
        p = add(p, heading, STEP);
        // A branch of a deep vessel comes up by degrees.
        p = add(p, outward(p), Math.max(-0.07, Math.min(0.07, 0.1 * radius - grid.sample(surface, p))));
        if (s > 1.4 && muscle(p) > 0.35) break;
        if (s > 0.5 && clearance(p, parent) < 0.24) break;
        points.push(p);
      }
      if (points.length < 7) return null;
      const line: VesselLine = {
        structure: parent.structure, name: `${parent.name}, branch`, kind: parent.kind, order, radius: [radius, 0.006], points: smooth(points, 6),
      };
      grown.push(line);
      for (const q of line.points) taken.push({ p: q, of: line });
      return line;
    };
    /** Smaller branches along a branch, on both sides in turn. */
    const divide = (l: VesselLine, every: number, reach: number, share: number, order: number, pull: number, from: number) => {
      let side: Side = 1;
      for (let i = from + Math.floor(4 * random()); i < l.points.length - 6; i += Math.round((every * (0.75 + 0.5 * random())) / STEP)) {
        const length = reach * (0.7 + 0.6 * random());
        const t = grow(l, i, side, Math.max(0.022, share * radiusAt(l, i)), length, order, pull);
        side = side === 1 ? -1 : 1;
        if (t && order < 4 && t.points.length > 14) divide(t, 0.62 * every, 0.5 * length, 0.68, order + 1, 0.8 * pull, 5);
      }
    };

    const roots: [VesselLine, number, number][] = [];
    for (const [name, cm, side, reach, radius, pull] of USUAL) {
      const parent = named(name);
      const t = grow(parent, Math.min(parent.points.length - 3, Math.round(cm / STEP)), side, radius, reach, 2, pull);
      if (t) roots.push([t, reach, pull]);
      else store.log(`no room for the branch of the ${name} at ${cm} cm`);
    }
    for (const [t, reach, pull] of roots) if (t.points.length > 14) divide(t, 0.75, 0.4 * reach, 0.6, 3, 0.7 * pull, 6);
    for (const l of arteries) if (l.order === 1) divide(l, 0.8, 1.6, 0.6, 3, 0.04, 6);
    for (const l of lines) if (l.kind === 'vein' && l.name !== 'coronary sinus') divide(l, 1.6, 2.2, 0.45, 3, -0.04, 10);
    return grown;
  }
}
