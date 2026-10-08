// Terrain data for the GPU (world worker): decoding the packed heightmaps, slope maps for per-pixel normals, and the
// height bounds of every terrain LOD node for culling (src/render/terrain.ts).
import type { HeightGrid, TerrainData } from './terrainSampler';

/** quadtree of terrain nodes over the ring domain: LOD0 nodes are 156.25 m (20 quads of 7.8125 m), the root is 80 km */
export const NODE = { x0: -40000, y1: 40000, size0: 156.25, n0: 512, levels: 10 } as const;

/** pack.py delta_planes: per row the first value is absolute, then deltas mod 2^16, split into lo / hi byte planes */
export function decodeDeltaPlanes(lo: Uint8Array, hi: Uint8Array, w: number, h: number): Uint16Array {
  const out = new Uint16Array(w * h);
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
