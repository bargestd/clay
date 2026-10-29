// The car editor's shapes and Push/Pull (Kobina, 24 Oct 2026: "Add a tool group for shapes (rectangle, circle, polygon
// (with ctr/cmd constrain), and a extrude/pull tool)"): SketchUp's Rectangle, Circle, Polygon and Push/Pull on a converted
// car's near level, whose vertices, edges and faces are src/editor/carTopo.ts's:
//   - a shape is drawn on the plane of the face under its first click, its sides along the car's axes as they lie in it;
//   - drawn wholly inside a flat face (a face the editor made, or the source's triangles coplanar with the one clicked
//     beside it: a panel's flat triangulation), it is cut into it: the face made again round it, the shape a face of its
//     own, so Push/Pull makes a boss or a recess of it (SketchUp: a shape drawn on a face splits it); else it stands on
//     its own, half a millimetre off the plane (on a curved panel, a flat plate);
//   - Push/Pull moves a face (or the triangles selected, the one under the pointer among them) along its normal, walls
//     from where its rim was to where it goes; a face standing free (no face beside it) leaves a copy where it was,
//     facing the other way (the box's floor), as SketchUp's does, and so does any with the modifier held (SketchUp's new
//     starting face).
// What they make is carMesh.ts operations (delete and add for a cut, shape for places off the model, back and move), which
// the packer does the same way (tools/npc/carpack.py apply_ops).
import * as THREE from 'three';
import { OP, type AddTri, type GeoOp, type Ref, type ShapeTri } from './carMesh';
import { boundaryLoops, coplanar, refAt, vpos, type Topo } from './carTopo';

/** a plane: a point on it, its normal, and its two axes (u x w = n) */
export interface Plane { o: THREE.Vector3; n: THREE.Vector3; u: THREE.Vector3; w: THREE.Vector3 }

// (the car's frame: x along it, y up, z across)
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)];

/** the plane through `o` facing `n`, its first axis the car's that lies in it best (along, else across, else up), its
 *  second rising where it can */
export function planeOf(o: THREE.Vector3, n: THREE.Vector3): Plane {
  const N = n.clone().normalize();
  let best = AXES[0], bd = Infinity;
  for (const a of AXES) { const d = Math.abs(a.dot(N)); if (d < bd - 1e-3) { bd = d; best = a; } }
  const u = best.clone().addScaledVector(N, -best.dot(N)).normalize(), w = new THREE.Vector3().crossVectors(N, u);
  if (w.y < -1e-6) { u.negate(); w.negate(); }
  return { o: o.clone(), n: N, u, w };
}

export const toPlane = (P: Plane, p: THREE.Vector3): [number, number] => { const d = p.clone().sub(P.o); return [d.dot(P.u), d.dot(P.w)]; };
export const fromPlane = (P: Plane, x: number, y: number): THREE.Vector3 => P.o.clone().addScaledVector(P.u, x).addScaledVector(P.w, y);

/** where `ray` meets the plane ahead of it (null: along it, or behind) */
export function rayPlane(P: Plane, ray: THREE.Ray): THREE.Vector3 | null {
  const dn = ray.direction.dot(P.n);
  if (Math.abs(dn) < 1e-6) return null;
  const t = P.o.clone().sub(ray.origin).dot(P.n) / dn;
  return t > 0 ? ray.at(t, new THREE.Vector3()) : null;
}

// ---- the shapes' outlines: counter-clockwise seen from the plane's normal

/** a rectangle from corner `a` to `b`, its sides along the plane's axes; `square`: as long as wide (the longer); `size`:
 *  its sides' lengths given (m), towards `b` */
export function rectangle(P: Plane, a: THREE.Vector3, b: THREE.Vector3, square: boolean, size?: readonly [number, number]): { pts: THREE.Vector3[]; w: number; h: number } {
  const [ax, ay] = toPlane(P, a), [bx, by] = toPlane(P, b);
  let dx = bx - ax, dy = by - ay;
  if (size) { dx = Math.sign(dx || 1) * Math.abs(size[0]); dy = Math.sign(dy || 1) * Math.abs(size[1]); }
  else if (square) { const s = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * s; dy = Math.sign(dy || 1) * s; }
  const q = [[ax, ay], [ax + dx, ay], [ax + dx, ay + dy], [ax, ay + dy]];
  if (dx * dy < 0) q.reverse();
  return { pts: q.map(([x, y]) => fromPlane(P, x, y)), w: Math.abs(dx), h: Math.abs(dy) };
}

/** a regular polygon of `sides` round `c`, a corner towards `rim`; `upright`: a side lying level along the plane's first
 *  axis, at its foot, whatever the pointer's way; `r`: its radius given (m) */
