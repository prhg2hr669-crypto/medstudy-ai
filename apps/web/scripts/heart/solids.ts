import { add, dist, dot, scale, shortestPath, smooth, unit, type Grid, type Vec } from './voxels';
import { readAtlas } from './atlas';
import { combine, distanceField, insideOf, type Field } from './field';
import type { VesselLine } from './lines';
import { closed, pointAt, weld, type Mesh } from './mesh';
import {
  APEX,
  APEX_WALL,
  APEX_WARDS,
  CLOSED_BRANCHES,
  DIMPLES,
  ENDS,
  HEART,
  INSIDE,
  JOINTS,
  LUMENS,
  OFFSET,
  PAPILLARY,
  ROOT_AXIS,
  SINOTUBULAR,
  THICKNESS,
  THINNEST,
  TUBES,
  VESSELS,
  type Side,
} from './plan';
import type { Store } from './store';
import { addTube, cutOff, flood, nearAxis, nearLine, nearPoint, reachOf, smoothstep, softMax, softMin, wallOf } from './tissue';

/**
 * The heart as one piece of living tissue. The atlas gives each part as a
 * mesh of its own, with cracks between them and vessels as empty sheets; here
 * their walls are joined, the cracks filled, the cavities opened into each
 * other and the great vessels cut like in a specimen.
 *
 * The right and the left heart are built apart and joined at the end, so that
 * vessels that only touch keep a groove between them.
 */

export type AtlasFiles = { heart: string; vessels: string };

const far = (n: number): Field => new Float32Array(n).fill(9);

/** Distances to the parts of the atlas. The chambers are solids. */
export async function measureChambers(store: Store, files: AtlasFiles, only: readonly (keyof typeof HEART)[]) {
  const { grid } = store;
  const atlas = await readAtlas(files.heart, OFFSET);
  for (const id of only) {
    const mesh = weld(HEART[id].map((n) => atlas.get(n)!));
    if (id === 'root') store.save('root-wall', rootWall(store, distanceField(grid, mesh, new Uint8Array(grid.size))));
    else {
      const whole = closed(mesh);
      store.save(id, distanceField(grid, whole, insideOf(grid, whole)));
    }
    store.log(id);
  }
}

/** Takes the cavity of the left ventricle down to the apex, that the atlas has full (`APEX_WALL`). */
export function openApex(store: Store) {
  const { grid } = store;
  const [lv, sep, rv] = [store.load('lv'), store.load('sep'), store.load('rv')];
  /** Only the half of the heart towards the apex is looked at, or the outside would reach the cavity from the base. */
  const HALF = 5.5;
  const from = dot(APEX, APEX_WARDS) - HALF;
  const walls = new Float32Array(grid.size);
  let end = { p: APEX, height: -Infinity };
  for (let q = 0; q < walls.length; q++) {
    const p = grid.at(q);
    const height = dot(p, APEX_WARDS);
    walls[q] = Math.min(lv[q]!, sep[q]!, rv[q]!, height - from);
    if (lv[q]! < 0 && height > end.height) end = { p, height };
  }
  // The cavity of the right ventricle counts as outside: the septum keeps its thickness.
  const BALL = 0.3;
  const outside = reachOf(grid, walls, BALL, [grid.nearest(add(end.p, APEX_WARDS, 1)), grid.nearest(INSIDE.right[0]!)]).distance;
  const { end: thin, above, reach } = APEX_WALL;
  let opened = 0;
  for (let q = 0; q < walls.length; q++) {
    if (lv[q]! > 1 && sep[q]! > 1) continue;
    const r = dist(grid.at(q), end.p);
    const wall = thin + (above - thin) * smoothstep(0.3, reach, r) + Math.max(0, r - reach);
    const full = outside[q]! - BALL - wall;
    if (full <= -1) continue;
    if (full > 0 && Math.min(lv[q]!, sep[q]!) < 0) opened++;
    lv[q] = softMax(lv[q]!, full, 0.2);
    sep[q] = softMax(sep[q]!, full, 0.2);
  }
  store.save('lv', lv);
  store.save('sep', sep);
  store.log('apex opened at', end.p.map((x) => x.toFixed(2)).join(), (opened * grid.h ** 3).toFixed(1), 'ml of muscle less');
}

