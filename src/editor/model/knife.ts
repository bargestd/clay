// Clay's knife (Kobina, 3 Dec 2026: edges offset over an object's surface and dropped "now edits the topology or mesh of
// the source"): lines laid on an object's surface cut into it. Each line walks over the triangles from point to point,
// splitting the edges it crosses and the triangles its points fall in, so that it runs along edges of the object's own.
// The triangles it went through are made again in their pieces, each corner the point it is on (ADD_SMOOTH: a smooth
// surface stays smooth, a flat one flat), one face a triangle's pieces but where the line parts them, so its edges show.
//
// `surfOf`: the nearest point of an object's surface to a place (a grid of its triangles), which the offset over the
// surface (session.ts ride) and the knife put their points on.
import * as THREE from 'three';
import { ADD_SMOOTH, OP, type AddTri, type GeoOp, type Ref } from '../carMesh';
import { cornerOf, own, type Topo } from '../carTopo';
import type { P3 } from './doc';

/** within this of a vertex or an edge: on it (twice the weld's tolerance, doc.ts WELD: no new vertex welds with one there) */
const SNAP = 6e-4;
/** nearer than this (m) the editor's weld may make two vertices one (WELD's tolerance, and a little more) */
const WELD_NEAR = 3.3e-4;
/** the steps a walk from one point to the next may take */
const WALK = 20000;
/** the faces one add may number (ADD_SMOOTH up to 4095) */
const FACES = 4096 - ADD_SMOOTH - 1;
const KEY = 16777216;
const ekey = (a: number, b: number) => (a < b ? a * KEY + b : b * KEY + a);

