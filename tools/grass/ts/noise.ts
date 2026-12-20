// The blades' noise as a texture (src/render/grass.ts uGNoise), made once in the grass worker: a lookup in the vertex
// shader in place of the hashing per vertex (the blades are bound by their vertices). 256 x 256 RGBA, repeating every
// 64 m of the world: red and green value noise eight cells across (8 m: the varieties' patches' warp), blue sixty-four
// (1 m: tufts), alpha twenty (3.2 m: mounds); each cell's corners hashed on the cell's place mod its count, so the
// texture tiles without a seam, eased to the second derivative.
export const NOISE_SIZE = 256;
/** metres one repeat of the texture covers */
export const NOISE_SPAN = 64;

function hash(i: number, j: number, seed: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function channel(out: Uint8Array, c: number, cells: number, seed: number): void {
  const N = NOISE_SIZE;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * cells, fy = (y / N) * cells, i = Math.floor(fx), j = Math.floor(fy);
      const u = fx - i, v = fy - j, su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
      const a = hash(i % cells, j % cells, seed), b = hash((i + 1) % cells, j % cells, seed);
      const cc = hash(i % cells, (j + 1) % cells, seed), d = hash((i + 1) % cells, (j + 1) % cells, seed);
      const val = a + (b - a) * su + (cc - a) * sv + (a - b - cc + d) * su * sv;
      out[(y * N + x) * 4 + c] = Math.round(val * 255);
    }
  }
}

export function grassNoiseTexture(): Uint8Array {
  const out = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  channel(out, 0, 8, 11);
  channel(out, 1, 8, 23);
  channel(out, 2, 64, 37);
  channel(out, 3, 20, 53);
  return out;
}
