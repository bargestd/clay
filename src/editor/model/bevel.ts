// Clay's rounds, bevels and scallops of edges (Kobina, 3 Dec 2026: "another thing I want is to be able to round/bevel/
// filet/scallop an edge or selected edges to change the shape there. controllable by amount").
//
// An edge between two faces: each face cut back `w` metres from it over the surface (the knife, knife.ts, cuts the two
// lines in), what lay between taken away and a strip made in its place, across from one line to the other:
//   round (a fillet)  an arc meeting both faces smoothly (on an edge going in, it fills the corner);
//   bevel (chamfer)   flat across;
//   scallop           a scoop about the edge itself (the Shapes' corners' "scooped", in three dimensions).
// Where three or more edges rounded meet, a patch closes the corner (a ball's for a round); where a run of them ends at
// a face across its end (a box's edge at the box's side), that face is cut along the strip's end; elsewhere (an edge
// ending in a smooth cloth) a small wall closes it.
//
// An open edge (a cloth's or a sheet's outline): its corners shaped as the Shapes' are, each cut back `w` along its two
// sides: rounded, cut straight, or scooped about the corner; a corner going in has the surface grown out to the curve.
//
// What comes back is operations: the knife's, then the triangles between taken away and the strip's added
// (ADD_SMOOTH: each corner its own), every corner then put where the strip has it, with its normal (VPUT).
import * as THREE from 'three';
import { ADD_SMOOTH, OP, type AddTri, type GeoOp, type Ref } from '../carMesh';
import { cornerOf, own, type Topo } from '../carTopo';
import { topoOf, withOps, type Obj, type P3 } from './doc';
import { cutOps, surfOf, type Surf } from './knife';

export type BevelKind = 'round' | 'chamfer' | 'scallop';
export interface BevelOpts { kind: BevelKind; w: number; segs: number }
export interface BevelOut {
  ops: GeoOp[];
  /** the ids of the triangles made (to select them) */
  made: number[];
  /** the runs of edges rounded, the corners of open edges shaped, those left (no room, nothing to shape) */
  runs: number; corners: number; left: number;
}
export const BEVEL_NAMES: Record<BevelKind, string> = { round: 'rounded', chamfer: 'bevelled', scallop: 'scalloped' };

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (T: Topo, v: number): V3 => V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]);
const p3 = (v: V3): P3 => [v.x, v.y, v.z];
/** an edge with a dihedral of more than this (or open, or of more than two faces): a corner to slide along */
const SHARP = Math.cos((25 * Math.PI) / 180);

const triN = (T: Topo, k: number): V3 => {
  const a = at(T, T.vOf[k * 3]), b = at(T, T.vOf[k * 3 + 1]), c = at(T, T.vOf[k * 3 + 2]);
  const n = b.sub(a).cross(c.sub(a));
  return n.lengthSq() > 1e-24 ? n.normalize() : V(0, 1, 0);
};
const third = (T: Topo, k: number, a: number, b: number): number => {
  for (let c = 0; c < 3; c++) { const v = T.vOf[k * 3 + c]; if (v !== a && v !== b) return v; }
  return -1;
};
/** across triangle `k` from its side (a, b): at right angles to the side, into the triangle */
const inward = (T: Topo, k: number, a: number, b: number): V3 => {
  const A = at(T, a), t = at(T, b).sub(A).normalize(), d = at(T, third(T, k, a, b)).sub(A);
  d.addScaledVector(t, -d.dot(t));
  return d.lengthSq() > 1e-24 ? d.normalize() : V();
};
/** whether triangle `k` runs from `a` to `b` (its turn: the left of the way, seen from outside) */
const runsAB = (T: Topo, k: number, a: number, b: number): boolean => {
  const x = T.vOf[k * 3], y = T.vOf[k * 3 + 1], z = T.vOf[k * 3 + 2];
  return (x === a && y === b) || (y === a && z === b) || (z === a && x === b);
};
const sharp = (T: Topo, e: number): boolean => {
  const t = T.edges[e].tris;
  return t.length !== 2 || Math.abs(triN(T, t[0]).dot(triN(T, t[1]))) < SHARP;
};
/** the miter of two ways across (unit): the point `w` across both lines is `w` times it */
const miter = (a: V3, b: V3): V3 => {
  const c = 1 + a.dot(b);
  if (c < 0.12) { const m = a.clone().add(b); return m.lengthSq() > 1e-6 ? m.normalize().multiplyScalar(3) : a.clone(); }
  return a.clone().add(b).divideScalar(c);
};
/** from `p` `len` metres the way `dir` over the surface, a few millimetres a step, put back on it each step */
function ride(S: Surf, p: V3, dir: V3, len: number, hint: V3): V3 {
  let x = p.clone(), n = hint.clone().normalize(), left = len;
  const d = dir.clone().normalize(), step = Math.max(3e-3, len / 120);
  for (let k = 0; left > 1e-9 && k < 800; k++) {
    const st = Math.min(step, left), q = S.near(x.clone().addScaledVector(d, st), n, Math.max(0.05, 3 * st));
    if (!q) return x.addScaledVector(d, left);
    x = q.at;
    d.addScaledVector(q.n, -d.dot(q.n));
    if (d.lengthSq() < 1e-12) break;
    d.normalize();
    n = q.n;
    left -= st;
  }
  return x;
}

/** across the profile from `L` (s 0) to `R` (s 1) about the corner `C`: `tan` the way along the edge there, `out` the
 *  way the faces face (a scoop of a flat crease goes the other way) */
function profile(kind: BevelKind, L: V3, C: V3, R: V3, s: number, tan: V3 | null, out: V3): V3 {
  if (s <= 0) return L.clone();
  if (s >= 1) return R.clone();
  if (kind === 'chamfer') return L.clone().lerp(R, s);
  const a = L.clone().sub(C), b = R.clone().sub(C), ap = a.clone(), bp = b.clone();
  if (tan) { ap.addScaledVector(tan, -ap.dot(tan)); bp.addScaledVector(tan, -bp.dot(tan)); }
  if (ap.lengthSq() < 1e-18 || bp.lengthSq() < 1e-18) return L.clone().lerp(R, s);
  const th = ap.angleTo(bp);
  if (kind === 'round') {
    // (a rational quadratic Bézier through L and R, C its control point: a circle's arc where C is as far from both)
    const w = Math.sin(th / 2), b0 = (1 - s) * (1 - s), b1 = 2 * s * (1 - s) * w, b2 = s * s, sum = b0 + b1 + b2;
    return L.clone().multiplyScalar(b0 / sum).addScaledVector(C, b1 / sum).addScaledVector(R, b2 / sum);
  }
  // (scallop: the arc about C from L to R; all but straight across, a half round into the surface)
  const sn = Math.sin(th);
  if (sn > 0.05) return C.clone().addScaledVector(a, Math.sin((1 - s) * th) / sn).addScaledVector(b, Math.sin(s * th) / sn);
  if (th < 0.5) return L.clone().lerp(R, s);
  const r = a.length() * (1 - s) + b.length() * s, u = a.clone().normalize(), inn = out.clone().multiplyScalar(-1);
  inn.addScaledVector(u, -inn.dot(u));
  if (inn.lengthSq() < 1e-12) return L.clone().lerp(R, s);
  inn.normalize();
  return C.clone().addScaledVector(u, r * Math.cos(s * Math.PI)).addScaledVector(inn, r * Math.sin(s * Math.PI));
}