export function polygon(P: Plane, c: THREE.Vector3, rim: THREE.Vector3, sides: number, upright: boolean, r?: number): { pts: THREE.Vector3[]; r: number } {
  const [cx, cy] = toPlane(P, c), [rx, ry] = toPlane(P, rim), n = Math.max(3, Math.round(sides));
  const R = r ?? Math.hypot(rx - cx, ry - cy);
  let th = Math.atan2(ry - cy, rx - cx);
  if (upright) th = -Math.PI / 2 - Math.PI / n;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) { const a = th + (i * 2 * Math.PI) / n; pts.push(fromPlane(P, cx + R * Math.cos(a), cy + R * Math.sin(a))); }
  return { pts, r: R };
}

// ---- faces

/** what a click on drawn triangle `k` takes as a face: a face the editor made, whole; else the triangle with the source's
 *  triangles coplanar with it that join it, `max` at most (a panel's flat triangulation, one face as SketchUp has it) */
export function flatRegion(T: Topo, k: number, max = 20000): number[] {
  const f0 = T.face[k];
  if (f0 < 0) return [];
  if (T.mesh.face[k] >= 0) return T.faces[f0].tris.slice();
  const seen = new Set([f0]), todo = [f0], out: number[] = [];
  while (todo.length && out.length < max) {
    const f = todo.pop()!;
    for (const j of T.faces[f].tris) {
      out.push(j);
      for (let c = 0; c < 3; c++) {
        const e = T.edgeOf(T.vOf[j * 3 + c], T.vOf[j * 3 + (c + 1) % 3]);
        if (e < 0 || T.edges[e].tris.length !== 2) continue;
        for (const i of T.edges[e].tris) {
          const g = T.face[i];
          if (g < 0 || seen.has(g) || T.mesh.face[i] >= 0 || !coplanar(T, f0, g)) continue;
          seen.add(g);
          todo.push(g);
        }
      }
    }
  }
  return out;
}

/** the rim of drawn triangles `tris`: the sides no other of them shares, a to b as their triangle turns (`open`: no
 *  triangle but it on that side) */
export function rimOf(T: Topo, tris: readonly number[]): { a: number; b: number; k: number; open: boolean }[] {
  const inSet = new Set(tris), out: { a: number; b: number; k: number; open: boolean }[] = [];
  for (const k of tris) for (let c = 0; c < 3; c++) {
    const a = T.vOf[k * 3 + c], b = T.vOf[k * 3 + (c + 1) % 3], e = T.edgeOf(a, b);
    if (e < 0) continue;
    let n = 0;
    for (const j of T.edges[e].tris) if (inSet.has(j)) n++;
    if (n === 1) out.push({ a, b, k, open: T.edges[e].tris.length === 1 });
  }
  return out;
}

/** the way drawn triangles `tris` face, by their areas (unit; zero where they cancel) */
export function normalOf(T: Topo, tris: readonly number[]): THREE.Vector3 {
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), x = new THREE.Vector3();
  for (const k of tris) {
    vpos(T, T.vOf[k * 3], a); vpos(T, T.vOf[k * 3 + 1], b); vpos(T, T.vOf[k * 3 + 2], c);
    n.add(x.crossVectors(b.sub(a), c.sub(a)));
  }
  return n.lengthSq() > 1e-20 ? n.normalize() : n;
}

// ---- Push/Pull

/** drawn triangles `tris` moved `d` along `n` (m), walls from their rim where it was to where it goes (each side's two
 *  triangles one face, carrying what its triangle carries at its middle); `keep`: a copy left where they were, facing the
 *  other way */
export function pushPull(T: Topo, tris: readonly number[], n: THREE.Vector3, d: number, keep: boolean): GeoOp[] {
  if (!tris.length || Math.abs(d) < 1e-5) return [];
  const id = T.mesh.id, ids = tris.map((k) => id[k]), off = n.clone().normalize().multiplyScalar(d);
  const walls: ShapeTri[] = [], A = new THREE.Vector3(), B = new THREE.Vector3();
  rimOf(T, tris).forEach(({ a, b, k }, i) => {
    vpos(T, a, A); vpos(T, b, B);
    const A2 = A.clone().add(off), B2 = B.clone().add(off), r: Ref = [id[k], 1 / 3, 1 / 3];
    // (a, b, b'; a, b', a': facing out of the rim pulled out, into the recess pushed in)
    walls.push({ f: i, r, p: [...A.toArray(), ...B.toArray(), ...B2.toArray()] }, { f: i, r, p: [...A.toArray(), ...B2.toArray(), ...A2.toArray()] });
  });
  return [
    ...(keep ? [{ op: OP.BACK, ids: [...ids] }] : []),
    ...(walls.length ? [{ op: OP.SHAPE, ids: [], shape: walls }] : []),
    { op: OP.MOVE, ids: [...ids], m: [1, 0, 0, off.x, 0, 1, 0, off.y, 0, 0, 1, off.z] },
  ];
}

