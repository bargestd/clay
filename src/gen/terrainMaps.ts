// Terrain data for the GPU (world worker): decoding the packed heightmaps and the coast field, slope maps for
// per-pixel normals, and the height bounds of every terrain LOD node for culling (src/render/terrain.ts).
import type { Bounds } from '../geo/frame';
import { COAST, COAST_ACTIVE, type CoastGrid, type HeightGrid, type TerrainData } from './terrainSampler';

/** quadtree of terrain nodes over the ring domain: LOD0 nodes are 156.25 m (20 quads of 7.8125 m), the root is 80 km */
export const NODE = { x0: -40000, y1: 40000, size0: 156.25, n0: 512, levels: 10 } as const;

/**
 * pack.py delta_planes: per row the first value is absolute, then deltas mod 2^16, split into lo / hi byte planes.
 * `gradient` (pack.py gradient_planes, the heightmaps since 15 Oct 2026): each value is predicted from its left, upper
 * and upper-left neighbours (left + up - upper left; the first row from the left, the first column from above), which
 * leaves smaller residuals on terrain than the left alone (12% smaller files).
 */
export function decodeDeltaPlanes(lo: Uint8Array, hi: Uint8Array, w: number, h: number, gradient = false): Uint16Array {
  const out = new Uint16Array(w * h);
  if (gradient) {
    for (let j = 0; j < h; j++) {
      const o = j * w;
      for (let i = 0; i < w; i++) {
        const d = lo[o + i] | (hi[o + i] << 8);
        const p = j === 0 ? (i === 0 ? 0 : out[o + i - 1]) : i === 0 ? out[o - w] : out[o + i - 1] + out[o - w + i] - out[o - w + i - 1];
        out[o + i] = (p + d) & 0xffff;
      }
    }
    return out;
  }
  for (let j = 0; j < h; j++) {
    let o = j * w;
    let v = lo[o] | (hi[o] << 8);
    out[o] = v;
    for (let i = 1; i < w; i++) {
      o++;
      v = (v + (lo[o] | (hi[o] << 8))) & 0xffff;
      out[o] = v;
    }
  }
  return out;
}

/**
 * The ring's texels in `cells` (i0, j0, i1, j1, the ends excluded) made again from the detail heights: each is the
 * mean of the detail's 2 x 2 texels under it, the first of which is under the ring's texel `at`. Inside the detail box
 * the ring is those means, and pack.py leaves them out away from the box's edge (h_ring.inner). `keep` (i, j, u16
 * triples) are the texels the means miss, as stored: along the coast, where the ring's sea is held 0.3 m deep.
 */
export function ringFromDetail(ring: HeightGrid, detail: HeightGrid, cells: number[], at: number[], keep: number[] = []): void {
  const [i0, j0, i1, j1] = cells, r = ring.data, d = detail.data, dw = detail.w;
  for (let j = j0; j < j1; j++) {
    const row = (j - at[1]) * 2 * dw - at[0] * 2;
    for (let i = i0; i < i1; i++) {
      const o = row + i * 2;
      r[j * ring.w + i] = (d[o] + d[o + 1] + d[o + dw] + d[o + dw + 1] + 2) >> 2;
    }
  }
  for (let k = 0; k + 2 < keep.length; k += 3) r[keep[k + 1] * ring.w + keep[k]] = keep[k + 2];
}

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);

/** IEEE half float bits, round to nearest */
export function toHalf(v: number): number {
  f32[0] = v;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  const e = ((x >>> 23) & 0xff) - 112;
  let m = x & 0x7fffff;
  if (e <= 0) {
    if (e < -10) return sign;
    m = (m | 0x800000) >>> (1 - e);
    return sign | ((m + 0x1000) >>> 13);
  }
  if (e >= 31) return sign | 0x7c00;
  return sign | (e << 10) | ((m + 0x1000) >>> 13);     // a carry out of the mantissa rounds up the exponent
}

/** IEEE half float bits to a number */
export function fromHalf(h: number): number {
  const e = (h >> 10) & 0x1f, m = h & 0x3ff, s = h & 0x8000 ? -1 : 1;
  if (e === 0) return s * m * 2 ** -24;
  if (e === 31) return m ? NaN : s * Infinity;
  return s * (1 + m / 1024) * 2 ** (e - 15);
}

/**
 * The coast field from its four delta-coded channels (pack.py write_terrain), rounded to the half floats the GPU texture
 * will hold (coastTexture), keeping per row only the span of texels where the model can act, plus one texel.
 */
