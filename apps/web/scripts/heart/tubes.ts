import { add, cross, dot, scale, sub, unit, type Vec } from './voxels';
import type { Fibre } from './conduction';
import { resample, type VesselLine } from './lines';
import { openLoops, pointAt, type Mesh } from './mesh';
import { colourBytes, FIBRE, TOUCHES, type Shaded } from './shade';
import type { Store } from './store';
import { noise } from './noise';

/** The thin structures as meshes: coronary arteries, cardiac veins and conduction system, as tubes around their lines. */

/** Linear colours, by eye: living arteries and veins through their adventitia. */
const COLOUR = { artery: [0.5, 0.062, 0.045], vein: [0.105, 0.1, 0.27], fibre: FIBRE };

interface Tube {
  points: Vec[];
  radius: (u: number) => number;
  colour: readonly number[];
  /** Value of `wave` at each point, ms. */
  time?: number[];
  /** Irregular in width, as living vessels are. */
  uneven?: boolean;
  coarse?: boolean;
}

const vesselOf = (l: VesselLine): Tube => ({
  points: resample(l.points, Math.max(...l.radius) > 0.12 ? 0.16 : 0.22),
  radius: (u) => l.radius[0] + (l.radius[1] - l.radius[0]) * u,
  colour: COLOUR[l.kind],
  uneven: true,
});

export function makeTubes(store: Store) {
  const byStructure = new Map<string, Tube[]>();
  const put = (id: string, t: Tube) => byStructure.set(id, [...(byStructure.get(id) ?? []), t]);
  for (const l of store.loadJson<VesselLine[]>('tree')) put(l.structure, vesselOf(l));
  for (const f of store.loadJson<Fibre[]>('conduction')) {
    const at = (u: number) => {
      const x = u * (f.radius.length - 1);
      const i = Math.min(f.radius.length - 2, Math.floor(x));
      return f.radius[i]! + (f.radius[i + 1]! - f.radius[i]!) * (x - i);
    };
    put(f.structure, { points: f.points, radius: at, colour: COLOUR.fibre, time: f.time });
  }
  const out = new Map<string, Shaded>();
  const touch = new Map<string, Shaded>();
  const { grid } = store;
  const [fat, tissue] = [store.load('fat'), store.load('tissue')];
  for (const [id, tubes] of byStructure) {
    const mesh = meshOf(tubes);
    for (let v = 0; v < mesh.positions.length / 3; v++) {
      const p = pointAt(mesh, v);
      mesh.kind[4 * v + 3] = grid.sample(tissue, p) < -0.02 ? TOUCHES.inside : grid.sample(fat, p) < -0.02 ? TOUCHES.fat : TOUCHES.nothing;
    }
    out.set(id, mesh);
    touch.set(id, meshOf(tubes.map(easyToHit)));
    store.log(id.padEnd(22), tubes.length, 'lines', out.get(id)!.indices.length / 3, 'triangles,', touch.get(id)!.indices.length / 3, 'for the pointer');
  }
  store.saveMeshes('tubes', out);
  store.saveMeshes('tubes-touch', touch);
}

/** A coarse and wider tube: a finger has to find it. */
const easyToHit = ({ points, radius, colour }: Tube): Tube => ({
  points: resample(points, 0.5),
  radius: (u) => radius(u) + 0.07,
  colour,
  coarse: true,
});

/** A thin vessel as it is, not as it is drawn: a wall around the space of its blood, closed at both ends. */
export function hollow(store: Store, id: string, wall: number): Mesh & { pin: Float32Array } {
  const tubes = store.loadJson<VesselLine[]>('tree').filter((l) => l.structure === id).map(vesselOf);
  const outside = meshOf(tubes);
  const lumen = meshOf(tubes.map((t) => ({ ...t, radius: (u) => t.radius(u) - wall })));
  const shut = (m: Mesh) => [...m.indices, ...openLoops(m).flatMap((loop) => loop.slice(2).flatMap((_, i) => [loop[0]!, loop[i + 2]!, loop[i + 1]!]))];
  const join = (a: Float32Array, b: Float32Array) => Float32Array.from([...a, ...b]);
  const n = outside.positions.length / 3;
  // The faces of the lumen look inwards.
  const inwards = shut(lumen).map((_, i, all) => n + all[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]!);
  return { positions: join(outside.positions, lumen.positions), indices: Uint32Array.from([...shut(outside), ...inwards]), pin: join(outside.pin!, lumen.pin!) };
}

