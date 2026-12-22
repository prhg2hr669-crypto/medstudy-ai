/**
 * Traces, on the heart of the atlas, the course of the vessels and of the
 * conduction system that the atlas does not contain, and the way of the blood
 * through its cavities. Writes traced.json and blood.json in
 * src/components/heart.
 *
 *   pnpm --filter @medstudy/web assets:trace
 *
 * Nothing here is segmented from a body: these are courses computed from the
 * shape of the chambers with the rules of anatomy. An artery runs in the
 * groove where two chambers meet; a vein starts at the opening the atlas
 * leaves for it; the conduction system runs under the endocardium. The app
 * keeps presenting all of them as schematic (D-014, D-044).
 *
 * Geometry: HuBMAP Human Reference Atlas, VH_M_Heart, CC BY 4.0.
 */
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { ANATOMY_STRUCTURES, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import { greatArteries, measureLandmarks } from '../src/components/heart/arteries';
import { GROUPS, followAt, through, type Group } from '../src/components/heart/tubes';
import { loadRawMeshes } from '../src/lib/echo/node-model';
import { END, START, traceBlood, type BloodWay, type HalfHeart } from './trace/blood';
import { growNetwork, type Sheet } from './trace/network';
import { measureOpening } from './trace/opening';
import {
  Grid,
  add,
  cross,
  dist,
  dot,
  invert,
  lengthOf,
  lerp,
  resample,
  scale,
  shortestPath,
  smooth,
  sub,
  union,
  unit,
  type Vec,
} from './trace/voxels';

const output = (file: string) => new URL(`../src/components/heart/${file}`, import.meta.url);
const started = Date.now();
const log = (...x: unknown[]) => console.log(`${((Date.now() - started) / 1000).toFixed(1)} s`, ...x);
const show = (p: Vec) => p.map((x) => x.toFixed(2)).join(', ');

/* ── The atlas ── */

const raw = await loadRawMeshes();
const meshOf = (id: string) => {
  const m = raw.get(STRUCTURE_BY_ID.get(id)!.mesh!);
  if (!m) throw new Error(`the atlas has no ${id}`);
  return m;
};
const three = new Map<string, THREE.Mesh>();
for (const s of ANATOMY_STRUCTURES) {
  if (!s.mesh) continue;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(meshOf(s.id).positions), 3));
  three.set(s.id, new THREE.Mesh(g));
}
const landmarks = measureLandmarks(three)!;
const vec = (v: THREE.Vector3): Vec => [v.x, v.y, v.z];
const verticesOf = (id: string): Vec[] => {
  const p = meshOf(id).positions;
  return Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!]);
};
const smallest = <T>(items: Iterable<T>, value: (x: T) => number): T => {
  let best: T | undefined;
  let at = Infinity;
  for (const x of items) {
    const v = value(x);
    if (v < at) {
      at = v;
      best = x;
    }
  }
  if (best === undefined) throw new Error('nothing to choose from');
  return best;
};

const grid = new Grid([-9, -8.2, -8.2], [8, 8.2, 7.2], 0.08);
const CHAMBERS = ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium'] as const;
const WALLS = [...CHAMBERS, 'interventricular_septum'] as const;
type Wall = (typeof WALLS)[number];
const solid = Object.fromEntries(WALLS.map((id) => [id, grid.solid(meshOf(id))])) as Record<Wall, Uint8Array>;
/** Distance to each wall: negative inside it. */
const wall = Object.fromEntries(WALLS.map((id) => [id, grid.signed(solid[id])])) as Record<Wall, Float32Array>;
const from = (id: Wall, p: Vec) => grid.sample(wall[id], p);
log('walls', grid.n.join(' × '), 'voxels');

/* ── What each part follows during the beat ── */

type Follow = Partial<Record<Group, number>>;
const GROUP_OF: Record<Wall, Group> = {
  left_ventricle: 'lv',
  right_ventricle: 'rv',
  left_atrium: 'la',
  right_atrium: 'ra',
  interventricular_septum: 'ventricles',
};
/** A point follows the walls it touches, the more the closer. */
function nearWalls(p: Vec, walls: readonly Wall[], reach: number): Follow {
  const w = walls.map((id) => [GROUP_OF[id], Math.exp(-((Math.max(0, from(id, p)) / reach) ** 2))] as const);
  const sum = w.reduce((a, [, x]) => a + x, 0);
  return Object.fromEntries(w.map(([g, x]) => [g, x / sum]));
}
const mix = (a: Follow, b: Follow, k: number): Follow =>
  Object.fromEntries(GROUPS.map((g) => [g, (a[g] ?? 0) * (1 - k) + (b[g] ?? 0) * k]));
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

