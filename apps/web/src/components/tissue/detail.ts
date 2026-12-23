import * as THREE from 'three';

/**
 * The relief of living tissue as two small volumes that repeat in space: soft
 * noise (muscle, vessel walls) and rounded cells (fat lobules). Each texel
 * holds the height and its slope, so that one look-up gives both the shade
 * and the normal, and nothing has to be downloaded.
 */

/** Texels along a side, and cells of the pattern along it. */
const SIDE = 48;
const CELLS = 6;
/** Slopes are stored divided by this, in heights per side of the volume. */
export const SLOPE = 24;

function random(i: number, j: number, k: number, seed: number, cells = CELLS): number {
  const wrap = (x: number) => ((x % cells) + cells) % cells;
  let h = Math.imul(wrap(i) + 1, 374761393) + Math.imul(wrap(j) + 1, 668265263) + Math.imul(wrap(k) + 1, 1440662683) + Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** Slope of the noise at a corner of its lattice: a direction, never along the axes only. */
function slopeAt(i: number, j: number, k: number, cells: number, seed: number, x: number, y: number, z: number): number {
  const turn = 2 * Math.PI * random(i, j, k, seed, cells);
  const up = 2 * random(i, j, k, seed + 1, cells) - 1;
  const flat = Math.sqrt(1 - up * up);
  return flat * Math.cos(turn) * x + flat * Math.sin(turn) * y + up * z;
}

/** Gradient noise, about −1 to 1; coordinates from 0 to 1 along the volume. */
function gradientNoise(x: number, y: number, z: number, cells: number, seed: number): number {
  [x, y, z] = [x * cells, y * cells, z * cells];
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - i, y - j, z - k];
  const [u, v, w] = [ease(fx), ease(fy), ease(fz)];
  let sum = 0;
  for (let c = 0; c < 8; c++) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
    sum += slopeAt(i + a, j + b, k + d, cells, seed, fx - a, fy - b, fz - d) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
  }
  return 1.5 * sum;
}
const softAt = (x: number, y: number, z: number) =>
  0.78 * gradientNoise(x, y, z, CELLS, 11) + 0.38 * gradientNoise(x, y, z, 2 * CELLS, 23);

/** Rounded cells packed together: 1 at the middle of a cell, −1 in the clefts between them. */
function cellsAt(x: number, y: number, z: number): number {
  [x, y, z] = [x * CELLS, y * CELLS, z * CELLS];
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let [first, second] = [9, 9];
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (let c = k - 1; c <= k + 1; c++) {
        const dx = a + random(a, b, c, 2) - x;
        const dy = b + random(a, b, c, 3) - y;
        const dz = c + random(a, b, c, 4) - z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < first) [first, second] = [d, first];
        else if (d < second) second = d;
      }
  const wide = Math.min(1, 1.5 * (second - first));
  return 2 * wide * (2 - wide) - 1;
}

function volume(height: (x: number, y: number, z: number) => number): THREE.Data3DTexture {
  const n = SIDE;
  const h = new Float32Array(n * n * n);
  for (let k = 0, q = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++, q++) h[q] = height(i / n, j / n, k / n);
  const at = (i: number, j: number, k: number) => h[((i + n) % n) + n * ((j + n) % n) + n * n * ((k + n) % n)]!;
  const data = new Uint8Array(4 * n * n * n);
  const byte = (x: number) => Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * x)));
  for (let k = 0, q = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++, q += 4) {
        const slope = n / 2 / SLOPE;
        data[q] = byte(at(i, j, k));
        data[q + 1] = byte((at(i + 1, j, k) - at(i - 1, j, k)) * slope);
        data[q + 2] = byte((at(i, j + 1, k) - at(i, j - 1, k)) * slope);
        data[q + 3] = byte((at(i, j, k + 1) - at(i, j, k - 1)) * slope);
      }
  const texture = new THREE.Data3DTexture(data, n, n, n);
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

let made: { soft: THREE.Data3DTexture; cells: THREE.Data3DTexture } | null = null;
/** Made once, the first time a tissue is drawn. */
export const tissueDetail = () => (made ??= { soft: volume(softAt), cells: volume(cellsAt) });
