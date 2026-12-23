import type { LatticeShape } from '../../src/components/heart/motion/lattice';
import { amplitudesFor, CHAMBERS, TERMS, volumeAt, type Chamber } from '../../src/components/heart/motion/volumes';
import { add, cross, dist, dot, norm, scale, sub, unit, type Grid, type Vec } from './voxels';
import type { Field } from './field';
import { partFields, PARTS } from './parts';
import { APEX } from './plan';
import { TOUCHES } from './shade';
import { displacementAt, Solver, type Pull } from './solver';
import type { Store } from './store';
import { smoothstep } from './tissue';

/**
 * How the heart moves. The atlas shows it near the end of systole. Four
 * displacements, one per chamber, make each fuller or emptier; the app adds
 * them up in the measure that gives every chamber the volume of the
 * simulation.
 *
 * Each displacement is the smoothest one that brings the walls near where
 * they are known to go, with no change of volume of the muscle: that alone
 * thins the wall as the chamber fills and thickens it as it empties. Known
 * places: the plane of the valves goes up and down towards an apex that stays
 * almost still, the inner wall moves more than the outer one, the apex turns
 * against the base, the veins and the far ends of the arteries are fixed.
 *
 * Straight displacements are only good for small movements, so the model is
 * first brought, by steps, halfway between its emptiest and its fullest: that
 * is the heart at rest in the app.
 */

/** Distance between control points, cm. */
const STEP = 1;

/**
 * What the drawn chambers hold beyond the volume of the simulation, ml: the
 * right atrium of the atlas has a wide appendage and mouths of the veins that
 * the simulation leaves out.
 */
export const EXTRA: Record<Chamber, number> = { lv: 0, rv: 0, la: 0, ra: 32 };
/** Volumes at rest, ml: the middle of the beat of a healthy adult in the simulation, and the extra. */
export const REST: Record<Chamber, number> = { lv: 88, rv: 84, la: 50, ra: 34 + EXTRA.ra };
/** Steps from the atlas to the heart at rest. */
const APPROACH = 3;

/** Movement of a chamber as it fills, in cm and degrees; only the proportions matter. */
const FILLING = {
  /** Of the rings of the valves, away from the apex. */
  mitral: 1.25,
  tricuspid: 1.3,
  /** Of the inner wall across itself, halfway down the ventricle. */
  lv: 1,
  rv: 0.85,
  la: 0.42,
  ra: 0.5,
  /** The apex turns clockwise seen from below while the ventricle fills, the base a little the other way. */
  twist: { apex: -8, base: 3 },
};

interface Ring {
  centre: Vec;
  /** Out of the ventricle. */
  out: Vec;
  area: number;
}
const LEFT = { ventricle: [0, 2, 10], atrium: [3], artery: [5], veins: [9] };
const RIGHT = { ventricle: [1, 2, 11], atrium: [4], artery: [6], veins: [7, 8] };

/** Which part each place of a cavity is nearest to; 255 outside. */
function cavityParts(grid: Grid, cavity: Field, parts: readonly Field[], ids: readonly number[]): Uint8Array {
  const out = new Uint8Array(cavity.length).fill(255);
  for (let q = 0; q < out.length; q++) {
    if (cavity[q]! >= 0) continue;
    let best = ids[0]!;
    for (const i of ids) if (parts[i]![q]! < parts[best]![q]!) best = i;
    out[q] = best;
  }
  return out;
}

/** The orifice between two spaces: where the blood of one touches that of the other. */
function ringBetween(grid: Grid, label: Uint8Array, from: readonly number[], to: readonly number[]): Ring {
  const steps = [1, grid.index(0, 1, 0), grid.index(0, 0, 1)];
  let centre: Vec = [0, 0, 0];
  const out: Vec = [0, 0, 0];
  let n = 0;
  for (let q = 0; q < label.length - steps[2]!; q++) {
    const a = label[q]!;
    if (a === 255) continue;
    for (let k = 0; k < 3; k++) {
      const b = label[q + steps[k]!]!;
      if (b === 255 || a === b) continue;
      const sign = from.includes(a) && to.includes(b) ? 1 : from.includes(b) && to.includes(a) ? -1 : 0;
      if (!sign) continue;
      centre = add(centre, grid.at(q));
      out[k]! += sign;
      n++;
    }
  }
  return { centre: scale(centre, 1 / n), out: unit(out), area: norm(out) * grid.h * grid.h };
}