interface Traced {
  id: string;
  /** Centre line, cm in the model frame. */
  points: Vec[];
  /** At the start and at the end, cm. */
  radius: [number, number];
  follow: Follow[];
  /** Edge of the opening the vessel continues. */
  rim?: Vec[];
}
const traced: Traced[] = [];

/* ── Veins, on the openings of the atria ── */

const VEINS: {
  id: string;
  name: string;
  chamber: 'left_atrium' | 'right_atrium';
  seed: Vec;
  axis: Vec;
  funnel?: boolean;
  /** From the opening on, as steps from its centre. */
  course: Vec[];
  radius: [number, number];
}[] = [
  {
    id: 'superior_vena_cava',
    name: 'superior vena cava',
    chamber: 'right_atrium',
    seed: [-4.29, 3.23, -1.75],
    axis: [0, 0.7, -0.7],
    course: [
      // In front of the right pulmonary artery.
      [-0.2, 1.7, 0.2],
      [-0.25, 3.8, 0.5],
      [-0.1, 6.9, 0.5],
    ],
    radius: [0.95, 0.9],
  },
  {
    id: 'inferior_vena_cava',
    name: 'inferior vena cava',
    chamber: 'right_atrium',
    seed: [-3.87, -2.58, -2.38],
    axis: [0, -0.7, -0.7],
    course: [
      [-0.05, -1.5, -0.65],
      [0.05, -3.2, -0.85],
      [0.2, -5.4, -0.8],
    ],
    radius: [1.15, 1.05],
  },
  {
    id: 'pulmonary_veins',
    name: 'right superior pulmonary vein',
    chamber: 'left_atrium',
    seed: [-4.61, 2.27, -3.41],
    axis: [-1, 0.2, 0.3],
    course: [
      [-1.2, 0.4, 0.15],
      [-3.1, 1.15, 0.1],
    ],
    radius: [0.55, 0.5],
  },
  {
    id: 'pulmonary_veins',
    name: 'right inferior pulmonary vein',
    chamber: 'left_atrium',
    seed: [-3.8, 1.42, -4.56],
    axis: [-0.8, -0.1, -0.6],
    course: [
      [-0.95, -0.15, -0.8],
      [-3.3, -0.55, -1.35],
    ],
    radius: [0.6, 0.5],
  },
  {
    id: 'pulmonary_veins',
    name: 'left inferior pulmonary vein',
    chamber: 'left_atrium',
    seed: [0.78, 2.08, -4.87],
    axis: [0.7, -0.1, -0.7],
    course: [
      [1.2, -0.1, 0.05],
      [3.6, -0.35, 0.15],
    ],
    radius: [0.55, 0.5],
  },
  {
    id: 'pulmonary_veins',
    name: 'left superior pulmonary vein',
    chamber: 'left_atrium',
    seed: [1.5, 4.54, -3.01],
    axis: [0.94, 0.33, -0.11],
    funnel: true,
    // Below and in front of the left pulmonary artery.
    course: [
      [1.2, 0.12, 0.05],
      [3.3, 0, 0.7],
    ],
    radius: [0.5, 0.48],
  },
];

