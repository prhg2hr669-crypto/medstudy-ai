import * as THREE from 'three';
import { studioEnvironment } from '@/components/tissue/studio';

/**
 * The light of the heart, as in the studio of a photographer: soft boxes all
 * around, and a warm lamp from above, on the left of who looks, that casts
 * shadows. On a screen the lamp follows the camera, so that no side of the
 * heart is ever in the dark. In a room, where one walks around the heart, it
 * stays in its place and a cold one lights the far side.
 */

const KEY = new THREE.Vector3(-14, 20, 24);
const BACK = new THREE.Vector3(12, 6, -16);
/** Half the side of the square the shadows are computed in, cm. */
const REACH = 12;

export class StudioLight {
  private readonly key = new THREE.DirectionalLight('#fff1e4', 2.5);
  private readonly back = new THREE.DirectionalLight('#cfe4ff', 1.1);
  private readonly room: THREE.WebGLRenderTarget;

  constructor(
    renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
  ) {
    this.room = studioEnvironment(renderer);
    scene.environment = this.room.texture;
    scene.environmentIntensity = 0.62;
    const { shadow } = this.key;
    shadow.mapSize.set(2048, 2048);
    shadow.bias = -0.0006;
    shadow.normalBias = 0.05;
    shadow.radius = 5;
    scene.add(this.key, this.key.target, this.back, this.back.target);
  }

  set shadows(on: boolean) {
    this.key.castShadow = on;
  }

  /** Softer shadows, to see into a heart that is cut open. */
  set opened(on: boolean) {
    this.key.shadow.intensity = on ? 0.6 : 1;
  }

  /**
   * Brings the lamps around a place, for who looks at it with this orientation,
   * or in a room (null); `size`: of a centimetre of the heart in the scene.
   */
  follow(look: THREE.Quaternion | null, at: THREE.Vector3, size = 1) {
    this.back.visible = !look;
    for (const [lamp, from] of [
      [this.key, KEY],
      [this.back, BACK],
    ] as const) {
      lamp.position.copy(from);
      if (look) lamp.position.applyQuaternion(look);
      lamp.position.multiplyScalar(size).add(at);
      lamp.target.position.copy(at);
      lamp.updateMatrixWorld();
      lamp.target.updateMatrixWorld();
    }
    const { camera: view } = this.key.shadow;
    const reach = REACH * size;
    if (view.right === reach) return;
    Object.assign(view, { left: -reach, right: reach, top: reach, bottom: -reach, near: 5 * size, far: 70 * size });
    view.updateProjectionMatrix();
  }

  dispose() {
    this.scene.remove(this.key, this.key.target, this.back, this.back.target);
    this.scene.environment = null;
    this.key.dispose();
    this.back.dispose();
    this.room.dispose();
  }
}

/** How the light of the scene becomes colours on the screen. */
export function developAsFilm(renderer: THREE.WebGLRenderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Echo planes cut the heart open; costs nothing while none does.
  renderer.localClippingEnabled = true;
}
