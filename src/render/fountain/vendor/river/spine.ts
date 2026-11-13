// A river's centre path as the build and the editor both take it: Catmull-Rom through its nodes, sampled finely, with
// the distance along it; and its widths along it. A node's width on each side applies where that side's bank handle
// stands: at the node, or moved along the river by the handle's offset (RiverNode.al, .ar), so a bank is shaped along
// the flow as well as across it. The rows stay square across the path (the build carves everything from them); what
// a moved handle changes is where along the river its width is reached. Pure: no three.js, no DOM.
import type { RiverNode } from './model';

/** a point of the path: where, the way it runs (unit), the segment it is on (k: from node k to k + 1) and how far
 *  along that segment by the curve's own parameter (u, 0..1), and how far along the river (s, m) */
export interface SpinePt { x: number; z: number; tx: number; tz: number; k: number; u: number; s: number }

export interface Spine {
  pts: SpinePt[];
  /** each node's distance along the river (m), and the river's length */
  at: number[];
  length: number;
  /** where along the river each node's left and right widths apply (m): its own place moved by its bank handle's
   *  offset, kept in order (each a little past the one before) */
  keysL: number[];
  keysR: number[];
}

/** the spacing of the samples (m; the build's rows are taken from these) */
const FINE = 0.2;
/** the least gap between one bank key and the next (m) */
export const KEY_GAP = 0.1;

const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

export function spine(n: RiverNode[]): Spine {
  const pts: SpinePt[] = [], at: number[] = [];
  if (!n.length) return { pts, at, length: 0, keysL: [], keysR: [] };
  const P = (i: number) => n[Math.max(0, Math.min(n.length - 1, i))];
  let s = 0, px = n[0].x, pz = n[0].z, tx = 0, tz = 1;
  for (let k = 0; k < n.length - 1; k++) {
    const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z), m = Math.max(4, Math.ceil(len / FINE));
    for (let j = 0; j <= m; j++) {
      // (each segment's end is the next one's start; the last node is added once, after them all)
      if (j === m && k < n.length - 2) break;
      const t = j / m, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const dcr = (a: number, b: number, c: number, d: number) => 0.5 * ((-a + c) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t2);
      const x = j === m ? p2.x : cr(p0.x, p1.x, p2.x, p3.x), z = j === m ? p2.z : cr(p0.z, p1.z, p2.z, p3.z);
      s += Math.hypot(x - px, z - pz); px = x; pz = z;
      const dx = dcr(p0.x, p1.x, p2.x, p3.x), dz = dcr(p0.z, p1.z, p2.z, p3.z), l = Math.hypot(dx, dz);
      // (two nodes on one spot: the way it ran before)
      if (l > 1e-9) { tx = dx / l; tz = dz / l; }
      if (j === 0) at.push(s);
      pts.push({ x, z, tx, tz, k, u: t, s });
    }
  }
  if (n.length === 1) pts.push({ x: n[0].x, z: n[0].z, tx, tz, k: 0, u: 0, s: 0 });
  at.push(s);
  const keys = (side: 'l' | 'r') => {
    const out: number[] = [];
    for (let k = 0; k < n.length; k++) {
      const o = (side === 'l' ? n[k].al : n[k].ar) ?? 0;
      let p = o ? Math.max(0, Math.min(s, at[k] + o)) : at[k];
      if (k > 0 && p < out[k - 1] + KEY_GAP) p = out[k - 1] + KEY_GAP;
      out.push(p);
    }
    return out;
  };
  return { pts, at, length: s, keysL: keys('l'), keysR: keys('r') };
}

/** the width on one side at a point of the path (s along it, on segment k at u): eased from one key to the next. Where
 *  neither key of the point's own segment has moved, by the curve's parameter, as it always was */
