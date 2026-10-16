// The sea's extent: the ring of world points (local metres, x east, y north) inside which there may be sea. The sea's
// own edge is the ground's (where the bed is below sea level, the beach the coast model draws); this only says where it
// may be, so that ground lowered below sea level anywhere else (sculpted in the editor, or a basin left by a reshaped
// sea) stays dry ground. The editor's Sea row shapes it (world.json `sea`); its default is traced from the data: the
// ring heightmap's sea (below 0 and joined to its southern edge), grown inland by GROW so the beach and the waterline
// stay well inside, and simplified to at most MAX_NODES. Made in workers (src/render/water/water.worker.ts).
import { NODE } from './terrainMaps';
import type { Pt } from './place/geom';

/** how far (ring texels, 62.5 m each) the default reaches inland of the sea */
const GROW = 2;
/** most nodes the default has (each one a handle the author can take) */
export const MAX_NODES = 400;

/** the default extent, traced from the ring heightmap (see the module notes) */
export function defaultSeaRing(g: { data: Uint16Array; w: number; h: number; bounds: readonly number[]; res: number }, hOffset: number, hStep: number): Pt[] {
  const { w, h } = g, n = w * h, sea = new Uint8Array(n);
  // the sea: below 0 and joined to the southern edge (a flood from the bottom row)
  const stack: number[] = [];
  for (let i = 0; i < w; i++) { const k = (h - 1) * w + i; if (hOffset + g.data[k] * hStep < 0) { sea[k] = 1; stack.push(k); } }
  while (stack.length) {
    const k = stack.pop()!, i = k % w, j = (k - i) / w;
    for (const q of [i > 0 ? k - 1 : -1, i < w - 1 ? k + 1 : -1, j > 0 ? k - w : -1, j < h - 1 ? k + w : -1]) {
      if (q >= 0 && !sea[q] && hOffset + g.data[q] * hStep < 0) { sea[q] = 1; stack.push(q); }
    }
  }
  // grown inland (a square reach: the outline is simplified afterwards anyway)
  let cur = sea;
  for (let s = 0; s < GROW; s++) {
    const nx = cur.slice();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (cur[j * w + i]) continue;
      if ((i > 0 && cur[j * w + i - 1]) || (i < w - 1 && cur[j * w + i + 1]) || (j > 0 && cur[(j - 1) * w + i]) || (j < h - 1 && cur[(j + 1) * w + i])) nx[j * w + i] = 1;
    }
    cur = nx;
  }
  const loop = largestBoundary(cur, w, h);
  // texel corners (i, j) to world points
  const pts: Pt[] = loop.map(([i, j]) => [g.bounds[0] + i * g.res, g.bounds[3] - j * g.res]);
  let tol = g.res, out = simplifyRing(pts, tol);
  while (out.length > MAX_NODES) { tol *= 1.4; out = simplifyRing(pts, tol); }
  return out;
}

/** The outline of the largest region of set texels, as texel-corner points (i right, j down), the region on its left. */
function largestBoundary(m: Uint8Array, w: number, h: number): [number, number][] {
  const at = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && m[j * w + i] === 1;
  // every edge between a set texel and an unset one (or the grid's edge), directed so the set texel is on its left;
  // a corner is i + j * (w + 1)
  const next = new Map<number, number[]>();
  const add = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  const c = (i: number, j: number) => i + j * (w + 1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!at(i, j)) continue;
    if (!at(i, j - 1)) add(c(i + 1, j), c(i, j));          // top: right to left
    if (!at(i, j + 1)) add(c(i, j + 1), c(i + 1, j + 1));  // bottom: left to right
    if (!at(i - 1, j)) add(c(i, j), c(i, j + 1));          // left: down
    if (!at(i + 1, j)) add(c(i + 1, j + 1), c(i + 1, j));  // right: up
  }
  // (where two set texels meet only at a corner, two edges leave it: the leftmost turn keeps to the texel it came along,
  // as the flood's 4-neighbour sea does, so each loop closes on itself)
  const W = w + 1, dir = (a: number, b: number): [number, number] => [(b % W) - (a % W), Math.floor(b / W) - Math.floor(a / W)];
  let best: number[] = [];
  while (next.size) {
    const start = next.keys().next().value as number;
    const loop: number[] = [];
    let k = start, prev = -1;
    for (;;) {
      const l = next.get(k);
      if (!l || !l.length) break;
      let pick = l.length - 1;
      if (l.length > 1 && prev >= 0) {
        const [dx, dy] = dir(prev, k);
        let bestTurn = Infinity;
        l.forEach((b, t) => { const [ex, ey] = dir(k, b), turn = dx * ey - dy * ex; if (turn < bestTurn) { bestTurn = turn; pick = t; } });
      }
      const b = l.splice(pick, 1)[0];
      if (!l.length) next.delete(k);
      loop.push(k);
      prev = k;
      k = b;
      if (k === start) break;
    }
    if (loop.length > best.length) best = loop;
  }
  return best.map((k) => [k % (w + 1), Math.floor(k / (w + 1))]);
}

