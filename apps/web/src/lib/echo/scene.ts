import * as THREE from 'three';
import { ANATOMY_STRUCTURES, STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import { buildSchematic, measureLandmarks } from '@/components/heart/schematic';
import { weld, type MeshData } from './geometry';

/**
 * The geometry the echocardiographic views cut: the 14 segmented HRA meshes
 * plus the schematic great vessels of the 3D scene (same landmarks, same
 * curves, so the echo image and the 3D heart always agree).
 */

/** How a structure looks on the echo image. */
export type EchoKind = 'myocardium' | 'valve' | 'vessel';

/** Schematic vessels drawn by the echo views (coronary arteries and the conduction system are left out). */
export const ECHO_VESSELS = [
  'aorta',
  'pulmonary_trunk',
  'superior_vena_cava',
  'inferior_vena_cava',
  'pulmonary_veins',
  'coronary_sinus',
] as const;

export function echoKindOf(id: string): EchoKind | null {
  const s = STRUCTURE_BY_ID.get(id);
  if (!s) return null;
  if (s.layer === 'chambers' || s.layer === 'subvalvular') return 'myocardium';
  if (s.layer === 'valves') return 'valve';
  if ((ECHO_VESSELS as readonly string[]).includes(id)) return 'vessel';
  return null;
}

export interface EchoMesh extends MeshData {
  kind: EchoKind;
  schematic: boolean;
}

export interface EchoScene {
  meshes: EchoMesh[];
  byId: Map<string, EchoMesh[]>;
}

/** World-space triangles of one structure, as read from the model. */
export interface RawMesh {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

function geometryOf(raw: RawMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(raw.positions), 3));
  g.setIndex(Array.from(raw.indices));
  return g;
}

/**
 * Builds the echo scene from the segmented meshes, keyed by GLB mesh name
 * (VH_M_…) and already in the model frame.
 */
export function buildEchoScene(byMeshName: Map<string, RawMesh>): EchoScene {
  const meshes: EchoMesh[] = [];
  const three = new Map<string, THREE.Mesh>();
  for (const s of ANATOMY_STRUCTURES) {
    const raw = s.mesh ? byMeshName.get(s.mesh) : undefined;
    const kind = echoKindOf(s.id);
    if (!raw || !kind) continue;
    const w = weld(raw.positions, raw.indices);
    meshes.push({ id: s.id, kind, schematic: false, ...w });
    const m = new THREE.Mesh(geometryOf(w));
    m.updateMatrixWorld(true);
    three.set(s.id, m);
  }

  const landmarks = measureLandmarks(three);
  if (landmarks) {
    const chambers = ['left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium'].flatMap((id) => {
      const m = three.get(id);
      return m ? [m] : [];
    });
    for (const piece of buildSchematic(landmarks, chambers)) {
      if (piece.node || !(ECHO_VESSELS as readonly string[]).includes(piece.structureId)) continue;
      const tube = new THREE.TubeGeometry(piece.curve, 96, piece.radius, 16, false);
      const pos = tube.getAttribute('position');
      const w = weld(pos.array as Float32Array, tube.getIndex()!.array);
      tube.dispose();
      meshes.push({ id: piece.structureId, kind: 'vessel', schematic: true, ...w });
    }
  }
  for (const m of three.values()) m.geometry.dispose();

  const byId = new Map<string, EchoMesh[]>();
  for (const m of meshes) byId.set(m.id, [...(byId.get(m.id) ?? []), m]);
  return { meshes, byId };
}

/** Reads the world-space triangles of every mesh under a loaded glTF scene (browser). */
export function rawMeshesOf(root: THREE.Object3D): Map<string, RawMesh> {
  root.updateMatrixWorld(true);
  const out = new Map<string, RawMesh>();
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    const positions = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;
    }
    const index = mesh.geometry.getIndex();
    const indices = index ? Uint32Array.from(index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
    out.set(mesh.name, { positions, indices });
  });
  return out;
}
