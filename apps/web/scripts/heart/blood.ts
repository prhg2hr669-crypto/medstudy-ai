import { add, dist, dot, Grid, lerp, sub, unit, type Vec } from './voxels';
import { readAtlas } from './atlas';
import { pointAt } from './mesh';
import { partFields } from './parts';
import { ENDS, OFFSET, ROOT_AXIS, VALVES, type End, type Side } from './plan';
import { toRest, type Motion } from './pose';
import type { AtlasFiles } from './solids';
import type { Store } from './store';
import { PotentialFlow, type Streamline } from './streams';
import { smoothstep } from './tissue';

/**
 * The way of the blood through each half of the heart: forty lines from the
 * cut ends of the veins to those of the arteries, all inside the cavities of
 * the model. They are the lines of an ideal fluid (streams.ts), so they show
 * where blood goes and not its vortices. The app lays the queue of the blood
 * along them (D-045).
 */

/** Lines cut at the same stations, in the heart at rest. */
export interface BloodWay {
  lines: number;
  stations: number;
  /** First station of the atrium, of the ventricle and of the artery. */
  rooms: { atrium: number; ventricle: number; artery: number };
  /** Vein each line comes from, and artery it goes to, as indices of the lists of ends. */
  from: number[];
  to: number[];
  /** Length of the stretch from each station to the next, cm, and section of the whole stream there, cm². */
  step: number[];
  area: number[];
  /** By line, then by station: place, cm, and size of the drops, 0 at the cut ends. */
  points: number[];
  size: number[];
}

/** Where blood comes in and goes out: the cut ends of plan.ts with their share of the flow. */
const SHARES: Record<Side, { veins: [end: number, share: number][]; arteries: [end: number, share: number][] }> = {
  // About a third of the output goes to the branches of the arch.
  left: { veins: [[4, 0.25], [5, 0.25], [6, 0.25], [7, 0.25]], arteries: [[0, 0.68], [1, 0.16], [2, 0.06], [3, 0.1]] },
  // About a third of the blood comes back through the superior vena cava; the right lung is the larger one.
  right: { veins: [[2, 0.175], [3, 0.175], [5, 0.65]], arteries: [[0, 0.55], [1, 0.45]] },
};
const ROUTE: Record<Side, { inlet: string; outlet: string; parts: { ventricle: number[]; atrium: number[]; artery: number[]; veins: number[] } }> = {
  left: { inlet: 'mitral_valve', outlet: 'aortic_valve', parts: { ventricle: [0, 2, 10], atrium: [3], artery: [5], veins: [9] } },
  right: { inlet: 'tricuspid_valve', outlet: 'pulmonary_valve', parts: { ventricle: [1, 2, 11], atrium: [4], artery: [6], veins: [7, 8] } },
};
/**
 * A curtain between inflow and outflow tract, as pairs [depth from the valves
 * towards the apex, distance from their middle towards the outlet], cm. Blood
 * that fills a ventricle runs along the inlet to the apical part and comes
 * back along the outlet; without the curtain an ideal fluid would take the
 * short cut under the valves.
 */
const CURTAIN: Record<Side, [number, number][]> = {
  // Goes on from the edge of the anterior mitral leaflet.
  left: [[1.6, -1], [3, -1.05], [5.6, -0.75]],
  // Along the crest between the inflow and the outflow tract, then beside the septum.
  right: [[-0.1, 0.3], [1.2, -0.3], [3, -0.9], [4.8, -1]],
};

const LINES = 40;
/** Side of the cells of the fluid, cm. */
const CELL = 0.085;
/** Distance between two stations, in the chambers and in the arteries, cm. */
const SPACING = 0.32;
const DOWN = 0.35;
/** Drops appear and vanish over this length at the cut ends, cm. */
const FADE = 0.8;
/** Room left between the lines and the walls, cm: a drop has a size. */
const MARGIN = 0.16;

