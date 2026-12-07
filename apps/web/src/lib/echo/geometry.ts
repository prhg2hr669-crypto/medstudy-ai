/**
 * Plane sections of triangle meshes, for the echocardiographic views of
 * HeartLab. Pure functions on plain arrays (no three.js), so the browser,
 * the server and the unit tests run the same code.
 *
 * Model frame of the heart: centimetres, +x = patient's left,
 * +y = superior, +z = anterior.
 */

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => {
  const l = length(a);
  return l > 0 ? scale(a, 1 / l) : [0, 0, 0];
};
export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));
/** The part of a perpendicular to the unit vector n. */
export const reject = (a: Vec3, n: Vec3): Vec3 => sub(a, scale(n, dot(a, n)));
export const deg = (rad: number) => (rad * 180) / Math.PI;
export const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Right-handed rotation of v about the unit axis k (Rodrigues). */
export function rotate(v: Vec3, k: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/** Signed angle from a to b about the unit axis k, in (−π, π]; a and b perpendicular to k. */
export const signedAngle = (a: Vec3, b: Vec3, k: Vec3): number => Math.atan2(dot(cross(a, b), k), dot(a, b));

/** Wraps an angle in degrees to (−180, 180]. */
export const wrapDeg = (a: number): number => {
  const w = ((((a + 180) % 360) + 360) % 360) - 180;
  return w === -180 ? 180 : w;
};

/** One mesh of the heart in the model frame, with shared vertices (welded). */
export interface MeshData {
  /** Anatomy structure id (content package). */
  id: string;
  positions: Float32Array;
  indices: Uint32Array;
}

/**
 * Merges vertices at the same position, so neighbouring triangles share
 * their edges and sections close into loops even across UV or normal seams.
 */
export function weld(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  tolerance = 1e-4,
): { positions: Float32Array; indices: Uint32Array } {
  const remap = new Uint32Array(positions.length / 3);
  const seen = new Map<string, number>();
  const out: number[] = [];
  for (let i = 0; i < remap.length; i++) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    const z = positions[i * 3 + 2]!;
    const key = `${Math.round(x / tolerance)},${Math.round(y / tolerance)},${Math.round(z / tolerance)}`;
    let j = seen.get(key);
    if (j === undefined) {
      j = out.length / 3;
      seen.set(key, j);
      out.push(x, y, z);
    }
    remap[i] = j;
  }
  const idx = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) idx[i] = remap[indices[i]!]!;
  return { positions: new Float32Array(out), indices: idx };
}

export function centroid(m: MeshData): Vec3 {
  const p = m.positions;
  const s: Vec3 = [0, 0, 0];
  for (let i = 0; i < p.length; i += 3) {
    s[0] += p[i]!;
    s[1] += p[i + 1]!;
    s[2] += p[i + 2]!;
  }
  return scale(s, 3 / p.length);
}

/** Centre of the axis-aligned bounding box (what the 3D scene uses for its anchors). */
export function boxCenter(m: MeshData): Vec3 {
  const p = m.positions;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, p[i + k]!);
      hi[k] = Math.max(hi[k]!, p[i + k]!);
    }
  return scale(add(lo, hi), 0.5);
}

/** A polyline where a plane cuts a mesh: closed when the mesh is closed there. */
export interface Chain {
  points: Vec3[];
  closed: boolean;
}

/**
 * Where the plane through `origin` with unit `normal` cuts the mesh.
 * Each crossing point lies on one mesh edge and is shared by the two
 * triangles of that edge, so the segments chain by topology, not by
 * rounding positions. Vertices exactly on the plane count as above it,
 * which keeps every triangle cut into at most one segment.
 */
export function sectionMesh(mesh: MeshData, origin: Vec3, normal: Vec3): Chain[] {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const n = pos.length / 3;
  const d = new Float64Array(n);
  const [ox, oy, oz] = origin;
  const [nx, ny, nz] = normal;
  let above = false;
  let below = false;
  for (let i = 0; i < n; i++) {
    let v = (pos[i * 3]! - ox) * nx + (pos[i * 3 + 1]! - oy) * ny + (pos[i * 3 + 2]! - oz) * nz;
    if (v === 0) v = 1e-12;
    d[i] = v;
    if (v > 0) above = true;
    else below = true;
  }
  if (!above || !below) return [];

  const pointOf = new Map<number, number>();
  const pts: number[] = [];
  const point = (i: number, j: number): number => {
    const key = i < j ? i * n + j : j * n + i;
    let k = pointOf.get(key);
    if (k === undefined) {
      const t = d[i]! / (d[i]! - d[j]!);
      k = pts.length / 3;
      pts.push(
        pos[i * 3]! + t * (pos[j * 3]! - pos[i * 3]!),
        pos[i * 3 + 1]! + t * (pos[j * 3 + 1]! - pos[i * 3 + 1]!),
        pos[i * 3 + 2]! + t * (pos[j * 3 + 2]! - pos[i * 3 + 2]!),
      );
      pointOf.set(key, k);
    }
    return k;
  };

  const segs: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t]!;
    const b = idx[t + 1]!;
    const c = idx[t + 2]!;
    if (a === b || b === c || c === a) continue;
    const sa = d[a]! > 0;
    const sb = d[b]! > 0;
    const sc = d[c]! > 0;
    if (sa === sb && sb === sc) continue;
    const p: number[] = [];
    if (sa !== sb) p.push(point(a, b));
    if (sb !== sc) p.push(point(b, c));
    if (sc !== sa) p.push(point(c, a));
    if (p.length === 2 && p[0] !== p[1]) segs.push(p[0]!, p[1]!);
  }

  /* Chain the segments: open chains from their free ends first, then loops. */
  const count = pts.length / 3;
  const segCount = segs.length / 2;
  const head = new Int32Array(count).fill(-1);
  const next = new Int32Array(segs.length).fill(-1);
  const degree = new Uint16Array(count);
  for (let e = 0; e < segs.length; e++) {
    const p = segs[e]!;
    next[e] = head[p]!;
    head[p] = e;
    degree[p]!++;
  }
  const used = new Uint8Array(segCount);
  const vec = (k: number): Vec3 => [pts[k * 3]!, pts[k * 3 + 1]!, pts[k * 3 + 2]!];
  const chains: Chain[] = [];
  const walk = (start: number) => {
    const out = [start];
    let cur = start;
    for (;;) {
      let e = head[cur]!;
      while (e >= 0 && used[e >> 1]) e = next[e]!;
      if (e < 0) break;
      used[e >> 1] = 1;
      cur = segs[e ^ 1]!;
      out.push(cur);
    }
    if (out.length < 2) return;
    const closed = out.length > 3 && out[0] === out[out.length - 1];
    if (closed) out.pop();
    chains.push({ points: out.map(vec), closed });
  };
  for (let p = 0; p < count; p++) if (degree[p]! % 2 === 1 && head[p]! >= 0) walk(p);
  for (let s = 0; s < segCount; s++) if (!used[s]) walk(segs[s * 2]!);
  return chains;
}

/** Small deterministic PRNG (mulberry32): the same numbers in the browser and on the server. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
