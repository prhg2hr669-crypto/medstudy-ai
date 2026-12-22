import * as THREE from 'three';
import { HALVES, HEALTHY_SECTION, valueAt, type Half, type HalfBlood } from '../blood';
import bloodJson from '../blood.json';
import { GROUPS, followAt, radiusAt, type SchematicPiece } from '../tubes';

/**
 * The way of the blood through each half of the heart: up to forty lines from
 * the cut end of the veins to that of the artery. Inside the heart they were
 * computed in the cavities of the atlas (scripts/trace-heart.ts); here they go
 * on in the vessels, and the queue of the blood is laid along them (D-045).
 */

/** The file written by scripts/trace-heart.ts. */
interface WayFile {
  from: number[];
  inlet: number;
  outlet: number;
  area: number[];
  follow: number[][];
  lines: number[][];
}
const file = bloodJson as unknown as { groups: string[]; start: number; end: number } & Record<Half, WayFile>;
if (file.groups.join() !== GROUPS.join()) throw new Error('blood.json was written for other groups');

export const COURSE: Record<Half, { veins: { id: string; index: number; share: number }[]; atrium: string; ventricle: string; artery: string }> = {
  right: {
    // Roughly a third of the venous return comes through the superior vena cava.
    veins: [
      { id: 'superior_vena_cava', index: 0, share: 0.35 },
      { id: 'inferior_vena_cava', index: 0, share: 0.65 },
    ],
    atrium: 'right_atrium',
    ventricle: 'right_ventricle',
    artery: 'pulmonary_trunk',
  },
  left: {
    veins: [0, 1, 2, 3].map((index) => ({ id: 'pulmonary_veins', index, share: 0.25 })),
    atrium: 'left_atrium',
    ventricle: 'left_ventricle',
    artery: 'aorta',
  },
};

/** Distance between two stations in the vessels, cm. */
const SPACING = 0.35;
/** Drops appear and vanish over this length at the cut ends of the vessels, cm. */
const FADE = 0.8;
/** Length of the narrow stream before a valve and after it, cm. */
const BEFORE = 1;
const AFTER = 3;
const { smoothstep } = THREE.MathUtils;

export const ROOMS = ['vein', 'atrium', 'ventricle', 'artery'] as const;
export type Room = (typeof ROOMS)[number];

/** A vessel with the frame of its cross-sections, by distance from its start. */
class Vessel {
  readonly length: number;
  /** Section at half its length, cm². */
  readonly section: number;
  private readonly n: number;
  private readonly frames: ReturnType<THREE.Curve<THREE.Vector3>['computeFrenetFrames']>;
  constructor(private readonly piece: SchematicPiece) {
    this.length = piece.curve.getLength();
    this.section = Math.PI * this.radius(this.length / 2) ** 2;
    this.n = Math.ceil(this.length / 0.1);
    this.frames = piece.curve.computeFrenetFrames(this.n, false);
  }
  private share = (s: number) => Math.min(1, Math.max(0, s / this.length));
  private radius = (s: number) => radiusAt(this.piece, this.share(s));
  private index = (s: number) => Math.round(this.share(s) * this.n);
  follow = (s: number) => followAt(this.piece, this.share(s));
  /** Size of the drops towards the cut end. */
  fading = (s: number) => smoothstep(this.length - s, 0, FADE);
  /** Places of the frames that lie beyond a distance. */
  beyond = (start: number) => Array.from({ length: this.n + 1 }, (_, i) => (i * this.length) / this.n).filter((s) => s > start);
  /** Place of a point across the vessel, in parts of its radius. */
  across(p: THREE.Vector3, s: number): [number, number] {
    const d = p.clone().sub(this.at(s, [0, 0]));
    const r = this.radius(s);
    return [d.dot(this.frames.normals[this.index(s)]!) / r, d.dot(this.frames.binormals[this.index(s)]!) / r];
  }
  at(s: number, [a, b]: readonly [number, number]): THREE.Vector3 {
    const r = this.radius(s);
    return this.piece.curve
      .getPointAt(this.share(s))
      .addScaledVector(this.frames.normals[this.index(s)]!, a * r)
      .addScaledVector(this.frames.binormals[this.index(s)]!, b * r);
  }
}

/** A point on the way of a drop. */
interface Place {
  at: THREE.Vector3;
  /** Size of the drops: they vanish at the cut end of a vessel. */
  size: number;
  /** Share of each group it follows. */
  follow: readonly number[];
}

