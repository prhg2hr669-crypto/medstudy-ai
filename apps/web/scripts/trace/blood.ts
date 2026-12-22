import type * as THREE from 'three';
import { PotentialFlow, type Streamline } from './streams';
import {
  add,
  cross,
  dist,
  dot,
  lerp,
  scale,
  shortestPath,
  sub,
  union,
  unit,
  type Grid,
  type Vec,
} from './voxels';

/**
 * The way of the blood through half a heart: from its veins, through atrium
 * and ventricle, to the root of its artery, as lines that never cross a wall.
 * They are the lines of an ideal fluid in the cavities of the atlas
 * (streams.ts), so they show where blood goes and not its vortices.
 */

export interface Vessel {
  curve: THREE.Curve<THREE.Vector3>;
  radius: number;
}

/** What the blood of both halves goes through or around. */
export interface Hollows {
  grid: Grid;
  /** Walls of the chambers. */
  muscle: Uint8Array;
  /** Papillary muscles and leaflets of the valves. */
  obstacles: Uint8Array;
  /** Space inside the heart, without the clefts of the trabeculae. */
  cavity: Uint8Array;
}

export interface HalfHeart {
  /** Distance from the wall of the atrium. */
  toAtrium: Float32Array;
  /** Each with its share of the blood that comes back. */
  veins: (Vessel & { share: number })[];
  artery: Vessel;
  /** Vessels that this blood does not enter. */
  others: Vessel[];
  /** Centres of the two valves. */
  inlet: Vec;
  outlet: Vec;
  /** The far end of the ventricle. */
  apex: Vec;
  /**
   * A curtain between inflow and outflow tract, as pairs [depth from the valves towards the apex, distance from
   * their middle towards the outlet], cm. Blood that fills a ventricle runs along the inlet to the apical part and
   * comes back along the outlet; without the curtain an ideal fluid would take the short cut under the valves.
   */
  curtain: [number, number][];
}

/**
 * Lines cut at the same stations, from the veins to the artery. Drops take the lines one after the other, so the
 * order is such that neighbours in the queue run far from each other.
 */
export interface BloodWay {
  /** Index of the vein of each line. */
  from: number[];
  /** By line, then by station. */
  lines: Vec[][];
  /** Stations at the plane of the two valves. */
  inlet: number;
  outlet: number;
  /** Mean distance covered at each station, cm. */
  distance: number[];
  /** Section of the whole stream from each station to the next, cm². */
  area: number[];
}

/** Thickness given to the wall of the vessels, so that no blood leaks between them, cm. */
const WALL = 0.18;
/** The lines begin this far up the veins and end this far up the artery, cm. */
export const START = 0.35;
export const END = 1.6;
/** Distance between two stations, cm. */
const SPACING = 0.32;
/** Room left between the lines and what is solid, cm: a drop has a size, and in a beat walls and blood do not move quite alike. */
const MARGIN = 0.16;

const vec = (v: THREE.Vector3): Vec => [v.x, v.y, v.z];
const middle = (points: Vec[]): Vec =>
  scale(
    points.reduce<Vec>((a, p) => add(a, p), [0, 0, 0]),
    1 / points.length,
  );

/** A stretch of a vessel, cm from its start; before it the vessel goes on straight. */
function stretch({ curve }: Vessel, from: number, to: number): Vec[] {
  const length = curve.getLength();
  const n = Math.ceil((to - from) / 0.05);
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / n;
    return s < 0
      ? add(vec(curve.getPointAt(0)), vec(curve.getTangentAt(0)), s)
      : vec(curve.getPointAt(Math.min(1, s / length)));
  });
}

/** The space that the blood of this half fills. */
function spaceOf({ grid, muscle, obstacles, cavity }: Hollows, half: HalfHeart): Uint8Array {
  const { veins, artery, others, toAtrium } = half;
  const toMuscle = grid.distanceTo(muscle);
  const lumen = new Uint8Array(grid.size);
  const walls = new Uint8Array(grid.size);
  const tube = (set: Uint8Array, v: Vessel, from: number, to: number, r: number) => grid.addTube(set, stretch(v, from, to), () => r);
  tube(lumen, artery, -1.3, END + 1, artery.radius);
  tube(walls, artery, 0.15, END + 1.4, artery.radius + WALL);
  for (const v of others) tube(walls, v, -1.3, 5, v.radius + WALL);

  const heart = middle([...veins.map((v) => vec(v.curve.getPointAt(0))), half.inlet, half.inlet]);
  for (const v of veins) {
    tube(lumen, v, 0, START + 0.8, v.radius);
    tube(walls, v, 0.25, START + 1.2, v.radius + WALL);
    // A vein can open into the atrium through a narrow funnel: its blood takes the widest way.
    const opening = vec(v.curve.getPointAt(0));
    const funnel = shortestPath(
      grid,
      (i) => !muscle[i] && (cavity[i] === 1 || toAtrium[i]! < 0.5 || dist(grid.at(i), opening) < v.radius),
      (i) => 1 + 0.1 / (toMuscle[i]! + 0.05),
      grid.nearest(opening),
      (i) => cavity[i] === 1 && dist(grid.at(i), heart) < 1,
    );
    if (!funnel) throw new Error('a vein does not open into its atrium');
    for (const p of funnel) grid.addTube(lumen, [p], () => Math.min(0.9 * v.radius, toMuscle[grid.nearest(p)]!));
  }

  const base = lerp(half.inlet, half.outlet, 0.5);
  const down = unit(sub(half.apex, base));
  const valves = sub(half.outlet, half.inlet);
  const across = unit(add(valves, down, -dot(valves, down)));
  const { curtain } = half;
  const inCurtain = (i: number) => {
    const d = sub(grid.at(i), base);
    const depth = dot(d, down);
    const k = curtain.findIndex(([h]) => h > depth);
    if (k < 1) return false;
    const [[h0, x0], [h1, x1]] = [curtain[k - 1]!, curtain[k]!];
    return Math.abs(dot(d, across) - x0 - ((x1 - x0) * (depth - h0)) / (h1 - h0)) < 0.07;
  };
  return Uint8Array.from(cavity, (x, i) =>
    (lumen[i] || (x && !walls[i])) && !muscle[i] && !obstacles[i] && !inCurtain(i) ? 1 : 0,
  );
}