/** Douglas-Peucker on a closed ring (split at its two farthest-apart points) */
export function simplifyRing(q: readonly Pt[], tol: number): Pt[] {
  if (q.length <= 4) return q.slice();
  let a = 0, b = 0, far = -1;
  for (let i = 1; i < q.length; i++) { const d = (q[i][0] - q[0][0]) ** 2 + (q[i][1] - q[0][1]) ** 2; if (d > far) { far = d; b = i; } }
  const keep = new Uint8Array(q.length);
  keep[a] = keep[b] = 1;
  const dp = (s: number, e: number) => {
    // indices s..e along the ring (e may wrap past the end)
    const n = q.length, len = (e - s + n) % n;
    if (len < 2) return;
    const p0 = q[s], p1 = q[e % n], dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1;
    let mi = -1, md = -1;
    for (let t = 1; t < len; t++) {
      const p = q[(s + t) % n], d = Math.abs((p[0] - p0[0]) * dy - (p[1] - p0[1]) * dx) / L;
      if (d > md) { md = d; mi = (s + t) % n; }
    }
    if (md > tol) { keep[mi] = 1; dp(s, mi); dp(mi, e); }
  };
  dp(a, b); dp(b, a);
  return q.filter((_, i) => keep[i]);
}

/** 1 where a texel's middle is inside the ring (a scanline fill), over a grid of w x h texels of `res` m whose top-left
 *  corner is (bounds[0], bounds[3]), rows north first */
export function rasterRing(q: readonly Pt[], w: number, h: number, bounds: readonly number[], res: number): Uint8Array {
  const out = new Uint8Array(w * h), xs: number[] = [];
  for (let j = 0; j < h; j++) {
    const y = bounds[3] - (j + 0.5) * res;
    xs.length = 0;
    for (let k = 0, l = q.length - 1; k < q.length; l = k++) {
      const [x0, y0] = q[l], [x1, y1] = q[k];
      if ((y0 > y) !== (y1 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - bounds[0]) / res - 0.5)), i1 = Math.min(w - 1, Math.floor((xs[k + 1] - bounds[0]) / res - 0.5));
      for (let i = i0; i <= i1; i++) out[j * w + i] = 1;
    }
  }
  return out;
}

/** For the terrain's culling under the sea (src/render/terrain.ts): per quadtree node, 1 when all of it (and a texel
 *  round it) is inside the extent, from the extent on the ring grid; levels as nodeLevelOffset lays them out, one byte
 *  a node */
export function seaNodeFlags(mask: Uint8Array, g: { w: number; h: number; bounds: readonly number[]; res: number }): Uint8Array {
  let total = 0;
  for (let l = 0; l < NODE.levels; l++) total += (NODE.n0 >> l) ** 2;
  const out = new Uint8Array(total), n0 = NODE.n0, s0 = NODE.size0;
  for (let j = 0; j < n0; j++) for (let i = 0; i < n0; i++) {
    const x0 = NODE.x0 + i * s0, y1 = NODE.y1 - j * s0;
    const a0 = Math.floor((x0 - g.bounds[0]) / g.res) - 1, a1 = Math.ceil((x0 + s0 - g.bounds[0]) / g.res);
    const b0 = Math.floor((g.bounds[3] - y1) / g.res) - 1, b1 = Math.ceil((g.bounds[3] - (y1 - s0)) / g.res);
    let all = 1;
    for (let b = b0; b <= b1 && all; b++) for (let a = a0; a <= a1; a++) {
      if (a < 0 || b < 0 || a >= g.w || b >= g.h || !mask[b * g.w + a]) { all = 0; break; }
    }
    out[j * n0 + i] = all;
  }
  // a coarser node is all sea when its four quarters are
  let off = 0;
  for (let l = 1; l < NODE.levels; l++) {
    const n = n0 >> l, nc = n0 >> (l - 1), prev = off;
    off += nc * nc;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = (q: number) => out[prev + (2 * j + (q >> 1)) * nc + 2 * i + (q & 1)];
      out[off + j * n + i] = c(0) & c(1) & c(2) & c(3);
    }
  }
  return out;
}
