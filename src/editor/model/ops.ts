// The model editor's own steps, on top of the car editor's (src/editor/carTopo.ts, carShapes.ts): what other modelling
// tools have that a building wants. Each comes back as carMesh.ts operations on an object, or as a new document.
//   moving     a face moved takes its corners with it, so what joins it stretches (SketchUp, Blender); `apart` lifts it off
//   duplicate  the triangles copied where they are (a back and a flip of the copies: the same way round)
//   mirror     across a plane square to an axis, with or without leaving the original
//   inset      a face's rim drawn again inside it, a distance in (SketchUp's Offset, Blender's Inset): a frame and a panel
//   slice      the triangles a plane crosses cut along it (Blender's Bisect, a loop cut for a wall): an edge all the way round
//   primitives a box, cylinder, cone, ball, plane, roof wedge or flight of steps as a new object
//   separate   the selection made an object of its own; join: objects made one
import * as THREE from 'three';
import { OP, type AddTri, type GeoOp, type MeshArrays, type Ref, type ShapeTri } from '../carMesh';
import { boundaryLoops, coplanar, cornersAt, refAt, vpos, type Topo } from '../carTopo';
import { imprint, normalOf, planeOf, rimOf, toPlane, fromPlane } from '../carShapes';
import { addObj, bake, drawOf, freeName, freshObj, meshOf, slotAt, topoOf, withObj, type Doc, type Obj, type Primitive } from './doc';
import { lookOf } from './looks';

const rows = (m: THREE.Matrix4): number[] => { const e = m.elements; return [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]; };

/** the vertices of triangles `ids` */
export function vertsOfIds(o: Obj, ids: readonly number[]): number[] {
  const T = topoOf(o), d = drawOf(o), vs = new Set<number>();
  for (const t of ids) { const k = d[t] ?? -1; if (k >= 0) for (let c = 0; c < 3; c++) vs.add(T.vOf[k * 3 + c]); }
  return [...vs];
}

/** triangles `ids` moved by `m` (the model's frame): with what joins them stretched after them, or (`apart`) lifted off */
export function moveOps(o: Obj, ids: readonly number[], m: THREE.Matrix4, apart: boolean): GeoOp[] {
  if (!ids.length) return [];
  const turned = m.determinant() < 0 ? [{ op: OP.TURN, ids: [...ids] }] : [];
  if (apart) return [{ op: OP.MOVE, ids: [...ids], m: rows(m) }, ...turned];
  return [{ op: OP.VMOVE, ids: [], corners: cornersAt(topoOf(o), vertsOfIds(o, ids)), m: rows(m) }, ...turned];
}

/** triangles `ids` copied where they are: the operations and the copies' ids */
export function duplicateOps(o: Obj, ids: readonly number[]): { ops: GeoOp[]; made: number[] } {
  const sorted = [...new Set(ids)].sort((a, b) => a - b), at = meshOf(o).nIds, made = sorted.map((_, i) => at + i);
  return { ops: [{ op: OP.BACK, ids: sorted }, { op: OP.FLIP, ids: made }], made };
}

/** triangles `ids` mirrored across the plane square to axis `axis` (0 x, 1 y, 2 z) at `at`; `copy`: the original stays and
 *  the copies are mirrored. The operations and the triangles mirrored */
export function mirrorOps(o: Obj, ids: readonly number[], axis: 0 | 1 | 2, at: number, copy: boolean): { ops: GeoOp[]; made: number[] } {
  const s = [1, 1, 1], t = [0, 0, 0];
  s[axis] = -1; t[axis] = 2 * at;
  const m = new THREE.Matrix4().makeScale(s[0], s[1], s[2]).setPosition(t[0], t[1], t[2]);
  const dup = copy ? duplicateOps(o, ids) : { ops: [] as GeoOp[], made: [...ids] };
  return { ops: [...dup.ops, { op: OP.MOVE, ids: dup.made, m: rows(m) }, { op: OP.TURN, ids: dup.made }], made: dup.made };
}

// ---- inset

/** a flat face's rim (`tris`) and the same outline `d` metres inside it (outside it where `d` is less than nought):
 *  the rim's corners and where each goes (null: the face has holes, or a corner too sharp to mitre) */