/** a point on object `T`'s surface nearest `p`, as a point on its triangle (null: nothing near) */
function refNear(T: Topo, S: Surf, p: V3, hint: V3 | null, reach: number): { ref: Ref; n: V3 } | null {
  const q = S.near(p, hint, reach);
  if (!q) return null;
  const k = q.k, ia = T.vOf[k * 3], ib = T.vOf[k * 3 + 1], ic = T.vOf[k * 3 + 2];
  for (const [c, v] of [[0, ia], [1, ib], [2, ic]] as const) if (at(T, v).distanceToSquared(q.at) < 1e-12) return { ref: own(T, k, c), n: q.n };
  const A = at(T, ia), e0 = at(T, ib).sub(A), e1 = at(T, ic).sub(A), e2 = q.at.clone().sub(A);
  const d00 = e0.dot(e0), d01 = e0.dot(e1), d11 = e1.dot(e1), d20 = e2.dot(e0), d21 = e2.dot(e1), den = d00 * d11 - d01 * d01;
  let wb = den ? (d11 * d20 - d01 * d21) / den : 0, wc = den ? (d00 * d21 - d01 * d20) / den : 0, wa = 1 - wb - wc;
  wa = Math.max(0, wa); wb = Math.max(0, wb); wc = Math.max(0, wc);
  const s = wa + wb + wc || 1;
  return { ref: [T.mesh.id[k], wa / s, wb / s], n: q.n };
}

/** a polygon (3D, about facing `n`) cut into triangles (ear clipping); null where it will not go */
function earClip3(P: readonly V3[], n: V3): [number, number, number][] | null {
  const N = P.length;
  if (N < 3) return null;
  const u = Math.abs(n.x) < 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  u.addScaledVector(n, -u.dot(n)).normalize();
  const w = n.clone().cross(u);
  const xy = P.map((p) => [p.dot(u), p.dot(w)] as const);
  let area = 0;
  for (let i = 0; i < N; i++) { const [x0, y0] = xy[i], [x1, y1] = xy[(i + 1) % N]; area += x0 * y1 - x1 * y0; }
  const sgn = area >= 0 ? 1 : -1, idx = [...Array(N).keys()], out: [number, number, number][] = [];
  const cross = (a: number, b: number, c: number) => (xy[b][0] - xy[a][0]) * (xy[c][1] - xy[a][1]) - (xy[b][1] - xy[a][1]) * (xy[c][0] - xy[a][0]);
  const inside = (p: number, a: number, b: number, c: number) => sgn * cross(a, b, p) >= -1e-14 && sgn * cross(b, c, p) >= -1e-14 && sgn * cross(c, a, p) >= -1e-14;
  let guard = 0;
  while (idx.length > 3 && guard++ < N * N + 10) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (sgn * cross(a, b, c) <= 1e-16) continue;
      if (idx.some((p) => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) {
      // (all but flat: the rest as a fan)
      for (let i = 1; i + 1 < idx.length; i++) out.push([idx[0], idx[i], idx[i + 1]]);
      return out;
    }
  }
  out.push([idx[0], idx[1], idx[2]]);
  return out;
}

// ---- the work

interface Seg { a: number; b: number; kL: number; kR: number; dL: V3; dR: V3; nL: V3; nR: V3 }
interface Chain { vs: number[]; closed: boolean }
type EndMode = 'junction' | 'slide' | 'free';
/** how a run's end is closed: a patch with the others meeting there, the face across it cut along the profile, a wall
 *  (a smooth surface going on), or left open (it ends at the surface's outline) */
interface End { J: number; mode: EndMode; how: 'cut' | 'sliver' | 'patch' | 'open'; L: V3; R: V3; xn: V3 | null; open: boolean }
interface RunWork {
  ch: Chain; segs: Seg[];
  /** the offsets' points, each run vertex's (laid on the surface) */
  Ls: V3[]; Rs: V3[];
  /** the profiles' corners and how far along each is */
  cp: V3[]; us: number[];
  ends: [End | null, End | null];
  /** the lines cut for it: its two sides and its ends' */
  li: { L: number; R: number; e0: number; e1: number };
}
interface Pt { pos: V3; n: V3 | null; want: V3; ref: Ref }
interface Tri { p: [number, number, number]; f: number; smooth: boolean }

