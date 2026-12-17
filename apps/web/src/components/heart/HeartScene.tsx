'use client';

import { OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, type RootState, type ThreeEvent } from '@react-three/fiber';
import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import * as THREE from 'three';
import { LoaderCircle, MonitorX } from 'lucide-react';
import { ANATOMY_STRUCTURES, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import type { AnatomyStructure } from '@medstudy/content';
import { timingFor, type Sample } from '@medstudy/physio';
import { SAMPLE_DT, type Beat } from './beat';
import { HEART_MODEL_URL } from './model-url';
import type { BeatClock } from './clock';
import { buildSchematic, measureLandmarks } from './schematic';
import type { AnatomyLayer, SceneFlash, SceneSection, SceneView, ViewName } from './views';

/**
 * The shared 3D heart of HeartLab and the Anatomy Universe.
 *
 * Geometry: 14 segmented meshes of the HuBMAP HRA male heart (CC BY 4.0),
 * plus labelled schematic tubes for what the mesh lacks (schematic.ts).
 * When a beat and a clock are passed, the scene is driven by the
 * physiological model: chamber size follows chamber volume, valves glow
 * while open, the conduction system lights up in ECG order, and particles
 * move through the great vessels at the speed the model's flows imply
 * (v = Q / A). Deformation is a uniform scaling around each chamber: it
 * shows when and how much each chamber fills and empties, not how the
 * myocardium actually deforms.
 */

export { HEART_MODEL_URL };

export interface HeartSceneProps {
  beat?: Beat | null;
  clock?: BeatClock | null;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  hiddenLayers?: ReadonlySet<AnatomyLayer>;
  isolated?: readonly string[] | null;
  /** Chambers drawn as translucent shells, so valves and conduction system show. */
  ghost?: boolean;
  /** Flow particles in the great vessels and jets through the valves (needs a beat). */
  flow?: boolean;
  labels?: 'none' | 'selected' | 'all';
  view?: SceneView | null;
  flash?: SceneFlash | null;
  /** An echo plane: cut along it, draw the cut faces, the fan and the transducer. */
  section?: SceneSection | null;
  className?: string;
}

/* Model frame: cm, +x patient's left, +y superior, +z anterior. */
const VIEW_DIRS: Record<ViewName, THREE.Vector3> = {
  hero: new THREE.Vector3(0.45, 0.2, 1).normalize(),
  anterior: new THREE.Vector3(0, 0, 1),
  posterior: new THREE.Vector3(0, 0, -1),
  left: new THREE.Vector3(1, 0, 0),
  right: new THREE.Vector3(-1, 0, 0),
  superior: new THREE.Vector3(0, 1, 0.12).normalize(),
  inferior: new THREE.Vector3(0, -1, 0.12).normalize(),
};

/* ───────────── Colours (didactic convention: left heart red, right heart blue) ───────────── */

const OXY = '#d9483b';
const DEOXY = '#3b6fd9';
const COLORS: Record<string, string> = {
  left_ventricle: '#b8443b',
  left_atrium: '#c9564b',
  right_ventricle: '#4565bb',
  right_atrium: '#5574c9',
  interventricular_septum: '#a2475a',
  papillary_lv_anterolateral: '#d2715f',
  papillary_lv_posteromedial: '#d2715f',
  papillary_rv_anterior: '#7089d4',
  papillary_rv_posterior: '#7089d4',
  papillary_rv_septal: '#7089d4',
  mitral_valve: '#efe6d8',
  tricuspid_valve: '#efe6d8',
  aortic_valve: '#efe6d8',
  pulmonary_valve: '#efe6d8',
  aorta: OXY,
  pulmonary_trunk: DEOXY,
  superior_vena_cava: '#3557b8',
  inferior_vena_cava: '#3557b8',
  pulmonary_veins: '#d65c4b',
  left_main_coronary: '#ff835f',
  lad: '#ff835f',
  lcx: '#ff835f',
  rca: '#ff835f',
  pda: '#ff835f',
  coronary_sinus: '#6c87e8',
};
const GOLD = new THREE.Color('#f5c451');
const ICE = new THREE.Color('#58d5e8');
const OK = new THREE.Color('#3fcf8e');
const CRITICAL = new THREE.Color('#f0645a');
const REGURGITANT = new THREE.Color('#ffb547');
const BLACK = new THREE.Color(0, 0, 0);

const GHOST_LAYERS = new Set<AnatomyLayer>(['chambers', 'subvalvular']);
type ValveKey = keyof Sample['valves'];
const VALVE_OF: Record<string, ValveKey> = {
  mitral_valve: 'mitral',
  tricuspid_valve: 'tricuspid',
  aortic_valve: 'aortic',
  pulmonary_valve: 'pulmonary',
};
const FLOW_OF: Record<ValveKey, 'qmv' | 'qtv' | 'qav' | 'qpv'> = {
  mitral: 'qmv',
  tricuspid: 'qtv',
  aortic: 'qav',
  pulmonary: 'qpv',
};

/* ───────────── Model assembly ───────────── */

interface StructureNode {
  id: string;
  layer: AnatomyLayer;
  schematic: boolean;
  material: THREE.MeshPhysicalMaterial;
  ghost: { value: number };
  meshes: THREE.Mesh[];
  /** Rest position for labels and focus (model frame). */
  anchor: THREE.Vector3;
  radius: number;
}

type FlowSource = 'qav' | 'qpv' | 'ra' | 'la';
interface FlowPath {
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

interface Jet {
  valve: ValveKey;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  forward: THREE.Color;
}

export interface HeartModel {
  root: THREE.Group;
  ventricles: THREE.Group;
  atria: THREE.Group;
  pivots: { lv: THREE.Group; rv: THREE.Group; la: THREE.Group; ra: THREE.Group };
  nodes: Map<string, StructureNode>;
  jets: Jet[];
  flows: FlowPath[];
  particles: THREE.InstancedMesh;
  particleU: Float32Array;
  particleOffset: Float32Array;
  center: THREE.Vector3;
  radius: number;
  owned: { dispose(): void }[];
}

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

/** Make a material able to fade into a fresnel "ghost" shell (uGhost 0 → 1). */
function ghostable(material: THREE.MeshPhysicalMaterial): { value: number } {
  const uniform = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGhost = uniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGhost;')
      .replace(
        '#include <opaque_fragment>',
        `float ghostFres = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
      outgoingLight += uGhost * pow(ghostFres, 3.0) * diffuseColor.rgb * 0.9;
      diffuseColor.a *= mix(1.0, mix(0.1, 0.9, pow(ghostFres, 1.8)), uGhost);
      #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'medstudy-ghostable';
  return uniform;
}

function makeMaterial(id: string, layer: AnatomyLayer): THREE.MeshPhysicalMaterial {
  const color = new THREE.Color(layer === 'conduction' ? '#e8b640' : (COLORS[id] ?? '#c4c4c4'));
  const valve = layer === 'valves';
  const muscle = layer === 'chambers' || layer === 'subvalvular';
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: valve ? 0.3 : muscle ? 0.5 : 0.38,
    metalness: 0,
    clearcoat: valve ? 0.8 : 0.4,
    clearcoatRoughness: 0.32,
    sheen: muscle ? 0.7 : 0.25,
    sheenRoughness: 0.45,
    sheenColor: color.clone().lerp(new THREE.Color('#ffffff'), 0.35),
    side: THREE.DoubleSide,
  });
}

export function buildModel(source: THREE.Object3D): HeartModel {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  source.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Mesh>();
  source.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) byName.set(o.name, o as THREE.Mesh);
  });

  /* Segmented meshes, with their world transform baked so they can be re-parented. */
  const meshes = new Map<string, THREE.Mesh>();
  for (const s of ANATOMY_STRUCTURES) {
    const src = s.mesh ? byName.get(s.mesh) : undefined;
    if (!src) continue;
    const m = new THREE.Mesh(src.geometry);
    src.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    m.updateMatrixWorld(true);
    meshes.set(s.id, m);
  }
  for (const id of ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium']) {
    if (!meshes.has(id)) throw new Error(`HRA heart: mesh for ${id} not found`);
  }
  const boxOf = (id: string) => new THREE.Box3().setFromObject(meshes.get(id)!);
  const centreOf = (id: string) => boxOf(id).getCenter(new THREE.Vector3());

  /*
   * Hierarchy: the ventricular mass (both ventricles, septum, valves, coronary
   * tree, His–Purkinje) scales around its own centre with total ventricular
   * volume — which also moves the valve plane towards the apex in systole —
   * and each ventricle adds a smaller scaling of its own. Same for the atria.
   */
  const root = new THREE.Group();
  const ZERO = new THREE.Vector3();
  const sub = (parent: THREE.Object3D, parentAt: THREE.Vector3, at: THREE.Vector3) => {
    const g = new THREE.Group();
    g.position.copy(at).sub(parentAt);
    parent.add(g);
    return { g, at };
  };
  const cv = boxOf('left_ventricle').union(boxOf('right_ventricle')).getCenter(new THREE.Vector3());
  const ca = boxOf('left_atrium').union(boxOf('right_atrium')).getCenter(new THREE.Vector3());
  const ventricles = sub(root, ZERO, cv);
  const atria = sub(root, ZERO, ca);
  const lv = sub(ventricles.g, cv, centreOf('left_ventricle'));
  const rv = sub(ventricles.g, cv, centreOf('right_ventricle'));
  const la = sub(atria.g, ca, centreOf('left_atrium'));
  const ra = sub(atria.g, ca, centreOf('right_atrium'));
  const PARENT: Record<string, { g: THREE.Group; at: THREE.Vector3 }> = {
    left_ventricle: lv,
    papillary_lv_anterolateral: lv,
    papillary_lv_posteromedial: lv,
    right_ventricle: rv,
    papillary_rv_anterior: rv,
    papillary_rv_posterior: rv,
    papillary_rv_septal: rv,
    left_atrium: la,
    right_atrium: ra,
    sa_node: ra,
  };
  const parentFor = (s: AnatomyStructure) =>
    PARENT[s.id] ?? (s.layer === 'vessels' ? { g: root, at: ZERO } : ventricles);

  const nodes = new Map<string, StructureNode>();
  const nodeFor = (s: AnatomyStructure): StructureNode => {
    let n = nodes.get(s.id);
    if (!n) {
      const material = own(makeMaterial(s.id, s.layer));
      n = {
        id: s.id,
        layer: s.layer,
        schematic: s.schematic,
        material,
        ghost: ghostable(material),
        meshes: [],
        anchor: new THREE.Vector3(),
        radius: 1,
      };
      nodes.set(s.id, n);
    }
    return n;
  };
  const attach = (s: AnatomyStructure, mesh: THREE.Mesh) => {
    const p = parentFor(s);
    const n = nodeFor(s);
    mesh.material = n.material;
    mesh.userData.structureId = s.id;
    mesh.position.sub(p.at);
    p.g.add(mesh);
    n.meshes.push(mesh);
  };

  for (const [id, m] of meshes) {
    const s = STRUCTURE_BY_ID.get(id)!;
    const box = new THREE.Box3().setFromObject(m);
    attach(s, m);
    const n = nodes.get(id)!;
    box.getCenter(n.anchor);
    n.radius = box.getSize(new THREE.Vector3()).length() / 2;
  }

  /* Schematic structures, placed against the chambers at rest. */
  root.updateMatrixWorld(true);
  const landmarks = measureLandmarks(meshes);
  const flows: FlowPath[] = [];
  const jets: Jet[] = [];
  if (landmarks) {
    const chambers = ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium'].map((id) => meshes.get(id)!);
    const pieces = buildSchematic(landmarks, chambers);
    const seen = new Map<string, number>();
    const capGeometry = own(new THREE.SphereGeometry(1, 20, 14));
    for (const piece of pieces) {
      const s = STRUCTURE_BY_ID.get(piece.structureId);
      if (!s) continue;
      const index = seen.get(s.id) ?? 0;
      seen.set(s.id, index + 1);
      const n = nodeFor(s);
      if (piece.node) {
        const at = piece.curve.getPoint(0);
        const mesh = new THREE.Mesh(capGeometry);
        mesh.position.copy(at);
        mesh.scale.set(piece.radius * 1.15, piece.radius * 0.8, piece.radius);
        attach(s, mesh);
        if (index === 0) {
          n.anchor.copy(at);
          n.radius = 1.5;
        }
        continue;
      }
      const tube = new THREE.Mesh(own(new THREE.TubeGeometry(piece.curve, 96, piece.radius, 14, false)));
      attach(s, tube);
      for (const u of [0, 1]) {
        const cap = new THREE.Mesh(capGeometry);
        cap.position.copy(piece.curve.getPoint(u));
        cap.scale.setScalar(piece.radius);
        attach(s, cap);
      }
      if (index === 0) {
        piece.curve.getPointAt(0.5, n.anchor);
        const box = new THREE.Box3().setFromPoints(piece.curve.getSpacedPoints(24));
        n.radius = Math.max(1.5, box.getSize(new THREE.Vector3()).length() / 2);
      }
      const spec = FLOW_PATHS[s.id];
      if (spec) {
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
        const count = Math.max(6, Math.min(70, Math.round(length * piece.radius * 3.4)));
        flows.push({
          id: s.id,
          source: spec.source,
          sign: spec.sign,
          share: spec.share[index] ?? spec.share[0]!,
          area: Math.PI * piece.radius * piece.radius,
          length,
          segs,
          points,
          normals,
          binormals,
          first: 0,
          count,
          size: 0.075 + 0.05 * piece.radius,
          spread: piece.radius * 0.62,
        });
      }
    }

    /* Jets through the four valves, oriented from the upstream chamber. */
    const jetGeometry = own(new THREE.ConeGeometry(1, 1, 28, 1, true));
    jetGeometry.translate(0, 0.5, 0);
    const lvC = centreOf('left_ventricle');
    const rvC = centreOf('right_ventricle');
    const valveDirs: {
      valve: ValveKey;
      id: string;
      from: THREE.Vector3;
      to: (c: THREE.Vector3) => THREE.Vector3;
      left: boolean;
    }[] = [
      { valve: 'mitral', id: 'mitral_valve', from: landmarks.mitralValve, to: () => lvC, left: true },
      { valve: 'tricuspid', id: 'tricuspid_valve', from: landmarks.tricuspidValve, to: () => rvC, left: false },
      {
        valve: 'aortic',
        id: 'aortic_valve',
        from: landmarks.aorticValve,
        to: (c) => c.clone().multiplyScalar(2).sub(lvC),
        left: true,
      },
      {
        valve: 'pulmonary',
        id: 'pulmonary_valve',
        from: landmarks.pulmonaryValve,
        to: (c) => c.clone().multiplyScalar(2).sub(rvC),
        left: false,
      },
    ];
    for (const v of valveDirs) {
      const dir = v.to(v.from).sub(v.from).normalize();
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
      const mesh = new THREE.Mesh(jetGeometry, material);
      mesh.position.copy(v.from).sub(cv);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      mesh.visible = false;
      mesh.raycast = () => {};
      mesh.renderOrder = 3;
      ventricles.g.add(mesh);
      jets.push({ valve: v.valve, mesh, material, forward: material.color.clone() });
    }
  }

  /* Particles: one instanced mesh for every vessel path. */
  let total = 0;
  for (const f of flows) {
    f.first = total;
    total += f.count;
  }
  const particleGeometry = own(new THREE.SphereGeometry(1, 10, 8));
  const particleMaterial = own(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const particles = new THREE.InstancedMesh(particleGeometry, particleMaterial, Math.max(1, total));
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
  root.add(particles);

  root.updateMatrixWorld(true);
  const sphere = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere());
  return {
    root,
    ventricles: ventricles.g,
    atria: atria.g,
    pivots: { lv: lv.g, rv: rv.g, la: la.g, ra: ra.g },
    nodes,
    jets,
    flows,
    particles,
    particleU,
    particleOffset,
    center: sphere.center,
    radius: sphere.radius,
    owned,
  };
}

/* ───────────── Per-beat derived signals ───────────── */

export interface Derived {
  /** Venous inflow into the atria from mass balance (dV/dt + outflow), mL/s. */
  inflowRA: Float32Array;
  inflowLA: Float32Array;
  /** P-wave onset in beat time (the beat starts at ventricular onset), s. */
  tP: number;
  pr: number;
  period: number;
}

export function derive(beat: Beat): Derived {
  const n = beat.samples.length;
  const inflowRA = new Float32Array(n);
  const inflowLA = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = beat.samples[(i - 1 + n) % n]!;
    const b = beat.samples[(i + 1) % n]!;
    const s = beat.samples[i]!;
    inflowRA[i] = (b.vra - a.vra) / (2 * SAMPLE_DT) + s.qtv;
    inflowLA[i] = (b.vla - a.vla) / (2 * SAMPLE_DT) + s.qmv;
  }
  const tm = timingFor(beat.params.hr, beat.params.pr);
  return { inflowRA, inflowLA, tP: beat.period - tm.pr, pr: tm.pr, period: beat.period };
}

/** Smooth 0→1→0 bump while (t − start) mod period is within [0, dur]. */
function bump(t: number, start: number, dur: number, period: number): number {
  const d = (((t - start) % period) + period) % period;
  return d < dur ? Math.sin((Math.PI * d) / dur) : 0;
}

/** Electrical activation, in ECG order: SA node → atria → AV node → His → branches → Purkinje → ventricles. */
function activationGlow(id: string, t: number, d: Derived): number {
  const P = d.period;
  switch (id) {
    case 'sa_node':
      return bump(t, d.tP, 0.08, P);
    case 'left_atrium':
    case 'right_atrium':
      return bump(t, d.tP + 0.015, 0.1, P);
    case 'av_node':
      return Math.min(1, 2.2 * bump(t, d.tP + 0.04, Math.max(0.06, d.pr - 0.03), P)) * 0.8;
    case 'his_bundle':
      return bump(t, P - 0.04, 0.05, P);
    case 'left_bundle_branch':
    case 'right_bundle_branch':
      return bump(t, P - 0.022, 0.045, P);
    case 'purkinje_network':
      return bump(t, 0, 0.07, P);
    case 'left_ventricle':
    case 'right_ventricle':
    case 'interventricular_septum':
      return bump(t, 0.01, 0.09, P);
    default:
      return 0;
  }
}

/* ───────────── Frame update (outside React: plain mutation of three objects) ───────────── */

export interface FrameInput {
  beat: Beat | null;
  clock: BeatClock | null;
  derived: Derived | null;
  selected: string | null;
  hovered: string | null;
  flash: SceneFlash | null;
  flashAge: number;
  flow: boolean;
}

const K_SCALE = 0.75;
const scaleFor = (ratio: number) =>
  Math.min(1.16, Math.max(0.84, 1 + K_SCALE * (Math.cbrt(Math.max(0.05, ratio)) - 1)));
const residual = (own: number, group: number) => Math.min(1.08, Math.max(0.92, own / group));
const _color = new THREE.Color();
const _m = new THREE.Matrix4();

export function updateHeart(model: HeartModel, f: FrameInput, mem: { prevT: number | null }) {
  const { beat, clock, derived } = f;
  let s: Sample | null = null;
  let t = 0;
  let idx = 0;
  if (beat && clock && derived && beat.samples.length) {
    t = clock.t;
    idx = Math.min(beat.samples.length - 1, Math.max(0, Math.floor(t / SAMPLE_DT)));
    s = beat.samples[idx]!;
  }

  /* 1 · Volumes → size */
  if (s && beat) {
    const mv = beat.meanVolume;
    const sv = scaleFor((s.vlv + s.vrv) / (mv.lv + mv.rv));
    const sa = scaleFor((s.vla + s.vra) / (mv.la + mv.ra));
    model.ventricles.scale.setScalar(sv);
    model.atria.scale.setScalar(sa);
    model.pivots.lv.scale.setScalar(residual(scaleFor(s.vlv / mv.lv), sv));
    model.pivots.rv.scale.setScalar(residual(scaleFor(s.vrv / mv.rv), sv));
    model.pivots.la.scale.setScalar(residual(scaleFor(s.vla / mv.la), sa));
    model.pivots.ra.scale.setScalar(residual(scaleFor(s.vra / mv.ra), sa));
  } else {
    for (const g of [model.ventricles, model.atria, model.pivots.lv, model.pivots.rv, model.pivots.la, model.pivots.ra])
      g.scale.setScalar(1);
  }

  /* 2 · Emissive: valves open, electrical activation, flash, hover, selection */
  for (const n of model.nodes.values()) {
    _color.copy(BLACK);
    let k = 0;
    if (n.layer === 'conduction') {
      _color.copy(GOLD);
      k = 0.28;
    }
    if (s && derived) {
      const valve = VALVE_OF[n.id];
      if (valve && s.valves[valve]) {
        _color.copy(ICE);
        k = 0.6;
      }
      const g = activationGlow(n.id, t, derived);
      if (g > 0) {
        _color.copy(GOLD);
        k = Math.max(k, n.layer === 'conduction' ? 0.28 + 1.5 * g : 0.24 * g);
      }
    }
    if (f.flash && f.flash.id === n.id && f.flashAge < 1.8) {
      _color.copy(f.flash.tone === 'ok' ? OK : CRITICAL);
      k = Math.max(k, 0.8 * (1 - f.flashAge / 1.8));
    }
    if (f.hovered === n.id && f.selected !== n.id) {
      _color.lerp(ICE, 0.7);
      k = Math.max(k, 0.22);
    }
    if (f.selected === n.id) {
      _color.copy(ICE);
      k = Math.max(k, 0.5);
    }
    n.material.emissive.copy(_color);
    n.material.emissiveIntensity = k;
  }

  /* 3 · Jets through the valves (forward or regurgitant) */
  for (const j of model.jets) {
    const q = s ? s[FLOW_OF[j.valve]] : 0;
    const a = Math.abs(q);
    if (!s || !f.flow || a < 5) {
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

  /* 4 · Particles in the great vessels, moved by the model's flows */
  const show = !!s && f.flow && model.flows.length > 0;
  model.particles.visible = show;
  if (show && s && derived && clock) {
    let dt = 0;
    if (mem.prevT !== null) {
      dt = t - mem.prevT;
      if (dt < -derived.period / 2) dt += derived.period;
      if (dt < 0 || dt > 0.1) dt = 0; // scrubbing: do not teleport particles
    }
    mem.prevT = t;
    for (const p of model.flows) {
      const q =
        p.source === 'qav'
          ? s.qav
          : p.source === 'qpv'
            ? s.qpv
            : p.source === 'ra'
              ? derived.inflowRA[idx]!
              : derived.inflowLA[idx]!;
      const du = (((p.sign * q * p.share) / p.area) * dt) / p.length; // v = Q/A, cm/s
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
        const at = (arr: Float32Array, c: number) => arr[i0 * 3 + c]! * (1 - w) + arr[(i0 + 1) * 3 + c]! * w;
        const px = at(p.points, 0) + at(p.normals, 0) * ox + at(p.binormals, 0) * oy;
        const py = at(p.points, 1) + at(p.normals, 1) * ox + at(p.binormals, 1) * oy;
        const pz = at(p.points, 2) + at(p.normals, 2) * ox + at(p.binormals, 2) * oy;
        _m.makeScale(p.size, p.size, p.size).setPosition(px, py, pz);
        model.particles.setMatrixAt(k, _m);
      }
    }
    model.particles.instanceMatrix.needsUpdate = true;
  } else {
    mem.prevT = null;
  }
}

function isShown(o: THREE.Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}

/** First visible structure under the pointer; through ghost shells when possible. */
export function pick(model: HeartModel, hits: THREE.Intersection[], ghost: boolean): string | null {
  let fallback: string | null = null;
  for (const h of hits) {
    const id = h.object.userData.structureId as string | undefined;
    if (!id || !isShown(h.object)) continue;
    const layer = model.nodes.get(id)?.layer;
    if (ghost && layer && GHOST_LAYERS.has(layer)) {
      fallback ??= id;
      continue;
    }
    return id;
  }
  return fallback;
}

export function applyAppearance(
  model: HeartModel,
  o: {
    hiddenLayers?: ReadonlySet<AnatomyLayer>;
    isolated?: readonly string[] | null;
    ghost: boolean;
    flow: boolean;
    selected: string | null;
  },
) {
  for (const n of model.nodes.values()) {
    const shown = !o.hiddenLayers?.has(n.layer) && (!o.isolated?.length || o.isolated.includes(n.id));
    let g = 0;
    if (o.ghost && GHOST_LAYERS.has(n.layer)) g = o.selected === n.id ? 0.45 : 1;
    else if (o.flow && n.layer === 'vessels') g = 0.8;
    const transparent = g > 0;
    if (n.material.transparent !== transparent) {
      n.material.transparent = transparent;
      n.material.depthWrite = !transparent;
      n.material.needsUpdate = true;
    }
    n.ghost.value = g;
    for (const m of n.meshes) {
      m.visible = shown;
      m.renderOrder = transparent ? 2 : 0;
    }
  }
}

/* ───────────── Camera ───────────── */

interface CameraMove {
  fromDir: THREE.Vector3;
  toDir: THREE.Vector3;
  fromDist: number;
  toDist: number;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  p: number;
}
interface Controls {
  target: THREE.Vector3;
  update(): void;
}
interface RigState {
  request: SceneView | null;
  move: CameraMove | null;
  placed: boolean;
}

/** Distance that fits a sphere of this radius, whichever of width and height is tighter. */
const fitDistance = (radius: number, camera: THREE.PerspectiveCamera) => {
  const v = (camera.fov * Math.PI) / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * camera.aspect);
  return (radius / Math.sin(Math.min(v, h) / 2)) * 0.68;
};
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const _q = new THREE.Quaternion();
const IDENTITY = new THREE.Quaternion();
const _q0 = new THREE.Quaternion();

function updateCamera(state: RootState, model: HeartModel, rig: RigState, dt: number) {
  const camera = state.camera as THREE.PerspectiveCamera;
  const controls = state.controls as unknown as Controls | null;
  if (!controls) return;
  if (!rig.placed) {
    camera.position.copy(model.center).addScaledVector(VIEW_DIRS.hero, fitDistance(model.radius, camera));
    controls.target.copy(model.center);
    controls.update();
    rig.placed = true;
  }
  if (rig.request) {
    const req = rig.request;
    rig.request = null;
    const fromTarget = controls.target.clone();
    const offset = camera.position.clone().sub(fromTarget);
    const fromDist = offset.length();
    const fromDir = offset.normalize();
    let toTarget = model.center.clone();
    let toDist = fitDistance(model.radius, camera);
    let toDir = fromDir.clone();
    const node = req.focus ? model.nodes.get(req.focus) : undefined;
    if (node) {
      toTarget = node.anchor.clone().applyMatrix4(model.root.matrixWorld);
      toDist = Math.max(10, fitDistance(Math.max(4, node.radius * 1.6), camera));
    }
    if (req.name) toDir = VIEW_DIRS[req.name].clone();
    rig.move = { fromDir, toDir, fromDist, toDist, fromTarget, toTarget, p: 0 };
  }
  const mv = rig.move;
  if (!mv) return;
  mv.p = Math.min(1, mv.p + dt / 0.85);
  const e = ease(mv.p);
  _q.setFromUnitVectors(mv.fromDir, mv.toDir);
  _q0.identity().slerp(_q, e);
  const dir = mv.fromDir.clone().applyQuaternion(_q0);
  controls.target.lerpVectors(mv.fromTarget, mv.toTarget, e);
  camera.position.copy(controls.target).addScaledVector(dir, mv.fromDist + (mv.toDist - mv.fromDist) * e);
  controls.update();
  if (mv.p >= 1) rig.move = null;
}

const _p = new THREE.Vector3();

/** Move the DOM labels over their structures (a plain overlay: no extra React roots per frame). */
function placeLabels(state: RootState, model: HeartModel, els: Map<string, HTMLDivElement>) {
  for (const [id, el] of els) {
    const node = model.nodes.get(id);
    if (!node) {
      el.style.visibility = 'hidden';
      continue;
    }
    _p.copy(node.anchor).applyMatrix4(model.root.matrixWorld).project(state.camera);
    if (_p.z > 1) {
      el.style.visibility = 'hidden';
      continue;
    }
    const x = (_p.x * 0.5 + 0.5) * state.size.width;
    const y = (-_p.y * 0.5 + 0.5) * state.size.height;
    el.style.visibility = 'visible';
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}

/* ───────────── Echo section: cut faces, fan and transducer ───────────── */

function inLoop(p: THREE.Vector2, loop: THREE.Vector2[]): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i]!;
    const c = loop[j]!;
    if (a.y > p.y !== c.y > p.y && p.x < ((c.x - a.x) * (p.y - a.y)) / (c.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Even-odd shapes from the loops of one structure: a loop inside an odd number of others is a hole. */
function shapesOf(loops: THREE.Vector2[][]): THREE.Shape[] {
  const ok = loops.filter((l) => l.length >= 3);
  const depth = ok.map((l, i) => ok.filter((m, j) => j !== i && inLoop(l[0]!, m)).length);
  const area = ok.map((l) => Math.abs(THREE.ShapeUtils.area(l)));
  const shapes = new Map<number, THREE.Shape>();
  ok.forEach((l, i) => {
    if (depth[i]! % 2 === 0) shapes.set(i, new THREE.Shape(l));
  });
  ok.forEach((l, i) => {
    if (depth[i]! % 2 === 0) return;
    let parent = -1;
    ok.forEach((m, j) => {
      if (depth[j] === depth[i]! - 1 && j !== i && inLoop(l[0]!, m) && (parent < 0 || area[j]! < area[parent]!))
        parent = j;
    });
    shapes.get(parent)?.holes.push(new THREE.Path(l));
  });
  return [...shapes.values()];
}

export interface SectionObjects {
  group: THREE.Group;
  /** The cut, in the model frame: keeps the half the normal points into. */
  plane: THREE.Plane;
  /** Orientation that turns the plane to face the camera, transducer on top. */
  facing: THREE.Quaternion;
  dispose(): void;
}

export function buildSection(s: SceneSection): SectionObjects {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const group = new THREE.Group();
  const o = new THREE.Vector3(...s.probe.position);
  const b = new THREE.Vector3(...s.probe.beam).normalize();
  const l = new THREE.Vector3(...s.probe.lateral).normalize();
  const n = new THREE.Vector3().crossVectors(l, b).normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, o);
  const facing = new THREE.Quaternion()
    .setFromRotationMatrix(new THREE.Matrix4().makeBasis(l, b.clone().negate(), n.clone().negate()))
    .invert();

  /* Cut faces, a hair in front of the cut so they never flicker against it. */
  if (s.clip) {
    const basis = new THREE.Matrix4().makeBasis(l, b, n).setPosition(o.clone().addScaledVector(n, -0.012));
    const r = new THREE.Vector3();
    for (const cap of s.caps) {
      const loops = cap.loops.map((loop) =>
        loop.map(([x, y, z]) => {
          r.set(x, y, z).sub(o);
          return new THREE.Vector2(r.dot(l), r.dot(b));
        }),
      );
      const shapes = shapesOf(loops);
      if (!shapes.length) continue;
      const geometry = own(new THREE.ShapeGeometry(shapes));
      geometry.applyMatrix4(basis);
      const color = new THREE.Color(COLORS[cap.id] ?? '#c4c4c4').lerp(new THREE.Color('#ffffff'), 0.16);
      const material = own(
        new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }),
      );
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.structureId = cap.id;
      group.add(mesh);
    }
  }

  /* The fan of the image. */
  const K = 48;
  const pts: number[] = [o.x, o.y, o.z];
  const d = new THREE.Vector3();
  for (let k = 0; k <= K; k++) {
    const th = -s.halfAngle + (2 * s.halfAngle * k) / K;
    d.copy(l).multiplyScalar(Math.sin(th)).addScaledVector(b, Math.cos(th)).multiplyScalar(s.depth).add(o);
    pts.push(d.x, d.y, d.z);
  }
  const fanGeometry = own(new THREE.BufferGeometry());
  fanGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  fanGeometry.setIndex(Array.from({ length: K }, (_, k) => [0, k + 1, k + 2]).flat());
  const lift = new THREE.Vector3().copy(n).multiplyScalar(-0.03);
  const fan = new THREE.Mesh(
    fanGeometry,
    own(
      new THREE.MeshBasicMaterial({
        color: ICE,
        transparent: true,
        opacity: s.clip ? 0.07 : 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  fan.position.copy(lift);
  fan.renderOrder = 3;
  fan.raycast = () => {};
  // The outline: the same points without the triangles' index, so the loop runs round the edge.
  const edgeGeometry = own(new THREE.BufferGeometry());
  edgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const edge = new THREE.LineLoop(
    edgeGeometry,
    own(new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.75 })),
  );
  edge.position.copy(lift);
  edge.renderOrder = 3;
  edge.raycast = () => {};
  group.add(fan, edge);

  /* The transducer: body along the beam, wide face along the marker side, a gold dot on the marker. */
  const shell = own(new THREE.MeshStandardMaterial({ color: '#d9dee8', roughness: 0.35, metalness: 0.05 }));
  const body = new THREE.Mesh(own(new THREE.CapsuleGeometry(0.45, 1.9, 6, 16)), shell);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().negate());
  body.position.copy(o).addScaledVector(b, -1.7);
  const head = new THREE.Mesh(own(new THREE.BoxGeometry(1.5, 0.55, 0.7)), shell);
  head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(l, b.clone().negate(), n.clone().negate()));
  head.position.copy(o).addScaledVector(b, -0.3);
  const marker = new THREE.Mesh(
    own(new THREE.SphereGeometry(0.17, 16, 12)),
    own(new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.8 })),
  );
  marker.position.copy(o).addScaledVector(b, -0.45).addScaledVector(l, 0.85);
  for (const m of [body, head, marker]) m.raycast = () => {};
  group.add(body, head, marker);

  return { group, plane, facing, dispose: () => owned.forEach((x) => x.dispose()) };
}

/* ───────────── React components ───────────── */

function HeartModelView({
  beat,
  clock,
  selected = null,
  onSelect,
  hiddenLayers,
  isolated,
  ghost = false,
  flow = false,
  flash = null,
  section = null,
  rig,
  labelEls,
  onReady,
  onFocus,
  onView,
}: Omit<HeartSceneProps, 'view' | 'className' | 'labels'> & {
  rig: RefObject<RigState>;
  labelEls: RefObject<Map<string, HTMLDivElement>>;
  onReady: () => void;
  onFocus: (id: string) => void;
  onView: (name: ViewName) => void;
}) {
  const gltf = useGLTF(HEART_MODEL_URL, false, true);
  const model = useMemo(() => buildModel(gltf.scene), [gltf.scene]);
  const derived = useMemo(() => (beat ? derive(beat) : null), [beat]);
  const [hovered, setHovered] = useState<string | null>(null);
  const orient = useRef<THREE.Group>(null);
  const cut = useMemo(() => (section ? buildSection(section) : null), [section]);
  const worldPlane = useMemo(() => new THREE.Plane(), []);
  const clipping = !!(cut && section?.clip);
  const aligned = !!section?.align;
  const mem = useRef<{ prevT: number | null; flashAt: number; flashNonce: number }>({
    prevT: null,
    flashAt: 0,
    flashNonce: -1,
  });

  useEffect(() => {
    onReady();
    return () => {
      for (const o of model.owned) o.dispose();
    };
  }, [model, onReady]);

  useEffect(() => {
    applyAppearance(model, { hiddenLayers, isolated, ghost, flow, selected });
  }, [model, hiddenLayers, isolated, ghost, flow, selected]);

  useEffect(() => () => cut?.dispose(), [cut]);

  useEffect(() => {
    for (const n of model.nodes.values()) n.material.clippingPlanes = clipping ? [worldPlane] : null;
  }, [model, clipping, worldPlane]);

  // Facing the plane: look from the front at the turned heart; back to the usual view after.
  // Not on a first mount unaligned, which would undo the view the page asked for.
  const wasAligned = useRef(false);
  useEffect(() => {
    if (wasAligned.current === aligned) return;
    wasAligned.current = aligned;
    onView(aligned ? 'anterior' : 'hero');
  }, [aligned, onView]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  useFrame((state, dt) => {
    const g = orient.current;
    if (g) {
      const to = cut && aligned ? cut.facing : IDENTITY;
      if (g.quaternion.angleTo(to) > 1e-4) g.quaternion.slerp(to, 1 - Math.exp(-dt * 5));
      g.updateMatrixWorld(true);
      if (cut) worldPlane.copy(cut.plane).applyMatrix4(model.root.matrixWorld);
    }
    const m = mem.current;
    if (flash && flash.nonce !== m.flashNonce) {
      m.flashNonce = flash.nonce;
      m.flashAt = state.clock.elapsedTime;
    }
    updateHeart(
      model,
      {
        beat: beat ?? null,
        clock: clock ?? null,
        derived,
        selected,
        hovered,
        flash,
        flashAge: state.clock.elapsedTime - m.flashAt,
        flow,
      },
      m,
    );
    updateCamera(state, model, rig.current, dt);
    placeLabels(state, model, labelEls.current);
  });

  return (
    <group ref={orient} position={model.center}>
      <group position={model.center.clone().negate()}>
        <primitive
          object={model.root}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (e.delta > 6) return;
            onSelect?.(pick(model, e.intersections, ghost));
          }}
          onDoubleClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            const id = pick(model, e.intersections, ghost);
            if (id) onFocus(id);
          }}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            // Nothing to select (echo planes): no hover either, so a cut-away half never reacts.
            setHovered(onSelect ? pick(model, e.intersections, ghost) : null);
          }}
          onPointerOut={() => setHovered(null)}
        />
        {cut ? <primitive object={cut.group} /> : null}
      </group>
    </group>
  );
}

export class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function hasWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

export function Fallback({ reason }: { reason: 'webgl' | 'error' }) {
  return (
    <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
      <MonitorX className="size-8 text-pearl-3" aria-hidden />
      <p className="max-w-sm text-sm text-pearl-2">
        {reason === 'webgl'
          ? 'Questo browser non può mostrare la grafica 3D (WebGL non disponibile o disattivato).'
          : 'Il modello 3D non si è caricato. Ricarica la pagina; se il problema resta, prova un altro browser.'}
      </p>
      <p className="max-w-sm text-xs text-pearl-3">
        Diagrammi, parametri e Professore funzionano anche senza la scena 3D.
      </p>
    </div>
  );
}

export default function HeartScene({ view = null, className, labels = 'selected', ...props }: HeartSceneProps) {
  const [webgl] = useState(hasWebGL);
  const [ready, setReady] = useState(false);
  const rig = useRef<RigState>({ request: null, move: null, placed: false });
  const down = useRef<{ x: number; y: number } | null>(null);
  const labelEls = useRef(new Map<string, HTMLDivElement>());
  const markReady = useCallback(() => setReady(true), []);
  const { selected = null, hiddenLayers, isolated } = props;
  const labelIds = useMemo(() => {
    if (labels === 'none') return [];
    if (labels === 'selected') return selected ? [selected] : [];
    return ANATOMY_STRUCTURES.filter(
      (s) => !hiddenLayers?.has(s.layer) && (!isolated?.length || isolated.includes(s.id)),
    ).map((s) => s.id);
  }, [labels, selected, hiddenLayers, isolated]);
  const focus = useCallback((id: string) => {
    rig.current.request = { focus: id, nonce: performance.now() };
  }, []);
  const showView = useCallback((name: ViewName) => {
    rig.current.request = { name, nonce: performance.now() };
  }, []);

  useEffect(() => {
    if (view) rig.current.request = view;
  }, [view]);

  return (
    <div className={className}>
      <div
        className="relative h-full w-full"
        onPointerDown={(e) => {
          down.current = { x: e.clientX, y: e.clientY };
        }}
      >
        {webgl ? (
          <SceneBoundary fallback={<Fallback reason="error" />}>
            <Canvas
              dpr={[1, 2]}
              camera={{ fov: 32, near: 0.5, far: 500, position: [0, 0, 60] }}
              gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
              onCreated={({ gl }) => {
                // Echo planes cut the heart with clipping planes; costs nothing while none is set.
                gl.localClippingEnabled = true;
              }}
              onPointerMissed={(e) => {
                const d = down.current;
                if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) props.onSelect?.(null);
              }}
              aria-label="Cuore 3D interattivo: trascina per ruotare, rotella per zoom, clic per selezionare una struttura"
            >
              <ambientLight intensity={0.35} />
              <hemisphereLight args={['#dceeff', '#2b1620', 0.95]} />
              <directionalLight position={[10, 16, 22]} intensity={2.3} />
              <directionalLight position={[-14, -6, -12]} intensity={1.3} color="#58d5e8" />
              <directionalLight position={[0, -14, 10]} intensity={0.6} color="#ffd9c7" />
              <Suspense fallback={null}>
                <HeartModelView
                  {...props}
                  rig={rig}
                  labelEls={labelEls}
                  onReady={markReady}
                  onFocus={focus}
                  onView={showView}
                />
              </Suspense>
              <OrbitControls
                makeDefault
                enableDamping
                dampingFactor={0.08}
                minDistance={6}
                maxDistance={110}
                rotateSpeed={0.7}
                zoomSpeed={0.8}
              />
            </Canvas>
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
              {labelIds.map((id) => {
                const s = STRUCTURE_BY_ID.get(id);
                if (!s) return null;
                const main = labels !== 'all' || id === selected;
                return (
                  <div
                    key={id}
                    ref={(el) => {
                      if (el) labelEls.current.set(id, el);
                      else labelEls.current.delete(id);
                    }}
                    className="absolute top-0 left-0"
                    style={{ visibility: 'hidden', zIndex: main ? 2 : 1 }}
                  >
                    <div
                      className={
                        main
                          ? 'relative -translate-x-1/2 -translate-y-full pb-6'
                          : 'relative -translate-x-1/2 -translate-y-1/2'
                      }
                    >
                      <div
                        className={
                          main
                            ? 'rounded-full border border-ice/45 bg-canvas/85 px-2.5 py-1 text-xs whitespace-nowrap text-pearl shadow-lg backdrop-blur'
                            : 'rounded-full bg-canvas/70 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-pearl-2 backdrop-blur'
                        }
                      >
                        {s.names.it}
                        {main && s.schematic ? <span className="text-pearl-3"> · schematico</span> : null}
                      </div>
                      {main ? <div className="absolute bottom-0 left-1/2 h-6 w-px bg-ice/70" /> : null}
                    </div>
                  </div>
                );
              })}
            </div>
            {!ready ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-pearl-3">
                <LoaderCircle className="size-4 animate-spin" aria-hidden /> Carico il cuore 3D…
              </div>
            ) : null}
          </SceneBoundary>
        ) : (
          <Fallback reason="webgl" />
        )}
        <a
          href="https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html"
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-2 left-3 text-[10px] text-pearl-3/80 hover:text-pearl-2"
        >
          Geometria: HuBMAP Human Reference Atlas, CC BY 4.0 · vasi, coronarie e conduzione schematici
        </a>
      </div>
    </div>
  );
}

useGLTF.preload(HEART_MODEL_URL, false, true);
