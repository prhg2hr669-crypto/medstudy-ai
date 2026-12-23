import * as THREE from 'three';
import { valueAt, type Half, type HalfBlood } from '../blood';
import type { BloodLines } from './asset';
import type { Movement } from './movement';
import { REGURGITANT } from './palette';
import { COURSE, Way, type Room } from './way';

/**
 * Blood in motion: drops of about 1 mL each, that go from the veins to the
 * arteries through the chambers and the openings of the valves. How many are
 * in each chamber, and how fast they run, comes from the volumes, flows and
 * pressures of the model (blood.ts); the way they take is in way.ts.
 */

const RED = new THREE.Color('#ff5b4a');
const BLUE = new THREE.Color('#6f93ff');
/** Radius of a drop at rest, cm, and the time its tail looks back, s. */
const RADIUS = 0.125;
const TAIL = 0.012;
const LONGEST = 3.2;
const MOST = 1400;

/** A drop that is drawn, for the tests. */
export interface Drop {
  half: Half;
  /** Its number in the queue, mL. */
  number: number;
  room: Room;
  line: number;
  /** Whether it has come back through a leaking valve. */
  back: boolean;
}

/** An egg of length 1 with its front at the origin, pointing along +z. */
function dropGeometry(): THREE.BufferGeometry {
  const steps = 8;
  const outline = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (Math.PI * i) / steps;
    return new THREE.Vector2(Math.max(1e-4, Math.sin(angle) * (1 + 0.18 * Math.cos(angle))), (Math.cos(angle) - 1) / 2);
  });
  return new THREE.LatheGeometry(outline.reverse(), 10).rotateX(Math.PI / 2);
}

function dropMaterial(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ toneMapped: false });
  material.onBeforeCompile = (shader) => {
    // The tail bends along the way of the drop: straight, it would cut through a wall or a leaflet.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 bend;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed -= 4.0 * position.z * (1.0 + position.z) * bend;');
    // They carry some light of their own, to show through the walls.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += 0.55 * diffuseColor.rgb;',
    );
  };
  return material;
}

const _at = new THREE.Vector3();
const _was = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();

export class Bloodstream {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  readonly ways: Record<Half, Way>;
  /** How each point of the lines, and the middle of the stream, moves with the heart. */
  private readonly moves: Record<Half, { points: Float32Array; middle: Float32Array }>;
  /** How far the middle of each tail lies from its chord, in the frame of the drop. */
  private readonly bend: THREE.InstancedBufferAttribute;
  private readonly queue: Float64Array;
  private readonly before: Float64Array;
  private readonly thin: Float32Array;