export function ringOf(o: Obj, tris: readonly number[], d: number): { from: THREE.Vector3[]; to: THREE.Vector3[]; ccw: number } | null {
  const T = topoOf(o), loops = boundaryLoops(T, tris), n = normalOf(T, tris);
  if (!loops || loops.length !== 1 || n.lengthSq() < 0.5 || d === 0) return null;
  const P = planeOf(vpos(T, T.vOf[tris[0] * 3]), n);
  let ring = loops[0].map((v) => toPlane(P, vpos(T, v)));
  // (corners in a straight run say nothing: left out, so a triangulated side insets as one side)
  ring = ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
    const cr = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    return Math.abs(cr) > 1e-7 * (Math.hypot(p[0] - a[0], p[1] - a[1]) + Math.hypot(b[0] - p[0], b[1] - p[1]) + 1e-9);
  });
  if (ring.length < 3) return null;
  let area = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; });
  const ccw = area > 0 ? 1 : -1;
  const to: THREE.Vector3[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i + ring.length - 1) % ring.length], p = ring[i], b = ring[(i + 1) % ring.length];
    // (each side's inward normal; the corner moves along their mitre)
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const n1 = [-(p[1] - a[1]) / l1 * ccw, (p[0] - a[0]) / l1 * ccw], n2 = [-(b[1] - p[1]) / l2 * ccw, (b[0] - p[0]) / l2 * ccw];
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    if (k < 0.05) return null;
    to.push(fromPlane(P, p[0] + (d * (n1[0] + n2[0])) / k, p[1] + (d * (n1[1] + n2[1])) / k));
  }
  return { from: ring.map((p) => fromPlane(P, p[0], p[1])), to, ccw };
}
export const insetRing = (o: Obj, tris: readonly number[], d: number): THREE.Vector3[] | null => ringOf(o, tris, d)?.to ?? null;

/** a flat face's rim drawn again `d` metres outside it (SketchUp's Offset, outwards): a border of new faces round the
 *  face, in its plane, a face a side. The operations and the border's ids; `why` where it cannot be */
export function offsetOutOps(o: Obj, tris: readonly number[], d: number): { ops: GeoOp[]; made: number[] } | { why: string } {
  const T = topoOf(o), inSet = new Set(tris), n = normalOf(T, tris);
  // (a surface in the face's own plane round it: a border would lie in it)
  for (const r of rimOf(T, tris)) {
    if (r.open) continue;
    for (const j of T.edges[T.edgeOf(r.a, r.b)].tris) if (!inSet.has(j) && T.face[j] >= 0 && T.faces[T.face[j]].n.dot(n) > 0.9995) return { why: 'the face has a surface round it in its own plane: draw the outline on that with Rectangle or Line' };
  }
  const R = ringOf(o, tris, -Math.abs(d));
  if (!R) return { why: 'the face has a hole in it, or a corner too sharp' };
  const ref: Ref = [T.mesh.id[tris[0]], 1 / 3, 1 / 3], shape: ShapeTri[] = [], N = R.from.length;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, a = R.from[i], b = R.from[j], a2 = R.to[i], b2 = R.to[j];
    const quad = R.ccw > 0 ? [[a, a2, b2], [a, b2, b]] : [[a, b2, a2], [a, b, b2]];
    for (const t of quad) shape.push({ f: i % 4000, r: ref, p: t.flatMap((v) => v.toArray()) });
  }
  const at = meshOf(o).nIds;
  return { ops: [{ op: OP.SHAPE, ids: [], shape }], made: shape.map((_, i) => at + i) };
}

// ---- merging a flat face's triangles

/** triangles `ids` merged where they form flat faces (Kobina, 19 Nov 2026: "merge triangles that form a face into one
 *  quad poly to reduce poly count"): each run of them that joins, lies in one plane and has one material is made again
 *  from its outline alone, with as few triangles as that takes (a wall's twenty triangles: two). A point along a straight
 *  side is kept where a triangle outside the run still uses it, so no crack opens. The operations, and the triangles
 *  before and after (null: nothing to gain) */