for (const v of VEINS) {
  const o = measureOpening(meshOf(v.chamber), v.seed, v.axis, { funnel: v.funnel });
  const start = scale(
    o.rim.reduce<Vec>((a, p) => add(a, p), [0, 0, 0]),
    1 / o.rim.length,
  );
  const curve = new THREE.CatmullRomCurve3(
    [start, ...v.course.map((d) => add(start, d))].map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const points = curve.getSpacedPoints(Math.round(length / 0.35)).map(vec);
  const group = GROUP_OF[v.chamber];
  traced.push({
    id: v.id,
    points,
    radius: v.radius,
    rim: o.rim,
    // The opening moves with the atrium, the far end is still.
    follow: points.map((_, i) => {
      const k = 1 - smoothstep(0, 2.4, (length * i) / (points.length - 1));
      return { [group]: k, still: 1 - k };
    }),
  });
  log(v.name, 'opening at', show(o.centre), 'radius', o.radius.toFixed(2));
}

/* ── The outer surface: chambers wrapped together, great vessels in place ── */

const arteries = greatArteries(landmarks);
const vessels = new Uint8Array(grid.size);
for (const a of arteries) grid.addTube(vessels, a.curve.getSpacedPoints(160).map(vec), () => a.radius);
for (const v of traced) grid.addTube(vessels, resample(v.points, 0.08), (u) => v.radius[0] + (v.radius[1] - v.radius[0]) * u);
const toVessels = grid.distanceTo(vessels);
const muscle = union(WALLS.map((id) => solid[id]));
const body = union([muscle, vessels]);
const toBody = grid.distanceTo(body);
/** A ball of this radius rolled over the heart leaves out the clefts between the chambers. */
const BALL = 0.36;
const outside = grid.reach((i) => toBody[i]! > BALL);
const toOutside = grid.distanceTo(outside);
const wrapped = Uint8Array.from(toOutside, (d) => (d > BALL ? 1 : 0));
const surface = grid.blur(grid.signed(wrapped), 0.1);
log('outer surface');

const steps = grid.neighbours().filter((n) => Math.abs(n.length - grid.h) < 1e-6);
const onSurface = Uint8Array.from(wrapped, (x, i) => (x && steps.some((s) => !wrapped[i + s.step]) ? 1 : 0));
const surfaceVoxels: number[] = [];
for (let i = 0; i < grid.size; i++) if (onSurface[i] && toVessels[i]! > 0.12) surfaceVoxels.push(i);
const { left_ventricle: LV, right_ventricle: RV, left_atrium: LA, right_atrium: RA } = wall;
/** Zero in the groove between the ventricles, negative on the left one. */
const between = (i: number) => LV[i]! - RV[i]!;
/** Zero in the groove between atria and ventricles, negative on the atria. */
const around = (i: number) => Math.min(LA[i]!, RA[i]!) - Math.min(LV[i]!, RV[i]!);
const at = (i: number) => grid.at(i);

/** Along the surface, staying close to a value of `groove`. */
function alongGroove(a: number, b: number, groove: (i: number) => number, offset = 0): Vec[] {
  const path = shortestPath(
    grid,
    (i) => onSurface[i] === 1,
    (i) => 1 + Math.min(40, (3 * Math.abs(groove(i) - offset)) ** 1.5) + 30 * Math.max(0, 0.3 - toVessels[i]!),
    a,
    (i) => i === b,
  );
  if (!path) throw new Error('no way along the groove');
  return path;
}
/** Through the fat between the vessels and the chambers, without touching them. */
function throughFat(a: Vec, to: (i: number) => boolean, clear: number): Vec[] {
  const path = shortestPath(
    grid,
    (i) => toBody[i]! > 0 || dist(at(i), a) < 0.3,
    (i) => 1 + 12 * Math.max(0, clear - toBody[i]!) + (outside[i] ? 1.5 * Math.min(1, surfaceAbove(i)) : 0),
    grid.nearest(a),
    to,
  );
  if (!path) throw new Error('no way through the fat');
  return path;
}
const surfaceAbove = (i: number) => Math.max(0, surface[i]!);

/** Smooth, on the surface, and lifted by half a radius: the artery sits in the groove. */
function seat(path: Vec[], radius: [number, number], sigma = 0.3, held = 0): Vec[] {
  let p = path;
  for (let round = 0; round < 3; round++) {
    p = smooth(p, sigma);
    p = p.map((q, i) => (i < held / 0.05 ? q : grid.project(surface, q)));
  }
  p = smooth(p, sigma);
  const total = p.length - 1;
  return p.map((q, i) => {
    const r = radius[0] + ((radius[1] - radius[0]) * i) / total;
    return add(q, unit(grid.gradient(surface, q)), r * 0.5 * smoothstep(0, Math.max(0.01, held), i * 0.05 + 0.01));
  });
}

/* ── Coronary arteries ── */

const aorta = arteries.find((a) => a.structureId === 'aorta')!;
const SINUSES = 0.045;
const root = vec(aorta.curve.getPointAt(SINUSES));
const up = vec(aorta.curve.getTangentAt(SINUSES));
const withRoot: Follow = Object.fromEntries(followAt(aorta, SINUSES).map((w, i) => [GROUPS[i]!, w]));
/** On the wall of the aortic root, looking towards a point. */
const ostium = (towards: Vec) => {
  const d = sub(towards, root);
  return add(root, unit(add(d, up, -dot(d, up))), aorta.radius - 0.05);
};
/** The artery is drawn from a little inside the aorta, so that its end does not show on the wall. */
const inAorta = (p: Vec) => add(p, unit(sub(root, p)), 0.25);
const apex = vec(landmarks.apex);

const crux = smallest(
  surfaceVoxels.filter((i) => at(i)[2] < -0.5 && at(i)[1] < 0),
  (i) => Math.abs(between(i)) + Math.abs(around(i)),
);
// The left main divides where the two grooves meet in front, beside the pulmonary trunk.
const division = smallest(
  surfaceVoxels.filter((i) => at(i)[0] > 0.6 && at(i)[2] > -1.8 && at(i)[1] > 1 && toVessels[i]! > 0.3),
  (i) => Math.abs(between(i)) + Math.abs(around(i)) + 0.25 * dist(at(i), root),
);
const tip = smallest(
  surfaceVoxels.filter((i) => dist(at(i), apex) < 3 && Math.abs(between(i)) < 0.25),
  (i) => dist(at(i), add(apex, [0, -0.3, 0])),
);
log('crux', show(at(crux)), '| division of the left main', show(at(division)), '| apex', show(at(tip)));

/**
 * The arteries ride on the ventricles, also in the groove with the atria:
 * between two walls that move in opposite ways a vessel that follows both
 * ends up inside one of them. At the aorta they move with its root.
 */
const VENTRICULAR: readonly Wall[] = ['left_ventricle', 'right_ventricle'];
const ATRIAL: readonly Wall[] = ['left_atrium', 'right_atrium'];
const push = (id: string, points: Vec[], radius: [number, number], walls: readonly Wall[], root?: Follow) => {
  const line = resample(points, 0.22);
  const total = lengthOf(points);
  traced.push({
    id,
    points: line,
    radius,
    follow: line.map((p, i) => {
      const k = root ? 1 - smoothstep(0, 1.6, (total * i) / (line.length - 1)) : 0;
      return mix(nearWalls(p, walls, 0.3), root ?? {}, k);
    }),
  });
  log(id, `${total.toFixed(1)} cm`);
};

const leftOstium = ostium(at(division));
const main = smooth(throughFat(leftOstium, (i) => i === division, 0.2), 0.25);
const lad = seat(alongGroove(division, tip, between), [0.19, 0.1]);
push('left_main_coronary', [inAorta(leftOstium), ...main.slice(0, -1), lad[0]!], [0.225, 0.21], VENTRICULAR, withRoot);
push('lad', lad, [0.19, 0.1], VENTRICULAR);

// The circumflex ends short of the crux: the inferior wall belongs to the right coronary here (right dominance).
const behind = smallest(
  surfaceVoxels.filter((i) => at(i)[2] < -2 && at(i)[0] > 1 && Math.abs(around(i)) < 0.2),
  (i) => dist(at(i), add(at(crux), [3.2, 1, -0.3])),
);
const lcx = seat(alongGroove(division, behind, around, 0.12), [0.17, 0.11], 0.55);
push('lcx', [lad[0]!, ...lcx.slice(1)], [0.17, 0.11], VENTRICULAR);

const rightOstium = ostium(add(root, [-0.55, 0, 1.6]));
const right = smallest(
  surfaceVoxels.filter((i) => at(i)[0] < -1.6 && at(i)[2] > 0 && at(i)[1] > 0.4 && toVessels[i]! > 0.3 && Math.abs(around(i)) < 0.15),
  (i) => dist(at(i), rightOstium),
);
const toGroove = throughFat(rightOstium, (i) => i === right, 0.2);
const rca = seat([...toGroove, ...alongGroove(right, crux, around).slice(1)], [0.195, 0.14], 0.3, lengthOf(toGroove));
push('rca', [inAorta(rightOstium), ...rca], [0.195, 0.14], VENTRICULAR, withRoot);

const inferior = alongGroove(crux, tip, between);
const pda = seat(resample(inferior, 0.05).slice(0, Math.round((0.68 * lengthOf(inferior)) / 0.05)), [0.13, 0.07]);
push('pda', [rca[rca.length - 1]!, ...pda.slice(1)], [0.13, 0.07], VENTRICULAR);

/* ── Coronary sinus: on the atrial side of the groove, into the hole the atlas leaves in the right atrium ── */

const mouth = measureOpening(meshOf('right_atrium'), [-1.56, -1.74, -2.3], [0.7, 0, -0.7]);
const sinusStart = smallest(
  surfaceVoxels.filter((i) => Math.abs(around(i) + 0.36) < 0.12),
  (i) => dist(at(i), add(at(behind), [0.5, 0.4, 0])),
);
const sinusEnd = smallest(surfaceVoxels, (i) => dist(at(i), add(mouth.centre, mouth.axis, 0.35)));
const sinus = seat(alongGroove(sinusStart, sinusEnd, around, -0.36), [0.24, 0.32]);
// The last centimetre leaves the groove and turns into the atrium.
const turning = [...sinus.slice(0, -Math.round(1 / 0.05)), add(mouth.centre, mouth.axis, 0.1), add(mouth.centre, mouth.axis, -0.25)];
push('coronary_sinus', smooth(resample(turning, 0.05), 0.35), [0.24, 0.32], ATRIAL);

/* ── Conduction system, under the endocardium ── */

// The space inside: neither wall nor vessel, nor reachable from outside. Without the clefts of the trabeculae.
const inside = Uint8Array.from(body, (x, i) => (!x && toOutside[i]! > BALL ? 1 : 0));
const depthInside = grid.distanceTo(invert(inside));
const core = Uint8Array.from(depthInside, (d) => (d > 0.22 ? 1 : 0));
const toCore = grid.distanceTo(core);
const cavity = Uint8Array.from(toCore, (d, i) => (d <= 0.24 && inside[i] ? 1 : 0));
/** Depth under the endocardium, cm. */
const depth = grid.blur(grid.signed(cavity), 0.08);
log('cavities');

/** The fibres run a millimetre under the endocardium, less where the wall is thin: zero on that sheet. */
const under = Float32Array.from(depth, (d, i) => d - Math.min(0.1, 0.35 * Math.max(0, d - surface[i]!)));
const along = (a: Vec, b: Vec, side: Ventricle): Vec[] => {
  const w = wall[side];
  const path = shortestPath(
    grid,
    (i) => Math.abs(under[i]!) < 0.09 && (w[i]! < 0.06 || dist(at(i), a) < 0.6),
    () => 1,
    grid.nearest(a),
    (i) => dist(at(i), b) < 0.12,
  );
  if (!path) throw new Error(`no way under the endocardium from ${show(a)} to ${show(b)}`);
  let p = path;
  for (let round = 0; round < 3; round++) p = smooth(p, 0.25).map((q) => grid.project(under, q));
  return p;
};

const near = (id: string) => {
  const vs = verticesOf(id);
  return (p: Vec) => Math.min(...vs.map((q) => dist(p, q)));
};
const toAorticValve = near('aortic_valve');
const toTricuspid = near('tricuspid_valve');
// Where the septum, the right atrium, the tricuspid and the aortic valve meet: the His bundle crosses here.
const crest = smallest(
  verticesOf('interventricular_septum').filter((_, i) => i % 3 === 0),
  (p) => toAorticValve(p) + toTricuspid(p) + Math.max(0, from('right_atrium', p)),
);
// Triangle of Koch: between the mouth of the coronary sinus and that point, in the wall of the right atrium.
const avNode = grid.project(wall.right_atrium, lerp(crest, mouth.centre, 0.42), -0.06);
log('crest of the septum', show(crest), '| AV node', show(avNode));

type Ventricle = 'left_ventricle' | 'right_ventricle';
const lining = (side: Ventricle) => {
  const out: number[] = [];
  for (let i = 0; i < grid.size; i++) if (Math.abs(under[i]!) < 0.06 && wall[side][i]! < 0.03) out.push(i);
  return out;
};
const leftLining = lining('left_ventricle');
const rightLining = lining('right_ventricle');
const seatedAt = (i: number) => grid.project(under, at(i));

/** Where a papillary muscle rises from the wall: its closest point to it, in the half away from the valve. */
const base = (papillary: string, valve: THREE.Vector3, voxels: number[]) => {
  const vs = verticesOf(papillary).sort((p, q) => dist(q, vec(valve)) - dist(p, vec(valve)));
  const body = vs.slice(0, Math.ceil(vs.length * 0.45));
  return seatedAt(smallest(voxels, (i) => Math.min(...body.map((q) => dist(at(i), q)))));
};
const anterolateral = base('papillary_lv_anterolateral', landmarks.mitralValve, leftLining);
const posteromedial = base('papillary_lv_posteromedial', landmarks.mitralValve, leftLining);
const anteriorRight = base('papillary_rv_anterior', landmarks.tricuspidValve, rightLining);

/* Left bundle branch: a short trunk under the aortic valve, then three fascicles that open like a fan. */
const leftStart = seatedAt(smallest(leftLining, (i) => dist(at(i), crest)));
const leftApex = seatedAt(smallest(leftLining, (i) => dist(at(i), apex)));
const onSeptum = leftLining.filter((i) => RV[i]! < 1.7);
const midSeptum = seatedAt(smallest(onSeptum, (i) => dist(at(i), lerp(leftStart, leftApex, 0.52))));
const course = along(leftStart, midSeptum, 'left_ventricle');
const trunk = resample(course, 0.05).slice(0, 26);
const fork = trunk[trunk.length - 1]!;
const fascicles = {
  anterior: along(fork, anterolateral, 'left_ventricle'),
  septal: along(fork, midSeptum, 'left_ventricle'),
  posterior: along(fork, posteromedial, 'left_ventricle'),
};

/* Right bundle branch: down the right side of the septum, then across the cavity in the moderator band. */
const rightStart = seatedAt(smallest(rightLining, (i) => dist(at(i), crest)));
const rightSeptum = rightLining.filter((i) => LV[i]! < 1.1);
const takeOff = seatedAt(smallest(rightSeptum, (i) => dist(at(i), anteriorRight)));
const rightCourse = along(rightStart, takeOff, 'right_ventricle');
const band = resample(
  new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...takeOff),
    new THREE.Vector3(...add(lerp(takeOff, anteriorRight, 0.5), [0, -0.25, 0])),
    new THREE.Vector3(...anteriorRight),
  )
    .getPoints(12)
    .map(vec),
  0.2,
);
log(
  'fascicles',
  Object.entries(fascicles)
    .map(([k, p]) => `${k} ${lengthOf(p).toFixed(1)} cm`)
    .join(', '),
  `| right branch ${lengthOf(rightCourse).toFixed(1)} cm on the septum, ${lengthOf(band).toFixed(1)} in the band`,
);