/** Cuts a line into steps of one length, and stays at its end when it is over. */
function evenly(line: Place[], step: number, count: number): Place[] {
  let i = 0;
  let [from, to] = [0, line[0]!.at.distanceTo(line[1]!.at)];
  return Array.from({ length: count }, (_, n) => {
    while (to < n * step && i + 2 < line.length) {
      i++;
      [from, to] = [to, to + line[i]!.at.distanceTo(line[i + 1]!.at)];
    }
    const [a, b] = [line[i]!, line[i + 1]!];
    const k = Math.min(1, (n * step - from) / (to - from));
    return { at: a.at.clone().lerp(b.at, k), size: a.size + (b.size - a.size) * k, follow: a.follow.map((w, g) => w + (b.follow[g]! - w) * k) };
  });
}

/** Turns the corner at a point of a line into a bend. */
function round(line: Place[], corner: number) {
  const reach = 15;
  const before = line.map((p) => p.at.clone());
  for (let i = Math.max(1, corner - reach); i <= Math.min(line.length - 2, corner + reach); i++) {
    const sigma = 6 * (1 - Math.abs(i - corner) / (reach + 1));
    const sum = line[i]!.at.set(0, 0, 0);
    let weight = 0;
    for (let j = Math.max(0, i - reach); j <= Math.min(line.length - 1, i + reach); j++) {
      const w = Math.exp(-0.5 * ((j - i) / sigma) ** 2);
      sum.addScaledVector(before[j]!, w);
      weight += w;
    }
    sum.divideScalar(weight);
  }
}

/** Down the artery from the end of the lines of the atlas: the trunk, and its branches when it divides. */
function downArtery([trunk, ...branches]: Vessel[], ends: THREE.Vector3[]): Place[][] {
  const across = ends.map((p) => trunk!.across(p, file.end));
  const inTrunk = across.map((o) =>
    trunk!.beyond(file.end + 0.05).map((s): Place => ({ at: trunk!.at(s, o), size: branches.length ? 1 : trunk!.fading(s), follow: trunk!.follow(s) })),
  );
  if (!branches.length) return inTrunk;

  // Half of the lines to each branch: those on its side.
  const [one, two] = branches.map((b) => b.at(0.5, [0, 0]).sub(b.at(0, [0, 0])));
  const aside = one!.sub(two!);
  const order = inTrunk.map((line, k) => [line.at(-1)!.at.dot(aside), k] as const).sort((a, b) => b[0] - a[0]);
  const branchOf = new Map(order.map(([, k], i) => [k, i < order.length / 2 ? 0 : 1]));
  return inTrunk.map((line, k) => {
    // There they spread over the whole section.
    const mates = across.filter((_, j) => branchOf.get(j) === branchOf.get(k));
    const centre = [0, 1].map((a) => mates.reduce((s, m) => s + m[a]!, 0) / mates.length) as [number, number];
    const outOf = (o: readonly number[]) => Math.hypot(o[0]! - centre[0], o[1]! - centre[1]);
    const branch = branches[branchOf.get(k)!]!;
    const offset = trunk!.at(trunk!.length, across[k]!).sub(trunk!.at(trunk!.length, centre));
    const [a, b] = branch.across(branch.at(0, [0, 0]).add(offset), 0);
    const reach = (0.78 * outOf(across[k]!)) / Math.max(...mates.map(outOf)) / (Math.hypot(a, b) || 1);
    const whole = [...line, ...branch.beyond(0.3).map((s): Place => ({ at: branch.at(s, [a * reach, b * reach]), size: branch.fading(s), follow: branch.follow(s) }))];
    round(whole, line.length);
    return whole;
  });
}

/** The lines of one half of the heart, from the cut end of the veins to that of the artery, at common stations. */
export class Way {
  /** Lines, and stations on each. */
  readonly lines: number;
  readonly stations: number;
  /** First station of each room. */
  readonly rooms: Record<Room, number>;
  /** Index of the vein of each line. */
  readonly from: readonly number[];
  /** By line and station: where it is, the share of each group it follows, and the size of the drops, 0 at the cut ends. */
  readonly points: Float32Array;
  readonly follow: Float32Array;
  readonly size: Float32Array;
  /** Middle of the stream at each station. */
  readonly middle: Float32Array;
  /** Length of the stretch from a station to the next, cm, and section of the stream there, cm². */
  readonly step: Float32Array;
  readonly area: Float32Array;
  /** Weight of the narrow stream at each station, by valve, for blood on its way and for blood that comes back. Zero outside a stretch. */
  readonly narrow: Record<'inlet' | 'outlet', { onward: Float32Array; back: Float32Array; from: number; to: number }>;
  private readonly free: Float64Array;
  private readonly volume: Float64Array;

