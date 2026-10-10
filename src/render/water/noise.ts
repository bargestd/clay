// Wave noise for the ocean, ported from the gpuocean project (src/noise.js): the same maths, returning half-float
// texel data instead of WebGPU textures. Runs in the water worker (water.worker.ts).
//
// Gravity-wave noise set. R: height, G: horizontal displacement, B: dh/dx, A: dh/dy.
// For η = A cos(kx − ωt) travelling +x, the particle displacement is −A sin(kx − ωt), so G is the NEGATED x-cumsum of
// height (a positive cumsum would sharpen troughs, not crests). Height is band-passed along the travel axis: the cumsum
// has 1/k gain, so without a band-pass tile-sized components would dominate the displacement.
//
// Built in the frequency domain, which makes the band orientation a free parameter with exact tiling: the transfer is
// evaluated at frequencies rotated by the variant's angle, and the displacement cumsum divides by 1 − e^{−iω} along the
// rotated travel axis. Five independent variants (0, ±5, ±10 degrees) feed the wave field's five scrolled copies. Many
// distinct orientations also mask the tile repetition.
import { toHalf } from '../../gen/terrainMaps';

const VARIANT_ANGLES = [-10, -5, 0, 5, 10].map((a) => (a * Math.PI) / 180);
const VARIANT_SEEDS = [23456, 45678, 12345, 34567, 56789];

export interface NoiseTexels {
  /** RGBA half floats, row-major */
  texels: Uint16Array;
}

export interface GravityNoise {
  size: number;
  /** one texture per scrolled copy */
  variants: Uint16Array[];
  /** dominant waves per tile along the travel axis (spectral moment) */
  wavesPerTile: number;
  /** ∂D/∂u = h * dispGradPerTexel * size (the displacement is the cumsum of the height) */
  dispGradPerTexel: number;
  /** E[hx² + hy²] per texel of the unit-variance height: the slope variance a layer loses when it is filtered out */
  slopeVar: number;
}

export interface CapillaryNoise {
  size: number;
  texels: Uint16Array;
  wavesPerTile: number;
  slopeVar: number;
}

interface Channels { h: Float32Array; d: Float32Array; sigmaD: number }

export function gravityNoiseSet(size = 256): GravityNoise {
  const variants = VARIANT_ANGLES.map((angle, i) => gravityChannels(size, VARIANT_SEEDS[i], angle));
  // one dispGradPerTexel serves all variants, so every d channel divides by the SAME sigma (the straight variant's);
  // the ~1% per-variant variance difference is harmless, a mismatched gradient scale is not
  const center = VARIANT_ANGLES.indexOf(0);
  const sigmaD = variants[center].sigmaD;
  const out: Uint16Array[] = [];
  for (const v of variants) {
    for (let i = 0; i < v.d.length; i++) v.d[i] /= -sigmaD;
    const [hx, hy] = gradients(v.h, size);
    out.push(packTexels(size, v.h, v.d, hx, hy));
  }
  const [hx0, hy0] = gradients(variants[center].h, size);
  return {
    size, variants: out,
    wavesPerTile: wavesPerTile(variants[center].h, hx0, size),
    dispGradPerTexel: -1 / sigmaD,
    slopeVar: meanSq(hx0) + meanSq(hy0),
  };
}

function gravityChannels(size: number, seed: number, angle: number): Channels {
  const sigmaAlong = 3, sigmaAlongWide = 9, sigmaCross = 14;
  const random = mulberry32(seed);
  const n = size * size;
  const re = new Float64Array(n), im = new Float64Array(n);
  re.set(randomArray(random, n));
  fft2d(re, im, size, false);

  const ca = Math.cos(angle), sa = Math.sin(angle);
  const dRe = new Float64Array(n), dIm = new Float64Array(n);
  for (let ky = 0; ky < size; ky++) {
    const wy = (2 * Math.PI * (ky > size / 2 ? ky - size : ky)) / size;
    for (let kx = 0; kx < size; kx++) {
      const i = ky * size + kx;
      const wx = (2 * Math.PI * (kx > size / 2 ? kx - size : kx)) / size;
      const wAlong = wx * ca + wy * sa, wCross = -wx * sa + wy * ca;
      const g = (comboTransferAt(sigmaAlong, wAlong) - comboTransferAt(sigmaAlongWide, wAlong)) * comboTransferAt(sigmaCross, wCross);
      const hr = re[i] * g, hi = im[i] * g;
      re[i] = hr;
      im[i] = hi;
      // cumsum along the travel axis; the band-pass vanishes quadratically at wAlong = 0, so the 1/w pole is harmless
      // away from exact zero
      const ar = 1 - Math.cos(wAlong), ai = Math.sin(wAlong);
      const m = ar * ar + ai * ai;
      if (m > 1e-12) {
        dRe[i] = (hr * ar + hi * ai) / m;
        dIm[i] = (hi * ar - hr * ai) / m;
      } else {
        re[i] = 0;
        im[i] = 0;
      }
    }
  }
  fft2d(re, im, size, true);
  fft2d(dRe, dIm, size, true);

  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = re[i];
  const sigmaH = Math.sqrt(meanSq(h));
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    h[i] /= sigmaH;
    d[i] = dRe[i] / sigmaH;
  }
  return { h, d, sigmaD: Math.sqrt(meanSq(d)) };
}

/** Isotropic band-passed noise for capillary ripples (normal perturbation only). R: height, B: dh/dx, A: dh/dy. */
export function capillaryNoise(size = 256, seed = 54321): CapillaryNoise {
  const random = mulberry32(seed);
  const h = bandpass2D(randomArray(random, size * size), size, 2, 6);
  const [hx, hy] = gradients(h, size);
  return { size, texels: packTexels(size, h, null, hx, hy), wavesPerTile: wavesPerTile(h, hx, size), slopeVar: meanSq(hx) + meanSq(hy) };
}