export function decodeCoast(planes: [Uint8Array, Uint8Array][], unit: number[], w: number, h: number, bounds: Bounds,
  res: number): CoastGrid {
  const ch = planes.map(([lo, hi], k) => {
    const q = decodeDeltaPlanes(lo, hi, w, h), v = new Float32Array(w * h);
    for (let o = 0; o < w * h; o++) v[o] = (q[o] - 32768) * unit[k];
    return v;
  });
  const [dw, s] = ch;
  const active = new Uint8Array(w * h);
  for (let o = 0; o < w * h; o++) if (Math.abs(dw[o]) < COAST_ACTIVE.dw || Math.abs(s[o]) < COAST_ACTIVE.s) active[o] = 1;
  // a stored texel is active or next to one, so a bilinear sample that touches an unstored texel touches no active one.
  // Outside a row's span dw and s keep the sign of the span's end texels (a sign change is an active texel), recorded
  // for the GPU texture (coastTexels)
  const rows = new Int32Array(h * 4);
  let n = 0;
  for (let j = 0; j < h; j++) {
    let i0 = w, i1 = 0;
    for (let jj = Math.max(0, j - 1); jj <= Math.min(h - 1, j + 1); jj++) {
      const r = jj * w;
      for (let i = 0; i < w; i++) if (active[r + i]) { if (i - 1 < i0) i0 = i - 1; if (i + 2 > i1) i1 = i + 2; }
    }
    i0 = Math.max(0, i0); i1 = Math.min(w, i1);
    if (i1 <= i0) { i0 = i1 = 0; }
    const l = j * w + (i1 > i0 ? i0 : 0), r = j * w + (i1 > i0 ? i1 - 1 : 0);
    rows[j * 4] = i0; rows[j * 4 + 1] = i1; rows[j * 4 + 2] = n * 4;
    rows[j * 4 + 3] = (dw[l] < 0 ? 1 : 0) | (dw[r] < 0 ? 2 : 0) | (s[l] < 0 ? 4 : 0) | (s[r] < 0 ? 8 : 0);
    n += i1 - i0;
  }
  // the stored values as the GPU's half floats will hold them
  const data = new Float32Array(n * 4);
  for (let j = 0; j < h; j++) {
    const i0 = rows[j * 4], i1 = rows[j * 4 + 1], o = rows[j * 4 + 2];
    for (let i = i0; i < i1; i++) for (let k = 0; k < 4; k++) data[o + (i - i0) * 4 + k] = fromHalf(toHalf(ch[k][j * w + i]));
  }
  return { bounds, res, w, h, rows, data };
}

/** |dw| and |s| of a texel the CPU grid does not store: any bilinear sample touching one leaves the ground alone */
export const COAST_NONE = 4096;

/**
 * RGBA half floats for the GPU: the stored texels as the CPU sees them; elsewhere +-COAST_NONE with the sign of the
 * row's nearest stored texel, so interpolating towards them never crosses zero and never switches the model on
 */
export function coastTexels(c: CoastGrid): Uint16Array {
  const out = new Uint16Array(c.w * c.h * 4);
  const pos = toHalf(COAST_NONE), neg = toHalf(-COAST_NONE);       // top and toe stay 0
  for (let j = 0; j < c.h; j++) {
    const i0 = c.rows[j * 4], i1 = c.rows[j * 4 + 1], o = c.rows[j * 4 + 2], sg = c.rows[j * 4 + 3];
    const row = j * c.w * 4;
    const lw = sg & 1 ? neg : pos, ls = sg & 4 ? neg : pos, rw = sg & 2 ? neg : pos, rs = sg & 8 ? neg : pos;
    // an empty row is all on one side (its "left" signs)
    const left = i1 > i0 ? i0 : c.w;
    for (let i = 0; i < left; i++) { out[row + i * 4] = lw; out[row + i * 4 + 1] = ls; }
    if (i1 <= i0) continue;
    for (let k = 0; k < (i1 - i0) * 4; k++) out[row + i0 * 4 + k] = toHalf(c.data[o + k]);
    for (let i = i1; i < c.w; i++) { out[row + i * 4] = rw; out[row + i * 4 + 1] = rs; }
  }
  return out;
}

/** bands of the coast field's atlas, at most (the shaders' uniform array) */
export const COAST_BANDS = 32;
/** The atlas's first rows are not the coast's: how wet the waves have the sand, place by place along the shore round the eye (wasm/accra-shore runs.rs ROWS, WIDE;
 *  written by render/shore/washRibbon.ts, read by sandGlsl.ts sandReach). The ground's shader is at the sixteen textures it may have, and reads this one anyway */
