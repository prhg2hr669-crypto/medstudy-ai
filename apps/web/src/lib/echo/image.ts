import { prng, sectionMesh, type Vec3 } from './geometry';
import { planeNormal, toImage, type ProbeFrame } from './probe';
import type { EchoKind, EchoScene } from './scene';

/**
 * From a plane section of the 3D heart to a synthetic B-mode image.
 *
 * The image is not a picture of a real echocardiogram: it is computed from
 * the section, beam line by beam line, the way a phased-array scanner builds
 * its image. Tissue scatters (speckle: a Rayleigh-distributed texture),
 * blood is nearly black, interfaces facing the beam reflect strongly and
 * interfaces parallel to it fade (lateral wall dropout), and the beam widens
 * with depth. Brightness levels are didactic, not calibrated.
 */

/** The fan of the image: apex at the transducer. */
export interface Sector {
  /** cm */
  depth: number;
  /** radians, half the opening of the fan */
  halfAngle: number;
}

export const DEFAULT_HALF_ANGLE = Math.PI / 4;

/** One chain of a section, in image coordinates (cm): x to the right of the screen, y = depth. */
export interface ImageChain {
  id: string;
  kind: EchoKind;
  schematic: boolean;
  closed: boolean;
  /** x0, y0, x1, y1, … */
  xy: Float64Array;
}

/** A closed loop of a cut face, per structure, in the model frame (for the 3D scene). */
export interface CapLoops {
  id: string;
  loops: Vec3[][];
}

/**
 * The section of the scene by the image plane of a transducer: chains in
 * image coordinates, and the closed loops of tissue for the 3D cut faces.
 */
export function sectionWithCaps(scene: EchoScene, frame: ProbeFrame): { chains: ImageChain[]; caps: CapLoops[] } {
  const n = planeNormal(frame);
  const chains: ImageChain[] = [];
  const caps = new Map<string, Vec3[][]>();
  for (const m of scene.meshes) {
    for (const c of sectionMesh(m, frame.position, n)) {
      const xy = new Float64Array(c.points.length * 2);
      c.points.forEach((p, i) => {
        const [x, y] = toImage(frame, p);
        xy[i * 2] = x;
        xy[i * 2 + 1] = y;
      });
      chains.push({ id: m.id, kind: m.kind, schematic: m.schematic, closed: c.closed, xy });
      if (c.closed && m.kind !== 'vessel') caps.set(m.id, [...(caps.get(m.id) ?? []), c.points]);
    }
  }
  return { chains, caps: [...caps].map(([id, loops]) => ({ id, loops })) };
}

/** The section of the scene by the image plane of a transducer, in image coordinates. */
export const sectionInImage = (scene: EchoScene, frame: ProbeFrame): ImageChain[] =>
  sectionWithCaps(scene, frame).chains;

/** Visits every segment of a chain (closing the loop when closed). */
function eachSegment(c: ImageChain, f: (ax: number, ay: number, bx: number, by: number) => void) {
  const n = c.xy.length / 2;
  const last = c.closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n;
    f(c.xy[i * 2]!, c.xy[i * 2 + 1]!, c.xy[j * 2]!, c.xy[j * 2 + 1]!);
  }
}

/* ───────────── B-mode ───────────── */

/** Mean scattering of each kind of tissue, and the strength of its interfaces. */
const BODY: Record<EchoKind, number> = { myocardium: 0.36, valve: 0.62, vessel: 0.5 };
const INTERFACE: Record<EchoKind, number> = { myocardium: 0.55, valve: 0.95, vessel: 0.85 };
/** Thickness of what an open chain stands for (a wall or a leaflet seen edge-on), cm. */
const THIN: Record<EchoKind, number> = { myocardium: 0.14, valve: 0.12, vessel: 0.16 };

export interface BModeOptions {
  width: number;
  height: number;
  sector: Sector;
  seed?: number;
  /** Overall gain, 1 = default. */
  gain?: number;
  lines?: number;
  samples?: number;
}

/** Where the fan sits on the canvas. */
export interface ImageLayout {
  width: number;
  height: number;
  /** Pixels per cm. */
  scale: number;
  /** Canvas position of the transducer (apex of the fan). */
  originX: number;
  originY: number;
}

export function layoutFor(width: number, height: number, sector: Sector): ImageLayout {
  const top = Math.round(height * 0.05);
  const scale = Math.min(
    (height - top - 4) / sector.depth,
    (width / 2 - 6) / (sector.depth * Math.sin(sector.halfAngle)),
  );
  return { width, height, scale, originX: width / 2, originY: top };
}

