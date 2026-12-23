import type { Triangles, Vec } from './voxels';

/** Meshes as plain arrays: welding, open edges, cutting by a plane, and closing the cut. */

export interface Mesh {
  positions: Float32Array;
  indices: Uint32Array;
}

export const pointAt = (m: Triangles, i: number): Vec => [m.positions[i * 3]!, m.positions[i * 3 + 1]!, m.positions[i * 3 + 2]!];

/** One mesh out of many, with the vertices at the same place shared. */
export function weld(parts: Triangles[], tolerance = 1e-3): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const seen = new Map<string, number>();
  for (const part of parts) {
    const map = new Uint32Array(part.positions.length / 3);
    for (let i = 0; i < map.length; i++) {
      const p = pointAt(part, i);
      const key = p.map((x) => Math.round(x / tolerance)).join();
      let j = seen.get(key);
      if (j === undefined) {
        j = positions.length / 3;
        seen.set(key, j);
        positions.push(...p);
      }
      map[i] = j;
    }
    for (let t = 0; t < part.indices.length; t += 3) {
      const [a, b, c] = [map[part.indices[t]!]!, map[part.indices[t + 1]!]!, map[part.indices[t + 2]!]!];
      if (a !== b && b !== c && c !== a) indices.push(a, b, c);
    }
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

/** The open edges of a mesh, as closed loops of vertices. */
export function openLoops(m: Triangles): number[][] {
  const count = new Map<string, [number, number, number]>();
  const { indices } = m;
  for (let t = 0; t < indices.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const [a, b] = [indices[t + e]!, indices[t + ((e + 1) % 3)]!];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const known = count.get(key);
      if (known) known[2]++;
      else count.set(key, [a, b, 1]);
    }
  const next = new Map<number, number[]>();
  for (const [a, b, n] of count.values()) if (n === 1) next.set(a, [...(next.get(a) ?? []), b]);
  const loops: number[][] = [];
  for (const start of [...next.keys()]) {
    if (!next.get(start)?.length) continue;
    const loop = [start];
    for (let at = next.get(start)!.pop(); at !== undefined && at !== start; at = next.get(at)?.pop()) loop.push(at);
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}

/** Fills the open ends with a fan, so that the mesh encloses a space. */
export function closed(m: Mesh): Mesh {
  const loops = openLoops(m);
  const positions = Array.from(m.positions);
  const indices = Array.from(m.indices);
  for (const loop of loops) {
    const c: Vec = [0, 0, 0];
    for (const i of loop) for (let k = 0; k < 3; k++) c[k]! += m.positions[i * 3 + k]! / loop.length;
    const centre = positions.length / 3;
    positions.push(...c);
    loop.forEach((a, i) => indices.push(loop[(i + 1) % loop.length]!, a, centre));
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}