/** edges `es` of object `o` rounded, bevelled or scalloped by `opt` */
export function bevelOps(o: Obj, es: readonly number[], opt: BevelOpts): BevelOut | { why: string } {
  const T = topoOf(o), S = surfOf(T), w = opt.w;
  if (!(w >= 1.5e-3)) return { why: 'too small to shape (a millimetre and a half at least)' };
  const segsN = opt.kind === 'chamfer' ? 1 : Math.max(2, Math.min(32, Math.round(opt.segs)));
  const inner = es.filter((e) => T.edges[e]?.tris.length === 2), outer = es.filter((e) => T.edges[e]?.tris.length === 1);
  if (!inner.length && !outer.length) return { why: 'select edges of its faces (lines of its own have no faces to shape)' };
  const selSet = new Set(inner);
  const lines: { pts: V3[]; closed: boolean; hint: V3 | null }[] = [];
  const addLine = (pts: V3[], closed = false, hint: V3 | null = null) => { lines.push({ pts, closed, hint }); return lines.length - 1; };
  const reach = Math.max(0.1, 3 * w);
  const lay = (p: V3, hint: V3 | null) => S.near(p, hint, reach)?.at ?? p.clone();

  // ---- edges between faces: their runs, each segment's two sides
  const chains: Chain[] = [];
  {
    const atV = new Map<number, number[]>();
    for (const e of inner) for (const v of [T.edges[e].a, T.edges[e].b]) { const l = atV.get(v); if (l) l.push(e); else atV.set(v, [e]); }
    const used = new Set<number>(), other = (e: number, v: number) => (T.edges[e].a === v ? T.edges[e].b : T.edges[e].a);
    const follow = (v0: number, e0: number) => {
      const vs = [v0];
      let v = v0, e: number | undefined = e0;
      while (e !== undefined && !used.has(e)) { used.add(e); v = other(e, v); vs.push(v); const l: number[] = atV.get(v) ?? []; e = l.length === 2 ? l.find((x) => !used.has(x)) : undefined; }
      return vs;
    };
    for (const [v, l] of atV) if (l.length !== 2) for (const e of l) if (!used.has(e)) chains.push({ vs: follow(v, e), closed: false });
    for (const e of inner) if (!used.has(e)) { const vs = follow(T.edges[e].a, e); if (vs.length > 2 && vs[vs.length - 1] === vs[0]) { vs.pop(); chains.push({ vs, closed: true }); } else chains.push({ vs, closed: false }); }
  }
  const selAt = (v: number) => T.vEdges[v].filter((e) => selSet.has(e)).length;
  const runs: RunWork[] = [];
  for (const ch of chains) {
    const n = ch.vs.length, ns = ch.closed ? n : n - 1, segs: Seg[] = [];
    let prevN: V3 | null = null;
    for (let i = 0; i < ns; i++) {
      const a = ch.vs[i], b = ch.vs[(i + 1) % n], e = T.edgeOf(a, b), [k1, k2] = T.edges[e].tris;
      let kL = k1, kR = k2;
      const r1 = runsAB(T, k1, a, b), r2 = runsAB(T, k2, a, b);
      if (r2 && !r1) { kL = k2; kR = k1; }
      else if (r1 === r2 && prevN && triN(T, k2).dot(prevN) > triN(T, k1).dot(prevN)) { kL = k2; kR = k1; }
      const nL = triN(T, kL), nR = triN(T, kR);
      prevN = nL;
      segs.push({ a, b, kL, kR, dL: inward(T, kL, a, b), dR: inward(T, kR, a, b), nL, nR });
    }
    runs.push({ ch, segs, Ls: [], Rs: [], cp: [], us: [], ends: [null, null], li: { L: -1, R: -1, e0: -1, e1: -1 } });
  }

  /** at a run's end `J` on its side triangle `k0` (across the edge to `x0`): round the triangles there, crossing what is
   *  neither selected nor a corner, to the first edge that is */
  const fan = (J: number, k0: number, x0: number): { kind: 'sel' | 'sharp' | 'none'; e: number; k: number } => {
    let k = k0, x = x0;
    const e0 = T.edgeOf(J, x0);
    for (let step = 0; step < 64; step++) {
      const y = third(T, k, J, x), e = y >= 0 ? T.edgeOf(J, y) : -1;
      // (round to the run's own edge again: nothing between)
      if (e < 0 || e === e0) break;
      if (selSet.has(e)) return { kind: 'sel', e, k };
      if (sharp(T, e)) return { kind: 'sharp', e, k };
      const nk = T.edges[e].tris.find((t) => t !== k);
      if (nk === undefined || nk === k0) break;
      k = nk; x = y;
    }
    return { kind: 'none', e: -1, k: -1 };
  };
  /** a run's end at `J`, segment `sg` its last, `x` the run's next vertex: each side's point and how it ends */
  const endOf = (J: number, sg: Seg, x: number): End => {
    const pJ = at(T, J), tAway = at(T, x).sub(pJ).normalize();
    const side = (k: number, d: V3, n: V3): { p: V3; m: EndMode; open?: boolean } => {
      const f = fan(J, k, x);
      if (f.kind === 'sel') {
        const y = T.edges[f.e].a === J ? T.edges[f.e].b : T.edges[f.e].a, de = inward(T, f.k, J, y), m = miter(d, de);
        return { p: ride(S, pJ, m, w * m.length(), n.clone().add(triN(T, f.k))), m: 'junction' };
      }
      if (f.kind === 'sharp') {
        const y = T.edges[f.e].a === J ? T.edges[f.e].b : T.edges[f.e].a, u = at(T, y).sub(pJ), len = u.length();
        u.divideScalar(len || 1);
        const sin = u.clone().cross(tAway).length(), a = sin > 1e-6 ? w / sin : Infinity;
        if (sin >= 0.25 && a <= 0.95 * len && u.dot(d) > 0) return { p: pJ.clone().addScaledVector(u, a), m: 'slide', open: T.edges[f.e].tris.length === 1 };
      }
      return { p: ride(S, pJ, d, w, n), m: 'free' };
    };
    const L = side(sg.kL, sg.dL, sg.nL), R = side(sg.kR, sg.dR, sg.nR);
    const mode: EndMode = selAt(J) >= 3 ? 'junction' : L.m === 'slide' && R.m === 'slide' ? 'slide' : 'free';
    return { J, mode, how: mode === 'junction' ? 'patch' : 'sliver', L: lay(L.p, sg.nL), R: lay(R.p, sg.nR), xn: null, open: !!(L.open && R.open) };
  };

  for (const r of runs) {
    const { ch, segs } = r, n = ch.vs.length, ns = segs.length;
    for (let i = 0; i < n; i++) {
      const p = at(T, ch.vs[i]);
      if (ch.closed || (i > 0 && i < n - 1)) {
        const si = segs[(i - 1 + ns) % ns], so = segs[i % ns], mL = miter(si.dL, so.dL), mR = miter(si.dR, so.dR);
        r.Ls.push(lay(ride(S, p, mL, w * mL.length(), si.nL.clone().add(so.nL)), so.nL));
        r.Rs.push(lay(ride(S, p, mR, w * mR.length(), si.nR.clone().add(so.nR)), so.nR));
        r.cp.push(p);
        continue;
      }
      const e = i === 0 ? endOf(ch.vs[0], segs[0], ch.vs[1]) : endOf(ch.vs[n - 1], segs[ns - 1], ch.vs[n - 2]);
      r.ends[i === 0 ? 0 : 1] = e;
      r.Ls.push(e.L); r.Rs.push(e.R);
      // (a corner's patch: the profile's corner where its two points stand across the edge, not at the corner itself)
      if (e.mode === 'junction') {
        const sg = i === 0 ? segs[0] : segs[ns - 1], A = at(T, sg.a), B = at(T, sg.b), d = B.clone().sub(A), mid = e.L.clone().add(e.R).multiplyScalar(0.5);
        const t = d.lengthSq() > 1e-18 ? mid.clone().sub(A).dot(d) / d.lengthSq() : 0;
        r.cp.push(A.clone().addScaledVector(d, Math.max(0, Math.min(1, t))));
      } else r.cp.push(p);
    }
    let u = 0;
    r.us = r.cp.map((p, i) => (u += i ? p.distanceTo(r.cp[i - 1]) : 0));
    // (the end's profile on a face across it: cut along it; else a wall closes it)
    for (const [j, e] of r.ends.entries()) {
      if (!e || e.mode === 'junction') continue;
      const sg = j === 0 ? segs[0] : segs[ns - 1], out = sg.nL.clone().add(sg.nR).normalize(), C = at(T, e.J);
      const mid = profile(opt.kind, e.L, C, e.R, 0.5, null, out), q = S.near(mid, out, reach);
      const fq = q ? T.face[q.k] : -1, fL = T.face[sg.kL], fR = T.face[sg.kR];
      if (q && q.d < Math.max(1e-3, 0.03 * w) && fq !== fL && fq !== fR && Math.abs(q.n.dot(sg.nL)) < 0.985 && Math.abs(q.n.dot(sg.nR)) < 0.985) { e.how = 'cut'; e.xn = q.n.clone(); }
      // (ending at the outline: left open, unless a face across stands there to close it in, as at a step's side where
      // the round fills the corner going in)
      else if (e.open) {
        const tan = at(T, sg.b).sub(at(T, sg.a)).normalize();
        if (!T.vTris[e.J].some((k) => Math.abs(triN(T, k).dot(tan)) > 0.9)) e.how = 'open';
      }
    }
  }
  if (runs.some((r) => r.Ls.some((p, i) => p.distanceTo(r.Rs[i]) < 1e-3))) return { why: 'the faces there leave no room for it' };

  // ---- the lines to cut: each run's sides, its ends'
  for (const r of runs) {
    r.li.L = addLine(r.Ls, r.ch.closed, r.segs[0].nL);
    r.li.R = addLine(r.Rs, r.ch.closed, r.segs[0].nR);
    for (const [j, e] of r.ends.entries()) {
      if (!e || e.mode === 'junction' || e.how === 'open') continue;
      const sg = j === 0 ? r.segs[0] : r.segs[r.segs.length - 1], out = sg.nL.clone().add(sg.nR).normalize(), C = at(T, e.J);
      const pts = e.how === 'cut' ? Array.from({ length: segsN + 1 }, (_, k) => (k === 0 ? e.L : k === segsN ? e.R : lay(profile(opt.kind, e.L, C, e.R, k / segsN, null, out), out))) : [e.L, C, e.R];
      const hint = e.how === 'cut' ? e.xn : sg.nL;
      if (j === 0) r.li.e0 = addLine(pts, false, hint); else r.li.e1 = addLine(pts, false, hint);
    }
  }
  // (a corner where three or more meet: its runs' ends in turn round it, the gaps between them cut along the surface)
  const junctions = new Map<number, { r: RunWork; j: 0 | 1 }[]>();
  for (const r of runs) for (const j of [0, 1] as const) { const e = r.ends[j]; if (e?.mode === 'junction') { const l = junctions.get(e.J); if (l) l.push({ r, j }); else junctions.set(e.J, [{ r, j }]); } }
  interface Corner { J: number; N: V3; ends: { r: RunWork; j: 0 | 1; right: V3; left: V3; leftIsL: boolean }[]; gaps: number[] }
  const corners: Corner[] = [];
  for (const [J, list] of junctions) {
    const pJ = at(T, J), N = V();
    for (const k of T.vTris[J]) N.add(triN(T, k));
    if (N.lengthSq() < 1e-12) N.set(0, 1, 0);
    N.normalize();
    const ref0 = (() => { const r = list[0].r, x = list[0].j === 0 ? r.ch.vs[1] : r.ch.vs[r.ch.vs.length - 2], o = at(T, x).sub(pJ); return o.addScaledVector(N, -o.dot(N)).normalize(); })();
    const ref1 = N.clone().cross(ref0);
    const ends = list.map(({ r, j }) => {
      const x = j === 0 ? r.ch.vs[1] : r.ch.vs[r.ch.vs.length - 2], o = at(T, x).sub(pJ), e = r.ends[j]!;
      const leftIsL = o.clone().cross(e.L.clone().sub(pJ)).dot(N) > 0;
      return { r, j, right: leftIsL ? e.R : e.L, left: leftIsL ? e.L : e.R, leftIsL, ang: Math.atan2(o.dot(ref1), o.dot(ref0)) };
    }).sort((a, b) => a.ang - b.ang);
    const gaps: number[] = [];
    for (let i = 0; i < ends.length; i++) {
      const A = ends[i].left, B = ends[(i + 1) % ends.length].right;
      gaps.push(A.distanceTo(B) > 5e-4 ? addLine([A, B]) : -1);
    }
    corners.push({ J, N, ends, gaps });
  }

  // ---- open edges: their corners
  interface OCorner { V: number; p1: V3; p2: V3; b1: number; b2: number; convex: boolean; line: number; curve: V3[]; n: V3; lines: number[] }
  const ocorners: OCorner[] = [];
  let left = 0;
  if (outer.length) {
    const openAt = (v: number) => T.vEdges[v].filter((e) => T.edges[e].tris.length === 1);
    const other = (e: number, v: number) => (T.edges[e].a === v ? T.edges[e].b : T.edges[e].a);
    const cand = new Set<number>();
    for (const e of outer) { cand.add(T.edges[e].a); cand.add(T.edges[e].b); }
    const shaped = new Set<number>();
    /** along the outline from `v` by edge `e0`: the point `d` metres on (short of half the way to another corner shaped),
     *  the edge it is on and the vertex past it on the way back */
    const along = (v: number, e0: number, d: number): { p: V3; back: number } | null => {
      let u = v, e = e0, gone = 0;
      const path: { a: number; b: number; L: number }[] = [];
      for (let guard = 0; guard < 4096; guard++) {
        const x = other(e, u), L = at(T, u).distanceTo(at(T, x));
        path.push({ a: u, b: x, L });
        gone += L;
        if (shaped.has(x) || gone >= d) break;
        const next = openAt(x).find((f) => f !== e);
        if (next === undefined || x === v) break;
        u = x; e = next;
      }
      const end = path[path.length - 1], total = gone, lim = shaped.has(end.b) && end.b !== v ? Math.min(d, total * 0.45) : Math.min(d, total);
      if (lim < 1e-3) return null;
      let s = 0;
      for (const st of path) {
        if (s + st.L >= lim - 1e-12) { const t = (lim - s) / (st.L || 1); return { p: at(T, st.a).lerp(at(T, st.b), t), back: st.a }; }
        s += st.L;
      }
      return null;
    };
    // (the turn at a vertex: between the points `w` along the outline each way, so that a curve drawn in short edges is
    // no corner, and a corner cut in two short turns one; a turn of a twelfth of a round or less goes on as it is; of the
    // turns within `w` of each other, the sharpest)
    const turnAt = (v: number): number => {
      const oe = openAt(v);
      if (oe.length !== 2) return Math.PI;
      const a = along(v, oe[0], w), b = along(v, oe[1], w), P = at(T, v);
      if (!a || !b) return Math.PI;
      const da = a.p.clone().sub(P), db = b.p.clone().sub(P);
      return da.lengthSq() > 1e-18 && db.lengthSq() > 1e-18 ? da.angleTo(db) : Math.PI;
    };
    const turns = [...cand].map((v) => ({ v, th: turnAt(v) })).filter((x) => x.th < (5 * Math.PI) / 6 && x.th > 0.03).sort((a, b) => a.th - b.th);
    for (const { v } of turns) if (![...shaped].some((u) => at(T, u).distanceTo(at(T, v)) < w)) shaped.add(v);
    for (const v of shaped) {
      const oe = openAt(v);
      const A = along(v, oe[0], w), B = along(v, oe[1], w);
      if (!A || !B) { left++; continue; }
      let sum = 0;
      for (const k of T.vTris[v]) {
        const c = cornerOf(T, k, v), P = at(T, v), a = at(T, T.vOf[k * 3 + (c + 1) % 3]).sub(P), b = at(T, T.vOf[k * 3 + (c + 2) % 3]).sub(P);
        if (a.lengthSq() > 1e-18 && b.lengthSq() > 1e-18) sum += a.angleTo(b);
      }
      const n = V();
      for (const k of T.vTris[v]) n.add(triN(T, k));
      n.normalize();
      // (the corner the profile turns about: where the outline's two ways at the curve's ends meet, a corner cut in two
      // short turns as it was before; else the vertex)
      const convex = sum < Math.PI - 0.05;
      let C = at(T, v);
      {
        const d1 = at(T, A.back).sub(A.p), d2 = at(T, B.back).sub(B.p);
        if (d1.lengthSq() > 1e-12 && d2.lengthSq() > 1e-12) {
          d1.normalize(); d2.normalize();
          const r = A.p.clone().sub(B.p), b = d1.dot(d2), d = d1.dot(r), e = d2.dot(r), den = 1 - b * b;
          if (den > 1e-3) {
            const s1 = (b * e - d) / den, s2 = (e - b * d) / den;
            if (s1 > 0 && s2 > 0 && s1 < 3 * w && s2 < 3 * w) C = A.p.clone().addScaledVector(d1, s1).add(B.p.clone().addScaledVector(d2, s2)).multiplyScalar(0.5);
          }
        }
      }
      const curve = Array.from({ length: segsN + 1 }, (_, k) => profile(opt.kind, A.p, C, B.p, k / segsN, null, n));
      // (a corner sticking out: the curve cut in and what is past it taken away; going in: the surface grown to it, the
      // outline split where the curve meets it)
      const line = convex ? addLine(curve.map((p, k) => (k === 0 || k === segsN ? p : lay(p, n))), false, n) : -1;
      const lns = convex ? [line] : [addLine([A.p, at(T, A.back)], false, n), addLine([B.p, at(T, B.back)], false, n)];
      ocorners.push({ V: v, p1: A.p, p2: B.p, b1: A.back, b2: B.back, convex, line, curve, n, lines: lns });
    }
  }
  // (two corners' curves crossing (a scoop's bite reaching the next): the gentler corner left as it is)
  {
    const cross2 = (P: V3[], Q: V3[], n: V3): boolean => {
      const u = Math.abs(n.x) < 0.9 ? V(1, 0, 0) : V(0, 1, 0);
      u.addScaledVector(n, -u.dot(n)).normalize();
      const v = n.clone().cross(u), f = (p: V3) => [p.dot(u), p.dot(v)] as const;
      const p2 = P.map(f), q2 = Q.map(f), side = (a: readonly number[], b: readonly number[], c: readonly number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      for (let i = 0; i + 1 < p2.length; i++) for (let j = 0; j + 1 < q2.length; j++) {
        const a = p2[i], b = p2[i + 1], c = q2[j], d = q2[j + 1];
        if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
      }
      return false;
    };
    const turnOf = (oc: OCorner) => oc.p1.clone().sub(at(T, oc.V)).angleTo(oc.p2.clone().sub(at(T, oc.V)));
    for (let i = 0; i < ocorners.length; i++) for (let j = i + 1; j < ocorners.length; j++) {
      const A = ocorners[i], B = ocorners[j];
      if (A.p1.distanceTo(B.p1) > 8 * w + 0.01 || !cross2(A.curve, B.curve, A.n.clone().add(B.n).normalize())) continue;
      const drop = turnOf(A) < turnOf(B) ? j : i, oc = ocorners[drop];
      for (const li of oc.lines) lines[li] = { ...lines[li], pts: [] };
      ocorners.splice(drop, 1);
      left++;
      i = -1;
      break;
    }
  }
  if (!runs.length && !ocorners.length) return { why: left ? 'its corners leave no room for it' : 'the outline runs straight there: no corner to shape' };

  // ---- cut, then the surface as it is after
  // (an outline's corner whose cut finds no way over the surface, alone or with those before it (the outline too crooked
  // there): left as it is, the rest shaped)
  if (ocorners.length) {
    const own = new Set(ocorners.flatMap((oc) => oc.lines)), keep = lines.map((L, i) => (own.has(i) ? { ...L, pts: [] as V3[] } : L));
    const missedBy = (ls: typeof lines) => { const ci = cutOps(T, ls); return 'why' in ci ? Infinity : ci.missed; };
    // (nothing else to cut: nothing missed yet)
    let base = keep.some((L) => L.pts.length > 1) ? missedBy(keep) : 0;
    for (const oc of [...ocorners]) {
      const trial = keep.map((L, i) => (oc.lines.includes(i) ? lines[i] : L)), m = missedBy(trial);
      if (m > base || !Number.isFinite(m)) { ocorners.splice(ocorners.indexOf(oc), 1); left++; continue; }
      for (const i of oc.lines) keep[i] = lines[i];
      base = m;
    }
    for (const [i, L] of keep.entries()) lines[i] = L;
    if (!runs.length && !ocorners.length) return { why: 'its corners leave no room for it (the cut finds no way over the surface there): try less' };
  }
  const c = cutOps(T, lines);
  if ('why' in c) return { why: c.why };
  if (c.missed) return { why: 'too wide for the faces there (a cut found no way over the surface): try less' };
  const o2 = withOps(o, c.ops), T2 = topoOf(o2), S2 = surfOf(T2), n2 = T2.mesh.nIds;
  const vOfPos = (q: P3) => T2.find(q[0], q[1], q[2]);
  const chainOf = (li: number): number[] | null => {
    if (li < 0) return null;
    const subs = c.chains[li];
    if (!subs || subs.length !== 1) return null;
    const vs = subs[0].map(vOfPos);
    return vs.some((v) => v < 0) ? null : vs;
  };
  const cutE = new Set<number>();
  for (const subs of c.chains) for (const sub of subs) for (let i = 0; i + 1 < sub.length; i++) { const a = vOfPos(sub[i]), b = vOfPos(sub[i + 1]); const e = a >= 0 && b >= 0 ? T2.edgeOf(a, b) : -1; if (e >= 0) cutE.add(e); }
  const flood = (seeds: Iterable<number>): Set<number> => {
    const got = new Set<number>(), todo = [...seeds];
    for (const k of todo) got.add(k);
    while (todo.length) {
      const k = todo.pop()!;
      for (let cn = 0; cn < 3; cn++) {
        const e = T2.edgeOf(T2.vOf[k * 3 + cn], T2.vOf[k * 3 + (cn + 1) % 3]);
        if (e < 0 || cutE.has(e) || T2.edges[e].tris.length !== 2) continue;
        for (const j of T2.edges[e].tris) if (!got.has(j)) { got.add(j); todo.push(j); }
      }
    }
    return got;
  };

  const pts: Pt[] = [], tris: Tri[] = [];
  const byV = new Map<number, number>();
  let faceN = 0;
  const ptV = (v: number, want: V3): number => {
    let i = byV.get(v);
    if (i !== undefined) return i;
    const k = T2.vTris[v][0], cn = k >= 0 ? cornerOf(T2, k, v) : -1;
    if (k === undefined || cn < 0) return -1;
    i = pts.length;
    pts.push({ pos: at(T2, v), n: null, want: want.clone(), ref: own(T2, k, cn) });
    byV.set(v, i);
    return i;
  };
  const ptNew = (pos: V3, n: V3 | null, want: V3, hint: V3): number => {
    const r = refNear(T2, S2, pos, hint, Math.max(0.2, 4 * w));
    if (!r) return -1;
    pts.push({ pos, n, want: want.clone(), ref: r.ref });
    return pts.length - 1;
  };
  const tri = (a: number, b: number, cc: number, f: number, smooth: boolean) => {
    if (a < 0 || b < 0 || cc < 0 || a === b || b === cc || a === cc) return;
    const A = pts[a].pos, nn = pts[b].pos.clone().sub(A).cross(pts[cc].pos.clone().sub(A));
    if (nn.lengthSq() < 1e-20) return;
    tris.push({ p: [a, b, cc], f, smooth });
  };
  const orientBy = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      const t = tris[i], [a, b, cc] = t.p, A = pts[a].pos, nn = pts[b].pos.clone().sub(A).cross(pts[cc].pos.clone().sub(A));
      const want = pts[a].want.clone().add(pts[b].want).add(pts[cc].want);
      if (nn.dot(want) < 0) t.p = [a, cc, b];
    }
  };
  /** triangles `from`..`to` turned to agree with those before them where they share a side (each side the other way) */
  const orientLike = (from: number, to: number, before: number) => {
    const dir = new Set<string>();
    for (let i = 0; i < before; i++) { const [a, b, cc] = tris[i].p; dir.add(`${a},${b}`); dir.add(`${b},${cc}`); dir.add(`${cc},${a}`); }
    for (let i = from; i < to; i++) {
      const [a, b, cc] = tris[i].p;
      for (const [x, y] of [[a, b], [b, cc], [cc, a]]) {
        if (dir.has(`${x},${y}`)) { for (let j = from; j < to; j++) { const p = tris[j].p; tris[j].p = [p[0], p[2], p[1]]; } return; }
        if (dir.has(`${y},${x}`)) return;
      }
    }
  };

  // ---- each run's strip
  let regionA = new Set<number>();
  const seedsA: number[] = [];
  for (const r of runs) for (const sg of r.segs) {
    const a = T2.find(...p3(at(T, sg.a))), b = T2.find(...p3(at(T, sg.b))), e = a >= 0 && b >= 0 ? T2.edgeOf(a, b) : -1;
    if (e >= 0) seedsA.push(...T2.edges[e].tris);
  }
  // (a run ending at a face across it: its corner goes, every triangle round it with it)
  for (const r of runs) for (const e of r.ends) if (e?.how === 'cut') { const v = T2.find(...p3(at(T, e.J))); if (v >= 0) seedsA.push(...T2.vTris[v]); }
  if (runs.length) {
    regionA = flood(seedsA);
    // (a strip that leaks past its lines: too wide for the faces there)
    const room = 4.2 * w + 2e-3;
    for (const k of regionA) for (let cn = 0; cn < 3; cn++) {
      const p = at(T2, T2.vOf[k * 3 + cn]);
      let best = Infinity;
      for (const r of runs) for (let i = 0; i + 1 < r.ch.vs.length + (r.ch.closed ? 1 : 0); i++) {
        const A = at(T, r.ch.vs[i]), B = at(T, r.ch.vs[(i + 1) % r.ch.vs.length]), d = B.clone().sub(A), L2 = d.lengthSq();
        const t = L2 > 1e-18 ? Math.max(0, Math.min(1, p.clone().sub(A).dot(d) / L2)) : 0;
        best = Math.min(best, p.distanceTo(A.clone().addScaledVector(d, t)));
      }
      if (best > room) return { why: 'too wide for the faces there (the strip runs past them): try less' };
    }
  }
  const stripCols = new Map<RunWork, { start: number[]; end: number[] }>();
  for (const r of runs) {
    const Lc = chainOf(r.li.L), Rc = chainOf(r.li.R);
    if (!Lc || !Rc) return { why: 'a side of the strip did not cut in cleanly: try another amount' };
    const ns = r.us.length, Ut = r.ch.closed ? r.us[ns - 1] + r.cp[ns - 1].distanceTo(r.cp[0]) : r.us[ns - 1];
    const usLine = r.ch.closed ? [...r.us, Ut] : r.us, Lline = r.ch.closed ? [...r.Ls, r.Ls[0]] : r.Ls, Rline = r.ch.closed ? [...r.Rs, r.Rs[0]] : r.Rs;
    const paramOf = (chain: number[], line: V3[]): number[] => {
      const out: number[] = [];
      let si = 0, last = 0;
      for (const v of chain) {
        const p = at(T2, v);
        let best = Infinity, bu = last, bs = si;
        for (let s = si; s < Math.min(line.length - 1, si + 4); s++) {
          const A = line[s], d = line[s + 1].clone().sub(A), L2 = d.lengthSq(), t = L2 > 1e-18 ? Math.max(0, Math.min(1, p.clone().sub(A).dot(d) / L2)) : 0;
          const dd = p.distanceTo(A.clone().addScaledVector(d, t));
          if (dd < best - 1e-9) { best = dd; bu = usLine[s] + t * (usLine[s + 1] - usLine[s]); bs = s; }
        }
        si = bs;
        last = Math.max(last, bu);
        out.push(last);
      }
      out[0] = 0;
      out[out.length - 1] = Ut;
      return out;
    };
    const Lu = paramOf(Lc, Lline), Ru = paramOf(Rc, Rline);
    // (the places along: the sides' vertices', those of the two sides within a weld of each other one place, so that no
    // two columns of the strip weld into one)
    const tol = Math.min(1e-3, 0.05 * w), marks = [...Lu.map((u, i) => ({ u, L: i, R: -1 })), ...Ru.map((u, i) => ({ u, L: -1, R: i }))].sort((a, b) => a.u - b.u);
    // (the first place and the last: both sides' first vertices and last; those between grouped)
    const nLc = Lu.length - 1, nRc = Ru.length - 1, mid = marks.filter((x) => x.L !== 0 && x.R !== 0 && x.L !== nLc && x.R !== nRc);
    const U: number[] = [0], iL = new Map<number, number>([[0, 0]]), iR = new Map<number, number>([[0, 0]]);
    for (let q = 0; q < mid.length;) {
      let e = q + 1, hasL = mid[q].L >= 0, hasR = mid[q].R >= 0;
      while (e < mid.length && mid[e].u - mid[q].u < tol && !(mid[e].L >= 0 && hasL) && !(mid[e].R >= 0 && hasR)) { hasL ||= mid[e].L >= 0; hasR ||= mid[e].R >= 0; e++; }
      const ci = U.length, grp = mid.slice(q, e);
      U.push(grp.reduce((t, x) => t + x.u, 0) / grp.length);
      for (const x of grp) { if (x.L >= 0) iL.set(ci, x.L); if (x.R >= 0) iR.set(ci, x.R); }
      q = e;
    }
    U.push(Ut); iL.set(U.length - 1, nLc); iR.set(U.length - 1, nRc);
    // (a place within a weld of the last kept, or of the end: only its side's vertex, no profile across, lest two weld)
    const thin = new Set<number>();
    for (let ci = 1, kept = 0; ci < U.length - 1; ci++) { if (U[ci] - U[kept] < tol || Ut - U[ci] < tol) thin.add(ci); else kept = ci; }
    const lerpChain = (chain: number[], cu: number[], u: number): V3 => {
      let i = 0;
      while (i + 1 < cu.length - 1 && cu[i + 1] < u) i++;
      const a = cu[i], b = cu[i + 1] ?? a, t = b > a ? Math.max(0, Math.min(1, (u - a) / (b - a))) : 0;
      return at(T2, chain[i]).lerp(at(T2, chain[Math.min(i + 1, chain.length - 1)]), t);
    };
    const cpLine = r.ch.closed ? [...r.cp, r.cp[0]] : r.cp, segsW = r.segs, nsg = segsW.length;
    const outOf = (i: number) => segsW[Math.min(i, nsg - 1)].nL.clone().add(segsW[Math.min(i, nsg - 1)].nR).normalize();
    const segDir = (i: number) => cpLine[i + 1].clone().sub(cpLine[i]).normalize();
    /** the profile's corner `u` along, the way along there (at a run's vertex: between its two segments), the way the
     *  faces face, the segment */
    const frame = (u: number): { C: V3; tan: V3; out: V3; si: number } => {
      let i = 0;
      while (i + 1 < usLine.length - 1 && usLine[i + 1] < u) i++;
      const a = usLine[i], b = usLine[i + 1], t = b > a ? Math.max(0, Math.min(1, (u - a) / (b - a))) : 0;
      const C = cpLine[i].clone().lerp(cpLine[i + 1], t);
      let tan = segDir(i), out = outOf(i);
      const j = t < 1e-9 ? i : t > 1 - 1e-9 ? i + 1 : -1;
      if (j >= 0 && (r.ch.closed || (j > 0 && j < cpLine.length - 1))) {
        const sp = (j - 1 + nsg) % nsg, sn = j % nsg;
        tan = segDir(sp).add(segDir(sn)).normalize();
        out = outOf(sp).add(outOf(sn)).normalize();
      }
      return { C, tan, out, si: Math.min(i, nsg - 1) };
    };
    const f = faceN++, kind = opt.kind, smooth = kind !== 'chamfer';
    // (the columns: one each place along, a point each row; the first and last rows only where the sides have a vertex)
    const cols: number[][] = [];
    const endCut = (j: 0 | 1) => { const e = r.ends[j]; return e && e.how === 'cut' ? chainOf(j === 0 ? r.li.e0 : r.li.e1) : null; };
    const cut0 = endCut(0), cut1 = endCut(1);
    const extras: { start: Map<number, number[]>; end: Map<number, number[]> } = { start: new Map(), end: new Map() };
    const cutColumn = (chainV: number[], startL: number, which: 'start' | 'end'): number[] => {
      // (the end's profile as cut: each row's point the cut's vertex nearest it, those between rows kept to go in)
      const fr = frame(which === 'start' ? 0 : Ut), Lp = at(T2, startL), e = r.ends[which === 'start' ? 0 : 1]!;
      const Cc = at(T, e.J), Lq = e.L, Rq = e.R;
      const want = Array.from({ length: segsN + 1 }, (_, k) => profile(kind, Lq, Cc, Rq, k / segsN, null, fr.out));
      const vs = chainV[0] === startL || at(T2, chainV[0]).distanceTo(Lp) < at(T2, chainV[chainV.length - 1]).distanceTo(Lp) ? chainV : [...chainV].reverse();
      const rowAt: number[] = [], sOf = vs.map((v) => {
        const p = at(T2, v);
        let best = Infinity, bs = 0;
        for (let k = 0; k < segsN; k++) {
          const A = want[k], d = want[k + 1].clone().sub(A), L2 = d.lengthSq(), t = L2 > 1e-18 ? Math.max(0, Math.min(1, p.clone().sub(A).dot(d) / L2)) : 0;
          const dd = p.distanceTo(A.clone().addScaledVector(d, t));
          if (dd < best) { best = dd; bs = (k + t) / segsN; }
        }
        return bs;
      });
      for (let k = 0; k <= segsN; k++) {
        let bi = 0, bd = Infinity;
        vs.forEach((_, i) => { const d = Math.abs(sOf[i] - k / segsN); if (d < bd) { bd = d; bi = i; } });
        rowAt.push(bi);
      }
      rowAt[0] = 0; rowAt[segsN] = vs.length - 1;
      const col = rowAt.map((i) => ptV(vs[i], fr.out));
      for (let k = 0; k < segsN; k++) {
        const between = vs.slice(rowAt[k] + 1, rowAt[k + 1]).map((v) => ptV(v, fr.out));
        if (between.length) extras[which].set(k, between);
      }
      return col;
    };
    for (const [ci, u] of U.entries()) {
      const fr = frame(u), col: number[] = [];
      const li = iL.get(ci), ri = iR.get(ci);
      const Lp = lerpChain(Lc, Lu, u), Rp = lerpChain(Rc, Ru, u);
      col.push(li !== undefined ? ptV(Lc[li], fr.out) : -1);
      for (let k = 1; k < segsN; k++) {
        if (thin.has(ci)) { col.push(-1); continue; }
        const P = profile(kind, Lp, fr.C, Rp, k / segsN, fr.tan, fr.out);
        let nn: V3 | null = null;
        if (smooth) {
          const h = 0.5 / segsN, d = profile(kind, Lp, fr.C, Rp, Math.min(1, k / segsN + h), fr.tan, fr.out).sub(profile(kind, Lp, fr.C, Rp, Math.max(0, k / segsN - h), fr.tan, fr.out));
          nn = d.cross(fr.tan).normalize();
          if (nn.dot(fr.out) < 0) nn.negate();
        }
        col.push(ptNew(P, nn, fr.out, k / segsN < 0.5 ? segsW[fr.si].nL : segsW[fr.si].nR));
      }
      col.push(ri !== undefined ? ptV(Rc[ri], fr.out) : -1);
      // (the first and last rows' normals: the profile's there, a round meeting the faces smoothly)
      if (smooth) for (const [k, s0] of [[0, 0], [segsN, 1]] as const) {
        const i = col[k];
        if (i < 0 || pts[i].n) continue;
        const d = s0 === 0 ? profile(kind, Lp, fr.C, Rp, 0.5 / segsN, fr.tan, fr.out).sub(Lp) : Rp.clone().sub(profile(kind, Lp, fr.C, Rp, 1 - 0.5 / segsN, fr.tan, fr.out));
        const nn = d.cross(fr.tan).normalize();
        if (nn.dot(fr.out) < 0) nn.negate();
        pts[i].n = nn;
      }
      cols.push(col);
    }
    if (r.ch.closed) cols[cols.length - 1] = cols[0];
    if (cut0) cols[0] = cutColumn(cut0, Lc[0], 'start');
    if (cut1) cols[cols.length - 1] = cutColumn(cut1, Lc[Lc.length - 1], 'end');
    if (cols.some((col, ci) => !thin.has(ci) && col.slice(1, segsN).some((x) => x < 0))) return { why: 'the strip found no surface near it' };
    const t0 = tris.length;
    for (let k = 0; k < segsN; k++) {
      const A = cols.map((col, i) => ({ p: col[k], u: U[i] })).filter((x) => x.p >= 0), B = cols.map((col, i) => ({ p: col[k + 1], u: U[i] })).filter((x) => x.p >= 0);
      let i = 0, j = 0;
      const band: [number, number, number][] = [];
      while (i < A.length - 1 || j < B.length - 1) {
        if (i < A.length - 1 && (j >= B.length - 1 || A[i + 1].u <= B[j + 1].u)) { band.push([A[i].p, A[i + 1].p, B[j].p]); i++; }
        else { band.push([A[i].p, B[j + 1].p, B[j].p]); j++; }
      }
      // (the cut ends' vertices between rows: the triangle on the end's side fanned through them)
      const fanAt = (a: number, b: number, mid: number[] | undefined, fromEnd: boolean) => {
        if (!mid?.length) return;
        const order = fromEnd ? [...band.keys()].reverse() : [...band.keys()];
        const ti = order.find((q) => band[q].includes(a) && band[q].includes(b));
        if (ti === undefined) return;
        const x = band[ti].find((p) => p !== a && p !== b)!, chain = [a, ...mid, b], out: [number, number, number][] = [];
        for (let q = 0; q + 1 < chain.length; q++) out.push([chain[q], chain[q + 1], x]);
        band.splice(ti, 1, ...out);
      };
      if (cut0) fanAt(A[0].p, B[0].p, extras.start.get(k), false);
      if (cut1) fanAt(A[A.length - 1].p, B[B.length - 1].p, extras.end.get(k), true);
      for (const [a, b, cc] of band) tri(a, b, cc, f, smooth);
    }
    orientBy(t0, tris.length);
    stripCols.set(r, { start: cols[0], end: cols[cols.length - 1] });
  }
  const stripTris = tris.length;

  // ---- the walls closing ends in a smooth surface: the end's profile down to the line cut across through its corner
  for (const r of runs) for (const j of [0, 1] as const) {
    const e = r.ends[j];
    if (!e || e.how !== 'sliver') continue;
    const sv = chainOf(j === 0 ? r.li.e0 : r.li.e1), col = j === 0 ? stripCols.get(r)!.start : stripCols.get(r)!.end;
    if (!sv) return { why: 'an end of the strip did not cut in cleanly: try another amount' };
    const sg = j === 0 ? r.segs[0] : r.segs[r.segs.length - 1], tan = at(T, sg.b).sub(at(T, sg.a)).normalize();
    // (the chain runs L, the corner, R: back from R to L, the column from L to R)
    const vL = byV.get(sv[0]) ?? ptV(sv[0], tan), vR = ptV(sv[sv.length - 1], tan);
    const back = sv.slice(1, -1).reverse().map((v) => ptV(v, tan));
    const colLR = col[0] === vL ? col : [...col].reverse();
    if (colLR[0] !== vL || colLR[colLR.length - 1] !== vR) continue;
    const poly = [...colLR, ...back];
    const f = faceN++, t0 = tris.length, cut = earClip3(poly.map((i) => pts[i].pos), tan);
    if (!cut) continue;
    for (const [a, b, cc] of cut) tri(poly[a], poly[b], poly[cc], f, false);
    orientLike(t0, tris.length, stripTris);
  }

  // ---- the corners where three or more meet: a patch across the loop of their ends
  for (const cn of corners) {
    const loop: number[] = [];
    const pJ = at(T, cn.J);
    for (let i = 0; i < cn.ends.length; i++) {
      const { r, j, leftIsL } = cn.ends[i], col = j === 0 ? stripCols.get(r)!.start : stripCols.get(r)!.end;
      // (the column runs from L to R: right to left of the way out of the corner)
      const seq = leftIsL ? [...col].reverse() : col;
      for (const p of seq) if (loop[loop.length - 1] !== p) loop.push(p);
      const g = cn.gaps[i], gv = chainOf(g);
      if (gv) for (const v of gv.slice(1, -1)) loop.push(ptV(v, cn.N));
    }
    while (loop.length > 1 && loop[0] === loop[loop.length - 1]) loop.pop();
    if (loop.length < 3 || loop.some((x) => x < 0)) continue;
    const Q = loop.map((i) => pts[i].pos), mid = Q.reduce((s, p) => s.add(p), V()).divideScalar(Q.length);
    const kind = opt.kind, f = faceN++, t0 = tris.length;
    let O = pJ.clone(), rad = 0;
    if (kind === 'round') {
      // (the ball's middle: `w` in from each face round the corner, as near as they let it)
      const A = new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0), b = V(), seen: V3[] = [];
      for (const k of T.vTris[cn.J]) {
        const n = triN(T, k);
        if (seen.some((s) => s.dot(n) > 0.999)) continue;
        seen.push(n);
        const e = A.elements;
        e[0] += n.x * n.x; e[3] += n.x * n.y; e[6] += n.x * n.z; e[1] += n.y * n.x; e[4] += n.y * n.y; e[7] += n.y * n.z; e[2] += n.z * n.x; e[5] += n.z * n.y; e[8] += n.z * n.z;
        b.addScaledVector(n, n.dot(pJ) - w);
      }
      if (Math.abs(A.determinant()) > 1e-4) O = b.applyMatrix3(A.clone().invert());
      else O = pJ.clone().addScaledVector(cn.N, -w * 1.5);
      rad = Q.reduce((s, p) => s + p.distanceTo(O), 0) / Q.length;
    } else if (kind === 'scallop') rad = Q.reduce((s, p) => s + p.distanceTo(pJ), 0) / Q.length;
    const onBall = (p: V3): V3 => (kind === 'round' ? O.clone().add(p.clone().sub(O).setLength(rad)) : kind === 'scallop' ? pJ.clone().add(p.clone().sub(pJ).setLength(rad)) : p.clone());
    const nOf = (p: V3): V3 | null => {
      if (kind === 'chamfer') return null;
      const nn = kind === 'round' ? p.clone().sub(O).normalize() : pJ.clone().sub(p).normalize();
      return nn.dot(cn.N) < 0 ? nn.negate() : nn;
    };
    const rings = kind === 'chamfer' ? 1 : Math.max(1, Math.round(segsN / 2));
    const Z = onBall(mid);
    const zi = ptNew(Z, nOf(Z), cn.N, cn.N);
    let prev = loop.map(() => zi);
    for (let rg = 1; rg <= rings; rg++) {
      const ring = rg === rings ? loop : Q.map((q) => { const P = onBall(Z.clone().lerp(q, rg / rings)); return ptNew(P, nOf(P), cn.N, cn.N); });
      for (let i = 0; i < loop.length; i++) {
        const i1 = (i + 1) % loop.length;
        if (rg === 1) tri(zi, ring[i], ring[i1], f, kind !== 'chamfer');
        else { tri(prev[i], ring[i], ring[i1], f, kind !== 'chamfer'); tri(prev[i], ring[i1], prev[i1], f, kind !== 'chamfer'); }
      }
      prev = ring;
    }
    for (const i of loop) if (kind !== 'chamfer' && !pts[i].n) pts[i].n = nOf(pts[i].pos);
    orientLike(t0, tris.length, stripTris);
  }

  // ---- open edges' corners: what is past a curve cut in taken away; a corner going in grown out to it
  const regionB = new Set<number>();
  let cornersDone = 0;
  for (const oc of ocorners) {
    const vV = T2.find(...p3(at(T, oc.V)));
    if (vV < 0) { left++; continue; }
    if (oc.convex) {
      const got = flood(T2.vTris[vV]);
      const far = [...got].some((k) => [0, 1, 2].some((cn) => at(T2, T2.vOf[k * 3 + cn]).distanceTo(at(T, oc.V)) > 2.5 * w + 2e-3));
      if (far || [...got].some((k) => regionA.has(k))) { left++; continue; }
      for (const k of got) regionB.add(k);
      cornersDone++;
      continue;
    }
    // (going in: the outline from one end of the curve round the corner to the other, then the curve back)
    const v1 = T2.find(...p3(oc.p1)), v2 = T2.find(...p3(oc.p2));
    if (v1 < 0 || v2 < 0) { left++; continue; }
    const openNb = (v: number) => T2.vEdges[v].filter((e) => T2.edges[e].tris.length === 1).map((e) => (T2.edges[e].a === v ? T2.edges[e].b : T2.edges[e].a));
    const walk = (from: number, to: number): number[] | null => {
      // (along the outline from `from` to `to`, the shorter way)
      let best: number[] | null = null;
      for (const first of openNb(from)) {
        const path = [from];
        let prevV = from, cur = first;
        for (let g = 0; g < 512 && cur >= 0; g++) {
          path.push(cur);
          if (cur === to) { if (!best || path.length < best.length) best = [...path]; break; }
          const nx: number = openNb(cur).find((x) => x !== prevV) ?? -1;
          prevV = cur; cur = nx;
        }
      }
      return best;
    };
    const a = walk(v1, vV), b = walk(vV, v2);
    if (!a || !b) { left++; continue; }
    const want = oc.n;
    const poly = [...a, ...b.slice(1)].map((v) => ptV(v, want));
    for (let k = segsN - 1; k >= 1; k--) poly.push(ptNew(oc.curve[k], refNear(T2, S2, oc.curve[k], want, Math.max(0.2, 4 * w))?.n ?? want, want, want));
    if (poly.some((x) => x < 0)) { left++; continue; }
    const f = faceN++, t0 = tris.length, cut = earClip3(poly.map((i) => pts[i].pos), want);
    if (!cut) { left++; continue; }
    for (const [x, y, z] of cut) tri(poly[x], poly[y], poly[z], f, true);
    for (const i of poly) if (!pts[i].n) pts[i].n = refNear(T2, S2, pts[i].pos, want, Math.max(0.2, 4 * w))?.n ?? want;
    // (turned to agree with the triangle beside it on the outline)
    const vb = a[a.length - 2], kb = T2.edges[T2.edgeOf(vb, vV)]?.tris[0];
    if (kb !== undefined) {
      const pb = byV.get(vb)!, pV = byV.get(vV)!, same = runsAB(T2, kb, vb, vV);
      for (let i = t0; i < tris.length; i++) {
        const [x, y, z] = tris[i].p, has = (x === pb && y === pV) || (y === pb && z === pV) || (z === pb && x === pV);
        const hasRev = (x === pV && y === pb) || (y === pV && z === pb) || (z === pV && x === pb);
        if ((same && has) || (!same && hasRev)) { for (let j2 = t0; j2 < tris.length; j2++) { const p = tris[j2].p; tris[j2].p = [p[0], p[2], p[1]]; } break; }
        if (has || hasRev) break;
      }
    } else orientBy(t0, tris.length);
    cornersDone++;
  }

  // ---- the operations
  const gone = [...regionA, ...regionB].map((k) => T2.mesh.id[k]).filter((id) => id >= 0);
  const add: AddTri[] = tris.map((t) => ({ f: ADD_SMOOTH + (t.f % 2047), c: [pts[t.p[0]].ref, pts[t.p[1]].ref, pts[t.p[2]].ref] }));
  const corners6: number[] = [], m: number[] = [];
  tris.forEach((t, i) => {
    const A = pts[t.p[0]].pos, flat = pts[t.p[1]].pos.clone().sub(A).cross(pts[t.p[2]].pos.clone().sub(A)).normalize();
    for (let cn = 0; cn < 3; cn++) {
      const P = pts[t.p[cn]], n = t.smooth && P.n ? P.n : flat;
      corners6.push(n2 + i, cn);
      m.push(P.pos.x, P.pos.y, P.pos.z, Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127));
    }
  });
  const ops: GeoOp[] = [...c.ops];
  if (gone.length) ops.push({ op: OP.DELETE, ids: gone });
  if (add.length) ops.push({ op: OP.ADD, ids: [], tris: add }, { op: OP.VPUT, ids: [], corners: corners6, m });
  return { ops, made: add.map((_, i) => n2 + i), runs: runs.length, corners: cornersDone, left };
}
