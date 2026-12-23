/** Repeatable irregularities, for the outline and the lobules of the fat. */

function hash(i: number, j: number, k: number, seed: number): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683) + Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** Soft noise, −1 to 1. */
export function noise(x: number, y: number, z: number, seed = 0): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  let sum = 0;
  for (let c = 0; c < 8; c++) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
    sum += hash(i + a, j + b, k + d, seed) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
  }
  return 2 * sum - 1;
}

/** Distance to the nearest of some points scattered one per unit cell, 0 to about 1. */
export function lobules(x: number, y: number, z: number, seed = 7): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let best = Infinity;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (let c = k - 1; c <= k + 1; c++) {
        const dx = a + hash(a, b, c, seed) - x;
        const dy = b + hash(a, b, c, seed + 1) - y;
        const dz = c + hash(a, b, c, seed + 2) - z;
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
      }
  return Math.sqrt(best);
}

/** A repeatable sequence of numbers from 0 to 1. */
export function sequence(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
