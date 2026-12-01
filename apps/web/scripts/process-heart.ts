/**
 * Prepare the Human Reference Atlas heart (VH_M_Heart.glb, CC BY 4.0) for the
 * web: weld, simplify each structure to a triangle budget, centre it at the
 * origin in centimetres, quantise and compress with meshopt.
 *
 *   pnpm --filter @medstudy/web assets:heart <path/to/VH_M_Heart.glb>
 *
 * Source: HuBMAP Human Reference Atlas, 3D Reference Object Library,
 * "VH_M_Heart" (https://humanatlas.io/3d-reference-library), CC BY 4.0.
 * Attribution is shown wherever the model is rendered (docs/HEARTLAB_SPEC.md).
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { center, dedup, getBounds, meshopt, prune, quantize, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const input = process.argv[2];
const output = process.argv[3] ?? 'public/models/heart-hra.glb';
if (!input) throw new Error('usage: process-heart.ts <VH_M_Heart.glb> [output.glb]');

const BUDGET = 9000; // triangles per structure
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

const doc = await io.read(input);
const root = doc.getRoot();
await doc.transform(dedup(), weld());

let before = 0;
let after = 0;
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const tris = (prim.getIndices()?.getCount() ?? 0) / 3;
    before += tris;
    if (tris > BUDGET) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: BUDGET / tris, error: 0.002 });
    after += (prim.getIndices()?.getCount() ?? 0) / 3;
  }
}

// Metres → centimetres, centred: the scene works in cm.
const scene = root.getDefaultScene() ?? root.listScenes()[0]!;
for (const node of scene.listChildren()) node.setScale(node.getScale().map((s) => s * 100) as [number, number, number]);
await doc.transform(center({ pivot: 'center' }), prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));

const b = getBounds(scene);
const size = b.max.map((v, i) => (v - b.min[i]!).toFixed(1));
root.getAsset().extras = {
  source: 'HuBMAP Human Reference Atlas — VH_M_Heart (3D Reference Object Library)',
  licence: 'CC BY 4.0',
  processing: 'MedStudy AI: weld, per-structure simplification, centred, cm, quantised, meshopt',
};
await io.write(output, doc);
console.log(`triangles ${Math.round(before)} → ${Math.round(after)}; size ${size.join(' × ')} cm; written ${output}`);
