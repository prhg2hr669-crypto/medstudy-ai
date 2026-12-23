import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Grid } from './voxels';
import type { Field } from './field';
import type { Mesh } from './mesh';
import { SPACE } from './plan';
import type { Shaded } from './shade';

const ARRAYS = { Float32Array, Uint32Array, Uint8Array };

/** Fields kept on disk between the stages of the build, which run in processes of their own. */
export class Store {
  readonly grid: Grid;
  private readonly start = Date.now();

  constructor(
    readonly folder: string,
    /** Side of a voxel, cm. */
    readonly step: number,
    private readonly stage = '',
  ) {
    mkdirSync(folder, { recursive: true });
    this.grid = new Grid(SPACE.lo, SPACE.hi, step);
  }

  private path = (id: string) => join(this.folder, `${id}-${Math.round(1000 * this.step)}.f32`);

  save(id: string, field: Field) {
    writeFileSync(this.path(id), Buffer.from(field.buffer, field.byteOffset, field.byteLength));
  }

  load(id: string): Field {
    const b = readFileSync(this.path(id));
    if (b.byteLength !== 4 * this.grid.size) throw new Error(`${id}: field of another grid`);
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  }

  saveJson(id: string, value: unknown) {
    writeFileSync(join(this.folder, `${id}.json`), JSON.stringify(value));
  }

  loadJson<T>(id: string): T {
    return JSON.parse(readFileSync(join(this.folder, `${id}.json`), 'utf8')) as T;
  }

  /** Meshes with what their points are made of, by name. */
  saveMeshes(id: string, meshes: ReadonlyMap<string, Mesh>) {
    const parts: Buffer[] = [];
    const index = [...meshes].map(([name, mesh]) => ({
      name,
      arrays: (Object.entries(mesh) as [string, Float32Array | Uint32Array | Uint8Array][]).map(([key, a]) => {
        const bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
        parts.push(bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4));
        return { key, type: a.constructor.name as keyof typeof ARRAYS, length: a.length };
      }),
    }));
    writeFileSync(join(this.folder, `${id}.mesh`), Buffer.concat(parts));
    this.saveJson(`${id}.mesh`, index);
  }

  loadMeshes<M extends Mesh = Shaded>(id: string): Map<string, M> {
    const file = readFileSync(join(this.folder, `${id}.mesh`));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    let at = 0;
    const index = this.loadJson<{ name: string; arrays: { key: string; type: keyof typeof ARRAYS; length: number }[] }[]>(`${id}.mesh`);
    return new Map(
      index.map(({ name, arrays }) => [
        name,
        Object.fromEntries(
          arrays.map(({ key, type, length }) => {
            const array = new ARRAYS[type](bytes, at, length);
            at += Math.ceil(array.byteLength / 4) * 4;
            return [key, array];
          }),
        ) as unknown as M,
      ]),
    );
  }

  log(...what: unknown[]) {
    console.log(`${((Date.now() - this.start) / 1000).toFixed(1).padStart(6)} s  ${this.stage}`, ...what);
  }
}
