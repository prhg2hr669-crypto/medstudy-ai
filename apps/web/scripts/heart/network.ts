import { add, cross, dist, dot, scale, sub, unit, type Vec } from './voxels';

/** Where the fibres run: a sheet at a constant depth under the endocardium. */
export interface Sheet {
  /** Nearest point of the sheet. */
  place(p: Vec): Vec;
  /** Into the wall. */
  normal(p: Vec): Vec;
  /** Whether the fibres reach this point. */
  has(p: Vec): boolean;
}

export interface NetworkOptions {
  /** Mean length of a branch, cm. */
  length: number;
  /** Angle between a branch and the two it divides into, radians. */
  angle: number;
  /** How much a branch turns away from the nearest one: 0 not at all. */
  repel: number;
  /** A branch stops when it comes this close to another, cm. */
  gap: number;
  generations: number;
  random: () => number;
}

/**
 * Grows a branching network over a sheet: each branch divides in two, turns
 * away from the branches already there and stops where it would meet one.
 *
 * Method: Sahli Costabal, Hurtado & Kuhl, "Generating Purkinje networks in
 * the human heart", J Biomech 2016;49:2455–2465 (PMC4917481). Written from
 * the description in the paper, with shorter branches and wider angles so
 * that the network can be read on a screen.
 */
export function growNetwork(sheet: Sheet, seeds: { at: Vec; towards: Vec }[], taken: Vec[], o: NetworkOptions): Vec[][] {
  const STEP = 0.12;
  const nodes: { p: Vec; family: number }[] = taken.map((p) => ({ p, family: -1 }));
  const done: Vec[][] = [];
  const flat = (d: Vec, n: Vec) => unit(add(d, n, -dot(d, n)));
  const turn = (d: Vec, n: Vec, angle: number) => add(scale(d, Math.cos(angle)), cross(n, d), Math.sin(angle));
  const bell = () => (o.random() + o.random() + o.random() - 1.5) / 0.5; // near a normal distribution
  let families = 0;
  let queue = seeds.map((s) => ({ at: sheet.place(s.at), towards: s.towards, family: -1, generation: 0 }));
  while (queue.length) {
    const next: typeof queue = [];
    for (const b of queue) {
      const steps = Math.max(2, Math.round((o.length * Math.min(1.6, Math.max(0.5, 1 + 0.4 * bell()))) / STEP));
      const line = [b.at];
      let d = flat(b.towards, sheet.normal(b.at));
      let whole = true;
      for (let s = 0; s < steps; s++) {
        const here = line[line.length - 1]!;
        let closest: Vec | null = null;
        let gap = Infinity;
        for (const n of nodes) {
          // Sisters start from the same point, and the mother ends there.
          if (n.family === b.family || (s < 3 && dist(n.p, b.at) < 0.4)) continue;
          const g = dist(n.p, here);
          if (g < gap) {
            gap = g;
            closest = n.p;
          }
        }
        const normal = sheet.normal(here);
        if (closest && gap > 1e-6) d = add(d, unit(sub(here, closest)), o.repel);
        d = flat(d, normal);
        const p = sheet.place(add(here, d, STEP));
        if (!sheet.has(p) || dist(p, here) < STEP * 0.4) {
          whole = false;
          break;
        }
        line.push(p);
        if (gap < o.gap && s > 2) {
          whole = false;
          break;
        }
      }
      if (line.length < 3) continue;
      const family = families++;
      for (const p of line.slice(1)) nodes.push({ p, family: b.generation === 0 ? family : b.family });
      done.push(line);
      if (!whole || b.generation + 1 >= o.generations) continue;
      const end = line[line.length - 1]!;
      const towards = sub(end, line[line.length - 2]!);
      const normal = sheet.normal(end);
      for (const side of o.random() < 0.5 ? [1, -1] : [-1, 1])
        next.push({ at: end, towards: turn(flat(towards, normal), normal, side * o.angle), family, generation: b.generation + 1 });
    }
    queue = next;
  }
  return done;
}
