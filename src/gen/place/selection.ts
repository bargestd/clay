// The editor's ground selection (Kobina, 16 Oct 2026: "the sculpting usually affects unwanted places. let's implement
// selection and masking so that use a sculpt tool it only applies within the selection ... like in photoshop"), kept
// in the place worker where the brushes' stamps are worked out (./strokes.ts): rectangles, ellipses and polygons laid on
// the ground, each added to the selection or taken out of it, in order, and the whole perhaps inverted. It is drawn
// once into a mask over the shapes' box (1 m cells, coarser for a big selection: at most 1024 a side), softened at its
// edge by the feather (a blur: the change fades out over about that many metres, half inside the edge, half out, as
// Photoshop's does), and a stamp's change is scaled by the mask at each of its points (sampled between cells). The
// mask's outline (marching squares on it) is what the page draws as marching ants. Worker-safe: no three.js, no DOM.
import type { Pt } from './geom';

/** a shape on the ground (local metres): a rectangle or an ellipse about its middle, turned by `rot` (radians from
 *  east), or a polygon */
export type SelShape =
  | { kind: 'rect'; cx: number; cy: number; hx: number; hy: number; rot: number }
  | { kind: 'ellipse'; cx: number; cy: number; hx: number; hy: number; rot: number }
  | { kind: 'poly'; pts: Pt[] };

/** the selection: shapes added and taken out in order; `inverted`: everything but them; `feather`: how many metres its
 *  edge fades over (0: a hard edge) */
export interface Selection { ops: { op: 'add' | 'subtract'; shape: SelShape }[]; inverted: boolean; feather?: number }

interface Mask { x0: number; y0: number; cell: number; w: number; h: number; data: Float32Array; inverted: boolean }
let mask: Mask | null = null;

/** a shape's box [x0, y0, x1, y1] */
function boxOf(s: SelShape): [number, number, number, number] {
  if (s.kind === 'poly') {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of s.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return [x0, y0, x1, y1];
  }
  const c = Math.abs(Math.cos(s.rot)), sn = Math.abs(Math.sin(s.rot)), ex = s.hx * c + s.hy * sn, ey = s.hx * sn + s.hy * c;
  return [s.cx - ex, s.cy - ey, s.cx + ex, s.cy + ey];
}

/** a shape drawn into the mask's cells (1 inside, or 0 for one taken out), over its own box only */
function fill(m: Mask, s: SelShape, v: number): void {
  const [bx0, by0, bx1, by1] = boxOf(s);
  const i0 = Math.max(0, Math.floor((bx0 - m.x0) / m.cell)), i1 = Math.min(m.w - 1, Math.ceil((bx1 - m.x0) / m.cell));
  const j0 = Math.max(0, Math.floor((by0 - m.y0) / m.cell)), j1 = Math.min(m.h - 1, Math.ceil((by1 - m.y0) / m.cell));
  if (s.kind === 'poly') {
    // (a scanline a row of cell middles, even-odd)
    const xs: number[] = [], q = s.pts;
    for (let j = j0; j <= j1; j++) {
      const y = m.y0 + (j + 0.5) * m.cell;
      xs.length = 0;
      for (let k = 0, l = q.length - 1; k < q.length; l = k++) {
        const [xa, ya] = q[l], [xb, yb] = q[k];
        if ((ya > y) !== (yb > y)) xs.push(xa + ((y - ya) / (yb - ya)) * (xb - xa));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(i0, Math.ceil((xs[k] - m.x0) / m.cell - 0.5)), b = Math.min(i1, Math.floor((xs[k + 1] - m.x0) / m.cell - 0.5));
        for (let i = a; i <= b; i++) m.data[j * m.w + i] = v;
      }
    }
    return;
  }
  const c = Math.cos(s.rot), sn = Math.sin(s.rot), hx = Math.max(1e-6, s.hx), hy = Math.max(1e-6, s.hy);
  for (let j = j0; j <= j1; j++) {
    const dy = m.y0 + (j + 0.5) * m.cell - s.cy;
    for (let i = i0; i <= i1; i++) {
      const dx = m.x0 + (i + 0.5) * m.cell - s.cx, u = dx * c + dy * sn, w = -dx * sn + dy * c;
      const inside = s.kind === 'rect' ? Math.abs(u) <= hx && Math.abs(w) <= hy : (u / hx) ** 2 + (w / hy) ** 2 <= 1;
      if (inside) m.data[j * m.w + i] = v;
    }
  }
}

/**
 * The selection made the worker's mask (null or nothing in it: no mask, the brushes reach everywhere), and its
 * outline: segments x0 y0 x1 y1 ... (local metres) along the edge between selected and not.
 */