export function mergeFlatOps(o: Obj, ids: readonly number[]): { ops: GeoOp[]; was: number; now: number; faces: number } | null {
  const T = topoOf(o), m = T.mesh, d = drawOf(o), want = new Set<number>();
  for (const t of ids) { const k = d[t] ?? -1; if (k >= 0 && T.face[k] >= 0) want.add(k); }
  const seen = new Set<number>(), gone: number[] = [], made: AddTri[] = [];
  let was = 0, now = 0, faces = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const k0 of want) {
    if (seen.has(k0)) continue;
    // (the run: joined through shared sides, in one plane, of one material)
    const run = [k0], slot = slotAt(m, k0);
    seen.add(k0);
    for (let h = 0; h < run.length; h++) for (let q = 0; q < 3; q++) {
      const e = T.edgeOf(T.vOf[run[h] * 3 + q], T.vOf[run[h] * 3 + (q + 1) % 3]);
      if (e < 0 || T.edges[e].tris.length !== 2) continue;
      for (const j of T.edges[e].tris) if (want.has(j) && !seen.has(j) && slotAt(m, j) === slot && coplanar(T, T.face[k0], T.face[j])) { seen.add(j); run.push(j); }
    }
    if (run.length < 2) continue;
    const loops = boundaryLoops(T, run), n = normalOf(T, run);
    if (!loops?.length || n.lengthSq() < 0.5) continue;
    const inRun = new Set(run), P = planeOf(vpos(T, T.vOf[run[0] * 3]), n);
    // (each loop without the points that say nothing: along a straight side, and used by no triangle outside the run)
    const rings = loops.map((L) => L.filter((v, i) => {
      const p = toPlane(P, vpos(T, v)), q0 = toPlane(P, vpos(T, L[(i + L.length - 1) % L.length])), q1 = toPlane(P, vpos(T, L[(i + 1) % L.length]));
      const cr = (p[0] - q0[0]) * (q1[1] - p[1]) - (p[1] - q0[1]) * (q1[0] - p[0]);
      if (Math.abs(cr) > 1e-6 * (Math.hypot(p[0] - q0[0], p[1] - q0[1]) + Math.hypot(q1[0] - p[0], q1[1] - p[1]) + 1e-9)) return true;
      return (T.vTris[v] ?? []).some((j) => !inRun.has(j));
    })).filter((L) => L.length >= 3);
    if (!rings.length) continue;
    const flat = rings.map((L) => L.map((v) => { const [x, y] = toPlane(P, vpos(T, v)); return new THREE.Vector2(x, y); }));
    const areas = flat.map((L) => Math.abs(THREE.ShapeUtils.area(L))), outer = areas.indexOf(Math.max(...areas));
    const order = [outer, ...rings.map((_, i) => i).filter((i) => i !== outer)], verts = order.flatMap((i) => rings[i]);
    const tris = THREE.ShapeUtils.triangulateShape(flat[outer], order.slice(1).map((i) => flat[i]));
    if (!tris.length || tris.length >= run.length) continue;
    const refs = verts.map((v) => refAt(T, v, run));
    if (refs.some((r) => !r)) continue;
    for (const [i, j, k] of tris) {
      // (turned to face the way the run faced)
      const up = a.subVectors(vpos(T, verts[j], b), vpos(T, verts[i], c)).cross(b.subVectors(vpos(T, verts[k], b), vpos(T, verts[i], c))).dot(n) >= 0;
      made.push({ f: faces, c: [refs[i]!, refs[up ? j : k]!, refs[up ? k : j]!] });
    }
    for (const k of run) gone.push(m.id[k]);
    was += run.length; now += tris.length; faces++;
  }
  if (!gone.length) return null;
  const ops: GeoOp[] = [{ op: OP.DELETE, ids: gone }];
  for (let i = 0; i < made.length;) {
    const f0 = made[i].f, part: AddTri[] = [];
    while (i < made.length && made[i].f - f0 < 4000) { part.push({ f: made[i].f - f0, c: made[i].c }); i++; }
    ops.push({ op: OP.ADD, ids: [], tris: part });
  }
  return { ops, was, now, faces };
}

// ---- follow me

/** flat face `tris` (the profile) carried along `path` (points in the object's frame; `closed`: back to its first), as
 *  SketchUp's Follow Me: walls from the profile's rim along the path, mitred at each turn; an open path ends in a copy of
 *  the profile, a closed one takes the profile away (it is inside the ring made). The operations and how many triangles */