/** The papillary muscles, each as a mesh and those of a side as a field. */
export async function measurePapillaries(store: Store, files: AtlasFiles) {
  const { grid } = store;
  const atlas = await readAtlas(files.heart, OFFSET);
  const wall = combine(Math.min, store.load('lv'), store.load('sep'));
  const all = { left: far(grid.size), right: far(grid.size) };
  const meshes = new Map<string, Mesh>();
  for (const [id, { mesh: name, side, wall: towards }] of Object.entries(PAPILLARY)) {
    const hanging = weld([atlas.get(name)!]);
    const mesh = towards ? leanOnWall(grid, wall, hanging, towards) : hanging;
    meshes.set(id, mesh);
    const muscle = distanceField(grid, mesh, insideOf(grid, mesh));
    const into = all[side];
    for (let q = 0; q < into.length; q++) into[q] = Math.min(into[q]!, muscle[q]!);
    store.log(id);
  }
  store.saveMeshes('papillaries', meshes);
  store.save('papillary-left', all.left);
  store.save('papillary-right', all.right);
}

/**
 * Bends a papillary muscle until its half towards the apex lies in the wall it
 * grows from; its shape, and its tip, stay those of the atlas.
 */
function leanOnWall(grid: Grid, wall: Field, m: Mesh, towards: Vec): Mesh {
  /** How deep the base goes into the wall, cm. */
  const INTO = 0.2;
  const LEVELS = 16;
  const points = Array.from({ length: m.positions.length / 3 }, (_, v) => pointAt(m, v));
  const heights = points.map((p) => dot(p, APEX_WARDS));
  const [tip, base] = [Math.min(...heights), Math.max(...heights)];
  const along = heights.map((h) => (h - tip) / (base - tip));
  let ways = Array.from({ length: LEVELS + 1 }, (_, k) => {
    const level = points.filter((_, v) => Math.abs(along[v]! - k / LEVELS) < 0.08);
    let gap = 0;
    while (gap < 2 && level.every((p) => grid.sample(wall, add(p, towards, gap)) > 0)) gap += 0.02;
    return gap + INTO;
  });
  for (let round = 0; round < 4; round++)
    ways = ways.map((w, k) => (2 * w + ways[Math.max(0, k - 1)]! + ways[Math.min(LEVELS, k + 1)]!) / 4);
  const positions = new Float32Array(m.positions.length);
  points.forEach((p, v) => {
    const k = Math.min(LEVELS - 1, Math.floor(along[v]! * LEVELS));
    const way = ways[k]! + (ways[k + 1]! - ways[k]!) * (along[v]! * LEVELS - k);
    positions.set(add(p, towards, way * smoothstep(0.15, 0.6, along[v]!)), 3 * v);
  });
  return { positions, indices: m.indices };
}

/** The vessels are sheets in the atlas: here they get a wall, and the tubes that are missing. */
export async function measureVessel(store: Store, files: AtlasFiles, id: keyof typeof VESSELS) {
  const { grid } = store;
  const atlas = await readAtlas(files.vessels, OFFSET);
  const mesh = weld(VESSELS[id].map((n) => atlas.get(n)!));
  const wall = wallOf(distanceField(grid, mesh, new Uint8Array(grid.size)), THICKNESS[id]);
  store.log('distances');
  const branches = CLOSED_BRANCHES[id as keyof typeof CLOSED_BRANCHES];
  if (branches) {
    const { distance } = reachOf(grid, wall, branches, [0]);
    for (let q = 0; q < wall.length; q++) wall[q] = Math.min(wall[q]!, branches - distance[q]!);
    store.log('small branches closed');
  }
  for (const t of TUBES) {
    if (t.of !== id) continue;
    if (t.trim) cutOff(grid, wall, t.trim);
    addTube(grid, wall, t.from, t.to, t.radius, 0.12);
  }
  store.save(`${id}-wall`, wall);
}

/**
 * Wall of the aortic root. The atlas has root and cusps in one mesh: the root
 * is what a ball too large to enter between the cusps leaves out, from the
 * outflow of the ventricle to the ascending aorta.
 */
function rootWall({ grid }: Store, sheet: Field): Field {
  const LARGE = 0.4;
  const [TOP, BOTTOM] = [0.12, -1.95];
  const walls = wallOf(sheet, 0.13);
  for (const [height, sign] of [[TOP, 1], [BOTTOM, -1]] as const) {
    const end = { at: add(SINOTUBULAR, ROOT_AXIS, height), out: scale(ROOT_AXIS, sign), radius: 1.3 };
    for (const { q, height: h } of nearAxis(grid, end, 1.3, -0.2, 0.3)) walls[q] = Math.min(walls[q]!, Math.abs(h) - 0.12);
  }
  const { distance } = reachOf(grid, walls, LARGE, [0]);
  for (let q = 0; q < distance.length; q++) distance[q] = LARGE - distance[q]!;
  const solid = grid.blur(distance, 0.1);
  const wall = far(grid.size);
  for (const { q, height, across } of nearAxis(grid, { at: SINOTUBULAR, out: ROOT_AXIS, radius: 2 }, 1.9, -2.4, 0.4))
    wall[q] = Math.max(solid[q]!, -solid[q]! - THICKNESS.root, height + 0.12, -1.9 - height, 0.68 - across);
  return wall;
}

