// Textures made once at load, on the CPU, small and tiling: noise for the water's streaks, foam and mist; the slope of
// fine ripples for the pool; a caustic network (rays through a rippled surface, gathered on the floor); and the plaza's
// surfaces (paving, the pool's mosaic, granite). Nothing here runs again after load.
import * as THREE from 'three';

const hash = (x: number, y: number, s: number): number => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** tiling value noise with period p cells */
function vnoise(x: number, y: number, p: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const w = (i: number) => ((i % p) + p) % p;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(u: number, v: number, base: number, oct: number, s: number): number {
  let n = 0, amp = 0.5, f = base, tot = 0;
  for (let o = 0; o < oct; o++) { n += amp * vnoise(u * f, v * f, f, s + o * 13); tot += amp; amp *= 0.5; f *= 2; }
  return n / tot;
}

function dataTex(data: Uint8Array, size: number, format: THREE.PixelFormat, mips = true): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, format, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.needsUpdate = true;
  return t;
}

/** RG noise, 256 px tiling: two independent fbm fields */
export function noiseTexture(): THREE.DataTexture {
  const N = 256, out = new Uint8Array(N * N * 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, k = (j * N + i) * 2;
    out[k] = Math.round(fbm(u, v, 4, 5, 1) * 255);
    out[k + 1] = Math.round(fbm(u, v, 8, 4, 7) * 255);
  }
  return dataTex(out, N, THREE.RGFormat);
}

/** a height field of small wind ripples, periodic, as the sum of waves with whole numbers of cycles across the tile */
function rippleField(N: number, seed: number): { h: Float32Array; gx: Float32Array; gy: Float32Array } {
  const waves: { kx: number; ky: number; a: number; ph: number }[] = [];
  for (let w = 0; w < 28; w++) {
    const ang = hash(w, 1, seed) * Math.PI * 2, f = 2 + Math.floor(hash(w, 2, seed) * 9);
    const kx = Math.round(Math.cos(ang) * f), ky = Math.round(Math.sin(ang) * f);
    if (!kx && !ky) continue;
    waves.push({ kx, ky, a: 1 / Math.hypot(kx, ky), ph: hash(w, 3, seed) * Math.PI * 2 });
  }
  const h = new Float32Array(N * N), gx = new Float32Array(N * N), gy = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i / N) * Math.PI * 2, v = (j / N) * Math.PI * 2;
    let s = 0, dx = 0, dy = 0;
    for (const w of waves) {
      const t = w.kx * u + w.ky * v + w.ph;
      s += w.a * Math.sin(t);
      dx += w.a * w.kx * Math.cos(t);
      dy += w.a * w.ky * Math.cos(t);
    }
    const k = j * N + i;
    h[k] = s; gx[k] = dx; gy[k] = dy;
  }
  return { h, gx, gy };
}

/** the slope of fine ripples (RG: x and z of the normal's tilt, 0.5 = flat), 256 px tiling */
export function rippleNormalTexture(): THREE.DataTexture {
  const N = 256, { gx, gy } = rippleField(N, 3), out = new Uint8Array(N * N * 2);
  let m = 0;
  for (let k = 0; k < N * N; k++) m = Math.max(m, Math.abs(gx[k]), Math.abs(gy[k]));
  for (let k = 0; k < N * N; k++) {
    out[k * 2] = Math.round((0.5 - 0.5 * gx[k] / m) * 255);
    out[k * 2 + 1] = Math.round((0.5 - 0.5 * gy[k] / m) * 255);
  }
  return dataTex(out, N, THREE.RGFormat);
}

/** caustics: rays straight down through the rippled surface, bent by its slope, counted where they land on a floor;
 *  the bright net where they crowd together and the dark cells between (R, 256 px tiling) */