export function followOps(o: Obj, tris: readonly number[], path: readonly THREE.Vector3[], closed: boolean): { ops: GeoOp[]; n: number } | { why: string } {
  const T = topoOf(o), m = T.mesh, loops = boundaryLoops(T, tris), N = normalOf(T, tris);
  if (!loops?.length || N.lengthSq() < 0.5) return { why: 'the profile is not one flat face' };
  let P = path.map((p) => p.clone()).filter((p, i, a) => i === 0 || p.distanceToSquared(a[i - 1]) > 1e-10);
  if (closed && P.length > 2 && P[0].distanceToSquared(P[P.length - 1]) < 1e-10) P.pop();
  if (P.length < (closed ? 3 : 2)) return { why: 'the path is too short' };
  const verts = [...new Set(tris.flatMap((k) => [T.vOf[k * 3], T.vOf[k * 3 + 1], T.vOf[k * 3 + 2]]))];
  const c = new THREE.Vector3();
  for (const v of verts) c.add(vpos(T, v));
  c.divideScalar(verts.length);
  // (the path from its end nearest the profile; a closed one, from its corner nearest it)
  let near = 0;
  P.forEach((p, i) => { if (p.distanceToSquared(c) < P[near].distanceToSquared(c)) near = i; });
  if (closed) {
    P = [...P.slice(near), ...P.slice(0, near)];
    // (round the way the profile faces: of the two ways from that corner, the one more square to it)
    const fw = Math.abs(N.dot(P[1].clone().sub(P[0]).normalize())), bw = Math.abs(N.dot(P[P.length - 1].clone().sub(P[0]).normalize()));
    if (bw > fw) P = [P[0], ...P.slice(1).reverse()];
  }
  else if (P[P.length - 1].distanceToSquared(c) < P[0].distanceToSquared(c)) P.reverse();
  const nP = P.length, segs = closed ? nP : nP - 1;
  const dir = (i: number) => P[(i + 1) % nP].clone().sub(P[i % nP]).normalize();
  const fwd = N.dot(dir(0)) >= 0;
  if (Math.abs(N.dot(dir(0))) < 0.2) return { why: 'the profile lies along the path there: it has to face along the path (stand it square to the path\'s first edge)' };
  /** (the ring before carried along `d` to the plane through `at` facing `b`) */
  const carry = (from: Map<number, THREE.Vector3>, d: THREE.Vector3, at: THREE.Vector3, b: THREE.Vector3): Map<number, THREE.Vector3> | null => {
    const den = d.dot(b);
    if (Math.abs(den) < 0.08) return null;
    const out = new Map<number, THREE.Vector3>();
    for (const [v, q] of from) out.set(v, q.clone().addScaledVector(d, at.clone().sub(q).dot(b) / den));
    return out;
  };
  const rings: Map<number, THREE.Vector3>[] = [];
  let ring: Map<number, THREE.Vector3> | null = new Map(verts.map((v) => [v, vpos(T, v)]));
  if (closed) ring = carry(ring, dir(0), P[0], dir(nP - 1).add(dir(0)).normalize());
  if (!ring) return { why: 'the path turns back on itself where the profile stands' };
  rings.push(ring);
  for (let i = 1; i <= segs; i++) {
    if (closed && i === segs) { rings.push(rings[0]); break; }
    const d = dir(i - 1), b = closed || i < nP - 1 ? d.clone().add(dir(i)).normalize() : d;
    ring = carry(ring, d, P[i % nP], b);
    if (!ring) return { why: 'the path turns back on itself too sharply' };
    rings.push(ring);
  }
  const ref: Ref = [m.id[tris[0]], 1 / 3, 1 / 3], shape: ShapeTri[] = [];
  let f = 0;
  const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) => { if (a.distanceToSquared(b) > 1e-12 && b.distanceToSquared(d) > 1e-12 && a.distanceToSquared(d) > 1e-12) shape.push({ f, r: ref, p: [...a.toArray(), ...b.toArray(), ...d.toArray()] }); };
  for (let i = 0; i < segs; i++) for (const L of loops) for (let j = 0; j < L.length; j++) {
    const a = rings[i].get(L[j])!, b = rings[i].get(L[(j + 1) % L.length])!, a2 = rings[i + 1].get(L[j])!, b2 = rings[i + 1].get(L[(j + 1) % L.length])!;
    if (fwd) { tri(a, b, b2); tri(a, b2, a2); } else { tri(a, b2, b); tri(a, a2, b2); }
    f++;
  }
  const ops: GeoOp[] = [];
  if (closed) ops.push({ op: OP.DELETE, ids: tris.map((k) => m.id[k]) });
  else {
    // (the far end closed with the profile as it arrives there; the profile itself is the near end, facing back)
    const end = rings[segs];
    for (const k of tris) {
      const a = end.get(T.vOf[k * 3])!, b = end.get(T.vOf[k * 3 + 1])!, d = end.get(T.vOf[k * 3 + 2])!;
      if (fwd) tri(a, b, d); else tri(a, d, b);
    }
    f++;
    if (fwd) ops.push({ op: OP.FLIP, ids: tris.map((k) => m.id[k]) });
  }
  // (a shape's faces are numbered within it, 4,096 at most)
  for (let i = 0; i < shape.length;) {
    const f0 = shape[i].f, part: ShapeTri[] = [];
    while (i < shape.length && shape[i].f - f0 < 4000) { part.push({ ...shape[i], f: shape[i].f - f0 }); i++; }
    ops.push({ op: OP.SHAPE, ids: [], shape: part });
  }
  return { ops, n: shape.length };
}

/** edges `es` of the object as one path, end to end: its points, and whether it closes (null: they branch, or are apart) */
export function chainOf(T: Topo, es: readonly number[]): { pts: THREE.Vector3[]; closed: boolean } | null {
  const at = new Map<number, number[]>();
  for (const e of es) for (const v of [T.edges[e].a, T.edges[e].b]) { const l = at.get(v); if (l) l.push(e); else at.set(v, [e]); }
  if (!es.length || [...at.values()].some((l) => l.length > 2)) return null;
  const ends = [...at].filter(([, l]) => l.length === 1).map(([v]) => v);
  if (ends.length !== 0 && ends.length !== 2) return null;
  const closed = ends.length === 0, used = new Set<number>(), out: number[] = [closed ? T.edges[es[0]].a : ends[0]];
  for (;;) {
    const v = out[out.length - 1], e = (at.get(v) ?? []).find((x) => !used.has(x));
    if (e === undefined) break;
    used.add(e);
    out.push(T.edges[e].a === v ? T.edges[e].b : T.edges[e].a);
  }
  if (used.size !== es.length) return null;
  if (closed) out.pop();
  return { pts: out.map((v) => vpos(T, v)), closed };
}

