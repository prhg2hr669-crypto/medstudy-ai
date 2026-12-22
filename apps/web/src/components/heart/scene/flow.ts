import * as THREE from 'three';
import type { Sample } from '@medstudy/physio';
import type { Landmarks } from '../arteries';
import { radiusAt, type SchematicPiece } from '../tubes';
import type { HeartModel } from './model';
import { REGURGITANT, type ValveKey } from './palette';
import type { Derived } from './signals';

/**
 * Blood in motion: particles along the great vessels at the speed the model's
 * flows imply (v = Q / A), and a jet through each open valve.
 */

type FlowSource = 'qav' | 'qpv' | 'ra' | 'la';

export interface FlowPath {
  id: string;
  source: FlowSource;
  /** +1 when blood moves along the curve direction, −1 against it. */
  sign: 1 | -1;
  share: number;
  /** Cross-section, cm². */
  area: number;
  length: number;
  segs: number;
  points: Float32Array;
  normals: Float32Array;
  binormals: Float32Array;
  first: number;
  count: number;
  size: number;
  spread: number;
}

export interface Jet {
  valve: ValveKey;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  forward: THREE.Color;
}

type Own = <T extends { dispose(): void }>(x: T) => T;

const FLOW_OF: Record<ValveKey, 'qmv' | 'qtv' | 'qav' | 'qpv'> = {
  mitral: 'qmv',
  tricuspid: 'qtv',
  aortic: 'qav',
  pulmonary: 'qpv',
};

const FLOW_PATHS: Record<string, { source: FlowSource; sign: 1 | -1; share: number[] }> = {
  aorta: { source: 'qav', sign: 1, share: [1] },
  pulmonary_trunk: { source: 'qpv', sign: 1, share: [1, 0.5, 0.5] },
  // Roughly a third of the venous return comes through the SVC.
  superior_vena_cava: { source: 'ra', sign: -1, share: [0.35] },
  inferior_vena_cava: { source: 'ra', sign: -1, share: [0.65] },
  pulmonary_veins: { source: 'la', sign: -1, share: [0.25, 0.25, 0.25, 0.25] },
};
const OXYGENATED_FLOW = new Set(['aorta', 'pulmonary_veins']);

/** Small deterministic PRNG, so particle layout is stable between renders. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The path of the blood inside one vessel tube, or null when nothing flows through it. */
export function flowPathOf(id: string, index: number, piece: SchematicPiece): FlowPath | null {
  const spec = FLOW_PATHS[id];
  if (!spec) return null;
  const segs = 120;
  const frames = piece.curve.computeFrenetFrames(segs, false);
  const points = new Float32Array((segs + 1) * 3);
  const normals = new Float32Array((segs + 1) * 3);
  const binormals = new Float32Array((segs + 1) * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    piece.curve.getPointAt(i / segs, p);
    p.toArray(points, i * 3);
    frames.normals[i]!.toArray(normals, i * 3);
    frames.binormals[i]!.toArray(binormals, i * 3);
  }
  const length = piece.curve.getLength();
  const radius = radiusAt(piece, 0.5);
  return {
    id,
    source: spec.source,
    sign: spec.sign,
    share: spec.share[index] ?? spec.share[0]!,
    area: Math.PI * radius * radius,
    length,
    segs,
    points,
    normals,
    binormals,
    first: 0,
    count: Math.max(6, Math.min(70, Math.round(length * radius * 3.4))),
    size: 0.075 + 0.05 * radius,
    spread: radius * 0.62,
  };
}