function bandpass2D(src: Float32Array, size: number, sigmaSmall: number, sigmaLarge: number): Float32Array {
  const a = smoothAxisX(src, size, sigmaSmall);
  smoothAxisYInPlace(a, size, sigmaSmall);
  const b = smoothAxisX(src, size, sigmaLarge);
  smoothAxisYInPlace(b, size, sigmaLarge);
  for (let i = 0; i < a.length; i++) a[i] -= b[i];
  const sigma = Math.sqrt(meanSq(a));
  for (let i = 0; i < a.length; i++) a[i] /= sigma;
  return a;
}

function randomArray(random: () => number, n: number): Float32Array {
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) data[i] = random() * 2 - 1;
  return data;
}

function meanSq(a: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * a[i];
  return s / a.length;
}

function gradients(h: Float32Array, size: number): [Float32Array, Float32Array] {
  const n = size * size;
  const hx = new Float32Array(n), hy = new Float32Array(n);
  for (let y = 0; y < size; y++) {
    const up = ((y + size - 1) % size) * size, down = ((y + 1) % size) * size, row = y * size;
    for (let x = 0; x < size; x++) {
      const left = row + ((x + size - 1) % size), right = row + ((x + 1) % size);
      hx[row + x] = (h[right] - h[left]) * 0.5;
      hy[row + x] = (h[down + x] - h[up + x]) * 0.5;
    }
  }
  return [hx, hy];
}

/** Dominant wavenumber from the spectral moment: k_rms = sqrt(E[h_x²] / E[h²]) */
function wavesPerTile(h: Float32Array, hx: Float32Array, size: number): number {
  return (size * Math.sqrt(meanSq(hx) / meanSq(h))) / (2 * Math.PI);
}

function packTexels(size: number, r: Float32Array, g: Float32Array | null, b: Float32Array, a: Float32Array): Uint16Array {
  const n = size * size;
  const data = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    data[i * 4] = toHalf(r[i]);
    data[i * 4 + 1] = g ? toHalf(g[i]) : 0;
    data[i * 4 + 2] = toHalf(b[i]);
    data[i * 4 + 3] = toHalf(a[i]);
  }
  return data;
}

// Weights 5a^|k| − 4a^(2|k|) + a^(3|k|): with f(x) = a^(3x) − 4a^(2x) + 5a^x, f'(0) = f'''(0) = 0, so f(−|x|)
// approximates a Gaussian using three one-pole filters.
function comboSmoothLine(line: Float32Array, out: Float32Array, sigma: number, tmp: Float32Array): void {
  const a = Math.exp(-1 / sigma);
  const decays = [a, a * a, a * a * a], coeffs = [5, -4, 1];
  const n = line.length;
  out.fill(0);
  let gain = 0;
  for (let k = 0; k < 3; k++) {
    const decay = decays[k], coeff = coeffs[k];
    gain += (coeff * (1 + decay)) / (1 - decay);
    let s = 0;
    for (let i = 0; i < n; i++) s = s * decay + line[i];
    for (let i = 0; i < n; i++) {
      s = s * decay + line[i];
      tmp[i] = s;
    }
    s = 0;
    for (let i = n - 1; i >= 0; i--) s = s * decay + line[i];
    for (let i = n - 1; i >= 0; i--) {
      s = s * decay + line[i];
      tmp[i] += s;
    }
    for (let i = 0; i < n; i++) out[i] += coeff * (tmp[i] - line[i]);
  }
  for (let i = 0; i < n; i++) out[i] /= gain;
}

function smoothAxisX(src: Float32Array, size: number, sigma: number): Float32Array {
  const dst = new Float32Array(src.length);
  const line = new Float32Array(size), out = new Float32Array(size), tmp = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    const off = y * size;
    line.set(src.subarray(off, off + size));
    comboSmoothLine(line, out, sigma, tmp);
    dst.set(out, off);
  }
  return dst;
}

function smoothAxisYInPlace(data: Float32Array, size: number, sigma: number): void {
  const line = new Float32Array(size), out = new Float32Array(size), tmp = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) line[y] = data[y * size + x];
    comboSmoothLine(line, out, sigma, tmp);
    for (let y = 0; y < size; y++) data[y * size + x] = out[y];
  }
}

/** Analytic DTFT of the (infinite two-sided) combo kernel at frequency w; the circular kernel differs by the wrapped
 *  tail, negligible for sigma << size */
function comboTransferAt(sigma: number, w: number): number {
  const a = Math.exp(-1 / sigma), cw = Math.cos(w);
  const coeffs = [5, -4, 1];
  let num = 0, gain = 0;
  for (let k = 0; k < 3; k++) {
    const d = a ** (k + 1);
    num += (coeffs[k] * (1 - d * d)) / (1 - 2 * d * cw + d * d);
    gain += (coeffs[k] * (1 + d)) / (1 - d);
  }
  return num / gain;
}

function fft1d(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len >> 1; j++) {
        const a = i + j, b = a + (len >> 1);
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

function fft2d(re: Float64Array, im: Float64Array, size: number, inverse: boolean): void {
  const lr = new Float64Array(size), li = new Float64Array(size);
  for (let y = 0; y < size; y++) {
    const off = y * size;
    lr.set(re.subarray(off, off + size));
    li.set(im.subarray(off, off + size));
    fft1d(lr, li, inverse);
    re.set(lr, off);
    im.set(li, off);
  }
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      lr[y] = re[y * size + x];
      li[y] = im[y * size + x];
    }
    fft1d(lr, li, inverse);
    for (let y = 0; y < size; y++) {
      re[y * size + x] = lr[y];
      im[y * size + x] = li[y];
    }
  }
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