/** One half of the heart: its outer surface, and the space of the blood in it. */
export function buildSide(store: Store, side: Side) {
  const { grid } = store;
  const ids = side === 'left' ? ['lv', 'la', 'sep', 'root-wall', 'ao-wall', 'pv-wall'] : ['rv', 'sep', 'ra', 'pt-wall', 'svc-wall', 'ivc-wall'];
  const walls = new Map(ids.map((id) => [id.replace('-wall', ''), store.load(id)]));
  if (side === 'right') walls.set('ra', wallOf(walls.get('ra')!, THICKNESS.ra));
  walls.set('papillary', store.load(`papillary-${side}`));
  for (const end of ENDS[side]) cutOff(grid, walls.get(end.of)!, end, (end.room ?? 0.5) + 0.2);
  const all = new Float32Array(grid.size).fill(Infinity);
  for (const f of walls.values()) for (let q = 0; q < all.length; q++) if (f[q]! < all[q]!) all[q] = f[q]!;
  const muscle = walls.get(side === 'left' ? 'lv' : 'rv')!;
  walls.clear();
  const inside = INSIDE[side].map((p) => grid.nearest(p));

  // Where a vessel continues a chamber, a larger ball rolls along the corner.
  const CORNER = 0.35;
  const corner = reachOf(grid, all, CORNER, [0, ...inside]).distance;
  for (const [at, r] of JOINTS[side])
    for (const { q, d } of nearPoint(grid, at, r + 0.7))
      all[q] = Math.min(all[q]!, CORNER - corner[q]! + 0.4 * smoothstep(r, r + 0.6, d));
  store.log('joints');

  // The vessels are closed beyond their cuts, so that inside and outside are apart.
  for (const end of ENDS[side])
    for (const { q, height } of nearAxis(grid, end, end.radius + (end.room ? 0.15 : 0.3), -0.4, 1))
      all[q] = Math.min(all[q]!, Math.abs(height - (end.room ?? 0.5)) - 0.14);

  const [OUTER, INNER] = [0.15, 0.12];
  const outer = reachOf(grid, all, OUTER, [0]).distance;
  for (let q = 0; q < outer.length; q++) outer[q] = OUTER - outer[q]!;
  store.log('outer surface');
  const blood = reachOf(grid, all, INNER, inside);
  if (blood.reached[0]) store.log('WARNING: the space of the blood is open to the outside');
  const inner = blood.distance;
  for (let q = 0; q < inner.length; q++) inner[q] = inner[q]! - INNER;
  store.log('inner surface');

  if (side === 'right') {
    const LEVEL = 1.3;
    const filled = reachOf(grid, outer, LEVEL, [0]).distance;
    for (const [at, r] of DIMPLES)
      for (const { q, d } of nearPoint(grid, at, 1.6))
        outer[q] = Math.min(outer[q]!, LEVEL - filled[q]! + 0.6 * smoothstep(r, r + 0.7, d));
  }

  // The ventricles of the atlas have wide facets, the vessels do not.
  const wide = grid.blur(outer, 0.11);
  const fine = grid.blur(outer, 0.06);
  for (let q = 0; q < outer.length; q++) outer[q] = wide[q]! + (fine[q]! - wide[q]!) * smoothstep(0.1, 0.8, muscle[q]!);
  const cavity = grid.blur(inner, 0.05);
  if (side === 'left') addTube(grid, cavity, add(SINOTUBULAR, ROOT_AXIS, -0.5), add(SINOTUBULAR, ROOT_AXIS, 0.9), [0.86, 0.9], 0.15);
  openMouths(store, side, outer, cavity);
  if (side === 'left') openOstia(store, outer, cavity);
  for (let q = 0; q < cavity.length; q++) cavity[q] = Math.max(cavity[q]!, outer[q]! + THINNEST);
  store.log('smoothed');

  cutEnds(store, side, outer, cavity);
  const NARROWEST = 0.18;
  const through = flood(grid, inside, (q) => cavity[q]! < -NARROWEST);
  for (const end of ENDS[side])
    if (!through[grid.nearest(add(end.at, unit(end.out), -0.3))]) throw new Error(`no way for the blood at the end of ${end.of} near ${end.at.join()}`);
  store.save(`outer-${side}`, outer);
  store.save(`cavity-${side}`, cavity);
}

