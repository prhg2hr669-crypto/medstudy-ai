import { growNetwork, type Sheet } from './network';
import { add, cross, dist, dot, Grid, lengthOf, lerp, resample, scale, shortestPath, smooth, sub, unit, type Vec } from './voxels';
import { readAtlas } from './atlas';
import { combine } from './field';
import type { VesselLine } from './lines';
import { pointAt, type Mesh } from './mesh';
import { APEX, HEART, OFFSET, VALVES } from './plan';
import type { AtlasFiles } from './solids';
import type { Store } from './store';

/**
 * The conduction system, which no atlas of ours contains: its course is
 * computed on the walls with the rules of anatomy, and the app says that it is
 * schematic (D-014, D-044). Sinus node in the groove at the mouth of the
 * superior vena cava, atrioventricular node in the triangle of Koch, bundle of
 * His across the crest of the septum, a left branch that opens like a fan, a
 * right one that crosses the cavity in the moderator band, and the network of
 * Purkinje under the endocardium of both ventricles.
 *
 * It also says when each place of the muscle is reached by the impulse.
 */

export interface Fibre {
  structure: 'sa_node' | 'av_node' | 'his_bundle' | 'left_bundle_branch' | 'right_bundle_branch' | 'purkinje_network';
  points: Vec[];
  /** Along the line, cm; a node is thicker in its middle. */
  radius: number[];
  /** When the impulse is at each point, ms: from the sinus node for the nodes, from the end of the atrioventricular node for the others. */
  time: number[];
}

/** Speed of the impulse, cm/ms. In the atrium it follows the crista terminalis and the bundle of Bachmann. */
const SPEED = { atrium: 0.1, his: 0.1, fibres: 0.2, ventricle: 0.06 };
/** The network gives the impulse to the muscle at the ends of its branches, with this delay, ms. */
const JUNCTION = 7;

/** Points between two places of the same line, with the radius of a spindle. */
const spindle = (points: Vec[], radius: number) => points.map((_, i) => radius * (0.35 + 0.65 * Math.sin((Math.PI * i) / (points.length - 1)) ** 0.7));

