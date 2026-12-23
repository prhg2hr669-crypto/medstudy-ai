import * as THREE from 'three';
import { STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import type { AnatomyStructure } from '@medstudy/content';
import { weld, type MeshData } from './geometry';

/**
 * The geometry the echocardiographic views cut: every structure of the 3D
 * heart as a closed solid, at rest (scripts/heart/blocks.ts). It is the
 * tissue of the model on the screen, so the echo image and the 3D heart
 * always agree. Coronary arteries and conduction system are left out: they
 * are too thin for a transthoracic image.
 */

/** How a structure looks on the echo image. */
export type EchoKind = 'myocardium' | 'valve' | 'vessel' | 'fat';

const KINDS: Record<AnatomyStructure['layer'], EchoKind> = {
  chambers: 'myocardium',
  subvalvular: 'myocardium',
  valves: 'valve',
  vessels: 'vessel',
  coronary: 'vessel',
  conduction: 'myocardium',
  fat: 'fat',
};

export interface EchoMesh extends MeshData {
  kind: EchoKind;
}

export interface EchoScene {
  meshes: EchoMesh[];
  byId: Map<string, EchoMesh>;
}

/** Builds the echo scene from the file of the solids, whose meshes have the ids of the structures. */
export function buildEchoScene(source: THREE.Object3D): EchoScene {
  source.updateMatrixWorld(true);
  const meshes: EchoMesh[] = [];
  source.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const { geometry, matrixWorld, name: id } = o as THREE.Mesh;
    const structure = STRUCTURE_BY_ID.get(id);
    if (!structure) throw new Error(`the solids of the heart have an unknown structure: ${id}`);
    const from = geometry.getAttribute('position');
    const places = new THREE.BufferAttribute(new Float32Array(3 * from.count), 3);
    for (let i = 0; i < from.count; i++) places.setXYZ(i, from.getX(i), from.getY(i), from.getZ(i));
    places.applyMatrix4(matrixWorld);
    meshes.push({ id, kind: KINDS[structure.layer], ...weld(places.array, geometry.getIndex()!.array) });
  });
  return { meshes, byId: new Map(meshes.map((m) => [m.id, m])) };
}
