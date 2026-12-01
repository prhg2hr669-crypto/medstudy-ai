import { runToSteadyState, REFERENCE_RANGES, PHASES } from '../src/index';
const patch = process.argv[2] ? JSON.parse(process.argv[2]) : {};
const t0 = performance.now();
const r = runToSteadyState(patch);
const ms = performance.now() - t0;
const m = r.metrics;
const row = (k: string, v: number) => {
  const range = (REFERENCE_RANGES as Record<string, readonly [number, number]>)[k];
  const ok = range ? (v >= range[0] && v <= range[1] ? 'ok ' : 'OUT') : '   ';
  console.log(`${ok} ${k.padEnd(18)} ${v.toFixed(3).padStart(9)} ${range ? `[${range[0]}, ${range[1]}]` : ''}`);
};
console.log(`beats to steady: ${r.beatsRun}  (${ms.toFixed(0)} ms)`);
for (const k of [
  'edv',
  'esv',
  'sv',
  'forwardSv',
  'ef',
  'co',
  'aorticSystolic',
  'aorticDiastolic',
  'map',
  'lvSystolic',
  'lvedp',
  'laMean',
  'raMean',
  'paSystolic',
  'paDiastolic',
  'rvSystolic',
  'rvedv',
  'rvesv',
  'mitralRegurgitantVolume',
  'aorticRegurgitantVolume',
] as const)
  row(k, m[k] as number);
console.log('phases:', PHASES.map((p) => `${p}=${(m.phaseDurations[p] * 1000).toFixed(0)}ms`).join(' '));
// order of phases in the recorded beat
const seq: string[] = [];
for (const s of r.beatSamples) if (seq[seq.length - 1] !== s.phase) seq.push(s.phase);
console.log('sequence:', seq.join(' > '));
// dicrotic notch detection: after aortic closure, pao has a local min then local max
let closeIdx = -1;
for (let i = 1; i < r.beatSamples.length; i++)
  if (r.beatSamples[i - 1]!.valves.aortic && !r.beatSamples[i]!.valves.aortic) {
    closeIdx = i;
    break;
  }
if (closeIdx > 0) {
  const seg = r.beatSamples.slice(closeIdx, closeIdx + 60).map((s) => s.pao);
  let minI = 0;
  for (let i = 1; i < seg.length; i++) if (seg[i]! < seg[minI]!) minI = i;
  let maxAfter = -Infinity;
  for (let i = minI; i < seg.length; i++) maxAfter = Math.max(maxAfter, seg[i]!);
  console.log(
    `notch: closure pao=${seg[0]!.toFixed(1)} min=${seg[minI]!.toFixed(1)} at +${minI * 2}ms rebound max=${maxAfter.toFixed(1)}`,
  );
}