export async function traceBlood(store: Store, files: AtlasFiles) {
  const { grid } = store;
  const cells = new Grid(grid.lo, add(grid.lo, [grid.n[0] - 1, grid.n[1] - 1, grid.n[2] - 1], grid.h), CELL);
  const motion = store.loadJson<Motion>('motion');
  const atlas = await readAtlas(files.heart, OFFSET);
  const sheets = cells.shell(
    [...Object.values(VALVES)].map((name) => atlas.get(name)!).reduce((all, m) => ({
      positions: Float32Array.from([...all.positions, ...m.positions]),
      indices: Uint32Array.from([...all.indices, ...Array.from(m.indices, (i) => i + all.positions.length / 3)]),
    })),
  );
  // A cell more on each side: a drop has a size, and from a station to the next a line runs straight.
  const leaflets = Uint8Array.from(sheets);
  const beside = cells.neighbours().filter(({ length }) => length < 1.1 * CELL);
  sheets.forEach((on, q) => on && beside.forEach(({ step }) => (leaflets[q + step] = 1)));
  const parts = partFields(store);
  const middleOf = (name: string): Vec => {
    const [lo, hi]: [Vec, Vec] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    const m = atlas.get(name)!;
    for (let v = 0; v < m.positions.length / 3; v++)
      pointAt(m, v).forEach((x, k) => {
        lo[k] = Math.min(lo[k]!, x);
        hi[k] = Math.max(hi[k]!, x);
      });
    return lerp(lo, hi, 0.5);
  };
  const ways = {} as Record<Side, BloodWay>;
  for (const side of ['left', 'right'] as const) {
    const cavity = store.load(`cavity-${side}`);
    const route = ROUTE[side];
    const [inlet, outlet] = [middleOf(VALVES[route.inlet]!), middleOf(VALVES[route.outlet]!)];
    const ids = Object.values(route.parts).flat();
    const roomAt = (p: Vec): keyof typeof route.parts => {
      const best = ids.reduce((a, i) => (grid.sample(parts[i]!, p) < grid.sample(parts[a]!, p) ? i : a));
      return (Object.keys(route.parts) as (keyof typeof route.parts)[]).find((k) => route.parts[k].includes(best))!;
    };
    ways[side] = traceHalf(store, motion, cells, cavity, leaflets, side, inlet, outlet, roomAt);
  }
  store.saveJson('blood', ways);
}

