import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOUCHES, type Shaded } from './shade';
import type { Store } from './store';

/**
 * Traces the light on the heart at rest with Blender (bake.py) and puts it on
 * the points of the meshes: around them, around them without the fat, and
 * through the walls. The conduction system gets none of it.
 */
export function bakeLight(store: Store, python: string) {
  const { status, error } = spawnSync(python, ['-I', fileURLToPath(new URL('./bake.py', import.meta.url)), store.folder], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (status !== 0) throw new Error(`Blender did not finish: ${error?.message ?? `exit ${status}`}. The Python given with --python must have the package bpy.`);
  store.log('light traced');
}

/** Light in a cavity that is cut open, compared with the outside. */
const OPENED = 0.6;

/** The structures at rest with their light. */
export function lit(store: Store): Map<string, Shaded> {
  const file = readFileSync(join(store.folder, 'light.bin'));
  const all = new Float32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const values = new Map<string, Float32Array>();
  let from = 0;
  for (const { name, key, length } of store.loadJson<{ name: string; key: string; length: number }[]>('light')) {
    values.set(`${name} ${key}`, all.subarray(from, (from += length)));
  }
  const structures = new Map<string, Shaded>();
  for (const set of ['tissue', 'fat', 'valves', 'tubes']) {
    for (const [id, m] of store.loadMeshes(`${set}-rest`)) {
      structures.set(id, m);
      const [light, bare, close, thick] = ['light', 'bare', 'close', 'thick'].map((key) => values.get(`${id} ${key}`));
      if (!light) continue;
      for (let v = 0; v < light.length; v++) {
        // Inside the closed heart it is dark: the light there is that of the heart cut open.
        const inside = set === 'valves' || (set === 'tissue' && m.kind[4 * v + 3] === TOUCHES.inside) ? OPENED * close![v]! : 0;
        m.tint[4 * v + 3] = Math.round(255 * Math.max(inside, light[v]!));
        m.kind[4 * v + 1] = Math.round(255 * Math.max(inside, (bare ?? light)[v]!));
        m.kind[4 * v + 2] = thick ? Math.round(255 * (1 - thick[v]!)) : 0;
      }
    }
  }
  return structures;
}
