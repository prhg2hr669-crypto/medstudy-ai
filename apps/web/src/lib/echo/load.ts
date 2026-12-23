import { HEART_SOLIDS_URL } from '@/components/heart/model-url';
import { buildEchoScene, type EchoScene } from './scene';
import { echoRig, type EchoRig } from './views';

let pending: Promise<{ scene: EchoScene; rig: EchoRig }> | null = null;

/**
 * Loads the solids of the heart once per page and builds the echo scene and
 * its transducer rig (browser only: GLTFLoader with the meshopt decoder).
 */
export function loadEcho(): Promise<{ scene: EchoScene; rig: EchoRig }> {
  pending ??= (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(HEART_SOLIDS_URL);
    const scene = buildEchoScene(gltf.scene);
    return { scene, rig: echoRig(scene) };
  })().catch((e: unknown) => {
    pending = null;
    throw e;
  });
  return pending;
}
