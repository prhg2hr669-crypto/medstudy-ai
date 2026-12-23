import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import type { Mesh } from './mesh';

/** The meshes of an atlas file, in centimetres and moved by `offset`. */
export async function readAtlas(file: string, offset: readonly number[] = [0, 0, 0]): Promise<Map<string, Mesh>> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(file);
  const out = new Map<string, Mesh>();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const w = node.getWorldMatrix();
    const positions: number[] = [];
    const indices: number[] = [];
    const e: number[] = [];
    for (const part of mesh.listPrimitives()) {
      const base = positions.length / 3;
      const at = part.getAttribute('POSITION')!;
      for (let i = 0; i < at.getCount(); i++) {
        at.getElement(i, e);
        for (let k = 0; k < 3; k++) positions.push(100 * (w[k]! * e[0]! + w[4 + k]! * e[1]! + w[8 + k]! * e[2]! + w[12 + k]!) + offset[k]!);
      }
      const index = part.getIndices()?.getArray();
      if (index) for (const i of index) indices.push(base + i);
      else for (let i = 0; i < at.getCount(); i++) indices.push(base + i);
    }
    out.set(node.getName().replace(/^VH_M_/, ''), { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) });
  }
  return out;
}