/** Opens the way of the blood from the cut vessels to the chamber, or the arch, they belong to; a vessel too narrow for it gets wider. */
function openMouths({ grid }: Store, side: Side, outer: Field, cavity: Field) {
  /** Lumen this deep is a chamber or the aorta. */
  const LARGE = 0.75;
  for (const { of, at, out, mouth } of ENDS[side]) {
    if (!mouth) continue;
    const way = shortestPath(
      grid,
      (q) => outer[q]! < -THINNEST,
      (q) => 1 / Math.max(0.03, -cavity[q]!) ** 2,
      grid.nearest(add(at, unit(out), -0.2)),
      (q) => cavity[q]! < -LARGE,
    );
    if (!way) throw new Error(`no way from the end of ${of} near ${at.join()}`);
    for (const { q, d } of nearLine(grid, smooth(way, 0.3, 0.1), mouth + 0.45)) {
      cavity[q] = softMin(cavity[q]!, d - mouth, 0.2);
      outer[q] = softMin(outer[q]!, d - mouth - THINNEST, 0.2);
    }
  }
}

/** Where the coronary arteries leave the aorta: a short funnel of its wall, that the drawn artery continues. */
function openOstia(store: Store, outer: Field, cavity: Field) {
  const { grid } = store;
  for (const { name, points } of store.loadJson<VesselLine[]>('lines')) {
    if (name !== 'left main' && name !== 'rca') continue;
    const start = points[0]!;
    const out = unit(grid.gradient(cavity, start));
    const lining = add(start, out, -grid.sample(cavity, start));
    addTube(grid, outer, lining, add(lining, out, 0.33), [0.3, 0.24], 0.15);
    addTube(grid, cavity, add(lining, out, -0.1), add(lining, out, 0.3), [0.17, 0.13], 0.06);
  }
}

/** Cuts the vessels with flat, open ends; beyond the cut the section stays that of the cut. */
function cutEnds({ grid }: Store, side: Side, outer: Field, cavity: Field) {
  const RIM = 0.06;
  const reachPast = (end: (typeof ENDS)[Side][number]) => (end.room ?? 0.5) + 0.6 + (end.longer ?? 0);
  const whole = Float32Array.from(outer);
  for (const end of ENDS[side]) {
    const out = scale(end.out, 1 / Math.hypot(...end.out));
    for (const { q, height, across } of nearAxis(grid, end, end.radius + 0.5, 0, reachPast(end)))
      if (across < end.radius + 0.45) whole[q] = grid.sample(outer, add(grid.at(q), out, -height));
  }
  outer.set(whole);
  for (const end of ENDS[side]) {
    const length = end.longer ?? 0;
    for (const { q, height, across } of nearAxis(grid, end, end.radius + 0.5, length - 0.3, reachPast(end)))
      if (across < end.radius + 0.45) outer[q] = softMax(whole[q]!, height - length, RIM);
  }
  for (const { path, radius, wall } of LUMENS[side])
    for (const { q, d } of nearLine(grid, path, radius + 0.3))
      cavity[q] = Math.min(cavity[q]!, softMax(whole[q]! + wall, d - radius, 0.1));
}

/** The two halves together. Above the atria the veins give way to the arteries they touch. */
export function joinSides(store: Store) {
  const { grid } = store;
  const [left, right] = [store.load('outer-left'), store.load('outer-right')];
  const [arterial, venous] = [store.load('cavity-left'), store.load('cavity-right')];
  const tissue = new Float32Array(grid.size);
  const layer = grid.index(0, 1, 0);
  for (let q = 0; q < tissue.length; q++) {
    const y = grid.lo[1] + (Math.floor(q / layer) % grid.n[1]) * grid.h;
    let r = right[q]!;
    if (y > 7) {
      const beside = -left[q]! - 0.02 - 0.5 * (1 - smoothstep(7, 7.6, y));
      r = softMax(r, beside, 0.1);
      venous[q] = Math.max(venous[q]!, beside + THINNEST);
    }
    // Where an artery and a vein of the two halves touch, a wall stays between their lumens.
    venous[q] = Math.max(venous[q]!, THINNEST - arterial[q]!);
    const o = softMin(left[q]!, r, 0.15);
    const b = Math.min(arterial[q]!, venous[q]!);
    left[q] = o;
    arterial[q] = b;
    // Rounded where the two surfaces meet, on the cut ends.
    tissue[q] = softMax(o, -b, 0.08);
  }
  // Gaps closed all around, between vessels that lean on each other, are filled.
  const open = flood(grid, [0, ...[...INSIDE.left, ...INSIDE.right].map((p) => grid.nearest(p))], (q) => tissue[q]! > 0);
  for (let q = 0; q < tissue.length; q++) if (tissue[q]! > 0 && !open[q]) left[q] = tissue[q] = -0.03;
  store.save('cavity-right', venous);
  store.save('outer', left);
  store.save('blood', arterial);
  store.save('tissue', tissue);
  store.log('joined');
}