/* Purkinje network: not in the part nearest to the valves, the last to be activated. */
let state = 20261222;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const midpoint = (a: THREE.Vector3, b: THREE.Vector3) => lerp(vec(a), vec(b), 0.5);
const sheetOf = (side: Ventricle, origin: Vec, end: Vec, from01: number): Sheet => {
  const axis = sub(end, origin);
  const l2 = dot(axis, axis);
  return {
    place: (p) => grid.project(under, p),
    normal: (p) => unit(grid.gradient(depth, p)),
    has: (p) => from(side, p) < 0 && Math.abs(grid.sample(under, p)) < 0.05 && dot(sub(p, origin), axis) / l2 > from01,
  };
};
const heading = (line: Vec[], i = line.length - 1) => sub(line[i]!, line[Math.max(0, i - 6)]!);
/** Fibres leave a fascicle from its end and, on alternate sides, along its lower part. */
const offshoots = (line: Vec[], every: number) => {
  const out = [{ at: line[line.length - 1]!, towards: heading(line) }];
  const gap = Math.round(every / 0.05);
  for (let i = line.length - gap, side = 1; i > line.length * 0.3; i -= gap, side = -side) {
    const n = unit(grid.gradient(depth, line[i]!));
    const d = unit(heading(line, i));
    out.push({ at: line[i]!, towards: add(d, cross(n, d), 1.6 * side) });
  }
  return out;
};
const rightBase = midpoint(landmarks.tricuspidValve, landmarks.pulmonaryValve);
const rightApex = verticesOf('right_ventricle').reduce((a, b) => (dist(b, rightBase) > dist(a, rightBase) ? b : a));
const options = { length: 0.85, angle: 0.42, repel: 0.16, gap: 0.3, generations: 9, random };
const left = growNetwork(
  sheetOf('left_ventricle', midpoint(landmarks.mitralValve, landmarks.aorticValve), apex, 0.3),
  Object.values(fascicles).flatMap((f) => offshoots(f, 0.8)),
  [...trunk, ...Object.values(fascicles).flat()],
  options,
);
const rightNet = growNetwork(
  sheetOf('right_ventricle', rightBase, rightApex, 0.3),
  [
    { at: anteriorRight, towards: sub(rightApex, anteriorRight) },
    { at: anteriorRight, towards: sub(rightBase, anteriorRight) },
    ...offshoots(rightCourse, 1.1),
  ],
  rightCourse,
  options,
);
log('network', left.length, 'branches on the left,', rightNet.length, 'on the right');

