// The coastline gpuocean's shore needs, taken from the game's coast field. gpuocean's own (src/coast.js) is one authored
// curve: 1.6 km of mainland as a table by arclength (position and landward normal every 0.8 m), which the shore
// ribbon is drawn along and the swash chain's columns follow, straight beyond its ends, plus an island. Accra's coast is
// 60 km of real waterline, so the table here is a window on it: the zero contour of the coast field (signed distance to
// the smooth waterline, the same field the terrain shapes its beach from) traced both ways from the point nearest the
// camera, and slid along as the camera moves so that arclengths, and with them the film's state, carry over.
import type { CoastGrid } from '../../gen/terrainSampler';
import type { Coast } from './vendor/types';

/** entries and spacing of the table: MAIN_TABLE_N and MAIN_TABLE_STEP in vendor/shaders/ocean.wgsl */
export const TABLE_N = 2048;
export const TABLE_STEP = 0.8;
const CENTRE = (TABLE_N - 1) / 2;
/** the table is slid when the camera's place on it is this far (m of arclength) from its centre */
const SLIDE_AT = 320;

/** signed distance to the waterline (+ on land) at world (x, z), bilinear on the stored texels; NaN where none are */
function dwAt(c: CoastGrid, x: number, z: number): number {
  const fx = (x - c.bounds[0]) / c.res - 0.5, fy = (c.bounds[3] + z) / c.res - 0.5;
  if (!(fx >= 0 && fy >= 0 && fx < c.w - 1 && fy < c.h - 1)) return NaN;
  const i = Math.floor(fx), j = Math.floor(fy), r0 = j * 4, r1 = r0 + 4, rows = c.rows;
  if (i < rows[r0] || i + 1 >= rows[r0 + 1] || i < rows[r1] || i + 1 >= rows[r1 + 1]) return NaN;
  const tx = fx - i, ty = fy - j, a = rows[r0 + 2] + (i - rows[r0]) * 4, b = rows[r1 + 2] + (i - rows[r1]) * 4, d = c.data;
  return (d[a] * (1 - tx) + d[a + 4] * tx) * (1 - ty) + (d[b] * (1 - tx) + d[b + 4] * tx) * ty;
}

export class AccraCoast implements Coast {
  /** gpuocean's island loop: none here, so its 96 chain columns are parked out of sight */
  readonly island: { P: Float32Array; N: Float32Array; step: number };
  /** arclength of the stretch that is real coast (rows of the ribbon outside it are cut): empty when lo > hi */
  readonly range: [number, number] = [1, -1];
  readonly mainTableView: GPUTextureView;
  /** world xz of the local frame the table is handed out in */
  origin: [number, number] = [0, 0];
  /** world position and landward normal per entry */
  private readonly P = new Float64Array(TABLE_N * 2);
  private readonly N = new Float32Array(TABLE_N * 2);
  /** first and last traced entries */
  private k0 = 1;
  private k1 = 0;
  private readonly texture: GPUTexture;
  private readonly texels = new Float32Array(TABLE_N * 4);
  private readonly g = [0, 0];

