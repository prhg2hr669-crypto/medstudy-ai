import { add, dist, scale, type Vec } from './voxels';
import { weld, type Mesh } from './mesh';

/** A place along the middle of a vessel. */
export interface Station {
  at: Vec;
  radius: number;
}

/**
 * Lines along the middle of a branching tube. The surface is walked from the
 * place nearest to `from`; the rings of points at the same walking distance
 * have their centres on the line. The first line is the longest, the others
 * start on a line already found.
 */
export function centreLines(mesh: Mesh, from: Vec, { step = 0.12, shortest = 0.6 } = {}): Station[][] {
  const { positions: p, indices: t } = weld([mesh]);
  const n = p.length / 3;
  const at = (i: number): Vec => [p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!];
  const beside: [number, number][][] = Array.from({ length: n }, () => []);
  for (let f = 0; f < t.length; f += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t[f + k]!, t[f + ((k + 1) % 3)]!];
      const d = dist(at(a), at(b));
      beside[a]!.push([b, d]);
      beside[b]!.push([a, d]);
    }
  // Crumbs beside the vessel are left out: the walk starts on its largest piece.
  const piece = new Int32Array(n).fill(-1);
  const pieces: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (piece[i]! >= 0) continue;
    const members = [i];
    piece[i] = pieces.length;
    for (let m = 0; m < members.length; m++)
      for (const [b] of beside[members[m]!]!)
        if (piece[b]! < 0) {
          piece[b] = pieces.length;
          members.push(b);
        }
    pieces.push(members);
  }
  const start = pieces
    .reduce((a, b) => (b.length > a.length ? b : a))
    .reduce((a, b) => (dist(at(b), from) < dist(at(a), from) ? b : a));
  // Walking distances (Dijkstra; the meshes have a few thousand vertices).
  const walk = new Float64Array(n).fill(Infinity);
  walk[start] = 0;
  const heap: [number, number][] = [[0, start]];
  const less = (a: number, b: number) => heap[a]![0] < heap[b]![0];
  const swap = (a: number, b: number) => ([heap[a], heap[b]] = [heap[b]!, heap[a]!]);
  const push = (x: [number, number]) => {
    heap.push(x);
    for (let i = heap.length - 1; i > 0; ) {
      const up = (i - 1) >> 1;
      if (!less(i, up)) break;
      swap(i, up);
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const [l, r] = [2 * i + 1, 2 * i + 2];
        let m = i;
        if (l < heap.length && less(l, m)) m = l;
        if (r < heap.length && less(r, m)) m = r;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, a] = pop();
    if (d > walk[a]!) continue;
    for (const [b, e] of beside[a]!)
      if (d + e < walk[b]!) {
        walk[b] = d + e;
        push([d + e, b]);
      }
  }
  // Rings: vertices of the same step that touch each other.
  const level = (i: number) => Math.floor(walk[i]! / step);
  const ringOf = new Int32Array(n).fill(-1);
  const rings: { level: number; members: number[]; parent: number }[] = [];
  const order = Array.from({ length: n }, (_, i) => i).filter((i) => walk[i]! < Infinity).sort((a, b) => walk[a]! - walk[b]!);
  for (const i of order) {
    if (ringOf[i]! >= 0) continue;
    const id = rings.length;
    const members = [i];
    ringOf[i] = id;
    let parent = -1;
    for (let m = 0; m < members.length; m++)
      for (const [b] of beside[members[m]!]!) {
        if (level(b) === level(i) && ringOf[b]! < 0) {
          ringOf[b] = id;
          members.push(b);
        } else if (level(b) < level(i) && ringOf[b]! >= 0) parent = ringOf[b]!;
      }
    rings.push({ level: level(i), members, parent });
  }
  const stations = rings.map(({ members }): Station => {
    const c = scale(members.reduce((s, i) => add(s, at(i)), [0, 0, 0] as Vec), 1 / members.length);
    return { at: c, radius: members.reduce((s, i) => s + dist(at(i), c), 0) / members.length };
  });
  // From the farthest tip back to the start, then from the tips left.
  const used = new Set<number>();
  const lines: Station[][] = [];
  const tips = rings.map((_, i) => i).filter((i) => !rings.some((r) => r.parent === i)).sort((a, b) => rings[b]!.level - rings[a]!.level);
  for (const tip of tips) {
    const line: number[] = [];
    let i = tip;
    while (i >= 0 && !used.has(i)) {
      line.push(i);
      used.add(i);
      i = rings[i]!.parent;
    }
    if (line.length * step < shortest) continue;
    if (i >= 0) line.push(i);
    lines.push(line.reverse().map((k) => stations[k]!));
  }
  return lines;
}

export const lengthOf = (line: readonly Station[]) => line.slice(1).reduce((s, q, i) => s + dist(q.at, line[i]!.at), 0);