export async function layConduction(store: Store, files: AtlasFiles) {
  const { grid } = store;
  const atlas = await readAtlas(files.heart, OFFSET);
  const pointsOf = (m: Mesh) => Array.from({ length: m.positions.length / 3 }, (_, i) => pointAt(m, i));
  const septum = pointsOf(atlas.get(HEART.sep[0])!);
  const valve = Object.fromEntries(Object.entries(VALVES).map(([id, name]) => [id, pointsOf(atlas.get(name)!)]));
  const centre = (points: readonly Vec[]) => scale([0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]!)) + Math.max(...points.map((p) => p[k]!))) as Vec, 0.5);
  const smallest = <T>(items: Iterable<T>, value: (x: T) => number): T => {
    let [best, at]: [T | undefined, number] = [undefined, Infinity];
    for (const x of items) {
      const v = value(x);
      if (v < at) [best, at] = [x, v];
    }
    if (best === undefined) throw new Error('nothing to choose from');
    return best;
  };

  const [lv, rv, ra] = [store.load('lv'), store.load('rv'), store.load('ra')];
  const outer = store.load('outer');
  const blood = store.load('blood');
  /** Zero on a sheet a millimetre under the endocardium, less where the wall is thin. */
  const under = combine((b, o) => b - Math.min(0.1, 0.35 * Math.max(0, b - o)), blood, outer);
  const wall = { left: lv, right: rv };
  type Chamber = keyof typeof wall;
  const at = (q: number) => grid.at(q);
  store.log('sheet under the endocardium');

  const lining = (side: Chamber) => {
    const out: number[] = [];
    const w = wall[side];
    for (let q = 0; q < grid.size; q++) if (Math.abs(under[q]!) < 0.045 && w[q]! < 0.03) out.push(q);
    return out;
  };
  const linings = { left: lining('left'), right: lining('right') };
  const seated = (q: number) => grid.project(under, at(q));
  const along = (a: Vec, b: Vec, side: Chamber): Vec[] => {
    const w = wall[side];
    const path = shortestPath(
      grid,
      (q) => Math.abs(under[q]!) < 0.075 && (w[q]! < 0.06 || dist(at(q), a) < 0.6),
      () => 1,
      grid.nearest(a),
      (q) => dist(at(q), b) < 0.12,
    );
    if (!path) throw new Error(`no way under the endocardium from ${a.join()} to ${b.join()}`);
    let p = path;
    for (let round = 0; round < 3; round++) p = smooth(p, 0.25).map((x) => grid.project(under, x));
    return p;
  };

  /* Where the septum, the right atrium, the tricuspid and the aortic valve meet the bundle of His crosses. */
  const nearest = (points: readonly Vec[], p: Vec) => points.reduce((d, q) => Math.min(d, dist(p, q)), Infinity);
  const crest = smallest(
    septum.filter((_, i) => i % 3 === 0),
    (p) => nearest(valve.aortic_valve!, p) + nearest(valve.tricuspid_valve!, p) + Math.max(0, grid.sample(ra, p)),
  );
  const mouth = store.loadJson<VesselLine[]>('lines').find((l) => l.name === 'coronary sinus')!.points.at(-1)!;
  // Triangle of Koch: between the mouth of the coronary sinus and that point, in the wall of the right atrium.
  const avNode = grid.project(ra, lerp(crest, mouth, 0.42), -0.06);
  const leftStart = seated(smallest(linings.left, (q) => dist(at(q), crest)));
  store.log('crest of the septum', crest.map((x) => x.toFixed(2)).join(), '| node', avNode.map((x) => x.toFixed(2)).join());

  /** Where a papillary muscle rises from the wall: the nearest point to its half away from the valve. */
  const root = (id: string, side: Chamber, from: Vec) => {
    const points = pointsOf(muscles.get(id)!).sort((p, q) => dist(q, from) - dist(p, from));
    const half = points.slice(0, Math.ceil(0.45 * points.length));
    return seated(smallest(linings[side], (q) => nearest(half, at(q))));
  };
  const muscles = store.loadMeshes<Mesh>('papillaries');
  const [mitral, tricuspid] = [centre(valve.mitral_valve!), centre(valve.tricuspid_valve!)];
  const anterolateral = root('papillary_lv_anterolateral', 'left', mitral);
  const posteromedial = root('papillary_lv_posteromedial', 'left', mitral);
  const anterior = root('papillary_rv_anterior', 'right', tricuspid);

  /* Left branch: a short trunk under the aortic valve, then three fascicles that open like a fan. */
  const leftApex = seated(smallest(linings.left, (q) => dist(at(q), APEX)));
  const middle = seated(smallest(linings.left.filter((q) => rv[q]! < 1.7), (q) => dist(at(q), lerp(leftStart, leftApex, 0.52))));
  const trunk = resample(along(leftStart, middle, 'left'), 0.05).slice(0, 26);
  const fork = trunk.at(-1)!;
  const fascicles = [anterolateral, middle, posteromedial].map((to) => along(fork, to, 'left'));

  /* Right branch: down the right side of the septum, then across the cavity in the moderator band. */
  const rightStart = seated(smallest(linings.right, (q) => dist(at(q), crest)));
  const takeOff = seated(smallest(linings.right.filter((q) => lv[q]! < 1.1), (q) => dist(at(q), anterior)));
  const right = along(rightStart, takeOff, 'right');
  const sag = add(lerp(takeOff, anterior, 0.5), [0, -0.25, 0]);
  const band = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return lerp(lerp(takeOff, sag, t), lerp(sag, anterior, t), t);
  });
  store.log('fascicles', fascicles.map((f) => lengthOf(f).toFixed(1)).join(', '), '| right branch', lengthOf(right).toFixed(1), 'and', lengthOf(band).toFixed(1), 'cm in the band');

  /* Network of Purkinje: not in the part nearest to the valves, the last to be activated. */
  let state = 20261222;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const into = (p: Vec) => unit(grid.gradient(blood, p));
  const sheet = (side: Chamber, origin: Vec, end: Vec): Sheet => {
    const axis = sub(end, origin);
    return {
      place: (p) => grid.project(under, p),
      normal: into,
      has: (p) => grid.sample(wall[side], p) < 0 && Math.abs(grid.sample(under, p)) < 0.05 && dot(sub(p, origin), axis) / dot(axis, axis) > 0.3,
    };
  };
  const heading = (line: Vec[], i = line.length - 1) => sub(line[i]!, line[Math.max(0, i - 6)]!);
  /** Fibres leave a fascicle from its end and, on alternate sides, along its lower part. */
  const offshoots = (line: Vec[], every: number) => {
    const out = [{ at: line.at(-1)!, towards: heading(line) }];
    const gap = Math.round(every / 0.05);
    for (let i = line.length - gap, side = 1; i > line.length * 0.3; i -= gap, side = -side) {
      const d = unit(heading(line, i));
      out.push({ at: line[i]!, towards: add(d, cross(into(line[i]!), d), 1.6 * side) });
    }
    return out;
  };
  const base = lerp(tricuspid, centre(valve.pulmonary_valve!), 0.5);
  const far = linings.right.reduce((a, q) => (dist(at(q), base) > dist(a, base) ? at(q) : a), base);
  const options = { length: 0.85, angle: 0.42, repel: 0.16, gap: 0.3, generations: 9, random };
  const twigs = [
    ...growNetwork(sheet('left', lerp(mitral, centre(valve.aortic_valve!), 0.5), APEX), fascicles.flatMap((f) => offshoots(f, 0.8)), [...trunk, ...fascicles.flat()], options),
    ...growNetwork(
      sheet('right', base, far),
      [{ at: anterior, towards: sub(far, anterior) }, { at: anterior, towards: sub(base, anterior) }, ...offshoots(right, 1.1)],
      right,
      options,
    ),
  ];
  store.log('network', twigs.length, 'branches');

  /* Sinus node: a spindle in the terminal groove, from the front of the mouth of the superior vena cava downwards. */
  const sulcus: Vec[] = [];
  let p: Vec = [-5.0, 3.05, -1.2];
  for (let i = 0; i < 8; i++) {
    p = grid.project(outer, p, -0.07);
    sulcus.push(p);
    p = add(p, unit(sub([-3.87, -2.58, -2.38], p)), 0.2);
  }

  /* Times along the lines. */
  const fibres: Fibre[] = [];
  const lay = (structure: Fibre['structure'], line: Vec[], radius: [number, number], start: number, speed: number) => {
    const points = resample(line, 0.2);
    const time = [start];
    for (let i = 1; i < points.length; i++) time.push(time[i - 1]! + dist(points[i]!, points[i - 1]!) / speed);
    fibres.push({ structure, points, radius: points.map((_, i) => radius[0] + ((radius[1] - radius[0]) * i) / (points.length - 1)), time });
    return time.at(-1)!;
  };
  const node = (structure: Fibre['structure'], points: Vec[], radius: number, last: number) =>
    fibres.push({ structure, points, radius: spindle(points, radius), time: points.map((_, i) => (last * i) / (points.length - 1)) });
  node('sa_node', sulcus, 0.2, 10);
  const towardsCrest = unit(sub(crest, avNode));
  node('av_node', [-0.3, -0.15, 0, 0.15, 0.3].map((s) => add(avNode, towardsCrest, s)), 0.2, 80);
  const his = lay('his_bundle', smooth([avNode, lerp(avNode, crest, 0.5), crest, leftStart], 0.2), [0.11, 0.1], 0, SPEED.his);
  const split = lay('left_bundle_branch', trunk, [0.1, 0.09], his, SPEED.fibres);
  for (const f of fascicles) lay('left_bundle_branch', f, [0.08, 0.05], split, SPEED.fibres);
  lay('right_bundle_branch', [crest, ...right, ...band.slice(1)], [0.08, 0.05], his, SPEED.fibres);
  // A twig starts when the impulse reaches the fibre it leaves from: the nearest point already laid.
  const reached = fibres.filter((f) => f.structure.endsWith('branch')).flatMap((f) => f.points.map((q, i) => ({ q, t: f.time[i]! })));
  for (const twig of twigs) {
    const from = smallest(reached, (r) => dist(r.q, twig[0]!));
    lay('purkinje_network', twig, [0.032, 0.026], from.t + dist(from.q, twig[0]!) / SPEED.fibres, SPEED.fibres);
    const laid = fibres.at(-1)!;
    laid.points.forEach((q, i) => reached.push({ q, t: laid.time[i]! }));
  }
  store.saveJson('conduction', fibres);
  activate(store, fibres);
}