  constructor(private readonly device: GPUDevice, private readonly grid: CoastGrid | null) {
    const n = 96;
    const P = new Float32Array(n * 2), N = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) {
      const th = (-k / n) * 2 * Math.PI;
      P[k * 2] = 4e6 + Math.cos(th) * 20; P[k * 2 + 1] = 4e6 + Math.sin(th) * 20;
      N[k * 2] = -Math.cos(th); N[k * 2 + 1] = -Math.sin(th);
    }
    this.island = { P, N, step: (2 * Math.PI * 20) / n };
    this.texture = device.createTexture({ size: [TABLE_N, 1], format: 'rgba32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.mainTableView = this.texture.createView();
    this.park();
  }

  get traced(): boolean { return this.k1 >= this.k0; }

  /** gradient of the distance field at world (x, z); false where it is not stored */
  private grad(x: number, z: number): boolean {
    const c = this.grid!, e = 3;
    const gx = dwAt(c, x + e, z) - dwAt(c, x - e, z), gz = dwAt(c, x, z + e) - dwAt(c, x, z - e);
    const l = Math.hypot(gx, gz);
    if (!(l > 1e-6)) return false;
    this.g[0] = gx / l; this.g[1] = gz / l;
    return true;
  }

  /** the point of the waterline nearest world (x, z), if the field reaches it: [x, z] */
  private nearest(x: number, z: number): [number, number] | null {
    const c = this.grid;
    if (!c) return null;
    let px = x, pz = z, d = dwAt(c, px, pz);
    if (Number.isNaN(d)) {
      // beyond the field's band (60 m either side of the waterline): look for it around the camera
      let best = Infinity;
      for (let r = 1; r <= 28 && best === Infinity; r++) {
        const R = r * 32;
        for (let k = 0; k < 8 * r; k++) {
          const a = (k / (8 * r)) * 2 * Math.PI, qx = x + Math.cos(a) * R, qz = z + Math.sin(a) * R, q = Math.abs(dwAt(c, qx, qz));
          if (q < best) { best = q; px = qx; pz = qz; }
        }
      }
      if (best === Infinity) return null;
      d = dwAt(c, px, pz);
    }
    for (let it = 0; it < 12 && Math.abs(d) > 0.02; it++) {
      if (!this.grad(px, pz)) return null;
      px -= this.g[0] * d; pz -= this.g[1] * d;
      d = dwAt(c, px, pz);
      if (Number.isNaN(d)) return null;
    }
    return [px, pz];
  }

  /** continues the trace from entry `k` by one step in direction `dir` (+1 / -1); false at the end of the field */
  private step(k: number, dir: number): boolean {
    const c = this.grid!, P = this.P, N = this.N, o = k * 2, t = (k + dir) * 2;
    // tangent = landward normal rotated -90 degrees (gpuocean's convention: land on the (dz, -dx) side)
    let px = P[o] - N[o + 1] * TABLE_STEP * dir, pz = P[o + 1] + N[o] * TABLE_STEP * dir;
    for (let it = 0; it < 2; it++) {
      const d = dwAt(c, px, pz);
      if (Number.isNaN(d) || !this.grad(px, pz)) return false;
      px -= this.g[0] * d; pz -= this.g[1] * d;
    }
    if (!this.grad(px, pz) || this.g[0] * N[o] + this.g[1] * N[o + 1] < 0.3) return false;      // (a cusp: the coast ends here)
    P[t] = px; P[t + 1] = pz; N[t] = this.g[0]; N[t + 1] = this.g[1];
    return true;
  }

  private extend(): void {
    while (this.k1 < TABLE_N - 1 && this.step(this.k1, 1)) this.k1++;
    while (this.k0 > 0 && this.step(this.k0, -1)) this.k0--;
    this.finish();
  }

  /** entries beyond the traced stretch run straight on (the shader cuts them; the chain's edge columns still read them) */
  private finish(): void {
    const P = this.P, N = this.N;
    for (let k = this.k1 + 1; k < TABLE_N; k++) { const o = k * 2; P[o] = P[o - 2] - N[o - 1] * TABLE_STEP; P[o + 1] = P[o - 1] + N[o - 2] * TABLE_STEP; N[o] = N[o - 2]; N[o + 1] = N[o - 1]; }
    for (let k = this.k0 - 1; k >= 0; k--) { const o = k * 2; P[o] = P[o + 2] + N[o + 3] * TABLE_STEP; P[o + 1] = P[o + 3] - N[o + 2] * TABLE_STEP; N[o] = N[o + 2]; N[o + 1] = N[o + 3]; }
    this.range[0] = (this.k0 - CENTRE) * TABLE_STEP;
    this.range[1] = (this.k1 - CENTRE) * TABLE_STEP;
    this.upload();
  }

  /** no coast near: a straight stretch far away, all of it cut */
  private park(): void {
    for (let k = 0; k < TABLE_N; k++) { this.P[k * 2] = 4e6; this.P[k * 2 + 1] = (k - CENTRE) * TABLE_STEP; this.N[k * 2] = 1; this.N[k * 2 + 1] = 0; }
    this.k0 = 1; this.k1 = 0;
    this.range[0] = 1; this.range[1] = -1;
    this.upload();
  }

  /** the table in the local frame, for the ribbon's vertex shader (call again when the origin has moved) */
  upload(): void {
    const t = this.texels, [ox, oz] = this.origin;
    for (let k = 0; k < TABLE_N; k++) {
      t[k * 4] = this.P[k * 2] - ox; t[k * 4 + 1] = this.P[k * 2 + 1] - oz; t[k * 4 + 2] = this.N[k * 2]; t[k * 4 + 3] = this.N[k * 2 + 1];
    }
    this.device.queue.writeTexture({ texture: this.texture }, t, { bytesPerRow: TABLE_N * 16 }, [TABLE_N, 1]);
  }

  /**
   * Keeps the table on the coast nearest the camera (world x, z). Returns how the arclength parameter changed: a
   * number when the table slid (every arclength moved by it, so the film's window must too), 'reset' when another
   * stretch of coast was traced from scratch (the film starts from rest), null when nothing changed.
   */
  follow(x: number, z: number): number | 'reset' | null {
    const s = this.nearest(x, z);
    if (!s) return null;                                   // inland or out at sea: the last stretch stays
    if (this.traced) {
      // where on the table is that point?
      let best = this.k0, bd = Infinity;
      for (let k = this.k0; k <= this.k1; k += 4) {
        const d = (this.P[k * 2] - s[0]) ** 2 + (this.P[k * 2 + 1] - s[1]) ** 2;
        if (d < bd) { bd = d; best = k; }
      }
      if (bd < 30 * 30) {
        const m = Math.round(best - CENTRE);
        if (Math.abs(m) * TABLE_STEP < SLIDE_AT) return null;
        // slide by m entries: what overlaps is kept as traced, the far end is traced on
        this.P.copyWithin(Math.max(0, -m) * 2, Math.max(0, m) * 2, (TABLE_N - Math.max(0, -m)) * 2);
        this.N.copyWithin(Math.max(0, -m) * 2, Math.max(0, m) * 2, (TABLE_N - Math.max(0, -m)) * 2);
        this.k0 = Math.max(0, this.k0 - m); this.k1 = Math.min(TABLE_N - 1, this.k1 - m);
        this.extend();
        return -m * TABLE_STEP;
      }
    }
    if (!this.grad(s[0], s[1])) return null;
    const k = Math.floor(CENTRE);
    this.P[k * 2] = s[0]; this.P[k * 2 + 1] = s[1]; this.N[k * 2] = this.g[0]; this.N[k * 2 + 1] = this.g[1];
    this.k0 = this.k1 = k;
    this.extend();
    return 'reset';
  }

  // ---- what the chain reads (local frame)
  sampleMain(t: number, out: Float32Array): void {
    const f = t / TABLE_STEP + CENTRE, fc = Math.min(Math.max(f, 0), TABLE_N - 1), j0 = Math.min(Math.floor(fc), TABLE_N - 2), a = fc - j0;
    const P = this.P, N = this.N, o = j0 * 2;
    const nx = N[o] * (1 - a) + N[o + 2] * a, nz = N[o + 1] * (1 - a) + N[o + 3] * a, inv = 1 / Math.max(Math.hypot(nx, nz), 1e-6);
    const over = (f - fc) * TABLE_STEP;
    out[0] = P[o] * (1 - a) + P[o + 2] * a - this.origin[0] - nz * inv * over;
    out[1] = P[o + 1] * (1 - a) + P[o + 3] * a - this.origin[1] + nx * inv * over;
    out[2] = nx * inv; out[3] = nz * inv;
  }

  nearestMainArc(x: number, z: number): number {
    const wx = x + this.origin[0], wz = z + this.origin[1];
    let best = 0, bd = Infinity;
    for (let k = 0; k < TABLE_N; k += 4) {
      const d = (this.P[k * 2] - wx) ** 2 + (this.P[k * 2 + 1] - wz) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    return (best - CENTRE) * TABLE_STEP;
  }
}
