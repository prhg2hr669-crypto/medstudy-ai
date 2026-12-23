import { readFile } from 'node:fs/promises';
import type { Group } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Node only, for tests and scripts: a model the app ships, read as the browser reads it. */
export async function readModelFile(url: string): Promise<Group> {
  const file = await readFile(new URL(`../../../public${url}`, import.meta.url));
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  return scene;
}