/**
 * When the impulse reaches each place of the muscle, ms: the atria from the
 * sinus node, the ventricles from the network. Two fields, because they touch
 * at the valves and each has a clock of its own.
 */
function activate(store: Store, fibres: readonly Fibre[]) {
  const { grid } = store;
  const coarse = new Grid(grid.lo, add(grid.lo, [grid.n[0] - 1, grid.n[1] - 1, grid.n[2] - 1], grid.h), 0.14);
  const sampled = (ids: string[]) => {
    const fields = ids.map((id) => store.load(id));
    return Float32Array.from({ length: coarse.size }, (_, q) => Math.min(...fields.map((f) => grid.sample(f, coarse.at(q)))));
  };
  const atria = sampled(['la', 'ra']);
  const ventricles = sampled(['lv', 'rv', 'sep', 'papillary-left', 'papillary-right']);
  const tissue = sampled(['tissue']);
  /** Muscle of the atria, or of the ventricles: the ring of the valves keeps the impulse from passing between them. */
  const atrial = (q: number) => tissue[q]! < 0.07 && atria[q]! < 0.5 && atria[q]! < ventricles[q]!;
  const ventricular = (q: number) => tissue[q]! < 0.07 && ventricles[q]! < 0.5 && ventricles[q]! <= atria[q]!;
  // In full precision: rounded, a time could seem earlier than itself, and the search would never end.
  const times = new Float64Array(coarse.size).fill(Infinity);
  const spread = (open: (q: number) => boolean, speed: number, from: { p: Vec; t: number }[]) => {
    const heap = new Heap();
    for (const { p, t } of from) {
      const q = coarse.nearest(p);
      if (t < times[q]!) {
        times[q] = t;
        heap.push(t, q);
      }
    }
    const steps = coarse.neighbours();
    for (let next = heap.pop(); next; next = heap.pop()) {
      const [t, q] = next;
      if (t > times[q]!) continue;
      for (const { step, length } of steps) {
        const r = q + step;
        const then = t + length / speed;
        if (open(r) && then < times[r]!) {
          times[r] = then;
          heap.push(then, r);
        }
      }
    }
  };
  const starts = (id: Fibre['structure']) => fibres.filter((f) => f.structure === id).flatMap((f) => f.points.map((p, i) => ({ p, t: f.time[i]! })));
  spread(atrial, SPEED.atrium, starts('sa_node'));
  const span = (muscle: (q: number) => boolean) => {
    const all = Array.from(times).filter((_, q) => muscle(q));
    const reached = all.filter((t) => t < Infinity);
    const [first, last] = [Math.min, Math.max].map((f) => reached.reduce((a, b) => f(a, b)));
    return `${first!.toFixed(0)} to ${last!.toFixed(0)} ms (${(100 * (1 - reached.length / all.length)).toFixed(1)} % not reached)`;
  };
  /** Outside its muscle, the time of the nearest cells it has reached. */
  const saveAs = (name: string) => {
    const reached = Float32Array.from(times);
    spreadOut(coarse, reached);
    store.save(name, Float32Array.from({ length: grid.size }, (_, q) => coarse.sample(reached, grid.at(q))));
  };
  const inAtria = span(atrial);
  saveAs('wave-atria');
  times.fill(Infinity);
  spread(
    ventricular,
    SPEED.ventricle,
    fibres.filter((f) => f.structure === 'purkinje_network').map((f) => ({ p: f.points.at(-1)!, t: f.time.at(-1)! + JUNCTION })),
  );
  store.log('the atria are active from', inAtria, 'the ventricles from', span(ventricular));
  saveAs('wave-ventricles');
}