  constructor(
    lines: Record<Half, BloodLines>,
    private readonly movement: Movement,
  ) {
    this.ways = { right: new Way('right', lines.right), left: new Way('left', lines.left) };
    const along = ({ points, middle }: Way) => ({ points: movement.at(points), middle: movement.at(middle) });
    this.moves = { right: along(this.ways.right), left: along(this.ways.left) };
    const most = Math.max(this.ways.right.stations, this.ways.left.stations);
    this.queue = new Float64Array(most);
    this.before = new Float64Array(most);
    this.thin = new Float32Array(most);
    const geometry = dropGeometry();
    this.bend = new THREE.InstancedBufferAttribute(new Float32Array(3 * MOST), 3);
    this.bend.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('bend', this.bend);
    this.mesh = new THREE.InstancedMesh(geometry, dropMaterial(), MOST);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, RED);
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }

  /**
   * Draws the blood at an instant of the beat, or none, in the heart as it stands (movement.ts). `shown` tells whether
   * a structure is drawn: its blood is hidden with it. `seen` receives the drops that are drawn.
   */
  update(now: { blood: Record<Half, HalfBlood>; t: number } | null, shown: (structure: string) => boolean, seen?: Drop[]) {
    this.mesh.visible = !!now;
    if (!now) return;
    let n = 0;
    for (const half of ['right', 'left'] as const) n = this.fill(half, now.blood[half], now.t, shown, n, seen);
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.bend.needsUpdate = true;
  }

  /** Draws the blood of one half from instance `n` on, and returns the first instance left. */
  private fill(half: Half, blood: HalfBlood, t: number, shown: (structure: string) => boolean, n: number, seen?: Drop[]): number {
    const way = this.ways[half];
    const course = COURSE[half];
    const visible = {
      vein: course.veins.map(shown),
      atrium: shown(course.atrium),
      ventricle: shown(course.ventricle),
      artery: shown(course.artery),
    };
    const { queue, before } = this;
    way.queue(blood, t, queue);
    way.queue(blood, t - TAIL, before);
    way.pinch(blood, t, this.thin);
    const reached = {
      atrium: blood.inlet.leak ? valueAt(blood.inlet.reached, t, blood.stroke) : -Infinity,
      ventricle: blood.outlet.leak ? valueAt(blood.outlet.reached, t, blood.stroke) : -Infinity,
    };
    const size = blood.stroke / blood.drops;
    const last = way.stations - 1;
    let [x, y] = [0, 0];
    for (let drop = Math.floor(queue[0]! / size - 0.5); (drop + 0.5) * size > queue[last]! && n < MOST; drop--) {
      const number = (drop + 0.5) * size;
      // One line after the other, and the same ones at every beat.
      const line = (((drop % blood.drops) + blood.drops) % blood.drops) % way.lines;
      x = way.whereIs(queue, number, Math.floor(x));
      const room = way.room(x);
      if (!(room === 'vein' ? visible.vein[way.from[line]!] : visible[room])) continue;
      const whole = way.sizeAt(line, x);
      if (whole < 0.02) continue;
      y = way.whereIs(before, number, Math.floor(y));
      this.draw(n, half, line, x, y, whole);
      const back = (room === 'atrium' || room === 'ventricle') && number <= reached[room];
      this.mesh.setColorAt(n, back ? REGURGITANT : half === 'left' ? RED : BLUE);
      seen?.push({ half, number, room, line, back });
      n++;
    }
    return n;
  }

  /** Draws a drop where it is, `x`, with a tail along its line back to where it was a moment ago, `y`. */
  private draw(n: number, half: Half, line: number, x: number, y: number, whole: number) {
    const { points, stations } = this.ways[half];
    const s = 3 * (line * stations + Math.min(stations - 2, Math.floor(x)));
    this.place(half, line, x, _at);
    _z.set(points[s + 3]! - points[s]!, points[s + 4]! - points[s + 1]!, points[s + 5]! - points[s + 2]!);
    let length = _z.length() * Math.abs(x - y);
    _bend.set(0, 0, 0);
    if (Math.abs(x - y) < 0.5) _z.multiplyScalar(y > x ? -1 : 1);
    else {
      this.place(half, line, y, _was);
      length = _at.distanceTo(_was);
      if (length > LONGEST) {
        y = x + ((y - x) * LONGEST) / length;
        this.place(half, line, y, _was);
        length = _at.distanceTo(_was);
      }
      this.place(half, line, (x + y) / 2, _bend);
      _z.copy(_at).sub(_was);
      _bend.sub(_was.add(_at).multiplyScalar(0.5));
    }
    _z.normalize();
    _x.set(-_z.y, _z.x, 0);
    if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
    _x.normalize();
    _y.crossVectors(_z, _x);
    // A drop that stretches gets thinner.
    const radius = RADIUS * whole * (1 + length / (2 * RADIUS)) ** -0.2;
    const long = 2 * radius + length * whole;
    this.bend.setXYZ(n, _bend.dot(_x) / radius, _bend.dot(_y) / radius, _bend.dot(_z) / long);
    // The front goes beyond the place of the drop by a radius.
    _at.addScaledVector(_z, radius);
    _m.makeBasis(_x.multiplyScalar(radius), _y.multiplyScalar(radius), _z.multiplyScalar(long)).setPosition(_at);
    this.mesh.setMatrixAt(n, _m);
  }

  /** Point of a line at a place between two stations, moved with the heart. */
  place(half: Half, line: number, x: number, to: THREE.Vector3): THREE.Vector3 {
    const { points, middle, stations } = this.ways[half];
    const { points: moves, middle: middleMoves } = this.moves[half];
    const i = Math.min(stations - 2, Math.floor(x));
    const f = x - i;
    const s = line * stations + i;
    const pinch = mix(this.thin, i, 1, f);
    to.set(0, 0, 0);
    this.take(points, moves, s, (1 - f) * pinch, to);
    this.take(points, moves, s + 1, f * pinch, to);
    if (pinch < 1) {
      // Where the stream is narrow the lines come closer to its middle.
      this.take(middle, middleMoves, i, (1 - f) * (1 - pinch), to);
      this.take(middle, middleMoves, i + 1, f * (1 - pinch), to);
    }
    return to;
  }

  /** Adds part of a place, where it stands now. */
  private take(at: Float32Array, moves: Float32Array, place: number, weight: number, to: THREE.Vector3) {
    _p.set(at[3 * place]!, at[3 * place + 1]!, at[3 * place + 2]!);
    to.addScaledVector(this.movement.shift(moves, place, _p), weight);
  }
}

/** Between a value and the one `stride` further on. */
const mix = (values: Float32Array, i: number, stride: number, f: number) => values[i]! + (values[i + stride]! - values[i]!) * f;
