import * as THREE from 'three';
import { read, refine, type LatticeShape, type Samples } from '../motion/lattice';
import { amplitudesFor, CHAMBERS, type Chamber } from '../motion/volumes';

/**
 * How the heart moves. The model holds, on a lattice, the displacement of
 * every place when each chamber fills (scripts/heart/motion.ts); here it is
 * read by the graphics card, vertex by vertex, and by the processor for the
 * few places it needs: labels, drops of blood, what the pointer touches.
 */

/** What the file of the model says about the movement. */
export interface MovementFile {
  lattice: LatticeShape;
  scale: number;
  volumes: number[][];
  extra: Record<Chamber, number>;
}

/** Numbers for each place: x, y and z of the displacement of each chamber. */
export const WIDTH = 3 * CHAMBERS.length;

const VERTEX = /* glsl */ `
uniform highp sampler3D uMoveX;
uniform highp sampler3D uMoveY;
uniform highp sampler3D uMoveZ;
uniform vec4 uBeat;
uniform vec3 uMoveScale;
uniform vec3 uMoveFrom;
#ifdef PINNED
attribute vec3 pin;
#define PLACE pin
#else
#define PLACE position
#endif
vec3 moved(vec3 p) {
  vec3 q = p * uMoveScale + uMoveFrom;
  return vec3(dot(texture(uMoveX, q), uBeat), dot(texture(uMoveY, q), uBeat), dot(texture(uMoveZ, q), uBeat));
}
#ifdef DETAIL
// A surface turns as the tissue around it stretches. It is most of the work of a vertex, so a light scene goes without.
vec3 turned(vec3 p, vec3 n) {
  const vec2 e = vec2(.3, -.3);
  vec3 slope = e.xyy * dot(moved(p + e.xyy), n) + e.yyx * dot(moved(p + e.yyx), n) + e.yxy * dot(moved(p + e.yxy), n) + e.xxx * dot(moved(p + e.xxx), n);
  return n - slope / (4. * .3 * .3);
}
#else
#define turned(p, n) n
#endif
`;

/** The displacements as the file gives them: one for all the scenes that show the heart. */
export class Displacements {
  readonly samples: Samples;
  readonly textures: THREE.Data3DTexture[];

  constructor(
    /** For each place of the lattice, x of the four displacements; then y, and z. */
    values: readonly [ArrayLike<number>, ArrayLike<number>, ArrayLike<number>],
    readonly file: MovementFile,
  ) {
    const count = values[0].length / 4;
    const all = new Float32Array(WIDTH * count);
    values.forEach((axis, k) => {
      for (let i = 0; i < count; i++) for (let c = 0; c < 4; c++) all[WIDTH * i + 3 * c + k] = file.scale * axis[4 * i + c]!;
    });
    this.samples = refine(file.lattice, all, WIDTH);
    const { n } = this.samples;
    this.textures = [0, 1, 2].map((k) => {
      const data = new Uint16Array(4 * n[0] * n[1] * n[2]);
      for (let i = 0; i < data.length; i++) data[i] = THREE.DataUtils.toHalfFloat(this.samples.values[WIDTH * (i >> 2) + 3 * (i & 3) + k]!);
      const texture = new THREE.Data3DTexture(data, ...n);
      texture.type = THREE.HalfFloatType;
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      return texture;
    });
  }

  /** At some places at rest, `WIDTH` numbers each. */
  at(points: ArrayLike<number>): Float32Array {
    const out = new Float32Array((WIDTH * points.length) / 3);
    const one = new Float32Array(WIDTH);
    for (let i = 0; i < points.length / 3; i++) {
      read(this.samples, points[3 * i]!, points[3 * i + 1]!, points[3 * i + 2]!, one);
      out.set(one, WIDTH * i);
    }
    return out;
  }
}

/** The movement of one heart on screen. */
export class Movement {
  /** How far each displacement is applied: all zero for the heart at rest. */
  readonly amplitudes = new Float64Array(CHAMBERS.length);
  /** Grows each time the heart changes shape. */
  version = 0;
  private readonly target = new Float64Array(CHAMBERS.length);
  private readonly uniforms: Record<string, THREE.IUniform>;

  constructor(private readonly field: Displacements) {
    const { n, lo, step } = field.samples;
    const [x, y, z] = field.textures;
    this.uniforms = {
      uMoveX: { value: x },
      uMoveY: { value: y },
      uMoveZ: { value: z },
      uBeat: { value: new THREE.Vector4() },
      uMoveScale: { value: new THREE.Vector3(...n.map((m) => 1 / (step * m))) },
      uMoveFrom: { value: new THREE.Vector3(...n.map((m, k) => (0.5 - lo[k]! / step) / m)) },
    };
  }

  /** Brings the drawn chambers to these volumes, ml, or back to rest. */
  follow(volumes: Record<Chamber, number> | null) {
    const { amplitudes, target } = this;
    if (volumes) {
      const { extra, volumes: polynomials } = this.field.file;
      CHAMBERS.forEach((c, i) => (target[i] = volumes[c] + extra[c]));
      amplitudesFor(polynomials, target, amplitudes);
    } else amplitudes.fill(0);
    const drawn = this.uniforms.uBeat!.value as THREE.Vector4;
    if (amplitudes.every((x, i) => x === drawn.getComponent(i))) return;
    drawn.fromArray(amplitudes);
    this.version++;
  }

  /** The displacements at some places at rest, `WIDTH` numbers each: what `shift` needs. */
  at(points: ArrayLike<number>): Float32Array {
    return this.field.at(points);
  }

  /** Moves a point as the place its displacements belong to. */
  shift(displacements: ArrayLike<number>, place: number, to: THREE.Vector3): THREE.Vector3 {
    const [a, b, c, d] = [this.amplitudes[0]!, this.amplitudes[1]!, this.amplitudes[2]!, this.amplitudes[3]!];
    const o = WIDTH * place;
    to.x += a * displacements[o]! + b * displacements[o + 3]! + c * displacements[o + 6]! + d * displacements[o + 9]!;
    to.y += a * displacements[o + 1]! + b * displacements[o + 4]! + c * displacements[o + 7]! + d * displacements[o + 10]!;
    to.z += a * displacements[o + 2]! + b * displacements[o + 5]! + c * displacements[o + 8]! + d * displacements[o + 11]!;
    return to;
  }

  /**
   * Makes what is drawn with a material move. `pinned`: each point moves as
   * its attribute `pin` does, so that a vessel stays round.
   */
  drive<M extends THREE.Material>(material: M, pinned = false): M {
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${pinned ? '#define PINNED\n' : ''}${VERTEX}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = turned(PLACE, objectNormal);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += moved(PLACE);');
    };
    material.customProgramCacheKey = () => `${key}|moves${pinned ? ' pinned' : ''}`;
    return material;
  }
}
