/**
 * ECG paper as students meet it on the ward: 25 mm/s, 10 mm/mV, 1 mm and
 * 5 mm squares. Coordinates of every drawing are in millimetres.
 */

export const FS = 250;
export const MM_PER_S = 25;
export const MM_PER_MV = 10;

export const PAPER = { bg: '#fff8f5', minor: '#f4caca', major: '#e59a9a', ink: '#151515', label: '#2b2b2b' };

export const r1 = (v: number) => Math.round(v * 10) / 10;

/** SVG path of samples `from`–`to` of a trace, starting at x0 (mm) around the baseline yc (mm). */
export function tracePath(trace: Float32Array, from: number, to: number, x0: number, yc: number, fs = FS): string {
  let d = '';
  for (let i = from; i < to; i++) {
    const x = r1(x0 + ((i - from) / fs) * MM_PER_S);
    const y = r1(yc - (trace[i] ?? 0) * MM_PER_MV);
    d += `${i === from ? 'M' : 'L'}${x},${y}`;
  }
  return d;
}

/** Standardisation pulse at the start of a row: 1 mV high, 0.2 s wide, ending at x0 + 8 mm. */
export const calibrationPath = (x0: number, yc: number) =>
  `M${x0},${yc}H${x0 + 1.5}V${yc - MM_PER_MV}H${x0 + 6.5}V${yc}H${x0 + 8}`;

/** The 1 mm and 5 mm grid patterns, ids prefixed with `id`. */
export function PaperDefs({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-minor`} width="1" height="1" patternUnits="userSpaceOnUse">
        <path d="M1,0V1H0" fill="none" stroke={PAPER.minor} strokeWidth="0.06" />
      </pattern>
      <pattern id={`${id}-major`} width="5" height="5" patternUnits="userSpaceOnUse">
        <rect width="5" height="5" fill={`url(#${id}-minor)`} />
        <path d="M5,0V5H0" fill="none" stroke={PAPER.major} strokeWidth="0.16" />
      </pattern>
    </defs>
  );
}
