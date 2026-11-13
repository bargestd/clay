// The rivers' waves: one tiling field of water waves, made once at load, that the water's shader lays down at several
// sizes. A random sea of waves from a tile's fifth down to a few texels (each octave as steep as the last, as wind
// waves are), every wave pinched toward its crest (Gerstner's: sharp crests, broad troughs; a sum of plain sines reads
// as jelly). Stored as slopes with the mip chain made here: each level keeps the mean slope of its texels and, beside
// it, how much the slopes it averaged away varied. Far water so keeps the light its ripples scatter (the sun's long
// glitter road, a blurred mirror) after the ripples themselves are too small to see.
// Texels: RG the slope along x and z (unit RMS), B the height (unit RMS), A the deviation of the slopes lost.
import * as THREE from 'three';

/** in-place radix-2 FFT of n complex numbers (n a power of two) */
function fft(re: Float64Array, im: Float64Array, n: number): void {
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** a 2D transform of an N x N complex field; the real part of the result */
function synth(re: Float64Array, im: Float64Array, N: number): Float64Array {
  const r = new Float64Array(N), i = new Float64Array(N);
  for (let y = 0; y < N; y++) {
    const row = y * N;
    r.set(re.subarray(row, row + N)); i.set(im.subarray(row, row + N));
    fft(r, i, N);
    re.set(r, row); im.set(i, row);
  }
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) { r[y] = re[y * N + x]; i[y] = im[y * N + x]; }
    fft(r, i, N);
    for (let y = 0; y < N; y++) re[y * N + x] = r[y];
  }
  return re;
}

export function waveTexture(): THREE.DataTexture {
  const N = 512, M = N * N;
  // (a fixed seed: the same water every load)
  let seed = 0x9e3779b9;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hr = new Float64Array(M), hi = new Float64Array(M), xr = new Float64Array(M), xi = new Float64Array(M), yr = new Float64Array(M), yi = new Float64Array(M);
  for (let ky = -N / 2; ky < N / 2; ky++) for (let kx = -N / 2; kx < N / 2; kx++) {
    const k = Math.hypot(kx, ky);
    if (k < 2 || k > N / 2 - 2) continue;
    // heights fall as k^-2: every octave of waves equally steep. None longer than a fifth of the tile (it would
    // show the tile), none under five texels (they would alias)
    const amp = Math.pow(k, -2) * (1 - Math.exp(-Math.pow(k / 5, 4))) * Math.exp(-Math.pow(k / 95, 4));
    const u = Math.sqrt(-2 * Math.log(1 - rnd())) * amp, ph = rnd() * 2 * Math.PI;
    const a = u * Math.cos(ph), b = u * Math.sin(ph), o = ((ky + N) % N) * N + ((kx + N) % N);
    hr[o] = a; hi[o] = b;
    // (the sideways shift that pinches a wave toward its crest: -i k/|k| times the height)
    xr[o] = (b * kx) / k; xi[o] = (-a * kx) / k;
    yr[o] = (b * ky) / k; yi[o] = (-a * ky) / k;
  }
  const h = synth(hr, hi, N), dx = synth(xr, xi, N), dy = synth(yr, yi, N);
  const at = (f: Float64Array, x: number, y: number): number => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, i0 = i & (N - 1), i1 = (i + 1) & (N - 1), j0 = (j & (N - 1)) * N, j1 = ((j + 1) & (N - 1)) * N;
    return (f[j0 + i0] * (1 - fx) + f[j0 + i1] * fx) * (1 - fy) + (f[j1 + i0] * (1 - fx) + f[j1 + i1] * fx) * fy;
  };
  // how far to pinch: until the surface is about to fold at its sharpest crests
  let g2 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = dx[j * N + ((i + 1) & (N - 1))] - dx[j * N + i]; g2 += d * d; }
  const lam = 0.22 / Math.sqrt(g2 / M);
  const pinched = (sign: number): { out: Float64Array; skew: number } => {
    const out = new Float64Array(M);
    let m2 = 0, m3 = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      // (the point of the still surface that the pinch carried to this texel)
      let x = i, y = j;
      for (let it = 0; it < 4; it++) { const ox = at(dx, x, y), oy = at(dy, x, y); x = i + sign * lam * ox; y = j + sign * lam * oy; }
      const v = at(h, x, y);
      out[j * N + i] = v; m2 += v * v; m3 += v * v * v;
    }
    return { out, skew: m3 / M / Math.pow(m2 / M, 1.5) };
  };
  // (the sign that sharpens crests, not troughs, depends on the transform's convention: the one whose heights skew up)
  let p = pinched(1);
  if (p.skew < 0) p = pinched(-1);
  const hc = p.out;
  // slopes, and everything to unit RMS
  const sx = new Float32Array(M), sz = new Float32Array(M);
  let s2 = 0, h2 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    sx[k] = hc[j * N + ((i + 1) & (N - 1))] - hc[j * N + ((i - 1) & (N - 1))];
    sz[k] = hc[((j + 1) & (N - 1)) * N + i] - hc[((j - 1) & (N - 1)) * N + i];
    s2 += sx[k] * sx[k] + sz[k] * sz[k]; h2 += hc[k] * hc[k];
  }
  const ks = 1 / Math.sqrt(s2 / (2 * M)), kh = 1 / Math.sqrt(h2 / M);
  let lvl = new Float32Array(M * 4);
  for (let k = 0; k < M; k++) { lvl[k * 4] = sx[k] * ks; lvl[k * 4 + 1] = sz[k] * ks; lvl[k * 4 + 2] = hc[k] * kh; lvl[k * 4 + 3] = 0; }
  // the mip chain: mean slopes, and the variance of the slopes each level has averaged away (kept as its root)
  const half = (a: Float32Array): Uint16Array => { const o = new Uint16Array(a.length); for (let k = 0; k < a.length; k++) o[k] = THREE.DataUtils.toHalfFloat(a[k]); return o; };
  const mips: { data: Uint16Array; width: number; height: number }[] = [{ data: half(lvl), width: N, height: N }];
  for (let n = N; n > 1; n >>= 1) {
    const m = n >> 1, nxt = new Float32Array(m * m * 4);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      let ax = 0, az = 0, ah = 0, e = 0;
      for (let q = 0; q < 4; q++) {
        const k = ((j * 2 + (q >> 1)) * n + i * 2 + (q & 1)) * 4, x = lvl[k], z = lvl[k + 1], d = lvl[k + 3];
        ax += x; az += z; ah += lvl[k + 2]; e += d * d + 0.5 * (x * x + z * z);
      }
      ax /= 4; az /= 4;
      const o = (j * m + i) * 4;
      nxt[o] = ax; nxt[o + 1] = az; nxt[o + 2] = ah / 4; nxt[o + 3] = Math.sqrt(Math.max(0, e / 4 - 0.5 * (ax * ax + az * az)));
    }
    mips.push({ data: half(nxt), width: m, height: m });
    lvl = nxt;
  }
  const t = new THREE.DataTexture(mips[0].data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mipmaps = mips as unknown as THREE.DataTexture['mipmaps'];
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  // (seen at a grazing angle nearly always: without it the far water's ripples are averaged away along the view too)
  t.anisotropy = 8;
  t.needsUpdate = true;
  t.name = 'river-waves';
  return t;
}