export interface BModeImage extends ImageLayout {
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** Box blur of rows of a J × I buffer along j (lateral), with a radius per sample i. */
function blurLateral(buf: Float32Array, J: number, I: number, radius: (i: number) => number) {
  const row = new Float32Array(J);
  for (let i = 0; i < I; i++) {
    const r = radius(i);
    if (r < 1) continue;
    for (let j = 0; j < J; j++) row[j] = buf[j * I + i]!;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += row[Math.min(J - 1, Math.max(0, k))]!;
    for (let j = 0; j < J; j++) {
      buf[j * I + i] = sum / (2 * r + 1);
      sum += row[Math.min(J - 1, j + r + 1)]! - row[Math.max(0, j - r)]!;
    }
  }
}

const speckleCache = new Map<string, Float32Array>();

/** Fully developed speckle: the magnitude of a smoothed complex Gaussian field (Rayleigh), mean 1. */
function speckle(J: number, I: number, seed: number): Float32Array {
  const key = `${J}x${I}:${seed}`;
  const hit = speckleCache.get(key);
  if (hit) return hit;
  const rnd = prng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const re = new Float32Array(J * I).map(gauss);
  const im = new Float32Array(J * I).map(gauss);
  for (const f of [re, im]) {
    blurLateral(f, J, I, () => 2);
    // axial: [1 2 1]
    for (let j = 0; j < J; j++) {
      let prev = f[j * I]!;
      for (let i = 1; i < I - 1; i++) {
        const cur = f[j * I + i]!;
        f[j * I + i] = 0.25 * prev + 0.5 * cur + 0.25 * f[j * I + i + 1]!;
        prev = cur;
      }
    }
  }
  const out = new Float32Array(J * I);
  let mean = 0;
  for (let k = 0; k < out.length; k++) {
    out[k] = Math.hypot(re[k]!, im[k]!);
    mean += out[k]!;
  }
  mean /= out.length;
  for (let k = 0; k < out.length; k++) out[k]! /= mean;
  if (speckleCache.size > 4) speckleCache.clear();
  speckleCache.set(key, out);
  return out;
}

interface Hit {
  t: number;
  owner: number;
  closed: boolean;
  kind: EchoKind;
  /** |cos| of the angle between the beam and the interface normal. */
  facing: number;
}

/** The echo amplitude along each beam line (lines × samples), before speckle. */
export function beamProfiles(chains: ImageChain[], sector: Sector, J: number, I: number): Float32Array {
  const { depth, halfAngle: phi } = sector;
  const dTheta = (2 * phi) / J;
  const dr = depth / I;
  const hits: Hit[][] = Array.from({ length: J }, () => []);
  const owners = new Map<string, number>();
  const ownerKind: EchoKind[] = [];
  const ownerOf = (c: ImageChain) => {
    const key = `${c.id}:${c.schematic ? 's' : 'm'}`;
    let o = owners.get(key);
    if (o === undefined) {
      o = owners.size;
      owners.set(key, o);
      ownerKind.push(c.kind);
    }
    return o;
  };
  for (const c of chains) {
    const owner = ownerOf(c);
    const fill = c.closed && c.kind !== 'vessel';
    eachSegment(c, (ax, ay, bx, by) => {
      if (ay <= 0.01 && by <= 0.01) return;
      if (ay <= 0.01 || by <= 0.01) {
        const t = (0.01 - ay) / (by - ay);
        if (ay <= 0.01) {
          ax += t * (bx - ax);
          ay = 0.01;
        } else {
          bx = ax + t * (bx - ax);
          by = 0.01;
        }
      }
      const ta = Math.atan2(ax, ay);
      const tb = Math.atan2(bx, by);
      const j0 = Math.max(0, Math.ceil((Math.min(ta, tb) + phi) / dTheta - 0.5));
      const j1 = Math.min(J - 1, Math.floor((Math.max(ta, tb) + phi) / dTheta - 0.5));
      const ex = bx - ax;
      const ey = by - ay;
      const elen = Math.hypot(ex, ey);
      if (elen < 1e-9) return;
      for (let j = j0; j <= j1; j++) {
        const th = -phi + (j + 0.5) * dTheta;
        const dx = Math.sin(th);
        const dy = Math.cos(th);
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-12) continue;
        const t = (ax * ey - ay * ex) / den;
        const s = (ax * dy - ay * dx) / den;
        if (s < 0 || s >= 1 || t <= 0) continue;
        hits[j]!.push({ t, owner, closed: fill, kind: c.kind, facing: Math.abs(den) / elen });
      }
    });
  }