export const REACH = { rows: 160, wide: 33 } as const;

/** The coast field for the GPU as an atlas (`coastAtlas`): `bands` holds per band its first grid column, its first
 *  grid row, its first atlas row and the rows it keeps; a band is `bandW` grid columns wide and stored `bandW + 3`. */
export interface CoastAtlas { data: Uint16Array; w: number; h: number; bandW: number; n: number; bands: Float32Array }

/**
 * The coast field as `coastTexels` would give it, cut into bands of columns, each kept only for the rows where the CPU
 * stores texels in it (and two more each side), stacked in one texture: the coast runs diagonally across its grid
 * since the east (15 Oct 2026), 3198 x 1368 texels and 35 MB as one texture, 3-4 MB so. A band keeps one grid column
 * before it and two after it, for the bilinear footprint and the fragment shader's central differences
 * (terrain.ts COAST_GLSL coastAtlas reads it).
 */
export function coastAtlas(c: CoastGrid): CoastAtlas {
  const pos = toHalf(COAST_NONE), neg = toHalf(-COAST_NONE);       // top and toe stay 0
  let bandW = Math.max(64, Math.ceil(c.w / COAST_BANDS));
  let n = 0, rows: Int32Array;
  // the rows a band keeps: those where the stored span reaches into it, two more each side
  const keep = (bw: number): Int32Array => {
    const nb = Math.ceil(c.w / bw), r = new Int32Array(nb * 2);
    for (let b = 0; b < nb; b++) { r[b * 2] = c.h; r[b * 2 + 1] = -1; }
    for (let j = 0; j < c.h; j++) {
      const i0 = c.rows[j * 4], i1 = c.rows[j * 4 + 1];
      if (i1 <= i0) continue;
      const b0 = Math.max(0, Math.floor((i0 - 3) / bw)), b1 = Math.min(nb - 1, Math.floor((i1 + 2) / bw));      // (generous)
      for (let b = b0; b <= b1; b++) { r[b * 2] = Math.min(r[b * 2], j); r[b * 2 + 1] = Math.max(r[b * 2 + 1], j); }
    }
    for (let b = 0; b < nb; b++) {
      if (r[b * 2 + 1] < 0) { r[b * 2] = 0; r[b * 2 + 1] = 0; continue; }
      r[b * 2] = Math.max(0, r[b * 2] - 2);
      r[b * 2 + 1] = Math.min(c.h, r[b * 2 + 1] + 3);
    }
    return r;
  };
  for (;;) {                      // wider bands until the stack fits in 4096 rows
    rows = keep(bandW);
    n = Math.ceil(c.w / bandW);
    let total = 0;
    for (let b = 0; b < n; b++) total += rows[b * 2 + 1] - rows[b * 2];
    if ((total + REACH.rows <= 4096 && n <= COAST_BANDS) || bandW >= c.w) break;
    bandW *= 2;
  }
  const W = bandW + 3, bands = new Float32Array(COAST_BANDS * 4);
  let H: number = REACH.rows;
  for (let b = 0; b < n; b++) {
    const r0 = rows[b * 2], k = rows[b * 2 + 1] - r0;
    bands.set([b * bandW - 1, r0, H, k], b * 4);
    H += k;
  }
  const data = new Uint16Array(W * H * 4);
  for (let b = 0; b < n; b++) {
    const col0 = bands[b * 4], r0 = bands[b * 4 + 1], a0 = bands[b * 4 + 2], k = bands[b * 4 + 3];
    for (let r = 0; r < k; r++) {
      const j = r0 + r;
      const i0 = c.rows[j * 4], i1 = c.rows[j * 4 + 1], o = c.rows[j * 4 + 2], sg = c.rows[j * 4 + 3];
      const lw = sg & 1 ? neg : pos, ls = sg & 4 ? neg : pos, rw = sg & 2 ? neg : pos, rs = sg & 8 ? neg : pos;
      const row = (a0 + r) * W * 4;
      for (let q = 0; q < W; q++) {
        const i = col0 + q, t = row + q * 4;
        if (i1 > i0 && i >= i0 && i < i1) {
          for (let ch = 0; ch < 4; ch++) data[t + ch] = toHalf(c.data[o + (i - i0) * 4 + ch]);
        } else if (i1 > i0 && i >= i1) {
          data[t] = rw; data[t + 1] = rs;
        } else {                  // left of the span, or an empty row (all on its "left" side)
          data[t] = lw; data[t + 1] = ls;
        }
      }
    }
  }
  return { data, w: W, h: H, bandW, n, bands };
}

