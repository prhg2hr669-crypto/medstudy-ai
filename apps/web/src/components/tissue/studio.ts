import * as THREE from 'three';

/** The room the organs are seen in: soft boxes of light around them, as in a photo studio. */
const BOXES: { at: [number, number, number]; size: [number, number]; light: number; colour: string }[] = [
  { at: [-6, 7, 7], size: [6, 5], light: 7, colour: '#fff4ea' },
  { at: [8, 3, 3], size: [3, 7], light: 3.2, colour: '#cfe6ff' },
  { at: [0, 9, -3], size: [9, 5], light: 3, colour: '#ffffff' },
  { at: [-8, -2, -5], size: [3, 8], light: 3.4, colour: '#d5e6fb' },
  { at: [3, -7, 5], size: [7, 4], light: 0.8, colour: '#ffcbb5' },
];

export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.05, 0.065, 0.085);
  for (const b of BOXES) {
    const box = new THREE.Mesh(
      new THREE.PlaneGeometry(...b.size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(b.colour).multiplyScalar(b.light), side: THREE.DoubleSide }),
    );
    box.position.set(...b.at);
    box.lookAt(0, 0, 0);
    room.add(box);
  }
  const filter = new THREE.PMREMGenerator(renderer);
  const target = filter.fromScene(room, 0.03);
  filter.dispose();
  room.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    (o.material as THREE.Material).dispose();
  });
  return target;
}