/** Value of `out` where the growing `key` reaches `value`. */
function whereIs(key: number[], value: number): { i: number; k: number } {
  let lo = 0;
  let hi = key.length - 1;
  if (value <= key[0]!) return { i: 0, k: 0 };
  if (value >= key[hi]!) return { i: hi - 1, k: 1 };
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (key[mid]! <= value) lo = mid;
    else hi = mid;
  }
  return { i: lo, k: (value - key[lo]!) / (key[hi]! - key[lo]! || 1) };
}

interface Course extends Streamline {
  /** Distance covered at each point, cm. */
  arc: number[];
  /** Where it crosses the two valves, as distances. */
  inlet: number;
  outlet: number;
}
const between = (values: number[], { i, k }: { i: number; k: number }) => values[i]! + (values[i + 1]! - values[i]!) * k;

/** Moves the points of a line away from what is solid, as far as there is room. */
const keepOff = (grid: Grid, toSolid: Float32Array, line: Vec[]): Vec[] =>
  line.map((p) => {
    let q = p;
    for (let n = 0; n < 12; n++) {
      const short = MARGIN - grid.sample(toSolid, q);
      if (short <= 0) break;
      q = add(q, unit(grid.gradient(toSolid, q)), Math.min(0.03, short));
    }
    return q;
  });

/** An order of the lines, taken in a circle, in which those that follow each other are far apart. */
function inTurn(lines: Vec[][]): number[] {
  const near = lines.map((a) => lines.map((b) => 1 / (0.05 + a.reduce((sum, p, i) => sum + dist(p, b[i]!) ** 2, 0) / a.length)));
  const n = lines.length;
  const order = lines.map((_, k) => k);
  /** How close the line in a place is to those just before and after it. */
  const crowding = (at: number) => {
    let sum = 0;
    for (const gap of [1, 2, 3, 4, 5]) for (const way of [-gap, gap]) sum += near[order[at]!]![order[(at + way + n) % n]!]! / gap;
    return sum;
  };
  const swap = (a: number, b: number) => ([order[a], order[b]] = [order[b]!, order[a]!]);
  for (let better = true; better; ) {
    better = false;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const before = crowding(a) + crowding(b);
        swap(a, b);
        if (crowding(a) + crowding(b) < before - 1e-9) better = true;
        else swap(a, b);
      }
  }
  return order;
}

/** Distance at which a line goes through the opening of a valve, or null when it slips by outside the leaflets. */
function crossing({ points, arc }: { points: Vec[]; arc: number[] }, valve: Vec, axis: Vec, clear: (a: Vec, b: Vec) => boolean) {
  const side = points.map((p) => dot(sub(p, valve), axis));
  for (let i = 0; i + 1 < side.length; i++)
    if (side[i]! < 0 && side[i + 1]! >= 0 && dist(points[i]!, valve) < 2.5 && clear(valve, points[i]!))
      return arc[i]! + ((arc[i + 1]! - arc[i]!) * side[i]!) / (side[i]! - side[i + 1]!);
  return null;
}