// ---- the nearest point on a triangle (Ericson, Real-Time Collision Detection 5.1.5), into `o`
function closest(px: number, py: number, pz: number, P: ArrayLike<number>, a: number, b: number, c: number, o: number[]): void {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const abx = P[b * 3] - ax, aby = P[b * 3 + 1] - ay, abz = P[b * 3 + 2] - az;
  const acx = P[c * 3] - ax, acy = P[c * 3 + 1] - ay, acz = P[c * 3 + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const set = (v: number, w: number) => { o[0] = ax + abx * v + acx * w; o[1] = ay + aby * v + acy * w; o[2] = az + abz * v + acz * w; };
  if (d1 <= 0 && d2 <= 0) return set(0, 0);
  const bpx = px - P[b * 3], bpy = py - P[b * 3 + 1], bpz = pz - P[b * 3 + 2];
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return set(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(d1 / (d1 - d3), 0);
  const cpx = px - P[c * 3], cpy = py - P[c * 3 + 1], cpz = pz - P[c * 3 + 2];
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return set(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return set(1 - w, w); }
  const den = 1 / (va + vb + vc);
  set(vb * den, vc * den);
}
const triNormal = (P: ArrayLike<number>, a: number, b: number, c: number, out: THREE.Vector3): THREE.Vector3 => {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
  return out.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
};

// ---- the surface's nearest point

export interface Near { at: THREE.Vector3; k: number; n: THREE.Vector3; d: number }
export interface Surf {
  /** the surface's nearest point to `p` within `reach` (m): on a triangle facing `hint` if one is as near as half again
   *  the nearest (the side of a thin shell a line lies on) */
  near(p: THREE.Vector3, hint?: THREE.Vector3 | null, reach?: number): Near | null;
}
const surfs = new WeakMap<Topo, Surf>();
export function surfOf(T: Topo): Surf {
  let S = surfs.get(T);
  if (S) return S;
  const m = T.mesh, nt = m.idx.length / 3, P = T.vp, V = T.vOf, ks: number[] = [];
  const sizes: number[] = [];
  for (let k = 0; k < nt; k++) {
    if (m.id[k] < 0) continue;
    const a = V[k * 3], b = V[k * 3 + 1], c = V[k * 3 + 2];
    if (a < 0 || a === b || b === c || a === c) continue;
    ks.push(k);
    let s = 0;
    for (let q = 0; q < 3; q++) s = Math.max(s, Math.abs(P[a * 3 + q] - P[b * 3 + q]), Math.abs(P[a * 3 + q] - P[c * 3 + q]));
    sizes.push(s);
  }
  const sorted = [...sizes].sort((x, y) => x - y), h = Math.min(1, Math.max(0.005, 1.5 * (sorted[sorted.length >> 1] ?? 0.01)));
  const cells = new Map<number, number[]>(), big: number[] = [];
  const ci = (x: number) => Math.floor(x / h);
  const ck = (ix: number, iy: number, iz: number) => ((ix + 4096) * 8192 + (iy + 4096)) * 8192 + (iz + 4096);
  for (const k of ks) {
    const a = V[k * 3], b = V[k * 3 + 1], c = V[k * 3 + 2];
    const lo = [0, 1, 2].map((q) => ci(Math.min(P[a * 3 + q], P[b * 3 + q], P[c * 3 + q])));
    const hi = [0, 1, 2].map((q) => ci(Math.max(P[a * 3 + q], P[b * 3 + q], P[c * 3 + q])));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 512) { big.push(k); continue; }
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const key = ck(x, y, z);
      let l = cells.get(key);
      if (!l) cells.set(key, (l = []));
      l.push(k);
    }
  }
  const o = [0, 0, 0], nv = new THREE.Vector3();
  S = {
    near(p, hint, reach = 0.1) {
      let best = Infinity, bk = -1, fb = Infinity, fk = -1;
      const bp = [0, 0, 0], fp = [0, 0, 0], seen = new Set<number>();
      const look = (k: number) => {
        if (seen.has(k)) return;
        seen.add(k);
        const a = V[k * 3], b = V[k * 3 + 1], c = V[k * 3 + 2];
        closest(p.x, p.y, p.z, P, a, b, c, o);
        const d = (o[0] - p.x) ** 2 + (o[1] - p.y) ** 2 + (o[2] - p.z) ** 2;
        if (d < best) { best = d; bk = k; bp[0] = o[0]; bp[1] = o[1]; bp[2] = o[2]; }
        if (hint && d < fb && triNormal(P, a, b, c, nv).dot(hint) > 0) { fb = d; fk = k; fp[0] = o[0]; fp[1] = o[1]; fp[2] = o[2]; }
      };
      for (const k of big) look(k);
      const x0 = ci(p.x), y0 = ci(p.y), z0 = ci(p.z), rings = Math.ceil(reach / h) + 1;
      for (let r = 0; r <= rings; r++) {
        for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
          if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
          const l = cells.get(ck(x0 + x, y0 + y, z0 + z));
          if (l) for (const k of l) look(k);
        }
        // (every cell not yet looked in is further than r cells off)
        const done = (r * h) ** 2;
        if (best <= done && (!hint || fb <= done || fk < 0 && r * h > reach)) break;
      }
      const useF = hint && fk >= 0 && Math.sqrt(fb) <= 1.5 * Math.sqrt(best) + 2e-3;
      const k = useF ? fk : bk, at = useF ? fp : bp, d = Math.sqrt(useF ? fb : best);
      if (k < 0 || d > reach) return null;
      const n = triNormal(P, V[k * 3], V[k * 3 + 1], V[k * 3 + 2], new THREE.Vector3()).normalize();
      return { at: new THREE.Vector3(at[0], at[1], at[2]), k, n, d };
    },
  };
  surfs.set(T, S);
  return S;
}

/** a line laid on the surface: its points each moved to the surface's nearest (one too far off: left out), and between
 *  two whose straight way leaves the surface by more than `tol`, the surface's point nearest its middle, and so on (a line
 *  along an edge there already takes no points of its own on the way) */
export function laid(S: Surf, pts: readonly THREE.Vector3[], closed: boolean, hint?: THREE.Vector3 | null, tol = 1e-3): Near[] {
  const at: Near[] = [];
  let h = hint ?? null;
  for (const p of pts) {
    const q = S.near(p, h, 0.05);
    if (!q) continue;
    at.push(q);
    h = q.n;
  }
  if (at.length < 2) return at;
  const out: Near[] = [at[0]];
  const between = (a: Near, b: Near, depth: number) => {
    if (depth > 8 || a.at.distanceTo(b.at) < 2 * SNAP) return;
    const m = S.near(a.at.clone().add(b.at).multiplyScalar(0.5), a.n.clone().add(b.n), 0.05);
    if (!m || m.d <= tol) return;
    between(a, m, depth + 1);
    out.push(m);
    between(m, b, depth + 1);
  };
  const n = at.length;
  for (let i = 1; i < n + (closed ? 1 : 0); i++) {
    const a = at[i - 1], b = at[i % n];
    between(a, b, 0);
    if (i < n) out.push(b);
  }
  return out;
}