/** What is known of a place on a wall, wherever the wall is. */
interface Wall {
  at: Vec;
  normal: Vec;
  /** Movement asked of it by each chamber: along the surface normal, and in space. */
  asks: { chamber: Chamber; across: number; to: Vec; weight: number; slides?: boolean }[];
}

export function findMotion(store: Store) {
  const { grid } = store;
  const parts = partFields(store);
  const arterial = store.load('cavity-left');
  const cavities = {
    left: cavityParts(grid, arterial, parts, [...LEFT.ventricle, ...LEFT.atrium, ...LEFT.artery, ...LEFT.veins]),
    right: cavityParts(grid, store.load('cavity-right'), parts, [...RIGHT.ventricle, ...RIGHT.atrium, ...RIGHT.artery, ...RIGHT.veins]),
  };
  const rings = {
    mitral: ringBetween(grid, cavities.left, LEFT.ventricle, LEFT.atrium),
    aortic: ringBetween(grid, cavities.left, LEFT.ventricle, LEFT.artery),
    tricuspid: ringBetween(grid, cavities.right, RIGHT.ventricle, RIGHT.atrium),
    pulmonary: ringBetween(grid, cavities.right, RIGHT.ventricle, RIGHT.artery),
  };
  for (const [id, r] of Object.entries(rings))
    store.log(id.padEnd(10), 'centre', r.centre.map((x) => x.toFixed(2)).join(), 'out', r.out.map((x) => x.toFixed(2)).join(), 'area', r.area.toFixed(1), 'cm²');

  /** Axis of a ventricle, from its base to the end of its cavity. */
  const axisOf = (label: Uint8Array, ids: readonly number[], base: Vec) => {
    const towards = unit(sub(APEX, base));
    let best = { p: base, h: 0 };
    for (let q = 0; q < label.length; q++) {
      if (!ids.includes(label[q]!)) continue;
      const p = grid.at(q);
      const h = dot(sub(p, base), towards);
      if (h > best.h) best = { p, h };
    }
    return { base, down: unit(sub(best.p, base)), length: dist(best.p, base) };
  };
  const axes = {
    lv: axisOf(cavities.left, LEFT.ventricle, add(scale(rings.mitral.centre, 0.6), rings.aortic.centre, 0.4)),
    rv: axisOf(cavities.right, RIGHT.ventricle, rings.tricuspid.centre),
  };
  store.log('left ventricle', axes.lv.length.toFixed(1), 'cm long, right', axes.rv.length.toFixed(1));

  const walls = knownWalls(store, parts, arterial, rings, axes);
  store.log(walls.length, 'places on the walls');

  /* Places in the muscle and in the blood, moved along with the walls. */
  const tissue = store.load('tissue');
  const muscle: Vec[] = [];
  const blood: { at: Vec; chamber: number; share: number }[] = [];
  const spaces = [
    [cavities.left, LEFT.ventricle], [cavities.right, RIGHT.ventricle], [cavities.left, LEFT.atrium], [cavities.right, RIGHT.atrium],
  ] as const;
  const [coarse, fine] = [5, 3];
  for (let k = 1; k < grid.n[2]; k++)
    for (let j = 1; j < grid.n[1]; j++)
      for (let i = 1; i < grid.n[0]; i++) {
        const every = (n: number) => i % n === 1 && j % n === 1 && k % n === 1;
        const q = grid.index(i, j, k);
        if (every(coarse) && tissue[q]! < -0.03) {
          let nearest = 0;
          for (let p = 1; p < parts.length; p++) if (parts[p]![q]! < parts[nearest]![q]!) nearest = p;
          if (nearest < 3) muscle.push(grid.at(q));
        }
        if (every(fine))
          spaces.forEach(([label, ids], chamber) => {
            if (ids.includes(label[q]!)) blood.push({ at: grid.at(q), chamber, share: (fine * grid.h) ** 3 });
          });
      }
  store.log(muscle.length, 'places in the muscle,', blood.length, 'in the blood');

  const [lo, hi] = [grid.lo, add(grid.lo, [grid.n[0] - 1, grid.n[1] - 1, grid.n[2] - 1], grid.h)];
  const lattice: LatticeShape = {
    lo: [lo[0] - STEP, lo[1] - STEP, lo[2] - STEP],
    step: STEP,
    n: [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]!) / STEP) + 3) as Vec,
  };
  store.log('lattice', lattice.n.join(' × '));

  const solve = () => {
    const solver = new Solver(lattice, muscle);
    return CHAMBERS.map((c) => {
      const { values, rounds, misfit } = solver.solve(
        walls.flatMap(({ at, normal, asks }) =>
          asks.filter((a) => a.chamber === c).map((a): Pull => ({ at, to: add(a.to, normal, a.across), weight: a.weight, along: a.slides ? normal : undefined })),
        ),
      );
      store.log(' ', c, 'found in', rounds, 'rounds, walls within', misfit.toFixed(3), 'cm');
      return values;
    });
  };

  const warps: number[][] = [];
  let modes: Float32Array[] = [];
  let volumes: number[][] = [];
  for (let step = 0; ; step++) {
    modes = solve();
    volumes = volumePolynomials(lattice, modes, blood);
    store.log(step ? `step ${step}` : 'atlas', volumes.map((v, i) => `${CHAMBERS[i]} ${v[0]!.toFixed(1)}`).join(', '), 'ml');
    if (step === APPROACH) break;
    const target = CHAMBERS.map((c, i) => volumes[i]![0]! + (REST[c] - volumes[i]![0]!) / (APPROACH - step));
    const a = amplitudesFor(volumes, target, new Float64Array(4));
    const warp = Array.from(modes[0]!, (_, i) => modes.reduce((s, m, c) => s + a[c]! * m[i]!, 0));
    warps.push(warp);
    const at = (p: Vec) => warpAt(lattice, warp, p);
    for (const w of walls) {
      const { point, turn } = at(w.at);
      w.at = point;
      w.normal = turn(w.normal);
    }
    muscle.forEach((p, i) => (muscle[i] = at(p).point));
    for (const b of blood) {
      const { point, stretch } = at(b.at);
      b.at = point;
      b.share *= stretch;
    }
  }
  // One unit of each mode is 36 ml to begin with: about half of what a normal beat moves.
  const unitsOf = CHAMBERS.map((_, i) => 36 / volumes[i]![1 + i]!);
  modes = modes.map((m, i) => m.map((x) => x * unitsOf[i]!));
  volumes = volumePolynomials(lattice, modes, blood);

  const round = (x: number) => Math.round(x * 1e4) / 1e4;
  store.saveJson('motion', {
    lattice,
    volumes: volumes.map((v) => v.map(round)),
    modes: modes.map((m) => Array.from(m, round)),
    warps: warps.map((w) => w.map(round)),
    rings,
    axes,
  });
  report(store, lattice, modes, muscle, volumes);
}

