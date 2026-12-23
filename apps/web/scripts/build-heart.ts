/**
 * Builds the realistic heart (public/models/heart.glb and its lines) from two
 * files of the Human Reference Atlas: VH_M_Heart.glb and
 * VH_M_Blood_Vasculature.glb, v1.3, CC BY 4.0.
 *
 *   pnpm --filter @medstudy/web assets:heart <folder of the atlas> [--step 0.06] [--stage name]
 *
 * The work is done on a grid, in stages that run side by side when they can;
 * each leaves its fields in a temporary folder, so that one can be run again
 * alone with --stage. The whole takes about nine minutes on four cores, and gives
 * the same files every time. The light is traced by Blender: --python names a
 * Python 3.13 with the package bpy.
 */
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { makeBlocks } from './heart/blocks';
import { traceBlood } from './heart/blood';
import { layFat } from './heart/coat';
import { layConduction } from './heart/conduction';
import { bakeLight } from './heart/light';
import { traceVessels } from './heart/lines';
import { makeFat, makeTissue, makeValves } from './heart/model';
import { findMotion } from './heart/motion';
import { takePose } from './heart/pose';
import { buildSide, joinSides, measureChambers, measurePapillaries, measureVessel, openApex } from './heart/solids';
import { Store } from './heart/store';
import { layVessels } from './heart/tree';
import { makeTubes } from './heart/tubes';
import { writeBlocks, writeModel } from './heart/write';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    step: { type: 'string', default: '0.06' },
    stage: { type: 'string' },
    work: { type: 'string' },
    output: { type: 'string', default: 'public/models/heart.glb' },
    python: { type: 'string', default: 'python3' },
  },
});
const folder = positionals[0];
if (!folder) throw new Error('usage: build-heart.ts <folder with VH_M_Heart.glb and VH_M_Blood_Vasculature.glb>');
const files = { heart: join(folder, 'VH_M_Heart.glb'), vessels: join(folder, 'VH_M_Blood_Vasculature.glb') };
const work = values.work ?? join(tmpdir(), 'medstudy-heart');

const STAGES: Record<string, (store: Store) => Promise<void> | void> = {
  'left-chambers': (s) => measureChambers(s, files, ['lv', 'la', 'sep']),
  'right-chambers': (s) => measureChambers(s, files, ['rv', 'ra']),
  papillaries: (s) => {
    openApex(s);
    return measurePapillaries(s, files);
  },
  root: (s) => measureChambers(s, files, ['root']),
  aorta: (s) => measureVessel(s, files, 'ao'),
  'pulmonary-trunk': (s) => measureVessel(s, files, 'pt'),
  'superior-cava': (s) => measureVessel(s, files, 'svc'),
  'inferior-cava': (s) => measureVessel(s, files, 'ivc'),
  'pulmonary-veins': (s) => measureVessel(s, files, 'pv'),
  left: (s) => buildSide(s, 'left'),
  right: (s) => buildSide(s, 'right'),
  join: joinSides,
  lines: (s) => traceVessels(s, files.vessels),
  fat: layFat,
  tree: layVessels,
  conduction: (s) => layConduction(s, files),
  tissue: makeTissue,
  coat: makeFat,
  valves: (s) => makeValves(s, files.heart),
  tubes: makeTubes,
  blocks: makeBlocks,
  motion: findMotion,
  pose: takePose,
  light: (s) => bakeLight(s, values.python),
  blood: (s) => traceBlood(s, files),
  write: (s) => writeModel(s, values.output),
  'write-solids': (s) => writeBlocks(s, values.output.replace(/\.glb$/, '-solids.glb')),
};
/** Stages on the same line run together. */
const ORDER = [
  ['left-chambers', 'right-chambers', 'root', 'aorta'],
  ['pulmonary-trunk', 'superior-cava', 'inferior-cava', 'papillaries'],
  ['pulmonary-veins', 'lines'],
  ['left', 'right'],
  ['join'],
  ['fat'],
  ['tree', 'tissue', 'coat'],
  ['valves', 'motion', 'conduction'],
  ['tubes', 'blocks'],
  ['pose', 'blood'],
  ['light'],
  ['write', 'write-solids'],
];

if (values.stage) {
  for (const name of values.stage.split(',')) {
    const stage = STAGES[name];
    if (!stage) throw new Error(`no stage ${name}: ${Object.keys(STAGES).join(', ')}`);
    await stage(new Store(work, Number(values.step), name));
  }
} else {
  for (const together of ORDER) await Promise.all(together.map(runApart));
}

/** A stage in a process of its own: the fields take gigabytes, and one core each. */
function runApart(name: string): Promise<void> {
  const args = [...process.execArgv, fileURLToPath(import.meta.url), folder!, '--step', values.step, '--work', work, '--output', values.output, '--python', values.python, '--stage', name];
  return new Promise((done, failed) => {
    spawn(process.execPath, args, { stdio: 'inherit' }).on('exit', (code) => (code === 0 ? done() : failed(new Error(`stage ${name} failed`))));
  });
}