/**
 * dh/dx (east) and dh/dy (north) at each sample as RG half floats, with a box-filtered mip chain. At the samples these
 * are the Catmull-Rom surface's own derivatives (central differences); filtered bilinearly they light the bicubic
 * surface at full detail whatever the mesh LOD.
 */
export function slopeMips(g: HeightGrid, hStep: number): SlopeLevel[] {
  const { data: z, w, h, res } = g;
  let cur = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++) {
    const jn = Math.max(j - 1, 0), js = Math.min(j + 1, h - 1);
    for (let i = 0; i < w; i++) {
      const il = Math.max(i - 1, 0), ir = Math.min(i + 1, w - 1);
      cur[(j * w + i) * 2] = ((z[j * w + ir] - z[j * w + il]) * hStep) / ((ir - il) * res);
      cur[(j * w + i) * 2 + 1] = ((z[jn * w + i] - z[js * w + i]) * hStep) / ((js - jn) * res);     // rows are north-first
    }
  }
  const levels: SlopeLevel[] = [];
  let cw = w, ch = h;
  for (;;) {
    const half = new Uint16Array(cw * ch * 2);
    for (let k = 0; k < half.length; k++) half[k] = toHalf(cur[k]);
    levels.push({ data: half, w: cw, h: ch });
    if (cw === 1 && ch === 1) break;
    const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1);
    const next = new Float32Array(nw * nh * 2);
    for (let j = 0; j < nh; j++) {
      for (let i = 0; i < nw; i++) {
        for (let c = 0; c < 2; c++) {
          const i0 = Math.min(2 * i, cw - 1), i1 = Math.min(2 * i + 1, cw - 1), j0 = Math.min(2 * j, ch - 1), j1 = Math.min(2 * j + 1, ch - 1);
          next[(j * nw + i) * 2 + c] = 0.25 * (cur[(j0 * cw + i0) * 2 + c] + cur[(j0 * cw + i1) * 2 + c] + cur[(j1 * cw + i0) * 2 + c] + cur[(j1 * cw + i1) * 2 + c]);
        }
      }
    }
    cur = next; cw = nw; ch = nh;
  }
  return levels;
}

export interface SlopeLevel { data: Uint16Array; w: number; h: number }

/** an 8-bit grid, north-first rows (built-up coverage on the ring grid, 0..255) */
export interface Grid8 { data: Uint8Array; w: number; h: number }

/** offset (in floats) of LOD `l` in the node-bounds pyramid; each node holds min, max */
export function nodeLevelOffset(l: number): number {
  let o = 0;
  for (let k = 0; k < l; k++) o += (NODE.n0 >> k) ** 2 * 2;
  return o;
}

/** the detail heightmap at a point, bilinear (metres): close enough for bounds */
function bilinearM(t: TerrainData, x: number, y: number): number {
  const g = t.detail;
  const fx = Math.min(g.w - 1.001, Math.max(0, (x - g.bounds[0]) / g.res - 0.5)), fy = Math.min(g.h - 1.001, Math.max(0, (g.bounds[3] - y) / g.res - 0.5));
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, o = j * g.w + i, d = g.data;
  return t.hOffset + t.hStep * ((d[o] * (1 - tx) + d[o + 1] * tx) * (1 - ty) + (d[o + g.w] * (1 - tx) + d[o + g.w + 1] * tx) * ty);
}

/**
 * Min / max terrain height of every node at every LOD (north-first rows), from the samples that can influence it:
 * the bicubic reaches two samples out, plus a metre for its overshoot.
 */
