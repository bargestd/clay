// Lookup textures for the road wear shader (src/render/roadMaterial.ts), built once at load when Quality.roadWear is
// on. A fetch from a small texture replaces dozens of instructions of hashing per pixel (perf-gpu): the shader's value
// noises cost four integer hashes and an interpolation each and there are twenty to thirty of them a pixel; the
// exposed aggregate was a search of nine cells.
//   wearNoiseTexture   RGBA8, 256 x 256: four independent smooth value noises, 64 cells a side (four texels a cell), tiling
//   grainTexture       RGBA8, 512 x 512: 64 x 64 stones a tile: rg = the way to the stone's middle (cells, +-1.5),
//                      b = 0 in the binder between stones .. 1 on a stone, a = the stone's own number
// Both repeat, are read with textureLod(.., 0) (no derivatives inside the shader's branches) and need no moving-origin
// term as long as the shader's frequencies keep whole tiles in 512 m: 8 f whole for the noise (see `wn`), and the
// grain's 9 / 8 tiles a metre.
import * as THREE from 'three';
import { hash32 } from '../core/hash';

export const NOISE_CELLS = 64;
const NOISE_SUB = 4;
export const GRAIN_STONES = 64;
const GRAIN_SUB = 8;

const rnd = (i: number, j: number, salt: number) => hash32((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(salt, 83492791)) >>> 0) / 4294967296;

function repeating(tex: THREE.DataTexture): THREE.DataTexture {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** made once and shared (the road materials, each of which asked for its own before 10 Dec 2026 while main.ts counted
 *  one; the modelled track, src/rail/track.ts) */
let noiseShared: THREE.DataTexture | null = null;
export function wearNoiseTexture(): THREE.DataTexture {
  return noiseShared ??= makeWearNoise();
}

function makeWearNoise(): THREE.DataTexture {
  const N = NOISE_CELLS, S = NOISE_SUB, W = N * S;
  const data = new Uint8Array(W * W * 4);
  const lat = new Float32Array(N * N);
  for (let ch = 0; ch < 4; ch++) {                          // four independent noises, one a channel
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) lat[j * N + i] = rnd(i, j, 11 + ch);
    for (let y = 0; y < W; y++) {
      // a texel's centre in cells; the lattice value sits at the cell's corner
      const cy = (y + 0.5) / S, j = Math.floor(cy), fy0 = cy - j, fy = fy0 * fy0 * (3 - 2 * fy0), j1 = (j + 1) % N;
      for (let x = 0; x < W; x++) {
        const cx = (x + 0.5) / S, i = Math.floor(cx), fx0 = cx - i, fx = fx0 * fx0 * (3 - 2 * fx0), i1 = (i + 1) % N;
        const v = (lat[j * N + i] * (1 - fx) + lat[j * N + i1] * fx) * (1 - fy) + (lat[j1 * N + i] * (1 - fx) + lat[j1 * N + i1] * fx) * fy;
        data[(y * W + x) * 4 + ch] = Math.round(v * 255);
      }
    }
  }
  return repeating(new THREE.DataTexture(data, W, W, THREE.RGBAFormat, THREE.UnsignedByteType));
}

export function grainTexture(): THREE.DataTexture {
  const N = GRAIN_STONES, S = GRAIN_SUB, W = N * S;
  const px = new Float32Array(N * N), py = new Float32Array(N * N), id = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { px[j * N + i] = rnd(i, j, 2); py[j * N + i] = rnd(i, j, 3); id[j * N + i] = rnd(i, j, 4); }
  const data = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) {
    const cy = (y + 0.5) / S, j = Math.floor(cy), fy = cy - j;
    for (let x = 0; x < W; x++) {
      const cx = (x + 0.5) / S, i = Math.floor(cx), fx = cx - i;
      let d1 = 64, d2 = 64, mx = 0, my = 0, sid = 0;
      for (let b = -1; b <= 1; b++) {
        const jj = (j + b + N) % N;
        for (let a = -1; a <= 1; a++) {
          const c = jj * N + ((i + a + N) % N);
          const vx = a + px[c] - fx, vy = b + py[c] - fy, d = vx * vx + vy * vy;
          if (d < d1) { d2 = d1; d1 = d; mx = vx; my = vy; sid = id[c]; } else if (d < d2) d2 = d;
        }
      }
      const e = Math.min(1, Math.max(0, (Math.sqrt(d2) - Math.sqrt(d1)) / 0.2)), stone = e * e * (3 - 2 * e), o = (y * W + x) * 4;
      data[o] = Math.round(Math.min(1, Math.max(0, mx / 3 + 0.5)) * 255);
      data[o + 1] = Math.round(Math.min(1, Math.max(0, my / 3 + 0.5)) * 255);
      data[o + 2] = Math.round(stone * 255);
      data[o + 3] = Math.round(sid * 255);
    }
  }
  const tex = new THREE.DataTexture(data, W, W, THREE.RGBAFormat, THREE.UnsignedByteType);
  return repeating(tex);
}

/** GPU bytes of the two textures */
/** the smooth noise alone (Quality.groundDetail with road wear off) */
export const NOISE_TEX_BYTES = (NOISE_CELLS * NOISE_SUB) ** 2 * 4;
export const WEAR_TEX_BYTES = (NOISE_CELLS * NOISE_SUB) ** 2 * 4 + (GRAIN_STONES * GRAIN_SUB) ** 2 * 4;