export function causticTexture(): THREE.DataTexture {
  const N = 256, SS = 3, M = N * SS, { gx, gy } = rippleField(N, 11);
  const acc = new Float32Array(N * N);
  const depth = 1.6;
  const sample = (a: Float32Array, x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, w = (n: number) => ((n % N) + N) % N;
    return (a[w(j) * N + w(i)] * (1 - fx) + a[w(j) * N + w(i + 1)] * fx) * (1 - fy) + (a[w(j + 1) * N + w(i)] * (1 - fx) + a[w(j + 1) * N + w(i + 1)] * fx) * fy;
  };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = i / SS, y = j / SS;
    const tx = x - sample(gx, x, y) * depth, ty = y - sample(gy, x, y) * depth;
    const ii = Math.floor(tx), jj = Math.floor(ty), fx = tx - ii, fy = ty - jj, w = (n: number) => ((n % N) + N) % N;
    acc[w(jj) * N + w(ii)] += (1 - fx) * (1 - fy);
    acc[w(jj) * N + w(ii + 1)] += fx * (1 - fy);
    acc[w(jj + 1) * N + w(ii)] += (1 - fx) * fy;
    acc[w(jj + 1) * N + w(ii + 1)] += fx * fy;
  }
  const mean = (SS * SS);
  const out = new Uint8Array(N * N);
  for (let k = 0; k < N * N; k++) out[k] = Math.round(Math.min(1, Math.pow(acc[k] / mean / 4, 1.1)) * 255);
  return dataTex(out, N, THREE.RedFormat);
}

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, n: number) => void, srgb: boolean, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** speckle over a canvas: per-pixel noise of an amount */
function speckle(g: CanvasRenderingContext2D, n: number, amt: number, seed: number): void {
  const img = g.getImageData(0, 0, n, n), d = img.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4, s = (hash(i, j, seed) - 0.5) * amt + (fbm(i / n, j / n, 8, 3, seed) - 0.5) * amt * 1.2;
    d[k] = Math.max(0, Math.min(255, d[k] * (1 + s))); d[k + 1] = Math.max(0, Math.min(255, d[k + 1] * (1 + s))); d[k + 2] = Math.max(0, Math.min(255, d[k + 2] * (1 + s)));
  }
  g.putImageData(img, 0, 0);
}

/** plaza paving: pale stone slabs in courses, grout lines, each slab its own tone; 1 m a tile of 1024 px holds 2 x 2 m */
export function pavingTextures(base = '#b4aa9b', grout = '#7d756b'): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const slabs: [number, number, number, number, number][] = [];
  const map = canvasTex(1024, (g, n) => {
    g.fillStyle = grout; g.fillRect(0, 0, n, n);
    const rows = 4, h = n / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * h * 0.75;
      for (let x = -off; x < n; x += h * 1.5) {
        const tone = 0.9 + hash(r, Math.round(x), 5) * 0.18;
        const c = new THREE.Color(base).multiplyScalar(tone);
        g.fillStyle = `#${c.getHexString()}`;
        const gap = 5;
        const x0 = Math.max(0, x + gap), x1 = Math.min(n, x + h * 1.5 - gap);
        g.fillRect(x0, r * h + gap, x1 - x0, h - gap * 2);
        if (x < 0) g.fillRect(n + x + gap, r * h + gap, -x - gap * 2, h - gap * 2);
        slabs.push([x0, r * h, x1 - x0, h, tone]);
      }
    }
    speckle(g, n, 0.16, 21);
  }, true);
  const rough = canvasTex(256, (g, n) => {
    g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, n, n);
    const img = g.getImageData(0, 0, n, n), d = img.data;
    for (let k = 0; k < n * n; k++) { const v = 200 + (hash(k % n, Math.floor(k / n), 9) - 0.5) * 50; d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; }
    g.putImageData(img, 0, 0);
  }, false);
  return { map, rough };
}

/** the pool's mosaic: small glazed tiles, pale blue and white, grout between (2 cm tiles: 0.5 m a 512 px tile) */
export function mosaicTexture(): THREE.CanvasTexture {
  return canvasTex(512, (g, n) => {
    g.fillStyle = '#c9d6d6'; g.fillRect(0, 0, n, n);
    const cells = 25, s = n / cells;
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      const h = hash(i, j, 3);
      const c = h < 0.12 ? new THREE.Color('#e9f1f1') : h < 0.3 ? new THREE.Color('#5fa9bf') : new THREE.Color('#7fc0cf');
      c.multiplyScalar(0.92 + hash(i, j, 4) * 0.14);
      g.fillStyle = `#${c.getHexString()}`;
      g.fillRect(i * s + 1.2, j * s + 1.2, s - 2.4, s - 2.4);
    }
  }, true);
}