  const E = new Float32Array(J * I);
  const inside = new Int8Array(owners.size);
  for (let j = 0; j < J; j++) {
    const hs = hits[j]!.sort((a, b) => a.t - b.t);
    inside.fill(0);
    let level = 0;
    let at = 0;
    const fillTo = (t: number) => {
      const end = Math.min(I, Math.round(t / dr));
      for (let i = at; i < end; i++) E[j * I + i] = level;
      at = Math.max(at, end);
    };
    for (const h of hs) {
      fillTo(h.t);
      if (h.closed) {
        inside[h.owner] = inside[h.owner] ? 0 : 1;
        level = 0;
        for (let o = 0; o < inside.length; o++) if (inside[o]) level = Math.max(level, BODY[ownerKind[o]!]);
      }
    }
    fillTo(depth);
    // Interfaces: specular, strongest when they face the beam.
    for (const h of hs) {
      const amp = INTERFACE[h.kind] * (0.2 + 0.8 * h.facing * h.facing);
      const half = h.closed ? 0.06 : THIN[h.kind] / 2;
      const i0 = Math.max(0, Math.floor((h.t - half) / dr));
      const i1 = Math.min(I - 1, Math.ceil((h.t + half) / dr));
      for (let i = i0; i <= i1; i++) E[j * I + i] = Math.max(E[j * I + i]!, amp);
    }
  }
  return E;
}

/** The synthetic B-mode image of a section, as RGBA pixels. */
export function renderBMode(chains: ImageChain[], o: BModeOptions): BModeImage {
  const J = o.lines ?? 200;
  const I = o.samples ?? 340;
  const { depth, halfAngle: phi } = o.sector;
  const dTheta = (2 * phi) / J;
  const dr = depth / I;
  const gain = o.gain ?? 1;
  const E = beamProfiles(chains, o.sector, J, I);
  // Beam width: lateral blur that widens with depth (in lines, which spread apart with depth).
  blurLateral(E, J, I, (i) => {
    const r = (i + 0.5) * dr;
    const widthCm = 0.1 + 0.014 * r;
    return Math.min(6, Math.round(widthCm / (r * dTheta)));
  });
  const S = speckle(J, I, o.seed ?? 20261207);
  const P = new Float32Array(J * I);
  for (let j = 0; j < J; j++)
    for (let i = 0; i < I; i++) {
      const k = j * I + i;
      const r = (i + 0.5) * dr;
      const clutter = 0.1 * Math.exp(-r / 0.9);
      const blood = 0.035;
      const v = (E[k]! + blood + clutter) * S[k]! * (1 - 0.22 * (r / depth)) * gain;
      P[k] = Math.pow(Math.min(1, v), 0.62);
    }

  const L = layoutFor(o.width, o.height, o.sector);
  const data = new Uint8ClampedArray(o.width * o.height * 4);
  for (let py = 0; py < o.height; py++)
    for (let px = 0; px < o.width; px++) {
      const x = (px + 0.5 - L.originX) / L.scale;
      const y = (py + 0.5 - L.originY) / L.scale;
      const r = Math.hypot(x, y);
      const th = Math.atan2(x, y);
      let g = 0;
      if (y > 0 && r < depth && Math.abs(th) < phi) {
        const fj = Math.min(J - 1.001, Math.max(0, (th + phi) / dTheta - 0.5));
        const fi = Math.min(I - 1.001, Math.max(0, r / dr - 0.5));
        const j0 = Math.floor(fj);
        const i0 = Math.floor(fi);
        const wj = fj - j0;
        const wi = fi - i0;
        const a = P[j0 * I + i0]! * (1 - wi) + P[j0 * I + i0 + 1]! * wi;
        const b = P[(j0 + 1) * I + i0]! * (1 - wi) + P[(j0 + 1) * I + i0 + 1]! * wi;
        g = (a * (1 - wj) + b * wj) * 255;
      }
      const k = (py * o.width + px) * 4;
      data[k] = g;
      data[k + 1] = g;
      data[k + 2] = g;
      data[k + 3] = 255;
    }
  return { ...L, data };
}

/* ───────────── What the section shows ───────────── */

const CHAMBERS = ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium'] as const;

/** What can bound the cavity of each chamber on an image. */
const CAVITY_WALLS: Record<(typeof CHAMBERS)[number], string[]> = {
  left_ventricle: [
    'left_ventricle',
    'interventricular_septum',
    'mitral_valve',
    'aortic_valve',
    'papillary_lv_anterolateral',
    'papillary_lv_posteromedial',
  ],
  right_ventricle: [
    'right_ventricle',
    'interventricular_septum',
    'tricuspid_valve',
    'pulmonary_valve',
    'papillary_rv_anterior',
    'papillary_rv_posterior',
    'papillary_rv_septal',
    'pulmonary_trunk',
  ],
  left_atrium: ['left_atrium', 'mitral_valve', 'pulmonary_veins'],
  right_atrium: ['right_atrium', 'tricuspid_valve', 'superior_vena_cava', 'inferior_vena_cava', 'coronary_sinus'],
};

