import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import type { RawMesh } from './scene';

/**
 * Node-only reader of the shipped heart model, for unit tests and scripts:
 * the same world-space triangles the browser reads with GLTFLoader.
 */
export async function loadRawMeshes(
  file = new URL('../../../public/models/heart-hra.glb', import.meta.url),
): Promise<Map<string, RawMesh>> {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(file instanceof URL ? decodeURIComponent(file.pathname) : file);
  await doc.transform(dequantize());
  const out = new Map<string, RawMesh>();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const positions: number[] = [];
    const indices: number[] = [];
    for (const prim of mesh.listPrimitives()) {
      const base = positions.length / 3;
      const a = prim.getAttribute('POSITION')!;
      const el: number[] = [];
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, el);
        const [x, y, z] = el as [number, number, number];
        positions.push(
          m[0] * x + m[4] * y + m[8] * z + m[12],
          m[1] * x + m[5] * y + m[9] * z + m[13],
          m[2] * x + m[6] * y + m[10] * z + m[14],
        );
      }
      const idx = prim.getIndices()?.getArray();
      if (idx) for (const i of idx) indices.push(base + i);
      else for (let i = 0; i < a.getCount(); i++) indices.push(base + i);
    }
    out.set(node.getName(), { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) });
  }
  return out;
}