  constructor(half: Half, pieces: Map<string, SchematicPiece[]>) {
    const f = file[half];
    const course = COURSE[half];
    const heart = f.lines.map((steps) => {
      const p = new THREE.Vector3();
      return Array.from({ length: steps.length / 3 }, (_, i) =>
        p.add(new THREE.Vector3(steps[3 * i]!, steps[3 * i + 1]!, steps[3 * i + 2]!).multiplyScalar(0.01)).clone(),
      );
    });

    // Up the veins. A millilitre fills a longer stretch where the vein is narrower: the stations are at equal volume.
    const veins = course.veins.map(({ id, index, share }) => {
      const vessel = new Vessel(pieces.get(id)![index]!);
      return { vessel, whole: vessel.section / share };
    });
    const inVein = SPACING * Math.min(...veins.map((v) => v.whole));
    const venous = Math.ceil(Math.max(...veins.map(({ vessel, whole }) => ((vessel.length - file.start) * whole) / inVein)));

    // Down the artery at one speed, by the length of each line from the valve.
    const beyond = downArtery(
      pieces.get(course.artery)!.map((p) => new Vessel(p)),
      heart.map((line) => line.at(-1)!),
    );
    const arterial = heart.map((line, k) => [...line.slice(f.outlet).map((at, i): Place => ({ at, size: 1, follow: f.follow[f.outlet + i]! })), ...beyond[k]!]);
    const longest = Math.max(...arterial.map((line) => line.reduce((sum, p, i) => sum + (i ? p.at.distanceTo(line[i - 1]!.at) : 0), 0)));
    const down = Math.ceil(longest / SPACING) + 1;

    const lines = heart.map((line, k): Place[] => {
      const { vessel, whole } = veins[f.from[k]!]!;
      const inside = vessel.across(line[0]!, file.start);
      return [
        ...Array.from({ length: venous }, (_, i): Place => {
          const s = file.start + ((venous - i) * inVein) / whole;
          return { at: vessel.at(s, inside), size: vessel.fading(s), follow: vessel.follow(s) };
        }),
        ...line.slice(0, f.outlet).map((at, i): Place => ({ at, size: 1, follow: f.follow[i]! })),
        ...evenly(arterial[k]!, SPACING, down),
      ];
    });

    const [K, M] = [lines.length, lines[0]!.length];
    this.lines = K;
    this.stations = M;
    this.from = f.from;
    this.rooms = { vein: 0, atrium: venous, ventricle: venous + f.inlet, artery: venous + f.outlet };
    this.points = Float32Array.from(lines.flatMap((line) => line.flatMap((p) => p.at.toArray())));
    this.size = Float32Array.from(lines.flatMap((line) => line.map((p) => p.size)));
    this.follow = Float32Array.from(
      lines.flatMap((line) =>
        line.flatMap(({ follow }) => {
          const sum = follow.reduce((a, w) => a + w, 0);
          return follow.map((w) => w / sum);
        }),
      ),
    );

    const overLines = (value: (line: Place[]) => number) => lines.reduce((sum, line) => sum + value(line), 0) / K;
    this.middle = new Float32Array(3 * M);
    this.step = new Float32Array(M).fill(SPACING);
    // In an artery blood goes on as fast as through its healthy valve.
    const { ventricle, artery } = this.rooms;
    const outlet = HEALTHY_SECTION[HALVES[half].outlet];
    this.area = new Float32Array(M).fill(outlet);
    for (let i = 0; i < M; i++) {
      for (let a = 0; a < 3; a++) this.middle[3 * i + a] = overLines((line) => line[i]!.at.getComponent(a));
      if (i < venous) {
        // Here only the volume between two stations counts, "step × area".
        this.step[i] = inVein;
        this.area[i] = 1;
      } else if (i < artery) {
        this.step[i] = overLines((line) => line[i]!.at.distanceTo(line[i + 1]!.at));
        // The atlas shows the leaflets half open: the way out of a ventricle is at least as wide as its valve.
        this.area[i] = Math.max(f.area[i - venous]!, i < ventricle ? 0 : outlet);
      }
    }

    const narrowAt = (valve: number) => {
      // Distance along the stream from the valve, negative before it.
      const d = new Float32Array(M);
      for (let i = valve + 1; i < M; i++) d[i] = d[i - 1]! + this.step[i - 1]!;
      for (let i = valve - 1; i >= 0; i--) d[i] = d[i + 1]! - this.step[i]!;
      const weight = (before: number, after: number) =>
        Float32Array.from(d, (x, i) => (i < venous ? 0 : 1 - (x < 0 ? smoothstep(-x, 0, before) : smoothstep(x, 0, after))));
      const reach = Math.max(BEFORE, AFTER);
      const near = d.map((x, i) => (i >= venous && Math.abs(x) < reach ? 1 : 0));
      return { onward: weight(BEFORE, AFTER), back: weight(AFTER, BEFORE), from: near.indexOf(1), to: near.lastIndexOf(1) + 1 };
    };
    this.narrow = { inlet: narrowAt(ventricle), outlet: narrowAt(artery) };
    this.free = new Float64Array(M).fill(1);
    this.volume = new Float64Array(M);
  }