/** A mesh around some lines, with round ends. Each ring moves as its middle does (`pin`), so that it stays round. */
function meshOf(tubes: readonly Tube[]): Shaded {
  const positions: number[] = [];
  const normals: number[] = [];
  const pin: number[] = [];
  const wave: number[] = [];
  const tint: number[] = [];
  const indices: number[] = [];
  for (const { points, radius, colour, time, uneven, coarse } of tubes) {
    const last = points.length - 1;
    const widest = Math.max(...points.map((_, i) => radius(i / last)));
    const around = coarse ? 4 : widest > 0.12 ? 12 : widest > 0.06 ? 8 : widest > 0.034 ? 6 : 5;
    const along = points.map((_, i) => unit(sub(points[Math.min(last, i + 1)]!, points[Math.max(0, i - 1)]!)));
    // The frame is carried along the line without turning around it.
    let side = unit(cross(along[0]!, Math.abs(along[0]![1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]));
    const bytes = colourBytes(colour);
    let rings = 0;
    const ring = (i: number, shift: number, width: number, lean: number) => {
      const t = along[i]!;
      const up = cross(t, side);
      const middle = add(points[i]!, t, shift);
      for (let k = 0; k < around; k++) {
        const angle = (2 * Math.PI * (k + 0.5 * (rings % 2))) / around;
        const out = add(scale(side, Math.cos(angle)), up, Math.sin(angle));
        const n = unit(add(scale(out, 1 - Math.abs(lean)), t, lean));
        positions.push(...add(middle, out, width));
        normals.push(...n);
        pin.push(...points[i]!);
        wave.push(time?.[i] ?? 0);
        tint.push(...bytes, 255);
        if (!rings) continue;
        const base = positions.length / 3 - 1;
        const [a, b] = [base, base - k + ((k + 1) % around)];
        const [c, d] = [a - around, b - around];
        // Rings are turned by half a step from one to the next, so that thin tubes do not look like prisms.
        if (rings % 2) indices.push(c, d, a, d, b, a);
        else indices.push(c, d, b, c, b, a);
      }
      rings++;
    };
    const widthAt = (i: number) => {
      const [x, y, z] = points[i]!;
      return radius(i / last) * (uneven ? 1 + 0.09 * noise(2.1 * x, 2.1 * y, 2.1 * z, 31) : 1);
    };
    const steps = widest > 0.06 && !coarse ? 3 : 1;
    const cap = (i: number, sign: 1 | -1) => {
      const angles = Array.from({ length: steps }, (_, s) => (Math.PI / 2) * ((s + 1) / steps) * 0.995);
      for (const a of sign < 0 ? angles.reverse() : angles)
        ring(i, sign * widthAt(i) * Math.sin(a), widthAt(i) * Math.cos(a), sign * Math.sin(a) * 0.98);
    };
    cap(0, -1);
    for (let i = 0; i <= last; i++) {
      const t = along[i]!;
      side = unit(add(side, t, -dot(side, t)));
      ring(i, 0, widthAt(i), 0);
    }
    cap(last, 1);
  }
  const n = positions.length / 3;
  const kind = new Uint8Array(4 * n);
  return {
    positions: Float32Array.from(positions),
    indices: Uint32Array.from(indices),
    normals: Float32Array.from(normals),
    tint: Uint8Array.from(tint),
    kind,
    pin: Float32Array.from(pin),
    wave: Float32Array.from(wave),
  };
}