export function traceBlood(heart: Hollows, half: HalfHeart, count: number): BloodWay {
  const { grid } = heart;
  const space = spaceOf(heart, half);
  /** Voxels of a vessel in a thin slab across it. */
  const section = (v: Vessel, s: number) => {
    const u = s / v.curve.getLength();
    const [centre, axis] = [vec(v.curve.getPointAt(u)), vec(v.curve.getTangentAt(u))];
    const voxels: number[] = [];
    for (let i = 0; i < grid.size; i++) {
      if (!space[i]) continue;
      const d = sub(grid.at(i), centre);
      if (Math.abs(dot(d, axis)) < 0.75 * grid.h && Math.hypot(...d) < 0.97 * v.radius) voxels.push(i);
    }
    return { voxels, centre, axis };
  };
  const mouths = half.veins.map((v) => section(v, START));
  const exit = new Uint8Array(grid.size);
  for (const i of section(half.artery, END).voxels) exit[i] = 1;
  const flow = new PotentialFlow(
    grid,
    space,
    mouths.map(({ voxels }, k) => ({ voxels, share: half.veins[k]!.share })),
    exit,
  );

  const { obstacles, muscle } = heart;
  /** Whether nothing solid lies between two points. */
  const clear = (a: Vec, b: Vec) => {
    const n = Math.ceil(dist(a, b) / (grid.h / 2));
    return Array.from({ length: n + 1 }, (_, i) => grid.nearest(lerp(a, b, i / n))).every((i) => !obstacles[i] && !muscle[i]);
  };
  const axisOf = (v: Vessel) => vec(v.curve.getTangentAt(0));
  const intoVentricle = unit(sub(half.apex, half.inlet));

  // The lines start evenly over each vein, in number with its share.
  const from: number[] = [];
  const courses: Course[] = [];
  half.veins.forEach((v, k) => {
    const { centre, axis } = mouths[k]!;
    const n = Math.round(count * v.share);
    const a = unit(cross(axis, [0.3, 0.8, 0.5]));
    const b = cross(axis, a);
    for (let i = 0; i < n; i++) {
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      let course: Course | null = null;
      // A line can end in still blood beside a corner of the wall, or slip between a valve and the wall: then the next one.
      for (let r = 0.85 * v.radius * Math.sqrt((i + 0.5) / n); !course && r > 0.02; r *= 0.93) {
        const line = flow.line(add(add(centre, a, r * Math.cos(angle)), b, r * Math.sin(angle)));
        if (!line) continue;
        let s = 0;
        const arc = line.points.map((p, j) => (s += j ? dist(p, line.points[j - 1]!) : 0));
        const inlet = crossing({ ...line, arc }, half.inlet, intoVentricle, clear);
        const outlet = crossing({ ...line, arc }, half.outlet, axisOf(half.artery), clear);
        if (inlet !== null && outlet !== null) course = { ...line, arc, inlet, outlet };
      }
      if (!course) throw new Error('no line from a vein');
      from.push(k);
      courses.push(course);
    }
  });

  /* The same stations on all the lines. Near a valve the steps are alike on every line, so that the blood goes through it at
     one speed; the longer lines have longer steps in the middle of the chamber. */
  const mean = (f: (c: Course) => number) => courses.reduce((a, c) => a + f(c), 0) / courses.length;
  type Place = (c: Course) => { i: number; k: number };
  const stations = (a: (c: Course) => number, b: (c: Course) => number): Place[] => {
    const length = mean((c) => b(c) - a(c));
    const n = Math.max(2, Math.round(length / SPACING));
    // Integral of a trapezium with ramps of 30%, from 0 to 1.
    const ramp = 0.3;
    const grown = (u: number): number => (u > 0.5 ? 1 - grown(1 - u) : (u < ramp ? u ** 2 / (2 * ramp) : u - ramp / 2) / (1 - ramp));
    return Array.from({ length: n }, (_, i) => (c) => {
      const spare = b(c) - a(c) - length;
      if (spare < -0.65 * length) throw new Error('a line is too short for its chamber');
      return whereIs(c.arc, a(c) + (length * i) / n + spare * grown(i / n));
    });
  };
  const [start, first, second, end] = [() => 0, (c: Course) => c.inlet, (c: Course) => c.outlet, (c: Course) => c.arc.at(-1)!];
  const [atrium, ventricle, root] = [stations(start, first), stations(first, second), stations(second, end)];
  const places: Place[] = [...atrium, ...ventricle, ...root, (c) => whereIs(c.arc, end(c))];
  const [inlet, outlet] = [atrium.length, atrium.length + ventricle.length];
  const distance = places.map((place) => mean((c) => between(c.arc, place(c))));
  const volume = places.map((place) => mean((c) => between(c.time, place(c))));
  const raw = distance.slice(1).map((d, i) => (volume[i + 1]! - volume[i]!) / (d - distance[i]!));
  const chamber = (i: number) => (i < inlet ? 0 : i < outlet ? 1 : 2);
  const toSolid = grid.distanceTo(union([muscle, obstacles]));
  const lines = courses.map((c) => {
    const line = places.map((place) => {
      const { i, k } = place(c);
      return lerp(c.points[i]!, c.points[i + 1]!, k);
    });
    return keepOff(grid, toSolid, line);
  });
  const order = inTurn(lines);
  return {
    from: order.map((k) => from[k]!),
    lines: order.map((k) => lines[k]!),
    inlet,
    outlet,
    distance,
    // Averaged over a centimetre: a few lines in slow blood make the section jump from a station to the next.
    area: raw.map((_, i) => {
      const w = raw.map((_, j) => (chamber(i) === chamber(j) ? Math.exp(-0.5 * ((i - j) / 3) ** 2) : 0));
      return raw.reduce((a, x, j) => a + x * w[j]!, 0) / w.reduce((a, x) => a + x, 0);
    }),
  };
}
