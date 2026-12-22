import { add, cross, dist, dot, scale, sub, unit, type Triangles, type Vec } from './voxels';

/** An opening of a chamber: where a vein enters. */
export interface Opening {
  centre: Vec;
  /** Out of the chamber. */
  axis: Vec;
  /** Mean radius of the free passage, cm. */
  radius: number;
  /** The edge of the wall around it, one point per direction. */
  rim: Vec[];
}

/** How far apart two points of the wall can be and still follow each other, cm. */
const STEP = 0.16;

const corner = (m: Triangles, i: number): Vec => [m.positions[i * 3]!, m.positions[i * 3 + 1]!, m.positions[i * 3 + 2]!];

/**
 * Measures an opening from a point near it. In each half-plane around the
 * axis the wall ends in a bend: its nearest point to the centre is the inner
 * edge, its farthest point outwards is the rim. Centre and axis are moved
 * onto the plane of that edge until they stop changing.
 */
export function measureOpening(
  mesh: Triangles,
  seed: Vec,
  outwards: Vec,
  /** In a funnel the nearest wall is always further in: keep the point and the axis given. */
  { funnel = false, directions = 24 } = {},
): Opening {
  const near: Vec[][] = [];
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const tri = [0, 1, 2].map((k) => corner(mesh, mesh.indices[t + k]!));
    if (tri.some((p) => dist(p, seed) < 2.5)) near.push(tri);
  }
  const mean = (ps: Vec[]) => scale(ps.reduce<Vec>((a, p) => add(a, p), [0, 0, 0]), 1 / ps.length);

  /** The wall cut by each half-plane, as points. */
  const cuts = (c: Vec, axis: Vec): Vec[][] => {
    const u = unit(cross(Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], axis));
    const v = cross(axis, u);
    return Array.from({ length: directions }, (_, k) => {
      const angle = (2 * Math.PI * k) / directions;
      const out = add(scale(u, Math.cos(angle)), v, Math.sin(angle));
      const side = cross(axis, out);
      const points: Vec[] = [];
      for (const tri of near) {
        const h = tri.map((p) => dot(sub(p, c), side));
        if (Math.min(...h) > 0 || Math.max(...h) < 0) continue;
        const ends: Vec[] = [];
        for (const [i, j] of [
          [0, 1],
          [1, 2],
          [2, 0],
        ] as const)
          if (h[i]! < 0 !== h[j]! < 0) ends.push(add(tri[i]!, sub(tri[j]!, tri[i]!), h[i]! / (h[i]! - h[j]!)));
        if (ends.length < 2) continue;
        for (let s = 0; s <= 1; s += 0.25) {
          const p = add(ends[0]!, sub(ends[1]!, ends[0]!), s);
          if (dot(sub(p, c), out) > 0.02) points.push(p);
        }
      }
      return points;
    });
  };
  const nearest = (points: Vec[], c: Vec) => points.reduce((a, b) => (dist(b, c) < dist(a, c) ? b : a));

  let centre = seed;
  let axis = unit(outwards);
  for (let round = 0; round < 30; round++) {
    const edge = cuts(centre, axis)
      .filter((points) => points.length)
      .map((points) => nearest(points, centre));
    if (edge.length < directions * 0.9) throw new Error(`opening near ${seed.join(', ')}: no wall around it`);
    if (funnel) break;
    const middle = mean(edge);
    let normal: Vec = [0, 0, 0];
    edge.forEach((p, i) => {
      normal = add(normal, cross(sub(p, middle), sub(edge[(i + 1) % edge.length]!, middle)));
    });
    normal = unit(normal);
    if (dot(normal, axis) < 0) normal = scale(normal, -1);
    const change = dist(middle, centre) + Math.acos(Math.min(1, dot(normal, axis)));
    centre = add(centre, sub(middle, centre), 0.6);
    axis = unit(add(scale(axis, 0.5), normal, 0.5));
    if (change < 0.01) break;
  }
  const radius = mean(cuts(centre, axis).map((points) => [dist(nearest(points, centre), centre), 0, 0]))[0];
  // From the inner edge follow the wall outwards to where it ends. In a funnel the wall may also
  // pass under the centre: what counts is the wall at the height of the opening.
  const rim = cuts(centre, axis).map((points) => {
    const level = (p: Vec) => dist(p, centre) + 3 * Math.abs(dot(sub(p, centre), axis));
    let at = points.reduce((a, b) => (level(b) < level(a) ? b : a));
    for (let step = 0; step < 12; step++) {
      const next = points
        .filter((p) => dist(p, at) < STEP)
        .reduce((a, b) => (dot(sub(b, a), axis) > 0 ? b : a), at);
      if (dot(sub(next, at), axis) < 1e-3) break;
      at = next;
    }
    return at;
  });
  // Where a fold of the wall goes on beyond the opening, the rim follows its neighbours instead.
  const height = (p: Vec) => dot(sub(p, centre), axis);
  const middle = rim.map(height).sort((a, b) => a - b)[rim.length >> 1]!;
  let even = rim.map((p) => add(p, axis, Math.min(middle + 0.2, height(p)) - height(p)));
  for (let pass = 0; pass < 2; pass++) {
    even = even.map((p, i) =>
      scale(add(add(scale(p, 2), even[(i + 1) % even.length]!), even[(i + even.length - 1) % even.length]!), 0.25),
    );
  }
  return { centre, axis, radius, rim: even };
}