/* Nodes: the sinus node at the angle between the superior vena cava and the right atrium, in front and to the side. */
const cavaRim = traced.find((t) => t.id === 'superior_vena_cava')!.rim!;
const corner = smallest(cavaRim, (p) => dot(p, [0.75, 0, -0.65]));
const saNode = grid.project(wall.right_atrium, add(corner, [-0.1, -0.55, 0.12]), 0.02);
log('sinus node', show(saNode));

/* ── Written for the scene ── */

const VENTRICLES: readonly Wall[] = ['left_ventricle', 'right_ventricle', 'interventricular_septum'];
const fibre = (id: string, line: Vec[], radius: [number, number], spacing = 0.22) => {
  const points = resample(line, spacing);
  traced.push({ id, points, radius, follow: points.map((p) => nearWalls(p, VENTRICLES, 0.12)) });
};
const nodes = [
  { id: 'sa_node', at: saNode, radius: 0.36, follow: { ra: 1 } },
  { id: 'av_node', at: avNode, radius: 0.27, follow: { ra: 0.5, ventricles: 0.5 } },
];
fibre('his_bundle', smooth([avNode, lerp(avNode, crest, 0.5), crest, leftStart], 0.2), [0.12, 0.1]);
fibre('left_bundle_branch', trunk, [0.1, 0.09]);
for (const f of Object.values(fascicles)) fibre('left_bundle_branch', f, [0.08, 0.05]);
fibre('right_bundle_branch', [crest, ...rightCourse, ...band.slice(1)], [0.08, 0.05]);
for (const twig of [...left, ...rightNet]) fibre('purkinje_network', twig, [0.032, 0.026], 0.26);