export function widthAt(n: RiverNode[], sp: Spine, side: 'l' | 'r', s: number, k: number, u: number): number {
  const keys = side === 'l' ? sp.keysL : sp.keysR, w = (i: number) => (side === 'l' ? n[i].wl : n[i].wr), N = keys.length;
  if (k + 1 < N && keys[k] === sp.at[k] && keys[k + 1] === sp.at[k + 1]) return w(k) + (w(k + 1) - w(k)) * smooth(u);
  if (s <= keys[0]) return w(0);
  if (s >= keys[N - 1]) return w(N - 1);
  let j = 0;
  while (j < N - 2 && s >= keys[j + 1]) j++;
  return w(j) + (w(j + 1) - w(j)) * smooth((s - keys[j]) / Math.max(1e-6, keys[j + 1] - keys[j]));
}

/** the path at a distance along it: where, the way it runs, its segment and parameter there */
export function pointAt(sp: Spine, s: number): SpinePt {
  const p = sp.pts;
  if (s <= 0 || p.length < 2) return p[0];
  if (s >= sp.length) return p[p.length - 1];
  let lo = 0, hi = p.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].s <= s) lo = m; else hi = m; }
  const a = p[lo], b = p[hi], f = (s - a.s) / Math.max(1e-9, b.s - a.s);
  const tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f, l = Math.hypot(tx, tz) || 1;
  // (a segment's last sample and the next one's first are the same node: its parameter is the later segment's)
  const u = b.k === a.k ? a.u + (b.u - a.u) * f : a.u + (1 - a.u) * f;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: tx / l, tz: tz / l, k: a.k, u, s };
}

/** the point of the path nearest (x, z) between s0 and s1 along it: how far along, and how far to the left of it
 *  (looking downstream; less than 0 to the right) */
export function nearestOn(sp: Spine, x: number, z: number, s0: number, s1: number): { s: number; across: number } {
  const p = sp.pts;
  let best = 0, bd = Infinity;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    if (b.s < s0 || a.s > s1) continue;
    const ex = b.x - a.x, ez = b.z - a.z, ll = ex * ex + ez * ez;
    const f = ll > 1e-12 ? Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / ll)) : 0;
    const qs = Math.max(s0, Math.min(s1, a.s + (b.s - a.s) * f));
    const d = Math.hypot(a.x + ex * f - x, a.z + ez * f - z);
    if (d < bd) { bd = d; best = qs; }
  }
  const c = pointAt(sp, best);
  // (the left looking downstream: (tz, -tx), as the build's rows take it)
  return { s: best, across: (x - c.x) * c.tz - (z - c.z) * c.tx };
}

/** an end of a river's outline (RiverNode.cap) at `t` across it (-1 its right bank, 1 its left, looking downstream):
 *  how far out past its node (m). Straight between two points; through more, smoothly (a cubic between each two, its
 *  slope at each point the chord's between its neighbours, at the corners the chord's to the next). None: 0, square */
export function capOut(cap: [number, number][] | undefined, t: number): number {
  const n = cap?.length ?? 0;
  if (!cap || n < 2) return 0;
  const tt = Math.max(cap[0][0], Math.min(cap[n - 1][0], t));
  let i = 0;
  while (i < n - 2 && tt > cap[i + 1][0]) i++;
  const [t0, y0] = cap[i], [t1, y1] = cap[i + 1], h = Math.max(1e-6, t1 - t0), u = (tt - t0) / h;
  if (n === 2) return y0 + (y1 - y0) * u;
  const slope = (k: number) => {
    const a = cap[Math.max(0, k - 1)], b = cap[Math.min(n - 1, k + 1)];
    return (b[1] - a[1]) / Math.max(1e-6, b[0] - a[0]);
  };
  const m0 = slope(i) * h, m1 = slope(i + 1) * h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * m1;
}

/** the share of a side's width `across` is at an end (left +, as capOut takes it) */
export const capT = (across: number, wl: number, wr: number): number => Math.max(-1, Math.min(1, across >= 0 ? across / Math.max(1e-3, wl) : across / Math.max(1e-3, wr)));