/** Gives the cells without a value that of their neighbours, layer by layer; the farthest get the last one. */
function spreadOut(grid: Grid, field: Float32Array) {
  const steps = grid.neighbours();
  const last = field.reduce((most, t) => (t < Infinity ? Math.max(most, t) : most), 0);
  for (let layer = 0; layer < 12; layer++) {
    const next = Float32Array.from(field);
    for (let q = 0; q < field.length; q++) {
      if (field[q]! < Infinity) continue;
      let [sum, n] = [0, 0];
      for (const { step } of steps) {
        const t = field[q + step];
        if (t !== undefined && t < Infinity) {
          sum += t;
          n++;
        }
      }
      if (n) next[q] = sum / n;
    }
    field.set(next);
  }
  for (let q = 0; q < field.length; q++) if (!(field[q]! < Infinity)) field[q] = last;
}

class Heap {
  private readonly items: [number, number][] = [];
  push(key: number, value: number) {
    const { items } = this;
    items.push([key, value]);
    for (let i = items.length - 1; i > 0; ) {
      const up = (i - 1) >> 1;
      if (items[up]![0] <= items[i]![0]) break;
      [items[up], items[i]] = [items[i]!, items[up]!];
      i = up;
    }
  }
  pop(): [number, number] | undefined {
    const { items } = this;
    const top = items[0];
    const last = items.pop();
    if (items.length && last) {
      items[0] = last;
      for (let i = 0; ; ) {
        const [l, r] = [2 * i + 1, 2 * i + 2];
        let m = i;
        if (l < items.length && items[l]![0] < items[m]![0]) m = l;
        if (r < items.length && items[r]![0] < items[m]![0]) m = r;
        if (m === i) break;
        [items[i], items[m]] = [items[m]!, items[i]!];
        i = m;
      }
    }
    return top;
  }
}