// ---- a shape made: cut into the face under it, or standing on its own

/** a corner of a ring cut into triangles: its place on the plane, and the point of the model it is */
interface Node { x: number; y: number; r: Ref }

const area2 = (L: readonly Node[]) => { let s = 0; L.forEach((p, i) => { const q = L[(i + 1) % L.length]; s += p.x * q.y - q.x * p.y; }); return s / 2; };
const orient = (a: Node, b: Node, c: Node) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const near2 = (a: Node, b: Node) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < 1e-14;
/** two sides meet (touching counts; 0.01 mm given) */
function meet(a: Node, b: Node, c: Node, d: Node): boolean {
  const e = 1e-11, d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d);
  if (((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e))) return true;
  const on = (p: Node, q: Node, x: Node, o: number) => Math.abs(o) <= e && Math.min(p.x, q.x) - 1e-5 <= x.x && x.x <= Math.max(p.x, q.x) + 1e-5 && Math.min(p.y, q.y) - 1e-5 <= x.y && x.y <= Math.max(p.y, q.y) + 1e-5;
  return on(c, d, a, d1) || on(c, d, b, d2) || on(a, b, c, d3) || on(a, b, d, d4);
}
const inside = (p: Node, L: readonly Node[]) => {
  let r = false;
  for (let i = 0, j = L.length - 1; i < L.length; j = i++) {
    const a = L[i], b = L[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
};

/** a counter-clockwise ring (corners may repeat where holes were bridged in) cut into triangles, by the ring's places
 *  (null: it cannot be) */
function earCut(ring: readonly Node[]): [number, number, number][] | null {
  const idx = ring.map((_, i) => i), out: [number, number, number][] = [];
  let lo = Infinity, hi = -Infinity;
  for (const p of ring) { lo = Math.min(lo, p.x, p.y); hi = Math.max(hi, p.x, p.y); }
  const eps = (hi - lo) ** 2 * 1e-10;
  const cr = (a: number, b: number, c: number) => orient(ring[a], ring[b], ring[c]);
  const within = (j: number, a: number, b: number, c: number, strict: boolean) => {
    const e = strict ? eps : -eps;
    return cr(a, b, j) > e && cr(b, c, j) > e && cr(c, a, j) > e;
  };
  while (idx.length > 3) {
    const L = idx.length;
    let cut = -1;
    // (an ear with no other corner on it; else none inside it; else a corner in a straight run dropped)
    for (const strict of [false, true]) {
      for (let i = 0; i < L && cut < 0; i++) {
        const a = idx[(i + L - 1) % L], b = idx[i], c = idx[(i + 1) % L];
        if (cr(a, b, c) <= eps) continue;
        if (idx.some((j) => j !== a && j !== b && j !== c && !near2(ring[j], ring[a]) && !near2(ring[j], ring[b]) && !near2(ring[j], ring[c]) && within(j, a, b, c, strict))) continue;
        cut = i;
      }
      if (cut >= 0) break;
    }
    if (cut < 0) {
      const flat = idx.findIndex((b, i) => Math.abs(cr(idx[(i + L - 1) % L], b, idx[(i + 1) % L])) <= eps);
      if (flat < 0) return null;
      idx.splice(flat, 1);
      continue;
    }
    out.push([idx[(cut + L - 1) % L], idx[cut], idx[(cut + 1) % L]]);
    idx.splice(cut, 1);
  }
  if (cr(idx[0], idx[1], idx[2]) > eps) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

/** clockwise holes bridged into a counter-clockwise ring, each by the nearest corner of the ring its rightmost corner sees
 *  (the bridge meets no side of the ring or of the holes still out) */
function bridge(outer: readonly Node[], holes: readonly Node[][]): Node[] | null {
  let ring = outer.slice();
  const hs = holes.map((h) => ({ h, i: h.reduce((m, p, j) => (p.x > h[m].x ? j : m), 0) })).sort((a, b) => b.h[b.i].x - a.h[a.i].x);
  for (let q = 0; q < hs.length; q++) {
    const { h, i } = hs[q], M = h[i], rest = hs.slice(q).map((x) => x.h);
    let best = -1, bd = Infinity;
    for (let j = 0; j < ring.length; j++) {
      const V = ring[j], dd = (V.x - M.x) ** 2 + (V.y - M.y) ** 2;
      if (dd >= bd) continue;
      let clear = true;
      for (const L of [ring, ...rest]) {
        for (let k = 0; k < L.length && clear; k++) {
          const a = L[k], b = L[(k + 1) % L.length];
          if (near2(a, V) || near2(b, V) || near2(a, M) || near2(b, M)) continue;
          if (meet(M, V, a, b)) clear = false;
        }
        if (!clear) break;
      }
      if (clear) { best = j; bd = dd; }
    }
    if (best < 0) return null;
    ring = [...ring.slice(0, best + 1), ...h.slice(i), ...h.slice(0, i + 1), ...ring.slice(best)];
  }
  return ring;
}

/** point `q` of the plane as a point on one of drawn triangles `tris` (null: on none of them) */
function refIn(T: Topo, tris: readonly number[], q: THREE.Vector3, P: Plane): Ref | null {
  const [x, y] = toPlane(P, q), a = new THREE.Vector3();
  for (const k of tris) {
    const p = [0, 1, 2].map((c) => toPlane(P, vpos(T, T.vOf[k * 3 + c], a)));
    const d = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]);
    if (Math.abs(d) < 1e-14) continue;
    const w0 = ((p[1][1] - p[2][1]) * (x - p[2][0]) + (p[2][0] - p[1][0]) * (y - p[2][1])) / d;
    const w1 = ((p[2][1] - p[0][1]) * (x - p[2][0]) + (p[0][0] - p[2][0]) * (y - p[2][1])) / d;
    if (w0 >= -1e-7 && w1 >= -1e-7 && 1 - w0 - w1 >= -1e-7) return [T.mesh.id[k], w0, w1];
  }
  return null;
}

/** shape `pts` (on the plane of flat face `tris`) cut into it: the face made again round it, the shape a face of its own
 *  (null: the shape does not lie wholly inside the face, clear of its rim; it then stands on its own) */
export function imprint(T: Topo, tris: readonly number[], pts: readonly THREE.Vector3[]): GeoOp[] | null {
  if (pts.length < 3 || !tris.length) return null;
  const loops = boundaryLoops(T, tris), n = normalOf(T, tris);
  if (!loops?.length || n.lengthSq() < 0.5) return null;
  const P = planeOf(vpos(T, T.vOf[tris[0] * 3]), n), a = new THREE.Vector3();
  const shape: Node[] = [];
  for (const q of pts) {
    if (Math.abs(a.subVectors(q, P.o).dot(P.n)) > 1e-3) return null;
    const r = refIn(T, tris, q, P);
    if (!r) return null;
    const [x, y] = toPlane(P, q);
    shape.push({ x, y, r });
  }
  if (area2(shape) < 0) shape.reverse();
  const rings = loops.map((L) => L.map((v): Node => { const [x, y] = toPlane(P, vpos(T, v, a)); return { x, y, r: refAt(T, v, tris)! }; }));
  const areas = rings.map(area2), outer = areas.indexOf(Math.max(...areas));
  if (areas[outer] <= 0 || rings.some((L) => L.some((p) => !p.r))) return null;
  // (clear of the rim: no side of it meets the shape's, no corner of it inside the shape)
  for (const L of rings) for (let i = 0; i < L.length; i++) {
    if (inside(L[i], shape)) return null;
    for (let j = 0; j < shape.length; j++) if (meet(L[i], L[(i + 1) % L.length], shape[j], shape[(j + 1) % shape.length])) return null;
  }
  const ring = bridge(rings[outer], [...rings.filter((_, i) => i !== outer), shape.slice().reverse()]);
  const round = ring && earCut(ring), own = earCut(shape);
  if (!ring || !round || !own) return null;
  const made: AddTri[] = [
    ...round.map(([i, j, k]): AddTri => ({ f: 0, c: [ring[i].r, ring[j].r, ring[k].r] })),
    ...own.map(([i, j, k]): AddTri => ({ f: 1, c: [shape[i].r, shape[j].r, shape[k].r] })),
  ];
  return [{ op: OP.DELETE, ids: tris.map((k) => T.mesh.id[k]) }, { op: OP.ADD, ids: [], tris: made }];
}

/** shape `pts` standing on its own, half a millimetre off its plane towards `n`, one face facing that way, carrying what
 *  point `r` carries (null: it crosses itself) */
export function standing(pts: readonly THREE.Vector3[], n: THREE.Vector3, r: Ref): GeoOp | null {
  if (pts.length < 3) return null;
  const P = planeOf(pts[0], n), lift = P.n.clone().multiplyScalar(5e-4);
  let ring = pts.map((q): Node => { const [x, y] = toPlane(P, q); return { x, y, r }; }), at = pts.map((q) => q.clone().add(lift));
  if (area2(ring) < 0) { ring = ring.reverse(); at = at.reverse(); }
  const cut = earCut(ring);
  if (!cut?.length) return null;
  return { op: OP.SHAPE, ids: [], shape: cut.map(([i, j, k]): ShapeTri => ({ f: 0, r, p: [...at[i].toArray(), ...at[j].toArray(), ...at[k].toArray()] })) };
}