const rounded = (p: Vec) => p.map((x) => Number(x.toFixed(2)));
const weights = (f: Follow) => GROUPS.map((g) => Math.round(100 * (f[g] ?? 0)));
const same = (rows: number[][]) => rows.every((r) => r.join() === rows[0]!.join());
writeFileSync(
  output('traced.json'),
  `${JSON.stringify({
    about:
      'Courses computed on the chambers of the atlas by scripts/trace-heart.ts. Not segmented anatomy. Geometry: HuBMAP HRA, VH_M_Heart, CC BY 4.0. Centimetres; "follow" is the share in hundredths of each group.',
    groups: GROUPS,
    nodes: nodes.map((n) => ({ ...n, at: rounded(n.at), follow: weights(n.follow) })),
    paths: traced.map((t) => {
      const follow = t.follow.map(weights);
      return {
        id: t.id,
        radius: t.radius,
        points: t.points.map(rounded),
        follow: same(follow) ? [follow[0]] : follow,
        ...(t.rim ? { rim: t.rim.map(rounded) } : {}),
      };
    }),
  })}\n`,
);
log('written traced.json');

/* ── The way of the blood ── */

/** The far end of a ventricle, from a point between its valves. */
const farEnd = (side: Ventricle, base: Vec): Vec => {
  let best = base;
  for (let i = 0; i < grid.size; i++)
    if (cavity[i] && dist(at(i), base) > dist(best, base) && CHAMBERS.every((c) => wall[c][i]! >= wall[side][i]!)) best = at(i);
  return best;
};
/** Papillary muscles and leaflets. Some are open at the base or thinner than a voxel: their surface counts too. */
const obstacles = union(
  ANATOMY_STRUCTURES.filter((s) => s.mesh && /^papillary|_valve$/.test(s.id)).flatMap((s) => [grid.solid(meshOf(s.id)), grid.shell(meshOf(s.id))]),
);
const hollows = { grid, muscle, cavity, obstacles };
/** The veins of an atrium. Roughly a third of the blood comes back through the superior vena cava. */
const veinsOf = (ids: RegExp, shares: number[]) =>
  traced
    .filter((t) => ids.test(t.id))
    .map((t, i) => ({ curve: through(t.points.map((p) => new THREE.Vector3(...p))), radius: t.radius[0], share: shares[i]! }));
