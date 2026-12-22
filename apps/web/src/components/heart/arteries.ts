import * as THREE from 'three';
import { through, type SchematicPiece } from './tubes';

/** Aorta and pulmonary arteries: the atlas has their valves only, and they are placed from those. */

export interface Landmarks {
  aorticValve: THREE.Vector3;
  pulmonaryValve: THREE.Vector3;
  mitralValve: THREE.Vector3;
  tricuspidValve: THREE.Vector3;
  apex: THREE.Vector3;
  la: THREE.Box3;
  bounds: THREE.Box3;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** World-space vertices of a mesh (decoding quantized attributes). */
function worldVertices(mesh: THREE.Mesh, step = 1): THREE.Vector3[] {
  const pos = mesh.geometry.getAttribute('position');
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  return out;
}

function centerOf(mesh: THREE.Mesh): THREE.Vector3 {
  return new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
}

export function measureLandmarks(byStructure: Map<string, THREE.Mesh>): Landmarks | null {
  const need = ['left_ventricle', 'left_atrium', 'aortic_valve', 'pulmonary_valve', 'mitral_valve', 'tricuspid_valve'];
  if (!need.every((id) => byStructure.has(id))) return null;
  const bounds = new THREE.Box3();
  for (const m of byStructure.values()) bounds.expandByObject(m);
  const lv = worldVertices(byStructure.get('left_ventricle')!, 3);
  const mitral = centerOf(byStructure.get('mitral_valve')!);
  return {
    aorticValve: centerOf(byStructure.get('aortic_valve')!),
    pulmonaryValve: centerOf(byStructure.get('pulmonary_valve')!),
    mitralValve: mitral,
    tricuspidValve: centerOf(byStructure.get('tricuspid_valve')!),
    apex: lv.reduce((a, b) => (b.distanceTo(mitral) > a.distanceTo(mitral) ? b : a)),
    la: new THREE.Box3().setFromObject(byStructure.get('left_atrium')!),
    bounds,
  };
}

const STILL = [[100, 0, 0, 0, 0, 0]];
/** A great artery moves with its valve at the root and is still a few centimetres further on. */
function rooted(path: THREE.Curve<THREE.Vector3>, reach = 3.5): number[][] {
  const length = path.getLength();
  const n = 48;
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = 100 * (1 - THREE.MathUtils.smoothstep((length * i) / n, 0, reach));
    return [100 - k, k, 0, 0, 0, 0];
  });
}

export function greatArteries(L: Landmarks): SchematicPiece[] {
  const top = L.bounds.max.y;
  const bottom = L.bounds.min.y;
  const a = L.aorticValve;
  const p = L.pulmonaryValve;
  const aorta = through([
    a.clone(),
    a.clone().add(v(-0.4, 2.2, 0.5)),
    v(a.x - 0.3, top + 2.2, a.z + 0.2),
    v(a.x + 1.4, top + 3.4, a.z - 1.5),
    v(a.x + 3.0, top + 2.4, a.z - 3.5),
    v(a.x + 3.3, top - 0.8, L.la.min.z - 1.1),
    v(a.x + 3.3, bottom - 2.5, L.la.min.z - 1.1),
  ]);
  const fork = p.clone().add(v(1.0, 2.8, -1.6));
  const trunk = through([p.clone(), p.clone().add(v(0.6, 1.5, -0.4)), fork]);
  const left = through([fork, fork.clone().add(v(2.2, 0.3, -1.0)), fork.clone().add(v(3.8, -0.3, -1.7))]);
  const right = through([fork, fork.clone().add(v(-2.0, 0.1, -1.3)), fork.clone().add(v(-4.4, -0.5, -1.7))]);
  return [
    { structureId: 'aorta', radius: 1.2, curve: aorta, follow: rooted(aorta) },
    { structureId: 'pulmonary_trunk', radius: 1.05, curve: trunk, follow: rooted(trunk, 3) },
    { structureId: 'pulmonary_trunk', radius: 0.7, curve: left, follow: STILL },
    { structureId: 'pulmonary_trunk', radius: 0.7, curve: right, follow: STILL },
  ];
}