/** Where each part of the walls goes when each of the chambers fills. */
function knownWalls(
  store: Store,
  parts: readonly Field[],
  arterial: Field,
  rings: Record<'mitral' | 'aortic' | 'tricuspid' | 'pulmonary', Ring>,
  axes: Record<'lv' | 'rv', { base: Vec; down: Vec; length: number }>,
): Wall[] {
  const { grid } = store;
  const PART = Object.fromEntries(PARTS.map((id, i) => [id, i])) as Record<(typeof PARTS)[number], number>;
  const none: Vec = [0, 0, 0];
  /** 1 at the base, 0 at the apex. */
  const height = (a: (typeof axes)['lv'], p: Vec) => 1 - Math.min(1.1, Math.max(0, dot(sub(p, a.base), a.down) / a.length));
  return sampleSurface(store, 0.33).map(({ at, normal, part, inner }): Wall => {
    const asks: Wall['asks'] = [];
    const still = (chambers: readonly Chamber[], weight: number) => {
      for (const chamber of chambers) asks.push({ chamber, across: 0, to: none, weight });
    };
    if (part === PART['papillary-left'] || part === PART['papillary-right']) {
      still(part === PART['papillary-left'] ? ['rv', 'la', 'ra'] : ['lv', 'la', 'ra'], 0.1);
    } else if (part === PART.left_ventricle || part === PART.interventricular_septum) {
      const h = height(axes.lv, at);
      const up = scale(axes.lv.down, -FILLING.mitral * h);
      const angle = ((FILLING.twist.apex + (FILLING.twist.base - FILLING.twist.apex) * h) * Math.PI) / 180;
      const to = add(up, cross(axes.lv.down, sub(at, axes.lv.base)), angle);
      // The septum is seen from inside the right ventricle too: there it slides, as the outer wall does.
      if (inner && grid.sample(arterial, add(at, normal, 0.12)) < 0) {
        const across = FILLING.lv * (1 - 0.65 * smoothstep(0.6, 1, h)) * (0.7 + 0.3 * smoothstep(0, 0.3, h));
        asks.push({ chamber: 'lv', across: -across, to, weight: 1 });
      } else asks.push({ chamber: 'lv', across: 0, to, weight: 0.4, slides: true });
      still(['rv', 'la', 'ra'], part === PART.interventricular_septum ? 0.6 : 0.3);
    } else if (part === PART.right_ventricle) {
      const h = height(axes.rv, at);
      // Free wall: the more the farther from where it is attached to the left ventricle.
      const free = smoothstep(0.2, 1.4, Math.min(grid.sample(parts[PART.left_ventricle]!, at), grid.sample(parts[PART.interventricular_septum]!, at)));
      const outflow = 1 - smoothstep(0.5, 3, dist(at, rings.pulmonary.centre));
      const to = scale(axes.rv.down, -(1 - 0.45 * outflow) * FILLING.tricuspid * h);
      if (inner) {
        const across = FILLING.rv * (1 - 0.6 * smoothstep(0.7, 1, h)) * (0.6 + 0.4 * smoothstep(0, 0.3, h));
        asks.push({ chamber: 'rv', across: -across, to, weight: 0.05 + 0.95 * free });
      } else asks.push({ chamber: 'rv', across: 0, to, weight: 0.3 * free, slides: true });
      still(['lv'], 0.03);
      still(['la', 'ra'], 0.3);
    } else if (part === PART.left_atrium || part === PART.right_atrium) {
      const left = part === PART.left_atrium;
      const ring = left ? rings.mitral : rings.tricuspid;
      const away = Math.abs(dot(sub(at, ring.centre), ring.out));
      const chamber = left ? 'la' : 'ra';
      // The septum between the atria hardly moves.
      const septum = 1 - 0.7 * (1 - smoothstep(0.1, 0.5, grid.sample(parts[left ? PART.right_atrium : PART.left_atrium]!, at)));
      if (inner) asks.push({ chamber, across: -FILLING[chamber] * smoothstep(0.2, 1.4, away) * septum, to: none, weight: 1 });
      still([left ? 'ra' : 'la'], 0.3);
      // The plane of the valves pulls the wall next to it; the roof stays.
      still([left ? 'lv' : 'rv'], 0.35 * smoothstep(1.5, 3.2, away));
      still([left ? 'rv' : 'lv'], 0.05);
    } else if (part === PART.aorta) {
      const share = 1 - smoothstep(0.2, 4, dist(at, rings.aortic.centre));
      asks.push({ chamber: 'lv', across: 0, to: scale(axes.lv.down, -0.9 * FILLING.mitral * share), weight: 0.5 });
      still(['rv', 'la', 'ra'], 0.3);
    } else if (part === PART.pulmonary_trunk) {
      const share = 1 - smoothstep(0.2, 4, dist(at, rings.pulmonary.centre));
      asks.push({ chamber: 'rv', across: 0, to: scale(axes.rv.down, -0.55 * FILLING.tricuspid * share), weight: 0.5 });
      asks.push({ chamber: 'lv', across: 0, to: scale(axes.lv.down, -0.4 * share), weight: 0.2 });
      still(['la', 'ra'], 0.3);
    } else still(CHAMBERS, 0.5);
    return { at, normal, asks };
  });
}