const pulmonary = arteries.find((a) => a.structureId === 'pulmonary_trunk')!;
const { mitralValve, tricuspidValve, aorticValve, pulmonaryValve } = landmarks;
const halves: Record<'right' | 'left', HalfHeart> = {
  right: {
    toAtrium: wall.right_atrium,
    veins: veinsOf(/vena_cava/, [0.35, 0.65]),
    artery: pulmonary,
    others: [aorta],
    inlet: vec(tricuspidValve),
    outlet: vec(pulmonaryValve),
    apex: farEnd('right_ventricle', midpoint(tricuspidValve, pulmonaryValve)),
    // Along the crest between the inflow and the outflow tract, then beside the septum.
    curtain: [
      [-0.1, 0.3],
      [1.2, -0.3],
      [3, -0.9],
      [4.8, -1],
    ],
  },
  left: {
    toAtrium: wall.left_atrium,
    veins: veinsOf(/pulmonary_veins/, [0.25, 0.25, 0.25, 0.25]),
    artery: aorta,
    others: [pulmonary],
    inlet: vec(mitralValve),
    outlet: vec(aorticValve),
    apex: farEnd('left_ventricle', midpoint(mitralValve, aorticValve)),
    // Goes on from the edge of the anterior mitral leaflet.
    curtain: [
      [1.6, -1],
      [3, -1.05],
      [5.6, -0.75],
    ],
  },
};
const LINES = 40;
const ways = Object.entries(halves).map(([side, half]) => {
  const way = traceBlood(hollows, half, LINES);
  log(`blood of the ${side} heart`, way.lines.length, 'lines,', `${way.distance.at(-1)!.toFixed(1)} cm`, '| apex', show(half.apex));
  return [side, { half, way }] as const;
});