/** a face (`tris`, flat) with its rim drawn again `d` metres inside it: the face made again as a frame round a panel.
 *  The operations and the panel's ids (null: it has holes, or `d` is more than it has room for) */
export function insetOps(o: Obj, tris: readonly number[], d: number): { ops: GeoOp[]; inner: number[] } | null {
  const pts = insetRing(o, tris, d);
  if (!pts) return null;
  const cut = imprint(topoOf(o), tris, pts);
  if (!cut) return null;
  const made = cut.find((g) => g.op === OP.ADD)?.tris ?? [], at = meshOf(o).nIds;
  return { ops: cut, inner: made.map((x, i) => (x.f === 1 ? at + i : -1)).filter((x) => x >= 0) };
}

// ---- slice

/** drawn triangles `tris` cut where the plane through `p0` facing `n` crosses them: each crossed triangle made again as
 *  the pieces either side (each side's pieces one face). Null: it crosses none */
export function sliceOps(o: Obj, tris: readonly number[], p0: THREE.Vector3, n: THREE.Vector3): { ops: GeoOp[]; cut: number } | null {
  const T = topoOf(o), id = T.mesh.id, N = n.clone().normalize(), a = new THREE.Vector3();
  const EPS = 2e-5, gone: number[] = [], made: AddTri[] = [];
  let f = 0;
  for (const k of tris) {
    const d = [0, 1, 2].map((c) => N.dot(vpos(T, T.vOf[k * 3 + c], a).sub(p0)));
    const hi = d.some((x) => x > EPS), lo = d.some((x) => x < -EPS);
    if (!hi || !lo) continue;
    // (the triangle's corners in order, with a point put in wherever a side crosses the plane)
    const ring: { r: Ref; s: number }[] = [];
    for (let c = 0; c < 3; c++) {
      const e = (c + 1) % 3, w: [number, number, number] = [0, 0, 0];
      w[c] = 1;
      ring.push({ r: [id[k], w[0], w[1]], s: Math.abs(d[c]) <= EPS ? 0 : Math.sign(d[c]) });
      if ((d[c] > EPS && d[e] < -EPS) || (d[c] < -EPS && d[e] > EPS)) {
        const t = d[c] / (d[c] - d[e]), q: [number, number, number] = [0, 0, 0];
        q[c] = 1 - t; q[e] = t;
        ring.push({ r: [id[k], q[0], q[1]], s: 0 });
      }
    }
    for (const side of [1, -1]) {
      const poly = ring.filter((p) => p.s === side || p.s === 0);
      if (poly.length < 3) continue;
      for (let i = 1; i + 1 < poly.length; i++) made.push({ f, c: [poly[0].r, poly[i].r, poly[i + 1].r] });
      f++;
    }
    gone.push(id[k]);
  }
  if (!gone.length) return null;
  // (an add's faces are numbered within it, 4,096 at most)
  const ops: GeoOp[] = [{ op: OP.DELETE, ids: gone }];
  for (let i = 0; i < made.length;) {
    const f0 = made[i].f, part: AddTri[] = [];
    while (i < made.length && made[i].f - f0 < 4000) { part.push({ f: made[i].f - f0, c: made[i].c }); i++; }
    ops.push({ op: OP.ADD, ids: [], tris: part });
  }
  return { ops, cut: gone.length };
}

// ---- primitives

class Shape {
  pos: number[] = []; nrm: number[] = []; idx: number[] = [];
  private v(p: THREE.Vector3, n: THREE.Vector3): number {
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127));
    return this.pos.length / 3 - 1;
  }
  /** a flat face from its corners, counter-clockwise seen from outside */
  face(...p: THREE.Vector3[]): void {
    const n = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])).normalize();
    const i = p.map((q) => this.v(q, n));
    for (let k = 1; k + 1 < i.length; k++) this.idx.push(i[0], i[k], i[k + 1]);
  }
  /** a triangle with a normal a corner (a round side) */
  smooth(p: THREE.Vector3[], n: THREE.Vector3[]): void {
    const i = p.map((q, k) => this.v(q, n[k].clone().normalize()));
    for (let k = 1; k + 1 < i.length; k++) this.idx.push(i[0], i[k], i[k + 1]);
  }
  done(look: string): MeshArrays {
    const nv = this.pos.length / 3, c = lookOf(look).rgb, col = new Uint8Array(nv * 4);
    for (let v = 0; v < nv; v++) { col[v * 4] = c[0]; col[v * 4 + 1] = c[1]; col[v * 4 + 2] = c[2]; col[v * 4 + 3] = 255; }
    return { pos: Float32Array.from(this.pos), nrm: Int8Array.from(this.nrm), col, pm: new Uint8Array(nv * 2), uv: null, idx: Uint32Array.from(this.idx) };
  }
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const PRIMITIVES: readonly { id: Primitive; name: string; hint: string; icon: string }[] = [
  { id: 'box', name: 'Box', hint: 'A block: walls, slabs, plinths', icon: 'model.box' },
  { id: 'cylinder', name: 'Cylinder', hint: 'A column, a tank, a drum', icon: 'model.cylinder' },
  { id: 'cone', name: 'Cone', hint: 'A spire or a pyramid (fewer sides)', icon: 'model.cone' },
  { id: 'sphere', name: 'Ball', hint: 'A dome, a finial', icon: 'model.sphere' },
  { id: 'plane', name: 'Plane', hint: 'A flat sheet: paving, a sign, a canopy', icon: 'model.plane' },
  { id: 'wedge', name: 'Roof', hint: 'A pitched roof: a ridge along its length', icon: 'model.wedge' },
  { id: 'stairs', name: 'Steps', hint: 'A flight of steps', icon: 'model.stairs' },
];