const PRIORITY: Record<EchoKind, number> = { vessel: 1, myocardium: 2, valve: 4 };

export interface ShownStructure {
  id: string;
  kind: EchoKind;
  schematic: boolean;
  /** Tissue area in the fan, cm² (walls, septum, valves; the lumen of vessels is not counted). */
  area: number;
  /** Where its label goes, image cm: the middle of the cavity for chambers, on the tissue otherwise. */
  anchor: [number, number] | null;
}

export interface SectionAnalysis {
  structures: ShownStructure[];
  /** Raster of owners, for hit tests: index into `ids`, −1 blood, −2 outside the fan. */
  grid: { cell: number; nx: number; ny: number; x0: number; owner: Int16Array; cavity: Int16Array };
  ids: string[];
}

const inFan = (x: number, y: number, s: Sector) =>
  y > 0 && Math.hypot(x, y) < s.depth && Math.abs(Math.atan2(x, y)) < s.halfAngle;

/** Which structures the image shows, and where to label them. */
export function analyzeSection(chains: ImageChain[], sector: Sector, cell = 0.1): SectionAnalysis {
  const halfW = sector.depth * Math.sin(sector.halfAngle);
  const nx = Math.ceil((2 * halfW) / cell);
  const ny = Math.ceil(sector.depth / cell);
  const x0 = -halfW;
  const owner = new Int16Array(nx * ny).fill(-1);
  const prio = new Int8Array(nx * ny);
  const ids: string[] = [];
  const meta: { kind: EchoKind; schematic: boolean }[] = [];
  const indexOf = new Map<string, number>();
  const idx = (c: ImageChain) => {
    let k = indexOf.get(c.id);
    if (k === undefined) {
      k = ids.length;
      ids.push(c.id);
      meta.push({ kind: c.kind, schematic: c.schematic });
      indexOf.set(c.id, k);
    }
    return k;
  };
  const mark = (cx: number, cy: number, k: number, p: number) => {
    if (cx < 0 || cy < 0 || cx >= nx || cy >= ny) return;
    const c = cy * nx + cx;
    if (p >= prio[c]!) {
      owner[c] = k;
      prio[c] = p;
    }
  };

  /* Filled tissue: even-odd scanlines over the closed chains of each structure. */
  const byStructure = new Map<number, ImageChain[]>();
  for (const c of chains) {
    const k = idx(c);
    if (c.closed && c.kind !== 'vessel') byStructure.set(k, [...(byStructure.get(k) ?? []), c]);
  }
  for (const [k, cs] of byStructure) {
    const p = PRIORITY[meta[k]!.kind] + (ids[k]!.startsWith('papillary') ? 1 : 0);
    for (let cy = 0; cy < ny; cy++) {
      const yc = (cy + 0.5) * cell;
      const xs: number[] = [];
      for (const c of cs)
        eachSegment(c, (ax, ay, bx, by) => {
          if (ay <= yc !== by <= yc) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
        });
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const c0 = Math.max(0, Math.ceil((xs[q]! - x0) / cell - 0.5));
        const c1 = Math.min(nx - 1, Math.floor((xs[q + 1]! - x0) / cell - 0.5));
        for (let cx = c0; cx <= c1; cx++) mark(cx, cy, k, p);
      }
    }
  }
  /* Thin things (open chains, valve outlines, vessel walls): drawn along their segments. */
  for (const c of chains) {
    const k = idx(c);
    if (c.closed && c.kind === 'myocardium') continue;
    const p = PRIORITY[c.kind];
    eachSegment(c, (ax, ay, bx, by) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (cell * 0.5)));
      for (let s = 0; s <= steps; s++) {
        const x = ax + ((bx - ax) * s) / steps;
        const y = ay + ((by - ay) * s) / steps;
        mark(Math.floor((x - x0) / cell), Math.floor(y / cell), k, p);
      }
    });
  }
  for (let cy = 0; cy < ny; cy++)
    for (let cx = 0; cx < nx; cx++)
      if (!inFan(x0 + (cx + 0.5) * cell, (cy + 0.5) * cell, sector)) owner[cy * nx + cx] = -2;

  /* Cavities: a blood cell belongs to a chamber when its walls surround it. */
  const cavity = new Int16Array(nx * ny).fill(-1);
  const DIRS = Array.from({ length: 8 }, (_, d) => [Math.cos((d * Math.PI) / 4), Math.sin((d * Math.PI) / 4)] as const);
  const maxSteps = Math.round(7 / cell);
  const best = new Map<number, { score: number; at: [number, number]; n: number }>();
  const chamberIdx = CHAMBERS.map((id) => indexOf.get(id) ?? -1);
  const wallSets = CHAMBERS.map((id) => new Set(CAVITY_WALLS[id].map((w) => indexOf.get(w) ?? -9)));
  for (let cy = 1; cy < ny; cy += 2)
    for (let cx = 1; cx < nx; cx += 2) {
      if (owner[cy * nx + cx] !== -1) continue;
      const hitsBy: number[] = [];
      let nearest = Infinity;
      for (const [dx, dy] of DIRS) {
        let hit = -2;
        for (let s = 1; s <= maxSteps; s++) {
          const qx = Math.round(cx + dx * s);
          const qy = Math.round(cy + dy * s);
          if (qx < 0 || qy < 0 || qx >= nx || qy >= ny) break;
          const o = owner[qy * nx + qx]!;
          if (o === -2) break;
          if (o >= 0) {
            hit = o;
            nearest = Math.min(nearest, s * cell);
            break;
          }
        }
        hitsBy.push(hit);
      }
      let chosen = -1;
      let chosenOwn = 0;
      CHAMBERS.forEach((_, q) => {
        if (chamberIdx[q]! < 0) return;
        const around = hitsBy.filter((h) => wallSets[q]!.has(h)).length;
        const own = hitsBy.filter((h) => h === chamberIdx[q]).length;
        if (around >= 6 && own >= 2 && own > chosenOwn) {
          chosen = q;
          chosenOwn = own;
        }
      });
      if (chosen < 0) continue;
      const k = chamberIdx[chosen]!;
      for (const [ox, oy] of [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ] as const)
        if (cx + ox >= 0 && cy + oy >= 0) cavity[(cy + oy) * nx + cx + ox] = k;
      const b = best.get(k);
      const at: [number, number] = [x0 + (cx + 0.5) * cell, (cy + 0.5) * cell];
      if (!b) best.set(k, { score: nearest, at, n: 1 });
      else {
        b.n++;
        if (nearest > b.score) {
          b.score = nearest;
          b.at = at;
        }
      }
    }

  /* Areas, centroids, anchors. */
  const area = new Float64Array(ids.length);
  const sx = new Float64Array(ids.length);
  const sy = new Float64Array(ids.length);
  for (let c = 0; c < owner.length; c++) {
    const o = owner[c]!;
    if (o < 0) continue;
    area[o]! += cell * cell;
    sx[o]! += x0 + ((c % nx) + 0.5) * cell;
    sy[o]! += (Math.floor(c / nx) + 0.5) * cell;
  }
  const structures: ShownStructure[] = [];
  ids.forEach((id, k) => {
    if (area[k]! <= 0) return;
    const cavityAt = best.get(k);
    let anchor: [number, number] | null = cavityAt && cavityAt.n >= 6 ? cavityAt.at : null;
    if (!anchor) {
      const mx = sx[k]! / (area[k]! / (cell * cell));
      const my = sy[k]! / (area[k]! / (cell * cell));
      let bestD = Infinity;
      for (let c = 0; c < owner.length; c++) {
        if (owner[c] !== k) continue;
        const x = x0 + ((c % nx) + 0.5) * cell;
        const y = (Math.floor(c / nx) + 0.5) * cell;
        const d = (x - mx) ** 2 + (y - my) ** 2;
        if (d < bestD) {
          bestD = d;
          anchor = [x, y];
        }
      }
    }
    structures.push({ id, kind: meta[k]!.kind, schematic: meta[k]!.schematic, area: area[k]!, anchor });
  });
  return { structures, grid: { cell, nx, ny, x0, owner, cavity }, ids };
}

/** The structure under a point of the image (cm), counting a chamber's cavity as the chamber. */
export function structureAt(a: SectionAnalysis, x: number, y: number): string | null {
  const { cell, nx, ny, x0, owner, cavity } = a.grid;
  const cx = Math.floor((x - x0) / cell);
  const cy = Math.floor(y / cell);
  if (cx < 0 || cy < 0 || cx >= nx || cy >= ny) return null;
  const o = owner[cy * nx + cx]!;
  if (o >= 0) return a.ids[o]!;
  const v = cavity[cy * nx + cx]!;
  return v >= 0 ? a.ids[v]! : null;
}
