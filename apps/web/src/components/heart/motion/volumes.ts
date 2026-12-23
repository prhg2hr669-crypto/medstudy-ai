/**
 * How much blood the drawn chambers hold. The heart moves with four
 * displacements, one per chamber, each multiplied by an amplitude; under a
 * sum of displacements a volume is a polynomial of degree three of the
 * amplitudes, worked out once with the model (scripts/heart/motion.ts).
 */

export const CHAMBERS = ['lv', 'rv', 'la', 'ra'] as const;
export type Chamber = (typeof CHAMBERS)[number];

/** Products of the amplitudes the polynomials are made of, up to the third degree. */
export const TERMS: readonly (readonly number[])[] = (() => {
  const out: number[][] = [[]];
  for (let i = 0; i < 4; i++) out.push([i]);
  for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) out.push([i, j]);
  for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) for (let k = j; k < 4; k++) out.push([i, j, k]);
  return out;
})();

/** Volume, and how it changes with each amplitude. */
function read(polynomial: ArrayLike<number>, a: ArrayLike<number>, slope: Float64Array): number {
  let sum = 0;
  slope.fill(0);
  for (let t = 0; t < TERMS.length; t++) {
    const term = TERMS[t]!;
    const c = polynomial[t]!;
    let product = c;
    for (const k of term) product *= a[k]!;
    sum += product;
    for (let i = 0; i < term.length; i++) {
      let rest = c;
      for (let j = 0; j < term.length; j++) if (j !== i) rest *= a[term[j]!]!;
      slope[term[i]!]! += rest;
    }
  }
  return sum;
}

const _slope = new Float64Array(4);
/** Volume of a chamber for some amplitudes, ml. */
export const volumeAt = (polynomial: ArrayLike<number>, a: ArrayLike<number>) => read(polynomial, a, _slope);

/** How far each movement goes: beyond, the walls would cross. */
const FARTHEST = 2.4;
/** The longest step of a round. The polynomials are nearly straight only nearby: a longer one can end anywhere. */
const STRIDE = 0.8;
const within = (x: number, most: number) => Math.min(most, Math.max(-most, x));

const _rows = [0, 1, 2, 3].map(() => new Float64Array(5));

/**
 * The amplitudes that give the four chambers some volumes, or come as near as
 * the heart can, by Newton's method. `a` holds a first guess (the amplitudes
 * of the frame before, or zero) and receives the result.
 */
export function amplitudesFor(volumes: readonly ArrayLike<number>[], target: ArrayLike<number>, a: Float64Array, rounds = 16): Float64Array {
  for (let round = 0; round < rounds; round++) {
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      const row = _rows[i]!;
      const missing = target[i]! - read(volumes[i]!, a, _slope);
      if (Math.abs(a[i]!) >= FARTHEST && missing * a[i]! > 0) {
        // This chamber can do no more: the others go on without it.
        row.fill(0);
        row[i] = 1;
        continue;
      }
      row.set(_slope);
      row[4] = missing;
      worst = Math.max(worst, Math.abs(missing));
    }
    if (worst < 1e-3) break;
    // A chamber depends most on its own movement, so the diagonal is never small.
    for (let i = 0; i < 4; i++) {
      const pivot = _rows[i]!;
      for (let r = 0; r < 4; r++) {
        if (r === i) continue;
        const f = _rows[r]![i]! / pivot[i]!;
        for (let c = i; c < 5; c++) _rows[r]![c]! -= f * pivot[c]!;
      }
    }
    for (let i = 0; i < 4; i++) a[i] = within(a[i]! + within(_rows[i]![4]! / _rows[i]![i]!, STRIDE), FARTHEST);
  }
  return a;
}