// ---- the knife

export interface Cut {
  ops: GeoOp[];
  /** the edges the lines now run along (the model's frame, by place: the selection's) */
  edges: [P3, P3][];
  /** the object's triangles made again */
  crossed: number;
  /** the stretches of line that found no way over the surface (an edge of it, a hole) */
  missed: number;
  /** each line's vertices in the order it runs (the model's frame), as it is once every line is cut: a run of them for
   *  each stretch that found its way (the bevel, bevel.ts, finds its strip's sides by them) */
  chains: P3[][][];
}

/** `lines` (the model's frame, on or near object `T`'s surface) cut into it: ops that make its triangles again along them */
export function cutOps(T: Topo, lines: readonly { pts: readonly THREE.Vector3[]; closed: boolean; hint?: THREE.Vector3 | null }[]): Cut | { why: string } {
  const m = T.mesh, V = T.vOf, nV = T.nV, S = surfOf(T);
  // the work: vertices (the topology's, then those made), triangles (each its drawn triangle's: `orig`)
  const P: number[] = Array.from(T.vp);
  const ta: number[] = [], tb: number[] = [], tc: number[] = [], orig: number[] = [], live: boolean[] = [];
  const eT = new Map<number, number[]>(), vT = new Map<number, number[]>(), byOrig = new Map<number, number[]>();
  const loaded = new Set<number>(), core = new Set<number>(), changed = new Set<number>(), cuts = new Set<number>();
  const push = <K>(map: Map<K, number[]>, k: K, t: number) => { const l = map.get(k); if (l) l.push(t); else map.set(k, [t]); };
  const pull = <K>(map: Map<K, number[]>, k: K, t: number) => { const l = map.get(k); if (l) { const i = l.indexOf(t); if (i >= 0) l.splice(i, 1); } };
  const corners = (t: number) => [ta[t], tb[t], tc[t]];
  const addTri = (a: number, b: number, c: number, k: number): number => {
    const t = ta.length;
    ta.push(a); tb.push(b); tc.push(c); orig.push(k); live.push(true);
    push(eT, ekey(a, b), t); push(eT, ekey(b, c), t); push(eT, ekey(c, a), t);
    push(vT, a, t); push(vT, b, t); push(vT, c, t); push(byOrig, k, t);
    return t;
  };
  const killTri = (t: number) => {
    live[t] = false;
    const [a, b, c] = corners(t);
    pull(eT, ekey(a, b), t); pull(eT, ekey(b, c), t); pull(eT, ekey(c, a), t);
    pull(vT, a, t); pull(vT, b, t); pull(vT, c, t); pull(byOrig, orig[t], t);
    changed.add(orig[t]);
  };
  const usable = (k: number) => {
    if (k < 0 || m.id[k] < 0) return false;
    const a = V[k * 3], b = V[k * 3 + 1], c = V[k * 3 + 2];
    return a >= 0 && a !== b && b !== c && a !== c;
  };
  const load = (k: number) => { if (loaded.has(k) || !usable(k)) return; loaded.add(k); addTri(V[k * 3], V[k * 3 + 1], V[k * 3 + 2], k); };
  // (a triangle walked through: those on its sides too, whose triangles a split of a side splits with it)
  const coreLoad = (k: number) => {
    if (core.has(k) || !usable(k)) return;
    core.add(k);
    load(k);
    for (let c = 0; c < 3; c++) { const e = T.edgeOf(V[k * 3 + c], V[k * 3 + (c + 1) % 3]); if (e >= 0) for (const j of T.edges[e].tris) load(j); }
  };
  const fan = (u: number): number[] => {
    if (u < nV) for (const k of T.vTris[u]) coreLoad(k);
    const l = vT.get(u) ?? [];
    for (const t of [...l]) coreLoad(orig[t]);
    return [...(vT.get(u) ?? [])];
  };
  const pv = (v: number, out = new THREE.Vector3()) => out.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  const newV = (x: THREE.Vector3) => { P.push(x.x, x.y, x.z); return P.length / 3 - 1; };
  const splitEdge = (i: number, j: number, x: THREE.Vector3): number => {
    const w = newV(x), key = ekey(i, j);
    for (const t of [...(eT.get(key) ?? [])]) {
      // (turned so the edge is its first side, in its own turn)
      let [a, b, c] = corners(t);
      while (!((a === i && b === j) || (a === j && b === i))) [a, b, c] = [b, c, a];
      const k = orig[t];
      killTri(t);
      addTri(a, w, c, k); addTri(w, b, c, k);
    }
    if (cuts.delete(key)) {
      cuts.add(ekey(i, w)); cuts.add(ekey(w, j));
      // (a line's run along the edge split takes the new vertex between its two)
      for (const subs of runs) for (const r of subs) for (let x = 0; x + 1 < r.length; x++) if ((r[x] === i && r[x + 1] === j) || (r[x] === j && r[x + 1] === i)) { r.splice(x + 1, 0, w); x++; }
    }
    return w;
  };
  const splitTri = (t: number, x: THREE.Vector3): number => {
    const w = newV(x), [a, b, c] = corners(t), k = orig[t];
    killTri(t);
    addTri(a, b, w, k); addTri(b, c, w, k); addTri(c, a, w, k);
    return w;
  };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), X = new THREE.Vector3(), o3 = [0, 0, 0];
  /** point `q` (on triangle `t`, near enough) made a vertex: a corner there, a side split, or the triangle split (at the
   *  triangle's nearest point to it) */
  const insertIn = (t: number, q: THREE.Vector3): number => {
    const cs = corners(t);
    closest(q.x, q.y, q.z, P, cs[0], cs[1], cs[2], o3);
    const c = new THREE.Vector3(o3[0], o3[1], o3[2]);
    for (const v of cs) if (pv(v, A).distanceTo(c) < SNAP) return v;
    // (on a side: the side nearest, where a thin triangle has two within a snap)
    let bs = -1, bd = SNAP, bon: THREE.Vector3 | null = null;
    for (let s = 0; s < 3; s++) {
      const i = cs[s], j = cs[(s + 1) % 3];
      pv(i, A); pv(j, B);
      const d = B.clone().sub(A), L2 = d.lengthSq();
      if (L2 < 1e-16) continue;
      const u = Math.min(1, Math.max(0, X.copy(c).sub(A).dot(d) / L2)), on = A.clone().addScaledVector(d, u), dd = on.distanceTo(c);
      if (dd < bd) { bd = dd; bs = s; bon = on; }
    }
    if (bs >= 0 && bon) {
      const i = cs[bs], j = cs[(bs + 1) % 3];
      if (bon.distanceTo(pv(i, A)) < SNAP) return i;
      if (bon.distanceTo(pv(j, A)) < SNAP) return j;
      return splitEdge(i, j, bon);
    }
    return splitTri(t, c);
  };
  /** of triangles `ts`, the one nearest `q` and its distance */
  const nearestOf = (ts: readonly number[], q: THREE.Vector3): { t: number; d: number } => {
    let bt = -1, bd = Infinity;
    for (const t of ts) {
      closest(q.x, q.y, q.z, P, ta[t], tb[t], tc[t], o3);
      const d = Math.hypot(o3[0] - q.x, o3[1] - q.y, o3[2] - q.z);
      if (d < bd) { bd = d; bt = t; }
    }
    return { t: bt, d: bd };
  };
  // (each line's runs of vertices, the run being walked)
  const runs: number[][][] = [];
  let cur: number[] | null = null;
  const addCut = (u: number, w: number) => { if (u === w) return; cuts.add(ekey(u, w)); if (cur) { if (cur[cur.length - 1] !== u) cur.push(u); cur.push(w); } };
  /** a point laid on drawn triangle `k` made a vertex */
  const start = (k: number, q: THREE.Vector3): number => {
    coreLoad(k);
    const ts = byOrig.get(k) ?? [];
    if (!ts.length) return -1;
    return insertIn(nearestOf(ts, q).t, q);
  };
  const N = new THREE.Vector3(), dir = new THREE.Vector3(), pn = new THREE.Vector3(), tn = new THREE.Vector3();
  /** a line's point on the surface's outline that the walk stopped a snap short of (at vertex `u`): the outline's side
   *  there split at it and joined to `u`, so that the cut reaches the outline */
  const toOutline = (u: number, q: THREE.Vector3): number => {
    if (pv(u, A).distanceTo(q) < 1e-6) return u;
    for (const t of fan(u)) {
      let [a, b, c] = corners(t);
      while (a !== u) [a, b, c] = [b, c, a];
      const key = ekey(b, c);
      if ((eT.get(key) ?? []).filter((o) => live[o]).length !== 1) continue;
      pv(b, B); pv(c, C);
      const d = C.clone().sub(B), L2 = d.lengthSq();
      if (L2 < 1e-16) continue;
      const s = Math.max(0, Math.min(1, X.copy(q).sub(B).dot(d) / L2)), x = B.clone().addScaledVector(d, s);
      if (x.distanceTo(q) > 1e-6) continue;
      // (u within a weld of the outline: the sliver between taken away, u on the outline itself)
      if (x.distanceTo(pv(u, A)) < WELD_NEAR && x.distanceTo(B) >= 1e-6 && x.distanceTo(C) >= 1e-6) {
        killTri(t);
        if (cuts.delete(key)) { cuts.add(ekey(b, u)); cuts.add(ekey(u, c)); }
        return u;
      }
      const w = x.distanceTo(B) < 1e-6 ? b : x.distanceTo(C) < 1e-6 ? c : splitEdge(b, c, x);
      addCut(u, w);
      return w;
    }
    return u;
  };
  /** of the triangles `ts` round vertex `u` (at `Pu`), the far side crossing the way (plane `pn`, ahead `dn`) nearest,
   *  within a snap (the walk's step past it too short to take otherwise) */
  const nearCross = (u: number, Pu: THREE.Vector3, ts: readonly number[], pn: THREE.Vector3, dn: THREE.Vector3): { t: number; i: number; j: number; x: THREE.Vector3 } | null => {
    let got: { t: number; i: number; j: number; x: THREE.Vector3; score: number } | null = null;
    for (const t of ts) {
      let [a, b, c] = corners(t);
      while (a !== u) [a, b, c] = [b, c, a];
      pv(b, B); pv(c, C);
      const sb = pn.dot(X.subVectors(B, Pu)), sc = pn.dot(X.subVectors(C, Pu));
      if (!(sb * sc < 0)) continue;
      const x = B.clone().lerp(C, sb / (sb - sc)), r = x.clone().sub(Pu), L = r.length(), f = r.dot(dn);
      if (L < 1e-6 || f <= 0) continue;
      if (!got || f / L > got.score) got = { t, i: b, j: c, x, score: f / L };
    }
    return got;
  };
  /** vertex `u` of triangle `t` lying within a weld of its far side (i, j): the triangle past that side split at `u` and
   *  `t` (a sliver) taken away, so that `u` is on the side (the four corners round as they were: a turn of the side) */
  const absorb = (u: number, t: number, i: number, j: number): boolean => {
    const key = ekey(i, j), t2 = (eT.get(key) ?? []).find((o) => o !== t && live[o]);
    if (t2 === undefined) return false;
    let [a, b, c] = corners(t2);
    while (c === i || c === j) [a, b, c] = [b, c, a];
    if (c === u) return false;
    const k2 = orig[t2];
    killTri(t); killTri(t2);
    addTri(a, u, c, k2); addTri(u, b, c, k2);
    if (cuts.delete(key)) {
      cuts.add(ekey(i, u)); cuts.add(ekey(u, j));
      for (const subs of runs) for (const r of subs) for (let x = 0; x + 1 < r.length; x++) if ((r[x] === i && r[x + 1] === j) || (r[x] === j && r[x + 1] === i)) { r.splice(x + 1, 0, u); x++; }
    }
    return true;
  };
  /** of the triangles `ts` round vertex `u` (at `Pu`), one whose far side crosses the way (plane `pn`, ahead `dn`) within a
   *  snap of `u`: that side turned (flipped) where the triangle past it is of the same drawn triangle and not a cut */
  const turnNear = (u: number, Pu: THREE.Vector3, ts: readonly number[], pn: THREE.Vector3, dn: THREE.Vector3): boolean => {
    for (const t of ts) {
      let [a, b, c] = corners(t);
      while (a !== u) [a, b, c] = [b, c, a];
      pv(b, B); pv(c, C);
      const sb = pn.dot(X.subVectors(B, Pu)), sc = pn.dot(X.subVectors(C, Pu));
      if (!(sb * sc < 0)) continue;
      const x = B.clone().lerp(C, sb / (sb - sc));
      if (x.distanceTo(Pu) > 2 * SNAP || x.clone().sub(Pu).dot(dn) < -SNAP) continue;
      const key = ekey(b, c);
      if (cuts.has(key)) continue;
      const t2 = (eT.get(key) ?? []).find((o) => o !== t && live[o]);
      if (t2 === undefined || orig[t2] !== orig[t]) continue;
      const x2 = corners(t2).find((v) => v !== b && v !== c);
      if (x2 === undefined || x2 === u) continue;
      const k = orig[t];
      killTri(t); killTri(t2);
      // (the four round as they ran: u, b, the far corner, c)
      addTri(u, b, x2, k); addTri(u, x2, c, k);
      return true;
    }
    return false;
  };
  /** from vertex `u` over the surface to `q`: the vertex there (-1: no way found) */
  const walk = (u0: number, q: THREE.Vector3): number => {
    let u = u0, bestD = Infinity, stale = 0;
    for (let step = 0; step < WALK; step++) {
      const Pu = pv(u, new THREE.Vector3()), dq = Pu.distanceTo(q);
      if (dq < SNAP) return dq > 1e-6 ? toOutline(u, q) : u;
      if (dq < bestD - 1e-6) { bestD = dq; stale = 0; } else if (++stale > 40) return -1;
      const ts = fan(u);
      if (!ts.length) return -1;
      // (q on a triangle round u: made a vertex there, joined to u by a side)
      const nt = nearestOf(ts, q);
      if (nt.d < SNAP) { const w = insertIn(nt.t, q); addCut(u, w); return toOutline(w, q); }
      // (else the plane through u along the way to q, upright on the surface there, and where it leaves the fan ahead)
      N.set(0, 0, 0);
      for (const t of ts) N.add(triNormal(P, ta[t], tb[t], tc[t], tn));
      dir.subVectors(q, Pu);
      pn.crossVectors(dir, N);
      if (pn.lengthSq() < 1e-20) pn.crossVectors(dir, triNormal(P, ta[ts[0]], tb[ts[0]], tc[ts[0]], tn));
      if (pn.lengthSq() < 1e-20) return -1;
      pn.normalize();
      const dn = dir.clone().normalize();
      let best: { score: number; v: number } | { score: number; i: number; j: number; x: THREE.Vector3 } | null = null;
      for (const t of ts) {
        let [a, b, c] = corners(t);
        while (a !== u) [a, b, c] = [b, c, a];
        pv(b, B); pv(c, C);
        const sb = pn.dot(X.subVectors(B, Pu)), sc = pn.dot(X.subVectors(C, Pu));
        for (const [v, s, Q] of [[b, sb, B], [c, sc, C]] as const) {
          const r = X.subVectors(Q, Pu), L = r.length();
          if (Math.abs(s) < 1e-4 * Math.max(L, 1e-3) && r.dot(dn) > 0) { const score = r.dot(dn) / L; if (!best || score > best.score) best = { score, v }; }
        }
        if (sb * sc < 0) {
          const x = B.clone().lerp(C, sb / (sb - sc)), r = x.clone().sub(Pu), L = r.length(), f = r.dot(dn);
          if (f > 0 && L > SNAP) { const score = f / L; if (!best || score > best.score) best = { score, i: b, j: c, x }; }
        }
      }
      if (!best) {
        // (a side ahead passing all but through u, too near to step onto: turned, the triangle past it brought round u)
        if (turnNear(u, Pu, ts, pn, dn)) continue;
        // (else that side stepped onto, however short the step)
        const nc = nearCross(u, Pu, ts, pn, dn);
        if (!nc) return -1;
        // (u all but on that side, within a weld: the triangle past it split at u, the sliver between gone)
        if (nc.x.distanceTo(Pu) < WELD_NEAR && absorb(u, nc.t, nc.i, nc.j)) continue;
        const w2 = pv(nc.i, A).distanceTo(nc.x) < SNAP ? nc.i : pv(nc.j, A).distanceTo(nc.x) < SNAP ? nc.j : splitEdge(nc.i, nc.j, nc.x);
        addCut(u, w2);
        u = w2;
        continue;
      }
      let w: number;
      if ('v' in best) w = best.v;
      else {
        const { i, j, x } = best;
        // (past q along the way: q itself, on the triangle ahead, as near as it comes)
        if (x.clone().sub(Pu).dot(dn) > dq + SNAP) {
          w = insertIn(nearestOf(ts, q).t, q);
          addCut(u, w);
          return toOutline(w, q);
        }
        w = pv(i, A).distanceTo(x) < SNAP ? i : pv(j, A).distanceTo(x) < SNAP ? j : splitEdge(i, j, x);
      }
      addCut(u, w);
      u = w;
    }
    return -1;
  };

  // ---- each line: laid on the surface, its first point made a vertex, then walked from point to point
  let missed = 0;
  const begin = (subs: number[][], u: number) => { cur = u >= 0 ? [u] : null; if (cur) subs.push(cur); };
  for (const L of lines) {
    const subs: number[][] = [];
    runs.push(subs);
    if (L.pts.length < 2) continue;
    const pts = laid(S, L.pts, L.closed, L.hint);
    if (pts.length < 2) { missed++; continue; }
    let u = start(pts[0].k, pts[0].at);
    begin(subs, u);
    const first = u;
    for (let i = 1; i < pts.length; i++) {
      const w = u >= 0 ? walk(u, pts[i].at) : -1;
      if (w >= 0) { u = w; continue; }
      missed++;
      u = start(pts[i].k, pts[i].at);
      begin(subs, u);
    }
    if (L.closed && u >= 0 && first >= 0 && u !== first) { if (walk(u, pv(first)) < 0) missed++; }
    cur = null;
  }
  if (!cuts.size) return { why: 'the lines found no way over the surface (draw them on it, or nearer)' };

  // ---- the triangles made again: those cut, and the rest of any face of several they were part of
  const remade = new Set<number>(changed);
  for (const k of changed) { const f = T.faces[T.face[k]]; if (f && f.tris.length > 1) for (const j of f.tris) if (usable(j)) remade.add(j); }
  const outT: number[] = [];
  for (const k of remade) {
    if (!loaded.has(k)) load(k);
    for (const t of byOrig.get(k) ?? []) if (live[t]) outT.push(t);
  }
  // (a vertex's point on drawn triangle k: its own corner, else where it lies between k's corners)
  const refIn = (k: number, v: number): Ref => {
    const c = v < nV ? cornerOf(T, k, v) : -1;
    if (c >= 0) return own(T, k, c);
    pv(V[k * 3], A); pv(V[k * 3 + 1], B); pv(V[k * 3 + 2], C); pv(v, X);
    const e0 = B.clone().sub(A), e1 = C.clone().sub(A), e2 = X.clone().sub(A);
    const d00 = e0.dot(e0), d01 = e0.dot(e1), d11 = e1.dot(e1), d20 = e2.dot(e0), d21 = e2.dot(e1), den = d00 * d11 - d01 * d01;
    let wb = den ? (d11 * d20 - d01 * d21) / den : 0, wc = den ? (d00 * d21 - d01 * d20) / den : 0, wa = 1 - wb - wc;
    wa = Math.max(0, wa); wb = Math.max(0, wb); wc = Math.max(0, wc);
    const s = wa + wb + wc || 1;
    return [m.id[k], wa / s, wb / s];
  };
  // (faces: a triangle's pieces one, and those of a face of several, but where a line parts them)
  const up = new Map<number, number>(outT.map((t) => [t, t]));
  const root = (t: number): number => { let r = t; while (up.get(r) !== r) r = up.get(r)!; let x = t; while (x !== r) { const n = up.get(x)!; up.set(x, r); x = n; } return r; };
  const inOut = new Set(outT);
  for (const t of outT) {
    const cs = corners(t);
    for (let s = 0; s < 3; s++) {
      const key = ekey(cs[s], cs[(s + 1) % 3]);
      if (cuts.has(key)) continue;
      for (const j of eT.get(key) ?? []) {
        if (j === t || !inOut.has(j)) continue;
        if (orig[j] === orig[t] || T.face[orig[j]] === T.face[orig[t]]) up.set(root(j), root(t));
      }
    }
  }
  const fOf = new Map<number, number>();
  const groups: AddTri[][] = [];
  for (const t of outT) {
    const r = root(t);
    let f = fOf.get(r);
    if (f === undefined) { f = fOf.size; fOf.set(r, f); }
    const g = Math.floor(f / FACES);
    (groups[g] ??= []).push({ f: ADD_SMOOTH + (f % FACES), c: [refIn(orig[t], ta[t]), refIn(orig[t], tb[t]), refIn(orig[t], tc[t])] });
  }
  const ops: GeoOp[] = remade.size ? [{ op: OP.DELETE, ids: [...remade].map((k) => m.id[k]) }, ...groups.map((tris): GeoOp => ({ op: OP.ADD, ids: [], tris }))] : [];
  const p3 = (v: number): P3 => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const edges = [...cuts].map((key): [P3, P3] => [p3(Math.floor(key / KEY)), p3(key % KEY)]);
  return { ops, edges, crossed: changed.size, missed, chains: runs.map((subs) => subs.filter((r) => r.length > 1).map((r) => r.map(p3))) };
}

