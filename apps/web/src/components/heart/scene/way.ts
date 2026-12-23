import { MathUtils } from 'three';
import { HALVES, HEALTHY_SECTION, valueAt, type Half, type HalfBlood } from '../blood';
import type { BloodLines } from './asset';

/**
 * The way of the blood through each half of the heart: forty lines from the
 * cut ends of the veins to those of the arteries, computed in the cavities of
 * the model (scripts/heart/blood.ts). Here the queue of the blood is laid
 * along them (D-045).
 */

/** The structures each half goes through; veins in the order of the file. */
export const COURSE: Record<Half, { veins: string[]; atrium: string; ventricle: string; artery: string }> = {
  right: {
    veins: ['superior_vena_cava', 'superior_vena_cava', 'inferior_vena_cava'],
    atrium: 'right_atrium',
    ventricle: 'right_ventricle',
    artery: 'pulmonary_trunk',
  },
  left: {
    veins: ['pulmonary_veins', 'pulmonary_veins', 'pulmonary_veins', 'pulmonary_veins'],
    atrium: 'left_atrium',
    ventricle: 'left_ventricle',
    artery: 'aorta',
  },
};

/** Length of the narrow stream before a valve and after it, cm. */
const BEFORE = 1;
const AFTER = 3;
const { smoothstep } = MathUtils;

export const ROOMS = ['vein', 'atrium', 'ventricle', 'artery'] as const;
export type Room = (typeof ROOMS)[number];

export class Way {
  /** Lines, and stations on each. */
  readonly lines: number;
  readonly stations: number;
  /** First station of each room. */
  readonly rooms: Record<Room, number>;
  /** Index of the vein of each line. */
  readonly from: readonly number[];
  /** By line and station: where it is at rest, and the size of the drops, 0 at the cut ends. */
  readonly points: Float32Array;
  readonly size: Float32Array;
  /** Middle of the stream at each station. */
  readonly middle: Float32Array;
  /** Length of the stretch from a station to the next, cm, and section of the stream there, cm². In the veins only their product counts. */
  readonly step: Float32Array;
  readonly area: Float32Array;
  /** Weight of the narrow stream at each station, by valve, for blood on its way and for blood that comes back. Zero outside a stretch. */
  readonly narrow: Record<'inlet' | 'outlet', { onward: Float32Array; back: Float32Array; from: number; to: number }>;
  private readonly free: Float64Array;
  private readonly volume: Float64Array;

  constructor(half: Half, file: BloodLines) {
    const { lines, stations, rooms } = file;
    this.lines = lines;
    this.stations = stations;
    this.from = file.from;
    this.rooms = { vein: 0, ...rooms };
    this.points = file.points;
    this.size = file.size;
    this.middle = new Float32Array(3 * stations);
    for (let line = 0; line < lines; line++)
      for (let i = 0; i < this.middle.length; i++) this.middle[i]! += this.points[3 * line * stations + i]! / lines;

    this.step = Float32Array.from(file.step);
    // In an artery blood goes on as fast as through its healthy valve. The atlas shows the leaflets half open:
    // the way out of a ventricle is at least as wide as its valve.
    const outlet = HEALTHY_SECTION[HALVES[half].outlet];
    this.area = Float32Array.from(file.area, (x, i) => (i >= rooms.artery ? outlet : i >= rooms.ventricle ? Math.max(x, outlet) : x));

    const narrowAt = (valve: number) => {
      // Distance along the stream from the valve, negative before it.
      const d = new Float32Array(stations);
      for (let i = valve + 1; i < stations; i++) d[i] = d[i - 1]! + this.step[i - 1]!;
      for (let i = valve - 1; i >= 0; i--) d[i] = d[i + 1]! - this.step[i]!;
      const weight = (before: number, after: number) =>
        Float32Array.from(d, (x, i) => (i < rooms.atrium ? 0 : 1 - (x < 0 ? smoothstep(-x, 0, before) : smoothstep(x, 0, after))));
      const reach = Math.max(BEFORE, AFTER);
      const near = d.map((x, i) => (i >= rooms.atrium && Math.abs(x) < reach ? 1 : 0));
      return { onward: weight(BEFORE, AFTER), back: weight(AFTER, BEFORE), from: near.indexOf(1), to: near.lastIndexOf(1) + 1 };
    };
    this.narrow = { inlet: narrowAt(rooms.ventricle), outlet: narrowAt(rooms.artery) };
    this.free = new Float64Array(stations).fill(1);
    this.volume = new Float64Array(stations);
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