/** A place moved by a displacement: where it goes, how its surroundings stretch, and where a normal turns. */
export function warpAt(lattice: LatticeShape, warp: ArrayLike<number>, p: Vec) {
  const { d, g } = displacementAt(lattice, [warp], p);
  const m = g[0]!;
  const rows: [Vec, Vec, Vec] = [
    [1 + m[0][0], m[0][1], m[0][2]],
    [m[1][0], 1 + m[1][1], m[1][2]],
    [m[2][0], m[2][1], 1 + m[2][2]],
  ];
  const cofactors: [Vec, Vec, Vec] = [cross(rows[1], rows[2]), cross(rows[2], rows[0]), cross(rows[0], rows[1])];
  return {
    point: add(p, d[0]!),
    stretch: dot(rows[0], cofactors[0]),
    turn: (n: Vec): Vec => unit([dot(cofactors[0], n), dot(cofactors[1], n), dot(cofactors[2], n)]),
  };
}

/** Places on the walls about `spacing` apart. */
function sampleSurface(store: Store, spacing: number) {
  const seen = new Set<string>();
  const out: { at: Vec; normal: Vec; part: number; inner: boolean }[] = [];
  const ids: readonly string[] = PARTS;
  for (const [id, m] of store.loadMeshes('tissue')) {
    const part = id.startsWith('papillary_lv') ? ids.indexOf('papillary-left') : id.startsWith('papillary_rv') ? ids.indexOf('papillary-right') : ids.indexOf(id);
    for (let v = 0; v < m.positions.length; v += 3) {
      const at: Vec = [m.positions[v]!, m.positions[v + 1]!, m.positions[v + 2]!];
      const inner = m.kind[(4 * v) / 3 + 3]! === TOUCHES.inside;
      const key = `${part},${inner},${at.map((x) => Math.round(x / spacing)).join()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ at, normal: [m.normals[v]!, m.normals[v + 1]!, m.normals[v + 2]!], part, inner });
    }
  }
  return out;
}

const determinant = (a: Vec, b: Vec, c: Vec) => dot(a, cross(b, c));

/**
 * Volume of each chamber, in ml, for any amplitude of the four modes: the sum
 * over its places of how much each stretches, which is a polynomial.
 */
function volumePolynomials(lattice: LatticeShape, modes: readonly Float32Array[], blood: readonly { at: Vec; chamber: number; share: number }[]) {
  const sums = CHAMBERS.map(() => new Array<number>(TERMS.length).fill(0));
  const unitRows: [Vec, Vec, Vec] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // The rows of the matrix are sums: its determinant opens up into one term for each choice of one addend per row.
  const choices: { rows: Vec; term: number }[] = [];
  for (let a = 0; a < 5; a++)
    for (let b = 0; b < 5; b++)
      for (let c = 0; c < 5; c++)
        choices.push({ rows: [a, b, c], term: INDEX.get([a, b, c].filter((x) => x > 0).map((x) => x - 1).sort((x, y) => x - y).join())! });
  for (const { at, chamber, share } of blood) {
    const rows = [unitRows, ...displacementAt(lattice, modes, at).g];
    const sum = sums[chamber]!;
    for (const { rows: [a, b, c], term } of choices) sum[term]! += share * determinant(rows[a]![0], rows[b]![1], rows[c]![2]);
  }
  return sums;
}
const INDEX = new Map(TERMS.map((t, i) => [t.join(), i]));

function report(store: Store, lattice: LatticeShape, modes: readonly Float32Array[], muscle: readonly Vec[], volumes: readonly (readonly number[])[]) {
  const show = (a: readonly number[]) => {
    let [least, most, off] = [Infinity, -Infinity, 0];
    let where: Vec = [0, 0, 0];
    for (const p of muscle) {
      const { g } = displacementAt(lattice, modes, p);
      const row = (r: number): Vec => {
        const v: Vec = [r === 0 ? 1 : 0, r === 1 ? 1 : 0, r === 2 ? 1 : 0];
        g.forEach((m, c) => m[r]!.forEach((x, k) => (v[k]! += a[c]! * x)));
        return v;
      };
      const J = determinant(row(0), row(1), row(2));
      if (J < least) where = p;
      least = Math.min(least, J);
      most = Math.max(most, J);
      off += J - 1;
    }
    store.log(
      `amplitudes ${a.join(' ')}:`, CHAMBERS.map((c, i) => `${c} ${volumeAt(volumes[i]!, a).toFixed(0)}`).join('  '), 'ml; muscle',
      `${((100 * off) / muscle.length).toFixed(1)} % of volume (${least.toFixed(2)} at ${where.map((x) => x.toFixed(1)).join()} to ${most.toFixed(2)})`,
    );
  };
  /** Volumes of the simulation: a healthy heart at its fullest and emptiest, then the extremes of its conditions. */
  const BEATS = { full: [127, 121, 33, 18], empty: [54, 48, 66, 49], 'aortic regurgitation': [171, 115, 42, 17], 'mitral stenosis': [109, 114, 91, 17], haemorrhage: [37, 36, 43, 32] };
  for (const [name, [l, r, la, ra]] of Object.entries(BEATS)) {
    store.log(name);
    show(Array.from(amplitudesFor(volumes, [l!, r!, la!, ra! + EXTRA.ra], new Float64Array(4)), (x) => Math.round(x * 100) / 100));
  }
}