/** Jets through the four valves, oriented from the upstream chamber and placed in the frame of `origin`. */
export function buildJets(
  landmarks: Landmarks,
  ventricles: { lv: THREE.Vector3; rv: THREE.Vector3; origin: THREE.Vector3 },
  own: Own,
): Jet[] {
  const geometry = own(new THREE.ConeGeometry(1, 1, 28, 1, true));
  geometry.translate(0, 0.5, 0);
  const { lv, rv, origin } = ventricles;
  const away = (from: THREE.Vector3, chamber: THREE.Vector3) => from.clone().multiplyScalar(2).sub(chamber);
  const valves: { valve: ValveKey; from: THREE.Vector3; to: THREE.Vector3; left: boolean }[] = [
    { valve: 'mitral', from: landmarks.mitralValve, to: lv, left: true },
    { valve: 'tricuspid', from: landmarks.tricuspidValve, to: rv, left: false },
    { valve: 'aortic', from: landmarks.aorticValve, to: away(landmarks.aorticValve, lv), left: true },
    { valve: 'pulmonary', from: landmarks.pulmonaryValve, to: away(landmarks.pulmonaryValve, rv), left: false },
  ];
  return valves.map((v) => {
    const material = own(
      new THREE.MeshBasicMaterial({
        color: v.left ? '#ffb2a6' : '#b4c6ff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(v.from).sub(origin);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.to.clone().sub(v.from).normalize());
    mesh.visible = false;
    mesh.raycast = () => {};
    mesh.renderOrder = 3;
    return { valve: v.valve, mesh, material, forward: material.color.clone() };
  });
}

/** One instanced mesh for the particles of every vessel; gives each path its range of instances. */
export function buildParticles(flows: FlowPath[], own: Own) {
  let total = 0;
  for (const f of flows) {
    f.first = total;
    total += f.count;
  }
  const geometry = own(new THREE.SphereGeometry(1, 10, 8));
  const material = own(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const particles = new THREE.InstancedMesh(geometry, material, Math.max(1, total));
  particles.frustumCulled = false;
  particles.raycast = () => {};
  particles.visible = false;
  particles.renderOrder = 1;
  const particleU = new Float32Array(total);
  const particleOffset = new Float32Array(total * 2);
  const rand = prng(20261201);
  const red = new THREE.Color('#ff6f5e');
  const blue = new THREE.Color('#7d9bff');
  for (const f of flows) {
    for (let i = 0; i < f.count; i++) {
      const k = f.first + i;
      particleU[k] = (i + rand() * 0.8) / f.count;
      const r = Math.sqrt(rand()) * f.spread;
      const a = rand() * Math.PI * 2;
      particleOffset[k * 2] = Math.cos(a) * r;
      particleOffset[k * 2 + 1] = Math.sin(a) * r;
      particles.setColorAt(k, OXYGENATED_FLOW.has(f.id) ? red : blue);
    }
  }
  return { particles, particleU, particleOffset };
}

/** Jets through the valves, forward or regurgitant. */
export function updateJets(jets: Jet[], sample: Sample | null, flow: boolean) {
  for (const j of jets) {
    const q = sample ? sample[FLOW_OF[j.valve]] : 0;
    const a = Math.abs(q);
    if (!sample || !flow || a < 5) {
      j.mesh.visible = false;
      continue;
    }
    const r = Math.min(1.5, a / 420);
    const length = 0.7 + 2.8 * r;
    j.mesh.visible = true;
    j.mesh.scale.set(0.62, q >= 0 ? length : -length, 0.62);
    j.material.color.copy(q >= 0 ? j.forward : REGURGITANT);
    j.material.opacity = Math.min(0.62, 0.12 + 0.5 * r);
  }
}

const _m = new THREE.Matrix4();

/** Particles in the great vessels, moved by the model's flows. `at` is null when there is no beat to follow. */
export function updateParticles(
  model: HeartModel,
  at: { sample: Sample; index: number; t: number; derived: Derived } | null,
  flow: boolean,
  mem: { prevT: number | null },
) {
  const show = !!at && flow && model.flows.length > 0;
  model.particles.visible = show;
  if (!show || !at) {
    mem.prevT = null;
    return;
  }
  const { sample: s, index, t, derived } = at;
  let dt = 0;
  if (mem.prevT !== null) {
    dt = t - mem.prevT;
    if (dt < -derived.period / 2) dt += derived.period;
    if (dt < 0 || dt > 0.1) dt = 0; // scrubbing: do not teleport particles
  }
  mem.prevT = t;
  const flowOf: Record<FlowSource, number> = {
    qav: s.qav,
    qpv: s.qpv,
    ra: derived.inflowRA[index]!,
    la: derived.inflowLA[index]!,
  };
  for (const p of model.flows) {
    const du = (((p.sign * flowOf[p.source] * p.share) / p.area) * dt) / p.length; // v = Q/A, cm/s
    const visible = model.nodes.get(p.id)?.meshes[0]?.visible ?? false;
    for (let i = 0; i < p.count; i++) {
      const k = p.first + i;
      let u = model.particleU[k]! + du;
      u -= Math.floor(u);
      model.particleU[k] = u;
      if (!visible) {
        _m.makeScale(0, 0, 0);
        model.particles.setMatrixAt(k, _m);
        continue;
      }
      const x = u * p.segs;
      const i0 = Math.min(p.segs - 1, Math.floor(x));
      const w = x - i0;
      const ox = model.particleOffset[k * 2]!;
      const oy = model.particleOffset[k * 2 + 1]!;
      const lerp = (arr: Float32Array, c: number) => arr[i0 * 3 + c]! * (1 - w) + arr[(i0 + 1) * 3 + c]! * w;
      const px = lerp(p.points, 0) + lerp(p.normals, 0) * ox + lerp(p.binormals, 0) * oy;
      const py = lerp(p.points, 1) + lerp(p.normals, 1) * ox + lerp(p.binormals, 1) * oy;
      const pz = lerp(p.points, 2) + lerp(p.normals, 2) * ox + lerp(p.binormals, 2) * oy;
      _m.makeScale(p.size, p.size, p.size).setPosition(px, py, pz);
      model.particles.setMatrixAt(k, _m);
    }
  }
  model.particles.instanceMatrix.needsUpdate = true;
}