function traceHalf(
  store: Store,
  motion: Motion,
  cells: Grid,
  cavity: Float32Array,
  leaflets: Uint8Array,
  side: Side,
  inlet: Vec,
  outlet: Vec,
  roomAt: (p: Vec) => 'ventricle' | 'atrium' | 'artery' | 'veins',
): BloodWay {
  const { grid } = store;
  const depth = Float32Array.from({ length: cells.size }, (_, q) => grid.sample(cavity, cells.at(q)));
  const base = lerp(inlet, outlet, 0.5);
  let apex = base;
  for (let q = 0; q < cells.size; q += 3) if (depth[q]! < -0.1 && dist(cells.at(q), base) > dist(apex, base) && roomAt(cells.at(q)) === 'ventricle') apex = cells.at(q);
  store.log(side, 'heart: far end of the ventricle', apex.map((x) => x.toFixed(1)).join());

  /* The space of the fluid: the cavity without leaflets and curtain. */
  const down = unit(sub(apex, base));
  const across = unit(add(sub(outlet, inlet), down, -dot(sub(outlet, inlet), down)));
  const curtain = CURTAIN[side];
  const inCurtain = (p: Vec) => {
    const d = sub(p, base);
    const deep = dot(d, down);
    const k = curtain.findIndex(([h]) => h > deep);
    if (k < 1) return false;
    const [[h0, x0], [h1, x1]] = [curtain[k - 1]!, curtain[k]!];
    return Math.abs(dot(d, across) - x0 - ((x1 - x0) * (deep - h0)) / (h1 - h0)) < 0.07;
  };
  const near = 1.2 * dist(apex, base);
  const open = Uint8Array.from(depth, (d, q) => (d < -0.02 && !leaflets[q] && !(dist(cells.at(q), base) < near && inCurtain(cells.at(q))) ? 1 : 0));

  /* A slice of each cut end, just inside it. */
  const slice = (end: End, inside: number) => {
    const out = unit(end.out);
    const middle = add(end.at, out, (end.longer ?? 0) - inside);
    const voxels: number[] = [];
    for (let q = 0; q < cells.size; q++) {
      if (!open[q]) continue;
      const d = sub(cells.at(q), middle);
      if (Math.abs(dot(d, out)) < 0.75 * CELL && Math.hypot(...d) < end.radius + 0.4) voxels.push(q);
    }
    if (voxels.length < 10) throw new Error(`no blood at the end of ${end.of}`);
    return { voxels, middle, out };
  };
  const { veins, arteries } = SHARES[side];
  const mouths = veins.map(([e]) => slice(ENDS[side][e]!, 0.1));
  const exits = arteries.map(([e]) => slice(ENDS[side][e]!, 0.1));
  const flow = new PotentialFlow(
    cells,
    open,
    mouths.map(({ voxels }, k) => ({ voxels, share: veins[k]![1] })),
    exits.map(({ voxels }, k) => ({ voxels, share: arteries[k]![1] })),
  );
  store.log(side, 'potential');

  /* Lines that start evenly over each vein, in number with its share. */
  interface Course extends Streamline {
    from: number;
    /** Distance covered at each point, cm; and where it enters each room. */
    arc: number[];
    atrium: number;
    inlet: number;
    outlet: number;
  }
  const clear = (a: Vec, b: Vec) => {
    const n = Math.ceil(dist(a, b) / (CELL / 2));
    return Array.from({ length: n + 1 }, (_, i) => cells.nearest(lerp(a, b, i / n))).every((q) => depth[q]! < 0 && !leaflets[q]);
  };
  /** Where a line goes through the opening of a valve, or null when it slips by outside the leaflets. */
  const crossing = (points: Vec[], arc: number[], valve: Vec, axis: Vec) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [dot(sub(points[i]!, valve), axis), dot(sub(points[i + 1]!, valve), axis)];
      if (a < 0 && b >= 0 && dist(points[i]!, valve) < 2.5 && clear(valve, points[i]!)) return arc[i]! + ((arc[i + 1]! - arc[i]!) * a) / (a - b);
    }
    return null;
  };
  const outwards = side === 'left' ? ROOT_AXIS : motion.rings.pulmonary.out;
  const courses: Course[] = [];
  mouths.forEach(({ voxels, middle }, k) => {
    const count = Math.round(LINES * veins[k]![1]);
    // Places far from each other and from the wall.
    const room = voxels.filter((q) => depth[q]! < -0.12);
    const starts: Vec[] = [];
    const candidates = room.map((q) => cells.at(q));
    let tries = 0;
    let found = 0;
    while (found < count) {
      if (tries++ > 6 * count + 200 || !candidates.length) throw new Error(`only ${found} lines of ${count} from vein ${k}`);
      const next = candidates.reduce((best, p) => {
        const far = (q: Vec) => Math.min(...starts.map((s) => dist(s, q)), 0.6 + 0.3 * dist(q, middle));
        return far(p) > far(best) ? p : best;
      });
      candidates.splice(candidates.indexOf(next), 1);
      const line = flow.line(next);
      if (!line) continue;
      let s = 0;
      const arc = line.points.map((p, j) => (s += j ? dist(p, line.points[j - 1]!) : 0));
      const [first, second] = [crossing(line.points, arc, inlet, unit(sub(apex, inlet))), crossing(line.points, arc, outlet, outwards)];
      if (first === null || second === null || second < first) continue;
      const enters = line.points.findIndex((p) => roomAt(p) === 'atrium');
      starts.push(next);
      courses.push({ ...line, from: k, arc, atrium: arc[Math.max(0, enters)]!, inlet: first, outlet: second });
      found++;
    }
  });
  store.log(side, courses.length, 'lines, to the arteries', exits.map((_, e) => courses.filter((c) => c.exit === e).length).join(', '));

  /* The same stations on all the lines. */
  const whereIs = (key: number[], value: number) => {
    let [lo, hi] = [0, key.length - 1];
    if (value <= key[0]!) return { i: 0, k: 0 };
    if (value >= key[hi]!) return { i: hi - 1, k: 1 };
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (key[mid]! <= value) lo = mid;
      else hi = mid;
    }
    return { i: lo, k: (value - key[lo]!) / (key[hi]! - key[lo]! || 1) };
  };
  const between = (values: number[], { i, k }: { i: number; k: number }) => values[i]! + (values[i + 1]! - values[i]!) * k;
  const mean = (f: (c: Course) => number) => courses.reduce((a, c) => a + f(c), 0) / courses.length;
  type Place = (c: Course) => { i: number; k: number };
  /** In a chamber: near a valve the steps are alike on every line, the longer lines have longer steps in the middle. */
  const stations = (a: (c: Course) => number, b: (c: Course) => number): Place[] => {
    const length = mean((c) => b(c) - a(c));
    const n = Math.max(2, Math.round(length / SPACING));
    const ramp = 0.3;
    const grown = (u: number): number => (u > 0.5 ? 1 - grown(1 - u) : (u < ramp ? u ** 2 / (2 * ramp) : u - ramp / 2) / (1 - ramp));
    return Array.from({ length: n }, (_, i) => (c) => whereIs(c.arc, a(c) + (length * i) / n + Math.max(-0.65 * length, b(c) - a(c) - length) * grown(i / n)));
  };
  const atrium = stations((c) => c.atrium, (c) => c.inlet);
  const ventricle = stations((c) => c.inlet, (c) => c.outlet);
  // Up the veins by equal volume: all the blood of a slice arrives together, faster in the narrower veins.
  const volumeIn = (c: Course) => between(c.time, whereIs(c.arc, c.atrium));
  const slowest = Math.max(...courses.map(volumeIn));
  const swift = Math.max(...veins.map((_, k) => {
    const own = courses.filter((c) => c.from === k);
    return own.reduce((s, c) => s + c.atrium / volumeIn(c), 0) / own.length;
  }));
  const slab = SPACING / swift;
  const venous = Math.ceil(slowest / slab);
  const veinPlaces: Place[] = Array.from({ length: venous }, (_, i) => (c) => whereIs(c.time, volumeIn(c) - (venous - i) * slab));
  // Down the arteries at one speed.
  const longest = Math.max(...courses.map((c) => c.arc.at(-1)! - c.outlet));
  const arterial = Math.ceil(longest / DOWN) + 1;
  const arteryPlaces: Place[] = Array.from({ length: arterial }, (_, i) => (c) => whereIs(c.arc, c.outlet + i * DOWN));

  const places = [...veinPlaces, ...atrium, ...ventricle, ...arteryPlaces];
  const rooms = { atrium: venous, ventricle: venous + atrium.length, artery: venous + atrium.length + ventricle.length };
  const volumes = places.map((place) => mean((c) => between(c.time, place(c))));

  const placed = courses.map((c) =>
    places.map((place) => {
      const { i, k } = place(c);
      return keepOff(grid, cavity, leaflets, cells, lerp(c.points[i]!, c.points[i + 1]!, k));
    }),
  );
  const rest = placed.map((line) => line.map((p) => toRest(motion, p)));
  const order = inTurn(rest.map((line) => line.map((p) => p.point)));
  const step: number[] = [];
  const area: number[] = [];
  for (let i = 0; i + 1 < places.length; i++) {
    // Down an artery the lines that have come to its end no longer count.
    const next = (i + 1 - rooms.artery) * DOWN;
    const runs = rest.filter((_, k) => next <= 0 || courses[k]!.outlet + next <= courses[k]!.arc.at(-1)!);
    const length = runs.length ? runs.reduce((s, line) => s + dist(line[i]!.point, line[i + 1]!.point), 0) / runs.length : DOWN;
    const grown = rest.reduce((s, line) => s + line[i]!.stretch, 0) / rest.length;
    step.push(length);
    area.push(((volumes[i + 1]! - volumes[i]!) * grown) / Math.max(1e-3, length));
  }
  step.push(step.at(-1)!);
  area.push(area.at(-1)!);
  // In the veins only the volume between two stations counts.
  for (let i = 0; i < venous; i++) [step[i], area[i]] = [slab, 1];
  const inRoom = (i: number) => (i < venous ? 0 : i < rooms.ventricle ? 1 : i < rooms.artery ? 2 : 3);
  // Averaged over a centimetre: a few lines in slow blood make the section jump from a station to the next.
  const even = area.map((x, i) => {
    if (i < venous) return x;
    let [sum, all] = [0, 0];
    area.forEach((y, j) => {
      if (inRoom(i) !== inRoom(j)) return;
      const w = Math.exp(-0.5 * ((i - j) / 3) ** 2);
      sum += w * y;
      all += w;
    });
    return sum / all;
  });
  const chosen = order.map((k) => ({ c: courses[k]!, line: rest[k]! }));
  const round = (x: number, digits = 3) => Number(x.toFixed(digits));
  store.log(side, places.length, 'stations: atrium from', rooms.atrium, 'ventricle from', rooms.ventricle, 'artery from', rooms.artery, '| section', even.slice(venous, rooms.artery + 8).map((x) => x.toFixed(0)).join(' '));
  return {
    lines: chosen.length,
    stations: places.length,
    rooms,
    from: chosen.map(({ c }) => c.from),
    to: chosen.map(({ c }) => c.exit),
    step: step.map((x) => round(x)),
    area: even.map((x) => round(x, 2)),
    points: chosen.flatMap(({ line }) => line.flatMap((p) => p.point.map((x) => round(x)))),
    size: chosen.flatMap(({ c }) =>
      places.map((place, i) => {
        const at = i < venous && volumeIn(c) - (venous - i) * slab < 0 ? 0 : between(c.arc, place(c));
        return round(smoothstep(0, FADE, at) * smoothstep(0, FADE, c.arc.at(-1)! - at));
      }),
    ),
  };
}

/** Moves a point away from walls and leaflets, as far as there is room. */
function keepOff(grid: Grid, cavity: Float32Array, leaflets: Uint8Array, cells: Grid, p: Vec): Vec {
  let q = p;
  for (let n = 0; n < 12; n++) {
    const short = MARGIN + grid.sample(cavity, q);
    if (short <= 0) break;
    const next = add(q, unit(grid.gradient(cavity, q)), -Math.min(0.03, short));
    if (leaflets[cells.nearest(next)]) break;
    q = next;
  }
  return q;
}

/** An order of the lines, taken in a circle, in which those that follow each other are far apart. */
function inTurn(lines: Vec[][]): number[] {
  const near = lines.map((a) => lines.map((b) => 1 / (0.05 + a.reduce((sum, p, i) => sum + dist(p, b[i]!) ** 2, 0) / a.length)));
  const n = lines.length;
  const order = lines.map((_, k) => k);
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
