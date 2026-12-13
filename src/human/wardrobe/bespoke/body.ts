// Bespoke's body (ADR-0029, P1.1): a band's reference at a sex as the blocks read it. Its regions, landmarks and
// normals; its sections by a plane, region by region; the nearest point of its skin, for the push-out that keeps a
// block's cloth off it. Plain TypeScript with no wasm, so a block can be made again in the worker (B6).
//
// The frame is the body's: X to the body's left, Y up, Z forward, feet on 0, metres.

import { BODY_REGIONS } from '../../contract';
import type { AgeBand } from '../format/types';

export type V3 = [number, number, number];

/** what a block is made on: ImportBody's fields (pipeline.ts), the band's reference at a sex */
export interface BodyInput {
  band: AgeBand;
  sex: number;
  pos: Float32Array;
  tri: Uint32Array;
  /** BODY_REGIONS' index a vertex */
  region: Uint8Array;
  landmarks: Record<string, ArrayLike<number>>;
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: ArrayLike<number>) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const v3 = (a: ArrayLike<number>): V3 => [a[0], a[1], a[2]];

const CELL = 0.02;
/** the radius a smoothed normal averages over, m */
const SMOOTH = 0.03;

/** wasm BespokeGrid (wasm/accra-human/src/wardrobe/bespoke.rs) as body.ts uses it */
export interface NativeGrid {
  deepest_all(pts: Float64Array, masks: Uint32Array, reach: number, near: number, out: Float64Array): void;
  /** the rest drape (ADR-0036; bespoke.rs BespokeGrid.drape): the cloth's outer surface let fall onto the body */
  drape?(rest: Float32Array, tris: Uint32Array, pinned: Uint8Array, height: Float32Array, masks: Uint32Array, flat: number, frames: number): Float32Array;
}

export class Body {
  readonly band: AgeBand;
  readonly sex: number;
  readonly pos: Float32Array;
  readonly tri: Uint32Array;
  readonly region: Uint8Array;
  readonly normal: Float32Array;
  /** a triangle's region: its first corner's (a region's edge runs along the mesh's edges) */
  readonly triRegion: Uint8Array;
  readonly landmarks: Record<string, V3>;
  /** the stature: the crown over the floor */
  readonly stature: number;
  /** the band's scale against an adult's 1.7 m, for the lengths a block grades by stature */
  readonly scale: number;
  private lo: V3;
  private dims: V3;
  private cells = new Map<number, number[]>();
  /** the same grid flat (P3.4: deepest() is the push-out's query, a make's hottest): a cell's vertices are
   *  cellItems[cellStart[c] .. cellStart[c + 1]) */
  private cellStart: Int32Array = new Int32Array(1);
  private cellItems: Int32Array = new Int32Array(0);
  /** P3.4: the grid in Rust (wasm BespokeGrid, made from gridArrays()), when the caller has the wasm: deepestAll()
   *  asks it, the same answers to the bit */
  native: NativeGrid | null = null;
  /** a zone's regions as a bit mask (0: every region), by the zone's set */
  private readonly masks = new WeakMap<Set<number>, number>();
  /** deepest()'s scratch: each region's nearest vertex and its squared distance this call, the regions it touched */
  private readonly bestV = new Int32Array(256);
  private readonly bestD = new Float64Array(256).fill(Infinity);
  private readonly touched = new Int32Array(256);