/** The blood moves with the chamber it is in, and with the ventricles as a whole where it goes through a valve. */
const bloodFollows = (side: string, { artery }: HalfHeart, { distance, inlet, outlet }: BloodWay) => {
  const [atrium, ventricle]: Follow[] = side === 'left' ? [{ la: 1 }, { lv: 1 }] : [{ ra: 1 }, { rv: 1 }];
  const length = artery.curve.getLength();
  return distance.map((d, i) => {
    const [past, before] = [d - distance[inlet]!, distance[outlet]! - d];
    if (i < inlet) return mix({ ventricles: 1 }, atrium!, smoothstep(0.1, 0.9, -past));
    if (i < outlet) return mix({ ventricles: 1 }, ventricle!, Math.min(smoothstep(0.5, 2, past), smoothstep(0.5, 2, before)));
    return Object.fromEntries(followAt(artery === aorta ? aorta : pulmonary, -before / length).map((w, g) => [GROUPS[g]!, w]));
  });
};
const hundredths = (p: Vec) => p.map((x) => Math.round(100 * x));
writeFileSync(
  output('blood.json'),
  `${JSON.stringify({
    about:
      'Way of the blood from the veins to the arteries: lines of an ideal fluid in the cavities of the atlas, computed by scripts/trace-heart.ts. Geometry: HuBMAP HRA, VH_M_Heart, CC BY 4.0. Hundredths of a centimetre: the first point of each line, then the steps from one to the next. "area" is the section of the stream, cm²; "start" and "end" are places along the veins and the artery, cm.',
    groups: GROUPS,
    start: START,
    end: END,
    ...Object.fromEntries(
      ways.map(([side, { half, way }]) => [
        side,
        {
          from: way.from,
          inlet: way.inlet,
          outlet: way.outlet,
          area: way.area.map((a) => Number(a.toFixed(1))),
          follow: bloodFollows(side, half, way).map(weights),
          lines: way.lines.map((line) => line.map(hundredths).flatMap((p, i, all) => (i ? p.map((x, a) => x - all[i - 1]![a]!) : p))),
        },
      ]),
    ),
  })}\n`,
);
log('written blood.json');

if (process.env.TRACE_DEBUG)
  writeFileSync(
    process.env.TRACE_DEBUG,
    JSON.stringify({ traced, crest, avNode, saNode, anterolateral, posteromedial, anteriorRight, takeOff, midSeptum, trunk, fascicles, rightCourse, band, left, right: rightNet }),
  );
