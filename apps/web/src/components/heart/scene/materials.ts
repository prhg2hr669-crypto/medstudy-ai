import * as THREE from 'three';
import type { AnatomyLayer } from '../views';
import { COLORS } from './palette';

/** Make a material able to fade into a fresnel "ghost" shell (uGhost 0 → 1). */
export function ghostable(material: THREE.MeshPhysicalMaterial): { value: number } {
  const uniform = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGhost = uniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGhost;')
      .replace(
        '#include <opaque_fragment>',
        `float ghostFres = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
      outgoingLight += uGhost * pow(ghostFres, 3.0) * diffuseColor.rgb * 0.9;
      diffuseColor.a *= mix(1.0, mix(0.1, 0.9, pow(ghostFres, 1.8)), uGhost);
      #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'medstudy-ghostable';
  return uniform;
}

export function makeMaterial(id: string, layer: AnatomyLayer): THREE.MeshPhysicalMaterial {
  const color = new THREE.Color(layer === 'conduction' ? '#e8b640' : (COLORS[id] ?? '#c4c4c4'));
  const valve = layer === 'valves';
  const muscle = layer === 'chambers' || layer === 'subvalvular';
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: valve ? 0.3 : muscle ? 0.5 : 0.38,
    metalness: 0,
    clearcoat: valve ? 0.8 : 0.4,
    clearcoatRoughness: 0.32,
    sheen: muscle ? 0.7 : 0.25,
    sheenRoughness: 0.45,
    sheenColor: color.clone().lerp(new THREE.Color('#ffffff'), 0.35),
    side: THREE.DoubleSide,
  });
}
