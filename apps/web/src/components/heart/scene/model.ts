import * as THREE from 'three';
import { ANATOMY_STRUCTURES, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import type { AnatomyStructure } from '@medstudy/content';
import { buildSchematic, measureLandmarks } from '../schematic';
import type { AnatomyLayer } from '../views';
import { buildJets, buildParticles, flowPathOf, type FlowPath, type Jet } from './flow';
import { ghostable, makeMaterial } from './materials';

/**
 * The heart as a tree of three objects: the segmented meshes of the atlas and
 * the schematic structures, each under the group that moves it.
 */

export interface StructureNode {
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

const CHAMBERS = ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium'];

/** Segmented meshes, with their world transform baked so they can be re-parented. */
function readMeshes(source: THREE.Object3D): Map<string, THREE.Mesh> {
  source.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Mesh>();
  source.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) byName.set(o.name, o as THREE.Mesh);
  });
  const meshes = new Map<string, THREE.Mesh>();
  for (const s of ANATOMY_STRUCTURES) {
    const src = s.mesh ? byName.get(s.mesh) : undefined;
    if (!src) continue;
    const m = new THREE.Mesh(src.geometry);
    src.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    m.updateMatrixWorld(true);
    meshes.set(s.id, m);
  }
  for (const id of CHAMBERS) if (!meshes.has(id)) throw new Error(`HRA heart: mesh for ${id} not found`);
  return meshes;
}

/** A group that scales around a point, and that point at rest (model frame). */
interface Pivot {
  g: THREE.Group;
  at: THREE.Vector3;
}

/**
 * Hierarchy: the ventricular mass (both ventricles, septum, valves, coronary
 * tree, His–Purkinje) scales around its own centre with total ventricular
 * volume — which also moves the valve plane towards the apex in systole —
 * and each ventricle adds a smaller scaling of its own. Same for the atria.
 */
function buildPivots(meshes: Map<string, THREE.Mesh>) {
  const boxOf = (id: string) => new THREE.Box3().setFromObject(meshes.get(id)!);
  const centreOf = (id: string) => boxOf(id).getCenter(new THREE.Vector3());
  const midOf = (a: string, b: string) => boxOf(a).union(boxOf(b)).getCenter(new THREE.Vector3());
  const root: Pivot = { g: new THREE.Group(), at: new THREE.Vector3() };
  const under = (parent: Pivot, at: THREE.Vector3): Pivot => {
    const g = new THREE.Group();
    g.position.copy(at).sub(parent.at);
    parent.g.add(g);
    return { g, at };
  };
  const ventricles = under(root, midOf('left_ventricle', 'right_ventricle'));
  const atria = under(root, midOf('left_atrium', 'right_atrium'));
  return {
    root,
    ventricles,
    atria,
    lv: under(ventricles, centreOf('left_ventricle')),
    rv: under(ventricles, centreOf('right_ventricle')),
    la: under(atria, centreOf('left_atrium')),
    ra: under(atria, centreOf('right_atrium')),
  };
}

type Pivots = ReturnType<typeof buildPivots>;

const PIVOT_OF: Record<string, keyof Pivots> = {
  left_ventricle: 'lv',
  papillary_lv_anterolateral: 'lv',
  papillary_lv_posteromedial: 'lv',
  right_ventricle: 'rv',
  papillary_rv_anterior: 'rv',
  papillary_rv_posterior: 'rv',
  papillary_rv_septal: 'rv',
  left_atrium: 'la',
  right_atrium: 'ra',
  sa_node: 'ra',
};
const pivotOf = (s: AnatomyStructure): keyof Pivots =>
  PIVOT_OF[s.id] ?? (s.layer === 'vessels' ? 'root' : 'ventricles');

export function buildModel(source: THREE.Object3D): HeartModel {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const meshes = readMeshes(source);
  const pivots = buildPivots(meshes);
  const root = pivots.root.g;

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
    const p = pivots[pivotOf(s)];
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
  let jets: Jet[] = [];
  if (landmarks) {
    const pieces = buildSchematic(landmarks, CHAMBERS.map((id) => meshes.get(id)!));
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
      const path = flowPathOf(s.id, index, piece);
      if (path) flows.push(path);
    }

    const { ventricles, lv, rv } = pivots;
    jets = buildJets(landmarks, { lv: lv.at, rv: rv.at, origin: ventricles.at }, own);
    for (const jet of jets) ventricles.g.add(jet.mesh);
  }
  const { particles, particleU, particleOffset } = buildParticles(flows, own);
  root.add(particles);

  root.updateMatrixWorld(true);
  const sphere = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere());
  return {
    root,
    ventricles: pivots.ventricles.g,
    atria: pivots.atria.g,
    pivots: { lv: pivots.lv.g, rv: pivots.rv.g, la: pivots.la.g, ra: pivots.ra.g },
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
