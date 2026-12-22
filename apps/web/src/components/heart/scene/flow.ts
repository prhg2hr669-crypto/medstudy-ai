import * as THREE from 'three';
import { valueAt, type Half, type HalfBlood } from '../blood';
import { GROUPS, type Group, type SchematicPiece } from '../tubes';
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

/** A part of the heart that moves and what it turns around at rest, model frame. */
export interface Mover {
  group: THREE.Object3D;
  at: THREE.Vector3;
  parent?: Mover;
}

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

export class Bloodstream {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  readonly ways: Record<Half, Way>;
  /** How far the middle of each tail lies from its chord, in the frame of the drop. */
  private readonly bend: THREE.InstancedBufferAttribute;
  /** How each group has moved: a factor and a shift. */
  private readonly moved = GROUPS.map(() => ({ factor: 1, shift: new THREE.Vector3() }));
  private readonly queue: Float64Array;
  private readonly before: Float64Array;
  private readonly thin: Float32Array;

  constructor(
    pieces: Map<string, SchematicPiece[]>,
    private readonly movers: Record<Group, Mover>,
  ) {
    this.ways = { right: new Way('right', pieces), left: new Way('left', pieces) };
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
   * Draws the blood at an instant of the beat, or none. `shown` tells whether a structure is drawn: its blood is hidden
   * with it. `seen` receives the drops that are drawn.
   */
  update(now: { blood: Record<Half, HalfBlood>; t: number } | null, shown: (structure: string) => boolean, seen?: Drop[]) {
    this.mesh.visible = !!now;
    if (!now) return;
    this.readMovers();
    let n = 0;
    for (const half of ['right', 'left'] as const) n = this.fill(half, now.blood[half], now.t, shown, n, seen);
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.bend.needsUpdate = true;
  }

  /** The groups only scale around a point. */
  private readMovers() {
    GROUPS.forEach((g, i) => {
      const chain: Mover[] = [];
      for (let m: Mover | undefined = this.movers[g]; m; m = m.parent) chain.unshift(m);
      const to = this.moved[i]!;
      to.factor = 1;
      to.shift.set(0, 0, 0);
      for (const m of chain) {
        to.shift.addScaledVector(m.group.position, to.factor);
        to.factor *= m.group.scale.x;
      }
      to.shift.addScaledVector(this.movers[g].at, -to.factor);
    });
  }

  /** Draws the blood of one half from instance `n` on, and returns the first instance left. */
  private fill(half: Half, blood: HalfBlood, t: number, shown: (structure: string) => boolean, n: number, seen?: Drop[]): number {
    const way = this.ways[half];
    const course = COURSE[half];
    const visible = {
      vein: course.veins.map((v) => shown(v.id)),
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
      this.draw(n, way, line, x, y, whole);
      const back = (room === 'atrium' || room === 'ventricle') && number <= reached[room];
      this.mesh.setColorAt(n, back ? REGURGITANT : half === 'left' ? RED : BLUE);
      seen?.push({ half, number, room, line, back });
      n++;
    }
    return n;
  }

  /** Draws a drop where it is, `x`, with a tail along its line back to where it was a moment ago, `y`. */
  private draw(n: number, way: Way, line: number, x: number, y: number, whole: number) {
    const { points, stations } = way;
    const s = 3 * (line * stations + Math.min(stations - 2, Math.floor(x)));
    this.place(way, line, x, _at);
    _z.set(points[s + 3]! - points[s]!, points[s + 4]! - points[s + 1]!, points[s + 5]! - points[s + 2]!);
    let length = _z.length() * Math.abs(x - y);
    _bend.set(0, 0, 0);
    if (Math.abs(x - y) < 0.5) _z.multiplyScalar(y > x ? -1 : 1);
    else {
      this.place(way, line, y, _was);
      length = _at.distanceTo(_was);
      if (length > LONGEST) {
        y = x + ((y - x) * LONGEST) / length;
        this.place(way, line, y, _was);
        length = _at.distanceTo(_was);
      }
      this.place(way, line, (x + y) / 2, _bend);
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
  private place({ points, middle, follow, stations }: Way, line: number, x: number, to: THREE.Vector3) {
    const i = Math.min(stations - 2, Math.floor(x));
    const f = x - i;
    const s = line * stations + i;
    const pinch = mix(this.thin, i, 1, f);
    const across = (c: number) => {
      const m = mix(middle, 3 * i + c, 3, f);
      return m + pinch * (mix(points, 3 * s + c, 3, f) - m);
    };
    to.set(across(0), across(1), across(2));
    let factor = 0;
    let [dx, dy, dz] = [0, 0, 0];
    for (let g = 0; g < GROUPS.length; g++) {
      const w = mix(follow, GROUPS.length * s + g, GROUPS.length, f);
      if (w === 0) continue;
      const { factor: k, shift } = this.moved[g]!;
      factor += w * k;
      dx += w * shift.x;
      dy += w * shift.y;
      dz += w * shift.z;
    }
    to.set(to.x * factor + dx, to.y * factor + dy, to.z * factor + dz);
  }
}

/** Between a value and the one `stride` further on. */
const mix = (values: Float32Array, i: number, stride: number, f: number) => values[i]! + (values[i + stride]! - values[i]!) * f;
