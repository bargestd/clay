/**
 * Self-contained 2D noise field: classic Perlin + a simplex-style gradient
 * noise, plus FBM and Ridged fractal accumulators. No external deps so the
 * editor stays portable. Seedable via a permutation table.
 */
import { mulberry32 } from './prng';

export type NoiseType = 'perlin' | 'simplex' | 'fbm' | 'ridged';

const grad2 = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

export class Noise2D {
  private perm = new Uint8Array(512);

  constructor(seed = 1337) {
    const rng = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    // Fisher-Yates shuffle with seeded rng
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  private fade(t: number) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private gradDot(hash: number, x: number, y: number) {
    const g = grad2[hash & 7];
    return g[0] * x + g[1] * y;
  }

  /** Perlin noise in roughly [-1, 1]. */
  perlin(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this.fade(xf);
    const v = this.fade(yf);
    const p = this.perm;
    const aa = p[p[X] + Y];
    const ab = p[p[X] + Y + 1];
    const ba = p[p[X + 1] + Y];
    const bb = p[p[X + 1] + Y + 1];
    const x1 = lerp(this.gradDot(aa, xf, yf), this.gradDot(ba, xf - 1, yf), u);
    const x2 = lerp(this.gradDot(ab, xf, yf - 1), this.gradDot(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v);
  }

  /** Simplex-style gradient noise (skewed lattice). Range ~[-1, 1]. */
  simplex(xin: number, yin: number): number {
    const F2 = 0.5 * (Math.sqrt(3) - 1);
    const G2 = (3 - Math.sqrt(3)) / 6;
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t);
    const y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;
    const p = this.perm;
    let n = 0;
    const corners = [
      [x0, y0, p[ii + p[jj]]],
      [x1, y1, p[ii + i1 + p[jj + j1]]],
      [x2, y2, p[ii + 1 + p[jj + 1]]],
    ];
    for (const [cx, cy, h] of corners) {
      let tt = 0.5 - cx * cx - cy * cy;
      if (tt > 0) {
        tt *= tt;
        n += tt * tt * this.gradDot(h, cx, cy);
      }
    }
    return 70 * n;
  }

  /** Fractal Brownian Motion built on the given base noise. Range ~[-1, 1]. */
  fbm(x: number, y: number, octaves = 5, lacunarity = 2, gain = 0.5, base: NoiseType = 'perlin'): number {
    let amp = 0.5;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    const fn = base === 'simplex' ? this.simplex.bind(this) : this.perlin.bind(this);
    for (let o = 0; o < octaves; o++) {
      sum += amp * fn(x * freq, y * freq);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  /** Ridged multifractal — sharp mountain ridges. Range ~[0, 1]. */
  ridged(x: number, y: number, octaves = 5, lacunarity = 2, gain = 0.5): number {
    let amp = 0.5;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const n = 1 - Math.abs(this.perlin(x * freq, y * freq));
      sum += amp * n * n;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