/** granite: speckled pale stone for copings and bowls */
export function graniteTexture(base = '#d9d4cb'): THREE.CanvasTexture {
  return canvasTex(512, (g, n) => {
    g.fillStyle = base; g.fillRect(0, 0, n, n);
    const img = g.getImageData(0, 0, n, n), d = img.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 4, h = hash(i, j, 41);
      const dark = h < 0.06 ? 0.55 : h < 0.14 ? 0.8 : 1, warm = h > 0.97 ? 1.08 : 1;
      const f = dark * warm * (0.94 + fbm(i / n, j / n, 6, 3, 2) * 0.12);
      d[k] *= f; d[k + 1] *= f * (h > 0.97 ? 0.96 : 1); d[k + 2] *= f * (h > 0.97 ? 0.92 : 1);
    }
    g.putImageData(img, 0, 0);
  }, true);
}

/** a building's facade: rendered wall with rows of dark windows (for the blocks round the plaza) */
export function facadeTexture(wall: string, glass = '#2c3a44'): THREE.CanvasTexture {
  return canvasTex(256, (g, n) => {
    g.fillStyle = wall; g.fillRect(0, 0, n, n);
    speckle(g, n, 0.08, 77);
    const fl = 4, bays = 4, fh = n / fl, bw = n / bays;
    for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) {
      g.fillStyle = hash(f, b, 8) < 0.15 ? '#5b6a73' : glass;
      g.fillRect(b * bw + bw * 0.18, f * fh + fh * 0.25, bw * 0.64, fh * 0.5);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(b * bw + bw * 0.14, f * fh + fh * 0.75, bw * 0.72, fh * 0.05);
    }
  }, true);
}

/** lawn: green with darker and lighter patches */
export function lawnTexture(): THREE.CanvasTexture {
  return canvasTex(512, (g, n) => {
    const img = g.createImageData(n, n), d = img.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 4, f = fbm(i / n, j / n, 4, 4, 12), h = hash(i, j, 13);
      d[k] = 52 + f * 40 + h * 22; d[k + 1] = 92 + f * 52 + h * 30; d[k + 2] = 34 + f * 18 + h * 10; d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, true);
}

/** ledgestone for a water wall: courses of thin dark stone strips, each its own tone (2 m a 512 px tile) */
export function slateTexture(): THREE.CanvasTexture {
  return canvasTex(512, (g, n) => {
    g.fillStyle = '#2d2c2a'; g.fillRect(0, 0, n, n);
    let y = 0, row = 0;
    while (y < n) {
      const h = 10 + Math.floor(hash(row, 1, 61) * 14);
      let x = -Math.floor(hash(row, 2, 61) * 60);
      let k = 0;
      while (x < n) {
        const w = 40 + Math.floor(hash(row, k, 62) * 110);
        const t = 0.75 + hash(row, k, 63) * 0.5, warm = hash(row, k, 64) < 0.3 ? 1.12 : 1;
        const c = new THREE.Color(0.36 * t * warm, 0.34 * t, 0.31 * t / warm);
        g.fillStyle = `#${c.getHexString()}`;
        g.fillRect(x + 1, y + 1, w - 2, h - 2);
        x += w; k++;
      }
      y += h; row++;
    }
    speckle(g, n, 0.25, 65);
  }, true);
}

/** rock: ridged noise for fractures over a layered base, with the strata running across (R: height for the bump, G:
 *  tone), 512 px tiling */
export function rockTexture(): THREE.DataTexture {
  const N = 512, out = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N;
    let ridge = 0, amp = 0.5, f = 4;
    for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(vnoise(u * f, v * f, f, 30 + o) * 2 - 1); ridge += amp * n * n; amp *= 0.5; f *= 2; }
    const base = fbm(u, v, 3, 5, 41);
    const strata = 0.5 + 0.5 * Math.sin((v * 18 + fbm(u, v, 4, 3, 43) * 3) * Math.PI);
    const h = Math.min(1, Math.max(0, 0.45 * ridge + 0.35 * base + 0.2 * strata));
    const tone = Math.min(1, Math.max(0, 0.35 + 0.5 * base + 0.25 * (strata - 0.5) - 0.3 * Math.max(0, 0.55 - ridge)));
    const k = (j * N + i) * 4;
    out[k] = Math.round(h * 255); out[k + 1] = Math.round(tone * 255); out[k + 2] = Math.round(ridge * 255); out[k + 3] = 255;
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
