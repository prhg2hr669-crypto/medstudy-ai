import * as THREE from 'three';
import { TissueMaterial, type TissueFibres } from '@/components/tissue/material';
import type { AnatomyLayer } from '../views';

/** What the parts of the heart are made of. The colours are in the model: here only how they take the light. */

/** The muscle of the ventricles winds around the line from the base to the apex. */
const FIBRES: TissueFibres = {
  origin: new THREE.Vector3(2.6, -1.2, 0.3),
  axis: new THREE.Vector3(4.4, -4.9, 4.6).normalize(),
  twist: 0.17,
};

/** `coat`: how wet the surface looks, where the device can draw it (quality.ts). */
const tissue = (parameters: THREE.MeshPhysicalMaterialParameters & { clearcoat: number }) => {
  const material = new TissueMaterial(FIBRES, parameters);
  material.userData.coat = parameters.clearcoat;
  return material;
};

export function makeMaterial(id: string, layer: AnatomyLayer): TissueMaterial {
  if (layer === 'valves') {
    // The leaflets are thin sheets: both sides are drawn, and neither is the inside.
    const leaflet = tissue({ roughness: 0.4, clearcoat: 0.45, side: THREE.DoubleSide });
    leaflet.tissue.uInside.value.set(0, 0);
    return leaflet;
  }
  const material = tissue({ clearcoat: 0.3 });
  if (id === 'epicardial_fat') material.tissue.uFat.value = 1;
  if (layer === 'coronary' || layer === 'conduction') material.tissue.uThread.value = 1;
  return material;
}

/** The faces between two structures; which side is seen depends on the one that is drawn. */
export const seamMaterial = () => tissue({ clearcoat: 0.2 });