  constructor(b: BodyInput) {
    this.band = b.band; this.sex = b.sex; this.pos = b.pos; this.tri = b.tri; this.region = b.region;
    const n = b.pos.length / 3;
    this.landmarks = Object.fromEntries(Object.entries(b.landmarks).filter(([, p]) => p && p.length >= 3).map(([k, p]) => [k, v3(p)]));
    const N = new Float32Array(3 * n);
    this.triRegion = new Uint8Array(b.tri.length / 3);
    for (let t = 0; t < b.tri.length; t += 3) {
      const i = b.tri[t], j = b.tri[t + 1], k = b.tri[t + 2];
      const e = sub(this.at(j), this.at(i)), f = sub(this.at(k), this.at(i)), c = cross(e, f);
      for (const v of [i, j, k]) { N[3 * v] += c[0]; N[3 * v + 1] += c[1]; N[3 * v + 2] += c[2]; }
      this.triRegion[t / 3] = b.region[i];
    }
    for (let v = 0; v < n; v++) { const u = unit([N[3 * v], N[3 * v + 1], N[3 * v + 2]]); N.set(u, 3 * v); }
    this.normal = N;
    let top = 0;
    const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b.pos[3 * v + k]); hi[k] = Math.max(hi[k], b.pos[3 * v + k]); }
    top = hi[1];
    this.stature = top;
    this.scale = top / 1.7;
    this.lo = [lo[0] - CELL, lo[1] - CELL, lo[2] - CELL];
    this.dims = [Math.ceil((hi[0] - lo[0]) / CELL) + 3, Math.ceil((hi[1] - lo[1]) / CELL) + 3, Math.ceil((hi[2] - lo[2]) / CELL) + 3];
    for (let v = 0; v < n; v++) {
      const k = this.key(this.at(v));
      let c = this.cells.get(k);
      if (!c) this.cells.set(k, (c = []));
      c.push(v);
    }
    const nc = this.dims[0] * this.dims[1] * this.dims[2];
    this.cellStart = new Int32Array(nc + 1);
    for (const [k, c] of this.cells) this.cellStart[k + 1] = c.length;
    for (let k = 0; k < nc; k++) this.cellStart[k + 1] += this.cellStart[k];
    this.cellItems = new Int32Array(n);
    for (const [k, c] of this.cells) this.cellItems.set(c, this.cellStart[k]);
  }

  private smooth?: Float32Array;

  at(v: number): V3 { return [this.pos[3 * v], this.pos[3 * v + 1], this.pos[3 * v + 2]]; }

  /** the skin's normal at v averaged over SMOOTH round it (the way off a groove, the spine's, not up its sides) */
  smoothNormalAt(v: number): V3 {
    if (!this.smooth) {
      const n = this.pos.length / 3, out = new Float32Array(3 * n), R = Math.ceil(SMOOTH / CELL);
      for (let u = 0; u < n; u++) {
        const c = this.cellOf(this.at(u));
        let x = 0, y = 0, z = 0;
        for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
          const cell = this.cells.get(((c[0] + i) * this.dims[1] + c[1] + j) * this.dims[2] + c[2] + k);
          if (!cell) continue;
          for (const w of cell) {
            const dx = this.pos[3 * w] - this.pos[3 * u], dy = this.pos[3 * w + 1] - this.pos[3 * u + 1], dz = this.pos[3 * w + 2] - this.pos[3 * u + 2];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > SMOOTH * SMOOTH || this.region[w] !== this.region[u]) continue;
            const f = 1 - d2 / (SMOOTH * SMOOTH);
            x += f * this.normal[3 * w]; y += f * this.normal[3 * w + 1]; z += f * this.normal[3 * w + 2];
          }
        }
        out.set(unit([x, y, z]), 3 * u);
      }
      this.smooth = out;
    }
    return [this.smooth[3 * v], this.smooth[3 * v + 1], this.smooth[3 * v + 2]];
  }
  normalAt(v: number): V3 { return [this.normal[3 * v], this.normal[3 * v + 1], this.normal[3 * v + 2]]; }
  lm(name: string): V3 { const p = this.landmarks[name]; if (!p) throw new Error(`the reference has no ${name} landmark`); return p; }
  regionId(name: string): number { const i = (BODY_REGIONS as readonly string[]).indexOf(name); if (i < 0) throw new Error(`no body region ${name}`); return i; }
  regionsOf(names: string[]): Set<number> { return new Set(names.map((n) => this.regionId(n))); }

  private cellOf(p: V3): V3 { return [Math.floor((p[0] - this.lo[0]) / CELL), Math.floor((p[1] - this.lo[1]) / CELL), Math.floor((p[2] - this.lo[2]) / CELL)]; }
  private key(p: V3): number { const c = this.cellOf(p); return (c[0] * this.dims[1] + c[1]) * this.dims[2] + c[2]; }

  /** the skin vertex nearest p within `reach` (of the regions `allow`, when given), and p's height over its tangent
   *  plane there (+ outside); null when none */
  nearest(p: V3, reach = 0.08, allow?: Set<number>): { v: number; d: number; n: V3 } | null {
    const c = this.cellOf(p);
    let best = -1, bd = Infinity;
    const R = Math.ceil(reach / CELL);
    for (let r = 0; r <= R; r++) {
      // shells of cells outward; stop once the nearest found is nearer than the shell's inner face
      if (best >= 0 && bd < ((r - 1) * CELL) ** 2) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        const x = c[0] + i, y = c[1] + j, z = c[2] + k;
        if (x < 0 || y < 0 || z < 0 || x >= this.dims[0] || y >= this.dims[1] || z >= this.dims[2]) continue;
        const cell = this.cells.get((x * this.dims[1] + y) * this.dims[2] + z);
        if (!cell) continue;
        for (const v of cell) {
          if (allow && !allow.has(this.region[v])) continue;
          const dx = this.pos[3 * v] - p[0], dy = this.pos[3 * v + 1] - p[1], dz = this.pos[3 * v + 2] - p[2], d = dx * dx + dy * dy + dz * dz;
          if (d < bd) { bd = d; best = v; }
        }
      }
    }
    if (best < 0 || bd > reach * reach) return null;
    const n = this.normalAt(best);
    return { v: best, d: dot(sub(p, this.at(best)), n), n };
  }

  /** the deepest p is under the skin of any one region of `allow` (each region's nearest vertex within `near`, p's height
   *  over its tangent plane): where two regions meet in a crease (the armpit) the nearest vertex is one's, and p can
   *  be outside its tangent plane and inside the other's skin. The nearest overall when no region is that near */
  deepest(p: V3, allow: Set<number> | undefined, reach = 0.1, near = 0.04): { v: number; d: number; n: V3 } | null {
    const P = this.pos, Rg = this.region, S = this.cellStart, I = this.cellItems, bestV = this.bestV, bestD = this.bestD, touched = this.touched;
    const [D0, D1, D2] = this.dims, n2 = near * near, px = p[0], py = p[1], pz = p[2];
    const cx = Math.floor((px - this.lo[0]) / CELL), cy = Math.floor((py - this.lo[1]) / CELL), cz = Math.floor((pz - this.lo[2]) / CELL), R = Math.ceil(near / CELL);
    let nt = 0;
    for (let x = Math.max(0, cx - R); x <= Math.min(D0 - 1, cx + R); x++) for (let y = Math.max(0, cy - R); y <= Math.min(D1 - 1, cy + R); y++) {
      const row = (x * D1 + y) * D2;
      for (let z = Math.max(0, cz - R); z <= Math.min(D2 - 1, cz + R); z++) {
        const c = row + z;
        for (let i = S[c], e = S[c + 1]; i < e; i++) {
          const v = I[i], r = Rg[v];
          if (allow && !allow.has(r)) continue;
          const dx = P[3 * v] - px, dy = P[3 * v + 1] - py, dz = P[3 * v + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > n2) continue;
          if (bestD[r] === Infinity) touched[nt++] = r;
          if (d2 < bestD[r]) { bestD[r] = d2; bestV[r] = v; }
        }
      }
    }
    if (!nt) return this.nearest(p, reach, allow);
    let ov = -1, od = Infinity;
    for (let k = 0; k < nt; k++) {
      const r = touched[k], v = bestV[r], N = this.normal;
      bestD[r] = Infinity;
      const d = (px - P[3 * v]) * N[3 * v] + (py - P[3 * v + 1]) * N[3 * v + 1] + (pz - P[3 * v + 2]) * N[3 * v + 2];
      if (d < od) { od = d; ov = v; }
    }
    return { v: ov, d: od, n: this.normalAt(ov) };
  }

  /** deepest() for each point of `pts` (x y z a point) in its zone: `out` takes its height and normal, 4 a point, the
   *  height NaN where none was found (one call a push-out pass: in Rust when `native` is set) */
  deepestAll(pts: Float64Array, zones: (Set<number> | undefined)[], out: Float64Array, reach = 0.1, near = 0.04): void {
    const n = pts.length / 3;
    if (this.native) {
      const m = new Uint32Array(n);
      for (let i = 0; i < n; i++) m[i] = this.maskOf(zones[i]);
      this.native.deepest_all(pts, m, reach, near, out);
      return;
    }
    const p: V3 = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      p[0] = pts[3 * i]; p[1] = pts[3 * i + 1]; p[2] = pts[3 * i + 2];
      const h = this.deepest(p, zones[i], reach, near);
      if (!h) { out[4 * i] = NaN; continue; }
      out[4 * i] = h.d; out[4 * i + 1] = h.n[0]; out[4 * i + 2] = h.n[1]; out[4 * i + 3] = h.n[2];
    }
  }
  maskOf(z: Set<number> | undefined): number {
    if (!z) return 0;
    let m = this.masks.get(z);
    if (m === undefined) { m = 0; for (const r of z) m |= 1 << r; this.masks.set(z, (m >>>= 0)); }
    return m;
  }
  /** the grid as the Rust side takes it (wasm BespokeGrid's constructor) */
  gridArrays(): { pos: Float32Array; normal: Float32Array; region: Uint8Array; start: Int32Array; items: Int32Array; lo: Float64Array; dims: Int32Array } {
    return { pos: this.pos, normal: this.normal, region: this.region, start: this.cellStart, items: this.cellItems, lo: Float64Array.from(this.lo), dims: Int32Array.from(this.dims) };
  }

  /** where the skin of `regions` crosses the plane through `o` with normal `n`: the edges' crossings */
  section(o: V3, n: V3, regions: Set<number>, keep?: (p: V3) => boolean): V3[] {
    const out: V3[] = [];
    const P = this.pos, T = this.tri;
    const h = (v: number) => (P[3 * v] - o[0]) * n[0] + (P[3 * v + 1] - o[1]) * n[1] + (P[3 * v + 2] - o[2]) * n[2];
    for (let t = 0; t < T.length; t += 3) {
      if (!regions.has(this.triRegion[t / 3])) continue;
      const a = T[t], b = T[t + 1], c = T[t + 2];
      const ha = h(a), hb = h(b), hc = h(c);
      if ((ha > 0 && hb > 0 && hc > 0) || (ha < 0 && hb < 0 && hc < 0)) continue;
      for (const [u, w, hu, hw] of [[a, b, ha, hb], [b, c, hb, hc], [c, a, hc, ha]] as const) {
        if ((hu > 0) === (hw > 0) || hu === hw) continue;
        const s = hu / (hu - hw);
        const p: V3 = [P[3 * u] + (P[3 * w] - P[3 * u]) * s, P[3 * u + 1] + (P[3 * w + 1] - P[3 * u + 1]) * s, P[3 * u + 2] + (P[3 * w + 2] - P[3 * u + 2]) * s];
        if (!keep || keep(p)) out.push(p);
      }
    }
    return out;
  }

  /** the vertices of region `a` that share a triangle with region `b` (a region's edge: the neck's base) */
  border(a: string, b: string): number[] {
    const ra = this.regionId(a), rb = this.regionId(b), out = new Set<number>();
    const T = this.tri, R = this.region;
    for (let t = 0; t < T.length; t += 3) {
      const vs = [T[t], T[t + 1], T[t + 2]];
      if (!vs.some((v) => R[v] === rb)) continue;
      for (const v of vs) if (R[v] === ra) out.add(v);
    }
    return [...out];
  }

  /** the skin's area, m² */
  area(): number {
    let s = 0;
    for (let t = 0; t < this.tri.length; t += 3) s += len(cross(sub(this.at(this.tri[t + 1]), this.at(this.tri[t])), sub(this.at(this.tri[t + 2]), this.at(this.tri[t])))) / 2;
    return s;
  }
}
