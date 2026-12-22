import * as THREE from 'three';
import { loadRawMeshes } from '@/lib/echo/node-model';
import { computeBeat } from '../beat';
import type { BeatClock } from '../clock';
import { updateHeart, type FrameInput } from './frame';
import { buildModel, type HeartModel } from './model';
import { derive } from './signals';

/** The scene without a browser, for unit tests: the shipped model and the healthy beat. */

export const beat = computeBeat();
export const derived = derive(beat);
export const phase = (name: string) => beat.phases.find((p) => p.phase === name)!;

export async function loadHeart(): Promise<HeartModel> {
  const source = new THREE.Group();
  for (const [name, raw] of await loadRawMeshes()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(raw.positions), 3));
    geometry.setIndex(Array.from(raw.indices));
    const mesh = new THREE.Mesh(geometry);
    mesh.name = name;
    source.add(mesh);
  }
  return buildModel(source);
}

/** Puts the heart at an instant of the healthy beat, s from the start of ventricular contraction. */
export function pose(
  model: HeartModel,
  t: number,
  over: Partial<FrameInput> = {},
  mem: { prevT: number | null } = { prevT: null },
) {
  updateHeart(
    model,
    {
      beat,
      clock: { t } as BeatClock,
      derived,
      selected: null,
      hovered: null,
      flash: null,
      flashAge: 0,
      flow: true,
      ...over,
    },
    mem,
  );
  model.root.updateMatrixWorld(true);
}