/** a primitive standing on (0, 0, 0), `w` wide (x), `h` high (y), `d` deep (z), round ones with `segs` sides */
export function primitive(kind: Primitive, w: number, h: number, d: number, segs: number, look: string): MeshArrays {
  const S = new Shape(), x = w / 2, z = d / 2;
  if (kind === 'box') {
    S.face(V(-x, 0, z), V(x, 0, z), V(x, h, z), V(-x, h, z));
    S.face(V(x, 0, -z), V(-x, 0, -z), V(-x, h, -z), V(x, h, -z));
    S.face(V(x, 0, z), V(x, 0, -z), V(x, h, -z), V(x, h, z));
    S.face(V(-x, 0, -z), V(-x, 0, z), V(-x, h, z), V(-x, h, -z));
    S.face(V(-x, h, z), V(x, h, z), V(x, h, -z), V(-x, h, -z));
    S.face(V(-x, 0, -z), V(x, 0, -z), V(x, 0, z), V(-x, 0, z));
  } else if (kind === 'plane') {
    S.face(V(-x, 0, z), V(x, 0, z), V(x, 0, -z), V(-x, 0, -z));
  } else if (kind === 'wedge') {
    // (the ridge along x, over the middle)
    S.face(V(-x, 0, z), V(x, 0, z), V(x, h, 0), V(-x, h, 0));
    S.face(V(x, 0, -z), V(-x, 0, -z), V(-x, h, 0), V(x, h, 0));
    S.face(V(x, 0, z), V(x, 0, -z), V(x, h, 0));
    S.face(V(-x, 0, -z), V(-x, 0, z), V(-x, h, 0));
    S.face(V(-x, 0, -z), V(x, 0, -z), V(x, 0, z), V(-x, 0, z));
  } else if (kind === 'stairs') {
    // (rising towards -z: each step a riser and a tread, the sides and the back closed)
    const n = Math.max(2, Math.min(40, Math.round(h / 0.17))), rise = h / n, go = d / n;
    for (let i = 0; i < n; i++) {
      const y0 = i * rise, y1 = y0 + rise, z0 = z - i * go, z1 = z0 - go;
      S.face(V(-x, y0, z0), V(x, y0, z0), V(x, y1, z0), V(-x, y1, z0));
      S.face(V(-x, y1, z0), V(x, y1, z0), V(x, y1, z1), V(-x, y1, z1));
      S.face(V(x, 0, z0), V(x, 0, z1), V(x, y1, z1), V(x, y1, z0));
      S.face(V(-x, 0, z1), V(-x, 0, z0), V(-x, y1, z0), V(-x, y1, z1));
    }
    S.face(V(x, 0, -z), V(-x, 0, -z), V(-x, h, -z), V(x, h, -z));
    S.face(V(-x, 0, -z), V(x, 0, -z), V(x, 0, z), V(-x, 0, z));
  } else {
    const n = Math.max(3, Math.round(segs)), ring = (y: number, r: number) => Array.from({ length: n }, (_, i) => { const a = (i * 2 * Math.PI) / n; return V(Math.cos(a) * x * r, y, -Math.sin(a) * z * r); });
    const out = (p: THREE.Vector3, ny = 0) => V(p.x / (x * x || 1), ny, p.z / (z * z || 1));
    if (kind === 'cylinder' || kind === 'cone') {
      const b = ring(0, 1), t = kind === 'cylinder' ? ring(h, 1) : null, slope = kind === 'cone' ? Math.min(x, z) / (h || 1) : 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (t) S.smooth([b[i], b[j], t[j], t[i]], [out(b[i]), out(b[j]), out(b[j]), out(b[i])]);
        else {
          const ni = out(b[i]).normalize().setY(slope), nj = out(b[j]).normalize().setY(slope);
          S.smooth([b[i], b[j], V(0, h, 0)], [ni, nj, ni.clone().add(nj)]);
        }
      }
      if (t) S.face(...t);
      S.face(...b.slice().reverse());
    } else {
      // a ball: bands of latitude, standing on its foot
      const bands = Math.max(4, Math.round(n / 2)), r = h / 2;
      const at = (i: number, b: number) => { const th = (b * Math.PI) / bands, a = (i * 2 * Math.PI) / n; return V(Math.sin(th) * Math.cos(a) * x, r - Math.cos(th) * r, -Math.sin(th) * Math.sin(a) * z); };
      const nm = (p: THREE.Vector3) => V(p.x / (x * x || 1), (p.y - r) / (r * r || 1), p.z / (z * z || 1));
      for (let b = 0; b < bands; b++) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, p = [at(i, b), at(j, b), at(j, b + 1), at(i, b + 1)];
        // (bands run from the foot up, round counter-clockwise seen from above: the corners turn outwards as a cylinder's)
        if (b === 0) S.smooth([p[0], p[2], p[3]], [nm(p[0]), nm(p[2]), nm(p[3])]);
        else if (b === bands - 1) S.smooth([p[0], p[1], p[2]], [nm(p[0]), nm(p[1]), nm(p[2])]);
        else S.smooth([p[0], p[1], p[2], p[3]], [nm(p[0]), nm(p[1]), nm(p[2]), nm(p[3])]);
      }
    }
  }
  return S.done(look);
}