export function setSelection(sel: Selection | null): Float32Array {
  mask = null;
  const adds = sel?.ops.filter((o) => o.op === 'add') ?? [];
  if (!sel || !adds.length) {
    // (everything selected, by inverting nothing, is no selection to keep to either)
    return new Float32Array(0);
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const o of adds) { const b = boxOf(o.shape); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
  const feather = Math.max(0, sel.feather ?? 0);
  const side = Math.max(x1 - x0, y1 - y0) + 2 * feather, cell = Math.max(1, side / 1024);
  // (room all round for the feather and a cell more, so the outline closes inside the mask)
  const pad = 2 * cell + feather;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const w = Math.ceil((x1 - x0) / cell), h = Math.ceil((y1 - y0) / cell);
  const m: Mask = { x0, y0, cell, w, h, data: new Float32Array(w * h), inverted: sel.inverted };
  for (const o of sel.ops) fill(m, o.shape, o.op === 'add' ? 1 : 0);
  let any = false;
  for (let k = 0; k < m.data.length && !any; k++) any = m.data[k] > 0;
  if (!any && !sel.inverted) return new Float32Array(0);
  // the outline is the hard edge's (where the feathered mask is a half too); the mask then softened
  const edge = outline(m);
  if (feather > 0) blur(m, feather);
  mask = m;
  return edge;
}

/** the mask softened: three box blurs each way (near a Gaussian whose 10 to 90% rise is `feather` metres); running
 *  sums over plain arrays, a row (or a column) at a time, with the edges held */
function blur(m: Mask, feather: number): void {
  const b = Math.max(1, Math.round(feather / 2.56 / m.cell)), { w, h, data } = m, k = 1 / (2 * b + 1);
  const line = new Float32Array(Math.max(w, h)), res = new Float32Array(Math.max(w, h));
  const pass = (n: number) => {
    let acc = line[0] * b;
    for (let i = 0; i <= b; i++) acc += line[Math.min(n - 1, i)];
    for (let i = 0; i < n; i++) {
      res[i] = acc * k;
      acc += line[Math.min(n - 1, i + b + 1)] - line[Math.max(0, i - b)];
    }
  };
  for (let p = 0; p < 3; p++) {
    for (let j = 0, o = 0; j < h; j++, o += w) {
      for (let i = 0; i < w; i++) line[i] = data[o + i];
      pass(w);
      for (let i = 0; i < w; i++) data[o + i] = res[i];
    }
    for (let i = 0; i < w; i++) {
      for (let j = 0, o = i; j < h; j++, o += w) line[j] = data[o];
      pass(h);
      for (let j = 0, o = i; j < h; j++, o += w) data[o] = res[j];
    }
  }
}

/** how much of a change at (x, y) the selection lets through, 0..1 (1 with no selection) */
export function selectionAt(x: number, y: number): number {
  const m = mask;
  if (!m) return 1;
  const fx = (x - m.x0) / m.cell - 0.5, fy = (y - m.y0) / m.cell - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= m.w || b >= m.h ? 0 : m.data[b * m.w + a]);
  const v = (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty;
  return m.inverted ? 1 - v : v;
}

/** whether a selection limits the brushes now */
export const hasSelection = (): boolean => mask !== null;

/** the edge between selected and not, by marching squares over the cells' middles: segments x0 y0 x1 y1 ... */
function outline(m: Mask): Float32Array {
  const out: number[] = [], { w, h, cell, x0, y0, data } = m;
  const X = (i: number) => x0 + (i + 0.5) * cell, Y = (j: number) => y0 + (j + 0.5) * cell;
  for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) {
    const a = data[j * w + i] > 0.5 ? 1 : 0, b = data[j * w + i + 1] > 0.5 ? 1 : 0, c = data[(j + 1) * w + i + 1] > 0.5 ? 1 : 0, d = data[(j + 1) * w + i] > 0.5 ? 1 : 0;
    const k = a | (b << 1) | (c << 2) | (d << 3);
    if (k === 0 || k === 15) continue;
    // the edges' middles: bottom (a-b), right (b-c), top (d-c), left (a-d)
    const B = [X(i) + cell / 2, Y(j)], R = [X(i + 1), Y(j) + cell / 2], T = [X(i) + cell / 2, Y(j + 1)], L = [X(i), Y(j) + cell / 2];
    const seg = (p: number[], q: number[]) => out.push(p[0], p[1], q[0], q[1]);
    switch (k) {
      case 1: case 14: seg(L, B); break;
      case 2: case 13: seg(B, R); break;
      case 3: case 12: seg(L, R); break;
      case 4: case 11: seg(R, T); break;
      case 6: case 9: seg(B, T); break;
      case 7: case 8: seg(L, T); break;
      case 5: seg(L, T); seg(B, R); break;
      case 10: seg(L, B); seg(R, T); break;
    }
  }
  return new Float32Array(out);
}