export function nodeBounds(t: TerrainData): Float32Array {
  const n0 = NODE.n0, s0 = NODE.size0;
  const out = new Float32Array(nodeLevelOffset(NODE.levels));
  const mn = out.subarray(0, n0 * n0 * 2);
  for (let k = 0; k < n0 * n0; k++) { mn[2 * k] = Infinity; mn[2 * k + 1] = -Infinity; }
  const grid = (g: HeightGrid) => {
    const r = 2 * g.res;
    for (let j = 0; j < g.h; j++) {
      const cy = g.bounds[3] - (j + 0.5) * g.res;
      const j0 = Math.max(0, Math.floor((NODE.y1 - cy - r) / s0)), j1 = Math.min(n0 - 1, Math.floor((NODE.y1 - cy + r) / s0));
      for (let i = 0; i < g.w; i++) {
        const v = t.hOffset + g.data[j * g.w + i] * t.hStep;
        const cx = g.bounds[0] + (i + 0.5) * g.res;
        const i0 = Math.max(0, Math.floor((cx - r - NODE.x0) / s0)), i1 = Math.min(n0 - 1, Math.floor((cx + r - NODE.x0) / s0));
        for (let nj = j0; nj <= j1; nj++) {
          for (let ni = i0; ni <= i1; ni++) {
            const o = (nj * n0 + ni) * 2;
            if (v < mn[o]) mn[o] = v;
            if (v > mn[o + 1]) mn[o + 1] = v;
          }
        }
      }
    }
  };
  grid(t.ring);
  grid(t.detail);
  // the coast model puts the ground between the heightmap and its beach (-1.6..2.7 m) or bluff (toe..top) heights
  const c = t.coast;
  if (c) {
    for (let j = 0; j < c.h; j++) {
      const i0 = c.rows[j * 4], i1 = c.rows[j * 4 + 1], o = c.rows[j * 4 + 2];
      const cy = c.bounds[3] - (j + 0.5) * c.res;
      const nj0 = Math.max(0, Math.floor((NODE.y1 - cy - c.res) / s0)), nj1 = Math.min(n0 - 1, Math.floor((NODE.y1 - cy + c.res) / s0));
      for (let i = i0; i < i1; i++) {
        const top = c.data[o + (i - i0) * 4 + 2], toe = c.data[o + (i - i0) * 4 + 3];
        const lo = Math.min(-COAST.down * COAST.beachOut, toe), hi = Math.max(COAST.up * COAST.beachOut, top);
        const cx = c.bounds[0] + (i + 0.5) * c.res;
        const ni0 = Math.max(0, Math.floor((cx - c.res - NODE.x0) / s0)), ni1 = Math.min(n0 - 1, Math.floor((cx + c.res - NODE.x0) / s0));
        for (let nj = nj0; nj <= nj1; nj++) {
          for (let ni = ni0; ni <= ni1; ni++) {
            const q = (nj * n0 + ni) * 2;
            if (lo < mn[q]) mn[q] = lo;
            if (hi > mn[q + 1]) mn[q + 1] = hi;
          }
        }
      }
    }
  }
  // the grading lowers (or raises) the ground by what its patches hold
  const gr = t.grade;
  if (gr) {
    for (const p of gr.patches) {
      for (let j = 0; j < p.h; j++) {
        const cy = gr.y1 - (p.j0 + j) * gr.res;
        const nj0 = Math.max(0, Math.floor((NODE.y1 - cy - gr.res) / s0)), nj1 = Math.min(n0 - 1, Math.floor((NODE.y1 - cy + gr.res) / s0));
        for (let i = 0; i < p.w; i++) {
          const hiv = p.hi[j * p.w + i], lov = p.lo[j * p.w + i];
          if (hiv === 0 && lov === 0) continue;
          const cx = gr.x0 + (p.i0 + i) * gr.res;
          const ni0 = Math.max(0, Math.floor((cx - gr.res - NODE.x0) / s0)), ni1 = Math.min(n0 - 1, Math.floor((cx + gr.res - NODE.x0) / s0));
          const base = bilinearM(t, cx, cy);
          for (let nj = nj0; nj <= nj1; nj++) {
            for (let ni = ni0; ni <= ni1; ni++) {
              const q = (nj * n0 + ni) * 2;
              if (base + Math.min(hiv, lov) - 1 < mn[q]) mn[q] = base + Math.min(hiv, lov) - 1;
              if (base + Math.max(hiv, lov) + 1 > mn[q + 1]) mn[q + 1] = base + Math.max(hiv, lov) + 1;
            }
          }
        }
      }
    }
  }
  for (let k = 0; k < n0 * n0; k++) { mn[2 * k] -= 1; mn[2 * k + 1] += 1; }
  for (let l = 1; l < NODE.levels; l++) {
    const n = n0 >> l, src = nodeLevelOffset(l - 1), dst = nodeLevelOffset(l);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        let lo = Infinity, hi = -Infinity;
        for (let c = 0; c < 4; c++) {
          const o = src + (((2 * j + (c >> 1)) * 2 * n) + 2 * i + (c & 1)) * 2;
          lo = Math.min(lo, out[o]); hi = Math.max(hi, out[o + 1]);
        }
        out[dst + (j * n + i) * 2] = lo;
        out[dst + (j * n + i) * 2 + 1] = hi;
      }
    }
  }
  return out;
}