/** arrays moved by `m` (a primitive set where it was clicked) */
export function moved(a: MeshArrays, m: THREE.Matrix4): MeshArrays {
  const pos = new Float32Array(a.pos.length), nrm = new Int8Array(a.nrm.length), p = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
  for (let v = 0; v < pos.length; v += 3) {
    p.set(a.pos[v], a.pos[v + 1], a.pos[v + 2]).applyMatrix4(m);
    pos[v] = p.x; pos[v + 1] = p.y; pos[v + 2] = p.z;
    p.set(a.nrm[v], a.nrm[v + 1], a.nrm[v + 2]).applyMatrix3(nm).normalize().multiplyScalar(127);
    nrm[v] = Math.round(p.x); nrm[v + 1] = Math.round(p.y); nrm[v + 2] = Math.round(p.z);
  }
  return { ...a, pos, nrm };
}

/** a flat outline's corners shaped (Kobina, 19 Nov 2026: "corner shaping (rounding/fillet, scallop, chamfer) to
 *  polygons/triangle/rectangles"): each cut back `r` metres along its two sides (half the shorter side at most), then
 *  `round`: an arc that meets both sides smoothly; `scallop`: a quarter scooped out about the corner itself; `chamfer`:
 *  a straight cut. `segs`: the sides a whole round would have */
export function shapeCorners(pts: readonly THREE.Vector3[], kind: 'sharp' | 'round' | 'scallop' | 'chamfer', r: number, segs: number): THREE.Vector3[] {
  const N = pts.length;
  if (kind === 'sharp' || r <= 1e-4 || N < 3) return pts.map((p) => p.clone());
  const out: THREE.Vector3[] = [], q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    const p = pts[i], da = pts[(i + N - 1) % N].clone().sub(p), db = pts[(i + 1) % N].clone().sub(p), la = da.length(), lb = db.length();
    if (la < 1e-6 || lb < 1e-6) { out.push(p.clone()); continue; }
    da.divideScalar(la); db.divideScalar(lb);
    const t = Math.min(r, la / 2, lb / 2), cos = THREE.MathUtils.clamp(da.dot(db), -1, 1), th = Math.acos(cos);
    // (a corner all but straight has nothing to shape)
    if (th > Math.PI - 0.02 || th < 0.02) { out.push(p.clone()); continue; }
    const p1 = p.clone().addScaledVector(da, t), p2 = p.clone().addScaledVector(db, t);
    if (kind === 'chamfer') { out.push(p1, p2); continue; }
    // (round: about the point both sides are `t tan(th/2)` from; scallop: about the corner)
    const c = kind === 'round' ? p.clone().addScaledVector(da.clone().add(db).normalize(), t / Math.cos(th / 2)) : p.clone();
    const v1 = p1.clone().sub(c), v2 = p2.clone().sub(c), turn = kind === 'round' ? Math.PI - th : th, n = Math.max(2, Math.round((segs * turn) / (Math.PI * 2)));
    const full = new THREE.Quaternion().setFromUnitVectors(v1.clone().normalize(), v2.clone().normalize());
    for (let k = 0; k <= n; k++) out.push(c.clone().add(v1.clone().applyQuaternion(q.identity().slerp(full, k / n))));
  }
  return out;
}

/** a flat outline (`pts`, in one plane) as a face of its own, facing `n`: the arrays of a new object (null: it crosses
 *  itself, or has no area) */