  /** Size of a drop at a place of a line. */
  sizeAt(line: number, x: number): number {
    const i = Math.min(this.stations - 2, Math.floor(x));
    const s = line * this.stations + i;
    return this.size[s]! + (this.size[s + 1]! - this.size[s]!) * (x - i);
  }

  room(station: number): Room {
    const { atrium, ventricle, artery } = this.rooms;
    return station < atrium ? 'vein' : station < ventricle ? 'atrium' : station < artery ? 'ventricle' : 'artery';
  }

  /**
   * Number in the queue of the drop that is at each station, mL. Between two borders the blood is spread over the
   * section of the chamber, whatever its size at that moment, and over the narrow stream of an open valve.
   */
  queue(blood: HalfBlood, t: number, out: Float64Array) {
    const { stroke } = blood;
    const { atrium, ventricle, artery } = this.rooms;
    const { free, volume } = this;
    const edges = [blood.inlet, blood.outlet].map((p) => valueAt(p.edge, t, stroke));

    // How much of each stretch belongs to the chamber and not to the stream of a valve, and what it holds at rest.
    for (let i = atrium; i < this.stations; i++) {
      free[i] = 1;
      volume[i] = this.step[i]! * this.area[i]!;
    }
    for (const side of ['inlet', 'outlet'] as const) {
      const p = blood[side];
      const { onward, back, from, to } = this.narrow[side];
      const way = valueAt(p.way, t);
      const stream = way * Math.log(p.forward) + (1 - way) * Math.log(p.backward || 1);
      for (let i = from; i < to; i++) {
        const weight = way * onward[i]! + (1 - way) * back[i]!;
        free[i]! -= weight;
        volume[i]! *= Math.exp(weight * (stream - Math.log(this.area[i]!)));
      }
    }

    /** Lays the blood of a chamber between its two borders. */
    const fill = (from: number, to: number, top: number, content: number) => {
      // The width of the chamber, as a logarithm, that makes it hold exactly its volume.
      let wide = 0;
      const slice = (i: number, grown: number) => volume[i]! * (free[i] === 1 ? grown : Math.exp(free[i]! * wide));
      for (let round = 0; round < 6; round++) {
        const grown = Math.exp(wide);
        let [sum, slope] = [0, 0];
        for (let i = from; i < to; i++) {
          const v = slice(i, grown);
          sum += v;
          slope += free[i]! * v;
        }
        const change = (sum * Math.log(content / sum)) / slope;
        wide += Math.min(1.5, Math.max(-1.5, change));
        if (Math.abs(change) < 1e-5) break;
      }
      const grown = Math.exp(wide);
      out[from] = top;
      for (let i = from; i + 1 < to; i++) out[i + 1] = out[i]! - slice(i, grown);
    };
    const top = edges[0]! + valueAt(blood.atrium, t);
    for (let i = 0; i < atrium; i++) out[i] = top + (atrium - i) * this.step[i]!;
    fill(atrium, ventricle, top, top - edges[0]!);
    fill(ventricle, artery, edges[0]!, edges[0]! - edges[1]!);
    out[artery] = edges[1]!;
    for (let i = artery; i + 1 < this.stations; i++) out[i + 1] = out[i]! - volume[i]!;
  }

  /** How much the stream closes up towards its middle at each station: the jet of a narrow or leaking valve. */
  pinch(blood: HalfBlood, t: number, out: Float32Array) {
    out.fill(1);
    for (const side of ['inlet', 'outlet'] as const) {
      const p = blood[side];
      const way = valueAt(p.way, t);
      const thin = (section: number) => Math.min(1, Math.sqrt(section / HEALTHY_SECTION[p.valve]));
      const { onward, back, from, to } = this.narrow[side];
      for (let i = from; i < to; i++)
        out[i]! -= way * onward[i]! * (1 - thin(p.forward)) + (p.leak ? (1 - way) * back[i]! * (1 - thin(p.backward)) : 0);
    }
  }

  /** Where a drop stands on its line, as a station and a fraction; the search starts from a station near it. */
  whereIs(queue: Float64Array, number: number, near: number): number {
    const last = this.stations - 1;
    let i = near;
    while (i < last - 1 && queue[i + 1]! > number) i++;
    while (i > 0 && queue[i]! < number) i--;
    return Math.min(last, Math.max(0, i + (queue[i]! - number) / (queue[i]! - queue[i + 1]! || 1)));
  }
}