// ---- edges offset over the surface (the Offset tool with edges selected, session.ts ride)

/** a run of the selection's edges: its vertices' places, the way the surface faces at each, and across the run there */
export interface Run { pts: THREE.Vector3[]; ns: THREE.Vector3[]; side: THREE.Vector3[]; closed: boolean }

/** edges `es` as runs: parted where three or more meet, a loop closed */
export function runsOf(T: Topo, es: readonly number[]): Run[] {
  const at = new Map<number, number[]>();
  for (const e of es) for (const v of [T.edges[e].a, T.edges[e].b]) { const l = at.get(v); if (l) l.push(e); else at.set(v, [e]); }
  const used = new Set<number>(), out: number[][] = [], closedOf: boolean[] = [];
  const other = (e: number, v: number) => (T.edges[e].a === v ? T.edges[e].b : T.edges[e].a);
  const follow = (v0: number, e0: number) => {
    const vs = [v0];
    let v = v0, e: number | undefined = e0;
    while (e !== undefined && !used.has(e)) {
      used.add(e);
      v = other(e, v);
      vs.push(v);
      const l: number[] = at.get(v) ?? [];
      e = l.length === 2 ? l.find((x) => !used.has(x)) : undefined;
    }
    return vs;
  };
  // (from each end and each meeting of three or more, then the loops left)
  for (const [v, l] of at) if (l.length !== 2) for (const e of l) if (!used.has(e)) { out.push(follow(v, e)); closedOf.push(false); }
  for (const e of es) if (!used.has(e)) { const vs = follow(T.edges[e].a, e); if (vs[vs.length - 1] === vs[0]) vs.pop(); out.push(vs); closedOf.push(true); }
  const tn = new THREE.Vector3();
  return out.map((vs, r) => {
    const closed = closedOf[r], n = vs.length, pts = vs.map((v) => new THREE.Vector3(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    const ns = vs.map((v) => {
      const s = new THREE.Vector3();
      for (const k of T.vTris[v]) s.add(triNormal(T.vp, T.vOf[k * 3], T.vOf[k * 3 + 1], T.vOf[k * 3 + 2], tn).normalize());
      return s.lengthSq() > 1e-20 ? s.normalize() : new THREE.Vector3(0, 1, 0);
    });
    const side = pts.map((p, i) => {
      const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)], b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
      const t = b.clone().sub(a);
      const s = ns[i].clone().cross(t);
      return s.lengthSq() > 1e-20 ? s.normalize() : new THREE.Vector3();
    });
    return { pts, ns, side, closed };
  });
}

/** run `R` moved over the surface: each point `d` metres across it (its left, looking along it with the surface
 *  facing up; less than none, its right), a few millimetres at a time and put back on the surface each step; or slid
 *  by `slide` and put on the surface */
export function rideRun(S: Surf, R: Run, d: number, slide?: THREE.Vector3 | null): THREE.Vector3[] {
  return R.pts.map((p, i) => {
    if (slide) return S.near(p.clone().add(slide), R.ns[i], 0.2)?.at ?? p.clone().add(slide);
    let x = p.clone(), n = R.ns[i].clone(), dir = R.side[i].clone().multiplyScalar(Math.sign(d)), left = Math.abs(d);
    if (dir.lengthSq() < 0.5) return x;
    for (let k = 0; left > 1e-9 && k < 400; k++) {
      const st = Math.min(3e-3, left);
      const q = S.near(x.clone().addScaledVector(dir, st), n, 0.05);
      if (!q) break;
      x = q.at;
      // (the way across kept on the surface as it turns)
      dir.addScaledVector(q.n, -dir.dot(q.n));
      if (dir.lengthSq() < 1e-12) break;
      dir.normalize();
      n = q.n;
      left -= st;
    }
    return x;
  });
}