export function flatFace(pts: readonly THREE.Vector3[], n: THREE.Vector3, look: string): MeshArrays | null {
  if (pts.length < 3) return null;
  const P = planeOf(pts[0], n), flat = pts.map((p) => { const [x, y] = toPlane(P, p); return new THREE.Vector2(x, y); });
  const tris = THREE.ShapeUtils.triangulateShape(flat, []);
  if (!tris.length) return null;
  const c = lookOf(look).rgb, nv = pts.length, pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv * 4), idx: number[] = [];
  pts.forEach((p, i) => { pos.set([p.x, p.y, p.z], i * 3); nrm.set([Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127)], i * 3); col.set([c[0], c[1], c[2], 255], i * 4); });
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const [i, j, k] of tris) {
    // (each triangle turned to face `n`)
    const up = a.subVectors(pts[j], pts[i]).cross(b.subVectors(pts[k], pts[i])).dot(n) >= 0;
    idx.push(i, up ? j : k, up ? k : j);
  }
  return { pos, nrm, col, pm: new Uint8Array(nv * 2), uv: null, idx: Uint32Array.from(idx) };
}

// ---- objects

/** triangles `ids` of object `key` made an object of their own (taken out of it): the document and the new object's key */
export function separate(doc: Doc, key: string, ids: readonly number[]): { doc: Doc; key: string } | null {
  const o = doc.objs[key];
  if (!o || !ids.length || o.inst) return null;
  const name = freeName(doc, `${o.name}-part`);
  const part: Obj = { ...freshObj(name, name, bake(o, new Set(ids)), o.mats), uvBox: o.uvBox };
  const next = withObj(doc, key, (q) => ({ ...q, ops: [...q.ops, { op: OP.DELETE, ids: [...ids] }], touched: true }));
  return { doc: addObj(next, part), key: name };
}

/** objects `keys` made one (the first's name and place in the list; the others taken away) */
export function join(doc: Doc, keys: readonly string[]): Doc | null {
  const list = keys.map((k) => doc.objs[k]).filter((o) => o && !o.inst);
  if (list.length < 2) return null;
  const first = list[0], mats: string[] = [...first.mats], parts = list.map((o) => bake(o));
  // (one box for every part's texture coordinates, where any has them)
  const boxes = list.map((o) => o.uvBox).filter((b): b is [number, number, number, number] => !!b);
  const uvBox: [number, number, number, number] | null = boxes.length ? [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))] : null;
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv * 4), pm = new Uint8Array(nv * 2), uv = uvBox ? new Uint16Array(nv * 2) : null, idx = new Uint32Array(ni);
  let v0 = 0, i0 = 0;
  parts.forEach((p, k) => {
    const o = list[k], slot = o.mats.map((n) => { let i = mats.indexOf(n); if (i < 0) { i = mats.length; mats.push(n); } return i; });
    pos.set(p.pos, v0 * 3); nrm.set(p.nrm, v0 * 3); col.set(p.col, v0 * 4);
    for (let v = 0; v < p.pm.length / 2; v++) pm[(v0 + v) * 2] = slot[p.pm[v * 2]] ?? 0;
    if (uv && p.uv && o.uvBox) {
      const b = o.uvBox;
      for (let v = 0; v < p.uv.length / 2; v++) for (let q = 0; q < 2; q++) {
        const x = b[q] + (p.uv[v * 2 + q] / 65535) * (b[q + 2] - b[q]);
        uv[(v0 + v) * 2 + q] = Math.round(((x - uvBox![q]) / Math.max(1e-9, uvBox![q + 2] - uvBox![q])) * 65535);
      }
    }
    for (let i = 0; i < p.idx.length; i++) idx[i0 + i] = p.idx[i] + v0;
    v0 += p.pos.length / 3; i0 += p.idx.length;
  });
  let next = doc;
  for (const o of list.slice(1)) next = withObj(next, o.key, () => null);
  return withObj(next, first.key, (q) => ({ ...q, base: { pos, nrm, col, pm, uv, idx }, nSrc: ni / 3, ops: [], mats, uvBox, touched: true }));
}

/** a copy of object `key` beside it: the document and the copy's key */
export function duplicateObj(doc: Doc, key: string): { doc: Doc; key: string } | null {
  const o = doc.objs[key];
  if (!o) return null;
  const name = freeName(doc, `${o.name}-copy`);
  const copy: Obj = { ...o, key: name, name, meshName: name, ops: [...o.ops], touched: true, fresh: true, hidden: false };
  return { doc: addObj(doc, copy), key: name };
}

/** the box of triangles `ids` of an object (all of it without `ids`), in the model's frame */
export function boxOf(o: Obj, ids?: readonly number[]): THREE.Box3 {
  const m = meshOf(o), b = new THREE.Box3(), p = new THREE.Vector3(), d = ids ? drawOf(o) : null;
  const tri = (k: number) => { for (let c = 0; c < 3; c++) { const i = m.idx[k * 3 + c] * 3; b.expandByPoint(p.set(m.pos[i], m.pos[i + 1], m.pos[i + 2])); } };
  if (ids && d) { for (const t of ids) { const k = d[t] ?? -1; if (k >= 0) tri(k); } } else for (let k = 0; k < m.id.length; k++) if (m.id[k] >= 0) tri(k);
  return b;
}
