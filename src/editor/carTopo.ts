// A converted car's near level as SketchUp sees a model, for the car editor's edges and vertices (Kobina, 22 Oct 2026:
// "just like we can select faces, let's make it possible to select edges and vertices ... deleting a vertex deletes all
// adjoining edges. deleting an edge, will join faces on the same normal together and break those not on the same normal",
// and SketchUp's line tool: "paths that become a face when three path points join ... start a point from any part of a
// triangle (edge or vertex) and end at another part to form new faces"): vertices (the corners at one place, welded),
// edges (two vertices: the triangles' sides, and the lines of the editor's own, SketchUp's edges without a face) and faces
// (a triangle, or the triangles an edit made one face of, the edges between them hidden as SketchUp's triangulation of a
// face). Made from the edited mesh (src/editor/carMesh.ts) once an edit, in the editor only; what these tools do comes
// back as carMesh.ts operations, by triangle id and points on triangles, which the packer does the same way.
//
// SketchUp's rules, as its help has them and as recreated here:
//   - erasing an edge erases the faces it bounds, unless the two faces on it are coplanar: then they heal into one face
//     (here: the triangles made again without the vertices left inside it, so a vertex in a flat fan goes and with it
//     two triangles; where nothing is left inside, the same triangles, one face, the edge between hidden);
//   - a face erased that way leaves its other edges (here: lines of the editor's own, the "incomplete triangles");
//   - erasing a vertex erases every edge on it;
//   - a line drawn from a point on an edge splits the edge there (here: the triangles on it split, each one face still);
//   - a line between two points of one face splits the face in two;
//   - edges that close a flat loop make a face (here: a triangle over any two edges seen that meet, unless it lies over a
//     face there already; else the shortest loop through the new line over the editor's lines and the open edges, those
//     with one face).
import * as THREE from 'three';
import { OP, type AddTri, type CarMesh, type GeoOp, type Ref, type ShapeTri } from './carMesh';

export interface Edge {
  a: number; b: number;
  /** the drawn triangles it is a side of */
  tris: number[];
  /** the editor's lines on it (their places in the mesh's list) */
  loose: number[];
}
export interface Face { tris: number[]; n: THREE.Vector3; p: THREE.Vector3 }

export interface Topo {
  mesh: CarMesh;
  nV: number;
  /** the vertices' places (the car's frame) */
  vp: Float64Array;
  /** each drawn triangle's corners' vertices (k * 3 + corner; -1: the packer's own triangles, which are not edited) */
  vOf: Int32Array;
  edges: Edge[];
  vEdges: number[][];
  vTris: number[][];
  /** each drawn triangle's face (-1: the packer's own) */
  face: Int32Array;
  faces: Face[];
  /** the edges that are the editor's lines */
  looseEdges: number[];
  edgeOf(a: number, b: number): number;
  /** the vertex at a place (-1: none) */
  find(x: number, y: number, z: number): number;
}

// ---- welding: corners within 0.02 mm of each other are one vertex (a grid of 0.2 mm cells, a cell's neighbours looked
// at only for a corner near its side)
const CELL = 2e-4, TOL = 2e-5, TOL2 = TOL * TOL, NEAR = TOL / CELL;
const cellKey = (ix: number, iy: number, iz: number) => ((ix + 50000) * 100000 + (iy + 50000)) * 100000 + (iz + 50000);

/** how corners are welded into vertices: the grid's cell and how near counts as one place (m). A car's by default; a
 *  building hundreds of metres across (src/editor/model) has its places kept to a few hundredths of a millimetre at
 *  best, so it welds wider, on cells found by a hash (the car's cell numbers run out beyond ten metres) */
export interface Weld { cell: number; tol: number }
const hashKey = (ix: number, iy: number, iz: number) => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) | 0;

class Welder {
  readonly grid = new Map<number, number[]>();
  readonly p: number[] = [];
  private readonly CELL: number; private readonly TOL2: number; private readonly NEAR: number;
  private readonly key: (ix: number, iy: number, iz: number) => number;
  constructor(w?: Weld) {
    this.CELL = w?.cell ?? CELL; this.TOL2 = w ? w.tol * w.tol : TOL2; this.NEAR = w ? w.tol / w.cell : NEAR;
    this.key = w ? hashKey : cellKey;
  }
  find(x: number, y: number, z: number, make: boolean): number {
    const CELL = this.CELL, TOL2 = this.TOL2, NEAR = this.NEAR, cellKey = this.key;
    const fx = x / CELL, fy = y / CELL, fz = z / CELL, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    const rx = fx - ix, ry = fy - iy, rz = fz - iz;
    const xs = rx < NEAR ? [0, -1] : rx > 1 - NEAR ? [0, 1] : [0];
    const ys = ry < NEAR ? [0, -1] : ry > 1 - NEAR ? [0, 1] : [0];
    const zs = rz < NEAR ? [0, -1] : rz > 1 - NEAR ? [0, 1] : [0];
    for (const dx of xs) for (const dy of ys) for (const dz of zs) {
      const list = this.grid.get(cellKey(ix + dx, iy + dy, iz + dz));
      if (!list) continue;
      for (const v of list) {
        const ex = this.p[v * 3] - x, ey = this.p[v * 3 + 1] - y, ez = this.p[v * 3 + 2] - z;
        if (ex * ex + ey * ey + ez * ez < TOL2) return v;
      }
    }
    if (!make) return -1;
    const v = this.p.length / 3;
    this.p.push(x, y, z);
    const k = cellKey(ix, iy, iz), list = this.grid.get(k);
    if (list) list.push(v); else this.grid.set(k, [v]);
    return v;
  }
}

const edgeKey = (a: number, b: number) => (a < b ? a * 4194304 + b : b * 4194304 + a);

export function buildTopo(m: CarMesh, weld?: Weld): Topo {
  const W = new Welder(weld), nt = m.idx.length / 3, vOf = new Int32Array(nt * 3).fill(-1);
  for (let k = 0; k < nt; k++) {
    if (m.id[k] < 0) continue;
    for (let c = 0; c < 3; c++) { const v = m.idx[k * 3 + c] * 3; vOf[k * 3 + c] = W.find(m.pos[v], m.pos[v + 1], m.pos[v + 2], true); }
  }
  // faces: a triangle of its own, or the triangles an add made one face
  const face = new Int32Array(nt).fill(-1), faces: Face[] = [], byKey = new Map<number, number>();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), cr = new THREE.Vector3();
  const P = (v: number, out: THREE.Vector3) => out.set(W.p[v * 3], W.p[v * 3 + 1], W.p[v * 3 + 2]);
  const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3();
  for (let k = 0; k < nt; k++) {
    if (m.id[k] < 0) continue;
    let f: number;
    const key = m.face[k];
    if (key < 0) f = faces.length;
    else { const had = byKey.get(key); f = had ?? faces.length; if (had === undefined) byKey.set(key, f); }
    if (f === faces.length) faces.push({ tris: [], n: new THREE.Vector3(), p: P(vOf[k * 3], new THREE.Vector3()) });
    face[k] = f;
    faces[f].tris.push(k);
    P(vOf[k * 3], a3); P(vOf[k * 3 + 1], b3); P(vOf[k * 3 + 2], c3);
    faces[f].n.add(cr.crossVectors(e1.subVectors(b3, a3), e2.subVectors(c3, a3)));
  }
  for (const f of faces) if (f.n.lengthSq() > 0) f.n.normalize();
  // edges: the triangles' sides, then the editor's lines
  const edges: Edge[] = [], ekey = new Map<number, number>();
  const edge = (a: number, b: number) => {
    const key = edgeKey(a, b);
    let e = ekey.get(key);
    if (e === undefined) { e = edges.length; ekey.set(key, e); edges.push({ a: Math.min(a, b), b: Math.max(a, b), tris: [], loose: [] }); }
    return e;
  };
  for (let k = 0; k < nt; k++) {
    if (m.id[k] < 0) continue;
    for (let c = 0; c < 3; c++) {
      const a = vOf[k * 3 + c], b = vOf[k * 3 + (c + 1) % 3];
      if (a !== b) edges[edge(a, b)].tris.push(k);
    }
  }
  const looseEdges: number[] = [];
  m.loose.forEach((L, i) => {
    if (!L.alive) return;
    const a = W.find(L.a[0], L.a[1], L.a[2], true), b = W.find(L.b[0], L.b[1], L.b[2], true);
    if (a === b) return;
    const e = edge(a, b);
    if (!edges[e].loose.length) looseEdges.push(e);
    edges[e].loose.push(i);
  });
  const nV = W.p.length / 3, vEdges: number[][] = Array.from({ length: nV }, () => []), vTris: number[][] = Array.from({ length: nV }, () => []);
  edges.forEach((E, e) => { vEdges[E.a].push(e); vEdges[E.b].push(e); });
  for (let k = 0; k < nt; k++) if (m.id[k] >= 0) for (let c = 0; c < 3; c++) { const v = vOf[k * 3 + c]; if (!vTris[v].includes(k)) vTris[v].push(k); }
  return {
    mesh: m, nV, vp: Float64Array.from(W.p), vOf, edges, vEdges, vTris, face, faces, looseEdges,
    edgeOf: (a, b) => ekey.get(edgeKey(a, b)) ?? -1,
    find: (x, y, z) => W.find(x, y, z, false),
  };
}

/** an edge inside a face (the two triangles on it one face): hidden, as SketchUp's triangulation of a face */
export const hidden = (T: Topo, e: number): boolean => {
  const E = T.edges[e];
  return !E.loose.length && E.tris.length === 2 && T.face[E.tris[0]] === T.face[E.tris[1]];
};
/** an edge with one face: a hole's rim or the model's open edge, which a new face may close */
export const open = (T: Topo, e: number): boolean => T.edges[e].tris.length === 1;

const COPLANAR = Math.cos((1.5 * Math.PI) / 180), PLANE = 1e-3;
/** two faces on one plane (normals within 1.5°, each within a millimetre of the other's plane) */
export function coplanar(T: Topo, f: number, g: number): boolean {
  const A = T.faces[f], B = T.faces[g];
  if (A.n.dot(B.n) < COPLANAR) return false;
  const d = new THREE.Vector3().subVectors(B.p, A.p);
  return Math.abs(A.n.dot(d)) < PLANE && Math.abs(B.n.dot(d)) < PLANE;
}

export const vpos = (T: Topo, v: number, out = new THREE.Vector3()) => out.set(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]);
export const cornerOf = (T: Topo, k: number, v: number) => (T.vOf[k * 3] === v ? 0 : T.vOf[k * 3 + 1] === v ? 1 : T.vOf[k * 3 + 2] === v ? 2 : -1);
/** the point that is drawn triangle `k`'s corner `c` */
export const own = (T: Topo, k: number, c: number): Ref => [T.mesh.id[k], c === 0 ? 1 : 0, c === 1 ? 1 : 0];

/** a point at vertex `v`: a corner of one of `among` there if there is one, else of any triangle on it, else one of the
 *  editor's lines' ends there (null: none) */
export function refAt(T: Topo, v: number, among?: readonly number[]): Ref | null {
  for (const k of among ?? []) { const c = cornerOf(T, k, v); if (c >= 0) return own(T, k, c); }
  const k = T.vTris[v][0];
  if (k !== undefined) return own(T, k, cornerOf(T, k, v));
  const p = vpos(T, v);
  for (const e of T.vEdges[v]) for (const i of T.edges[e].loose) {
    const L = T.mesh.loose[i], r = p.distanceToSquared(new THREE.Vector3(...L.a)) <= p.distanceToSquared(new THREE.Vector3(...L.b)) ? L.ra : L.rb;
    // (a line in the air has no point on a triangle: another line's end there may)
    if (r) return r;
  }
  return null;
}

/** the point at `s` (0 at its end `a`, 1 at `b`) along edge `e`, on a triangle of it (null: an edge of the editor's
 *  lines alone, whose ends are the only points it has) */
export function refOnEdge(T: Topo, e: number, s: number): Ref | null {
  const E = T.edges[e];
  if (s <= 1e-6) return refAt(T, E.a);
  if (s >= 1 - 1e-6) return refAt(T, E.b);
  const k = E.tris[0];
  if (k === undefined) return null;
  const w = [0, 0, 0];
  w[cornerOf(T, k, E.a)] = 1 - s;
  w[cornerOf(T, k, E.b)] = s;
  return [T.mesh.id[k], w[0], w[1]];
}

/** the edge with `q` on it between its ends (within 0.05 mm), among those on vertices `near`; its s along it */
export function edgeThrough(T: Topo, q: THREE.Vector3, near: readonly number[]): { e: number; s: number } | null {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for (const v of near) for (const e of T.vEdges[v] ?? []) {
    const E = T.edges[e];
    vpos(T, E.a, a); vpos(T, E.b, b);
    d.subVectors(b, a);
    const L2 = d.lengthSq();
    if (L2 < 1e-12) continue;
    const s = d.dot(new THREE.Vector3().subVectors(q, a)) / L2;
    if (s <= 1e-6 || s >= 1 - 1e-6) continue;
    if (a.clone().addScaledVector(d, s).distanceToSquared(q) < 2.5e-9) return { e, s };
  }
  return null;
}

const add = (tris: AddTri[]): GeoOp[] => (tris.length ? [{ op: OP.ADD, ids: [], tris }] : []);
/** a face's triangles: on points of triangles where its corners all are (an add), else at their places (a shape), the
 *  look a point's (-1: `look`'s, a face of lines in an object with no triangles) */
type Made = AddTri | ShapeTri;
const addMade = (made: Made[], look?: readonly number[]): GeoOp[] => {
  const a = made.filter((x): x is AddTri => 'c' in x), sh = made.filter((x): x is ShapeTri => 'p' in x);
  return [...add(a), ...(sh.length ? [{ op: OP.SHAPE, ids: [], shape: sh, ...(sh.some((x) => x.r[0] < 0) ? { m: [...(look ?? LOOK0)] } : {}) }] : [])];
};
/** the look of a face of lines where none is given: material 0, light grey */
const LOOK0 = [0, 0, 200, 200, 200, 255];
/** a line between vertices `p` and `q`: on points of triangles where both ends are (an edge), else at their places (a wire) */
const lineOp = (T: Topo, p: number, q: number): GeoOp => {
  const rp = refAt(T, p), rq = refAt(T, q);
  if (rp && rq) return { op: OP.EDGE, ids: [], edges: [[rp, rq]] };
  const a = vpos(T, p), b = vpos(T, q);
  return { op: OP.WIRE, ids: [], m: [a.x, a.y, a.z, b.x, b.y, b.z] };
};
const del = (ids: number[]): GeoOp[] => (ids.length ? [{ op: OP.DELETE, ids }] : []);

// ---- erasing edges (and vertices: every edge on them)

/** the loops of the boundary of drawn triangles `tris` (their vertices in order, counter-clockwise seen from their
 *  normal's side); null where the boundary pinches (a vertex on two loops' ways) */
export function boundaryLoops(T: Topo, tris: readonly number[]): number[][] | null {
  const inSet = new Set(tris), next = new Map<number, number>();
  for (const k of tris) for (let c = 0; c < 3; c++) {
    const a = T.vOf[k * 3 + c], b = T.vOf[k * 3 + (c + 1) % 3], e = T.edgeOf(a, b);
    if (e < 0 || T.edges[e].tris.filter((j) => inSet.has(j)).length !== 1) continue;
    if (next.has(a)) return null;
    next.set(a, b);
  }
  const loops: number[][] = [], done = new Set<number>();
  for (const s of next.keys()) {
    if (done.has(s)) continue;
    const loop: number[] = [];
    for (let v = s; !done.has(v); v = next.get(v)!) {
      if (!next.has(v)) return null;
      done.add(v);
      loop.push(v);
    }
    loops.push(loop);
  }
  return loops;
}

/** a counter-clockwise loop (seen from `n`'s side) cut into triangles (null: it cannot be: it crosses itself) */
export function earClip(T: Topo, loop: readonly number[], n: THREE.Vector3): [number, number, number][] | null {
  if (loop.length < 3) return null;
  const u = Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  u.sub(n.clone().multiplyScalar(n.dot(u))).normalize();
  const w = new THREE.Vector3().crossVectors(n, u), p = new THREE.Vector3();
  const pts = loop.map((v) => { vpos(T, v, p); return [p.dot(u), p.dot(w)] as const; });
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of pts) { lo = Math.min(lo, x, y); hi = Math.max(hi, x, y); }
  const eps = (hi - lo) ** 2 * 1e-9;
  const cross = (a: number, b: number, c: number) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inside = (j: number, a: number, b: number, c: number) => cross(a, b, j) >= -eps && cross(b, c, j) >= -eps && cross(c, a, j) >= -eps;
  const idx = loop.map((_, i) => i), out: [number, number, number][] = [];
  while (idx.length > 3) {
    let cut = -1;
    for (let i = 0; i < idx.length && cut < 0; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cross(a, b, c) <= eps) continue;
      if (idx.some((j) => j !== a && j !== b && j !== c && inside(j, a, b, c))) continue;
      cut = i;
    }
    if (cut < 0) return null;
    const a = idx[(cut + idx.length - 1) % idx.length], b = idx[cut], c = idx[(cut + 1) % idx.length];
    out.push([loop[a], loop[b], loop[c]]);
    idx.splice(cut, 1);
  }
  if (cross(idx[0], idx[1], idx[2]) <= eps) return null;
  out.push([loop[idx[0]], loop[idx[1]], loop[idx[2]]]);
  return out;
}

/** what erasing edges `E` does, as operations (empty: nothing) */
export function deleteEdges(T: Topo, E: Iterable<number>): GeoOp[] {
  const Es = new Set(E), id = T.mesh.id;
  const facesOf = (e: number) => [...new Set(T.edges[e].tris.map((k) => T.face[k]))];
  const gone = new Set<number>(), pairs: [number, number][] = [], remake = new Set<number>();
  for (const e of Es) {
    const Ed = T.edges[e];
    if (!Ed.tris.length) continue;
    const F = facesOf(e);
    // (an open edge takes its face; one inside a face (a vertex erased there) has the face made again without what is
    // inside it; two faces on it heal when coplanar, else go)
    if (F.length === 1) { if (Ed.tris.length === 1) gone.add(F[0]); else remake.add(F[0]); }
    else if (F.length === 2 && coplanar(T, F[0], F[1])) pairs.push([F[0], F[1]]);
    else F.forEach((f) => gone.add(f));
  }
  // (a face that loses an edge to a face erased goes too)
  for (let again = true; again;) {
    again = false;
    for (const [f, g] of pairs) if (gone.has(f) !== gone.has(g)) { gone.add(f); gone.add(g); again = true; }
  }
  // the faces that heal into one (and those made again alone)
  const up = new Map<number, number>();
  const root = (f: number): number => { let r = f; while (up.has(r)) r = up.get(r)!; return r; };
  for (const [f, g] of pairs) if (!gone.has(f)) { const a = root(f), b = root(g); if (a !== b) up.set(a, b); }
  const groups = new Map<number, number[]>();
  for (const x of [...pairs.flat(), ...remake]) if (!gone.has(x)) { const r = root(x), list = groups.get(r) ?? []; if (!list.includes(x)) list.push(x); groups.set(r, list); }
  const dead: number[] = [], made: AddTri[] = [];
  let fi = 0;
  for (const fs of groups.values()) {
    const tris = fs.flatMap((f) => T.faces[f].tris);
    const loops = boundaryLoops(T, tris);
    const onLoop = new Set(loops?.flat() ?? []);
    const inner = new Set(tris.flatMap((k) => [T.vOf[k * 3], T.vOf[k * 3 + 1], T.vOf[k * 3 + 2]]).filter((v) => !onLoop.has(v)));
    // (a face alone with nothing inside it: as it is)
    if (fs.length === 1 && !inner.size) continue;
    // (made again without the vertices left inside it, where its boundary is one loop; else the same triangles, one face)
    const n = new THREE.Vector3();
    for (const f of fs) n.addScaledVector(T.faces[f].n, T.faces[f].tris.length);
    const cut = loops?.length === 1 && inner.size > 0 ? earClip(T, loops[0], n.normalize()) : null;
    for (const k of tris) dead.push(id[k]);
    if (cut) for (const [a, b, c] of cut) made.push({ f: fi, c: [refAt(T, a, tris)!, refAt(T, b, tris)!, refAt(T, c, tris)!] });
    else for (const k of tris) made.push({ f: fi, c: [own(T, k, 0), own(T, k, 1), own(T, k, 2)] });
    fi++;
  }
  // the faces erased, and their other edges where no face is left on them: lines of the editor's own
  const goneTris = new Set<number>();
  for (const f of gone) for (const k of T.faces[f].tris) { goneTris.add(k); dead.push(id[k]); }
  const lines: [Ref, Ref][] = [], seen = new Set<number>();
  for (const k of goneTris) for (let c = 0; c < 3; c++) {
    const e = T.edgeOf(T.vOf[k * 3 + c], T.vOf[k * 3 + (c + 1) % 3]);
    if (e < 0 || Es.has(e) || seen.has(e)) continue;
    seen.add(e);
    const Ed = T.edges[e];
    if (Ed.loose.length || Ed.tris.some((j) => !goneTris.has(j)) || hidden(T, e)) continue;
    lines.push([own(T, k, c), own(T, k, (c + 1) % 3)]);
  }
  const drop = [...Es].flatMap((e) => T.edges[e].loose);
  return [
    ...(drop.length ? [{ op: OP.UNEDGE, ids: [], drop }] : []),
    ...del(dead), ...add(made),
    ...(lines.length ? [{ op: OP.EDGE, ids: [], edges: lines }] : []),
  ];
}

/** every edge on vertices `vs` (erasing a vertex erases them) */
export const edgesOn = (T: Topo, vs: Iterable<number>): number[] => [...new Set([...vs].flatMap((v) => T.vEdges[v] ?? []))];

/** vertices `vs` merged at their middle: the triangles that would have no area left go, the rest meet there */
export function collapse(T: Topo, vs: Iterable<number>): GeoOp[] {
  const S = new Set(vs);
  if (S.size < 2) return [];
  const at = new THREE.Vector3(), p = new THREE.Vector3();
  for (const v of S) at.add(vpos(T, v, p));
  at.divideScalar(S.size);
  const flat = new Set<number>();
  for (const v of S) for (const k of T.vTris[v]) if ([0, 1, 2].filter((c) => S.has(T.vOf[k * 3 + c])).length >= 2) flat.add(k);
  const corners: number[] = [];
  for (const v of S) for (const k of T.vTris[v]) if (!flat.has(k)) corners.push(T.mesh.id[k], cornerOf(T, k, v));
  const drop = T.looseEdges.filter((e) => S.has(T.edges[e].a) && S.has(T.edges[e].b)).flatMap((e) => T.edges[e].loose);
  return [
    ...(drop.length ? [{ op: OP.UNEDGE, ids: [], drop }] : []),
    ...del([...flat].map((k) => T.mesh.id[k])),
    ...(corners.length ? [{ op: OP.VSET, ids: [], corners, at: [at.x, at.y, at.z] as [number, number, number] }] : []),
  ];
}

/** the corners at vertices `vs` (id, corner, ...): what a move of them moves */
export function cornersAt(T: Topo, vs: Iterable<number>): number[] {
  const out: number[] = [];
  for (const v of vs) for (const k of T.vTris[v] ?? []) out.push(T.mesh.id[k], cornerOf(T, k, v));
  return out;
}

// ---- the line tool

/** the triangles on edge `e` split at `s` along it (SketchUp: a line from a point on an edge splits the edge there),
 *  each one face still with what it was one face with */
export function splitEdgeAt(T: Topo, e: number, s: number): GeoOp[] {
  const E = T.edges[e];
  if (!E.tris.length || s <= 1e-6 || s >= 1 - 1e-6) return [];
  const id = T.mesh.id, dead: number[] = [], made: AddTri[] = [], idx = new Map<number, number>(), kept = new Set<number>();
  const faceIdx = (f: number) => { let x = idx.get(f); if (x === undefined) { x = idx.size; idx.set(f, x); } return x; };
  for (const k of E.tris) {
    const ca = cornerOf(T, k, E.a), cb = cornerOf(T, k, E.b), cc = 3 - ca - cb;
    const w = [0, 0, 0];
    w[ca] = 1 - s; w[cb] = s;
    const P: Ref = [id[k], w[0], w[1]], A = own(T, k, ca), B = own(T, k, cb), C = own(T, k, cc);
    // (in the triangle's own turn: a to b, or b to a)
    const pieces: [Ref, Ref, Ref][] = (ca + 1) % 3 === cb ? [[A, P, C], [P, B, C]] : [[B, P, C], [P, A, C]];
    const f = T.face[k], fx = faceIdx(f);
    dead.push(id[k]);
    for (const c of pieces) made.push({ f: fx, c });
    // (the rest of a face of several triangles made again with it, one face)
    if (T.faces[f].tris.length > 1 && !kept.has(f)) {
      kept.add(f);
      for (const j of T.faces[f].tris) if (!E.tris.includes(j)) { dead.push(id[j]); made.push({ f: fx, c: [own(T, j, 0), own(T, j, 1), own(T, j, 2)] }); }
    }
  }
  return [...del(dead), ...add(made)];
}

/** the faces' triangles in two, along hidden edge `e` (null: it does not part them: an edge that ends inside the face) */
function partFace(T: Topo, f: number, e: number): [number[], number[]] | null {
  const tris = T.faces[f].tris, inF = new Set(tris), seen = new Set<number>([tris[0]]), todo = [tris[0]];
  while (todo.length) {
    const k = todo.pop()!;
    for (let c = 0; c < 3; c++) {
      const x = T.edgeOf(T.vOf[k * 3 + c], T.vOf[k * 3 + (c + 1) % 3]);
      if (x === e || x < 0) continue;
      for (const j of T.edges[x].tris) if (inF.has(j) && !seen.has(j)) { seen.add(j); todo.push(j); }
    }
  }
  if (seen.size === tris.length) return null;
  return [tris.filter((k) => seen.has(k)), tris.filter((k) => !seen.has(k))];
}

/** the shortest way from `from` to `to` (at most `max` edges) over the editor's lines and the open edges, but `not` */
function shortestWay(T: Topo, from: number, to: number, max: number, not?: ReadonlySet<number>): number[] | null {
  const back = new Map<number, number>([[from, -1]]);
  let ring = [from];
  for (let d = 0; d < max && ring.length; d++) {
    const nextRing: number[] = [];
    for (const v of ring) for (const e of T.vEdges[v]) {
      if ((!T.edges[e].loose.length && !open(T, e)) || not?.has(e)) continue;
      const E = T.edges[e], w = E.a === v ? E.b : E.a;
      if (back.has(w)) continue;
      back.set(w, v);
      if (w === to) { const way = [w]; for (let x = v; x >= 0; x = back.get(x)!) way.push(x); return way.reverse(); }
      nextRing.push(w);
    }
    ring = nextRing;
  }
  return null;
}

/** the vertices joined to both `p` and `q` by edges seen (not hidden inside a face) */
function meeting(T: Topo, p: number, q: number): number[] {
  const nb = (v: number) => new Map(T.vEdges[v].filter((e) => !hidden(T, e)).map((e) => [T.edges[e].a === v ? T.edges[e].b : T.edges[e].a, e]));
  const P = nb(p), out: number[] = [];
  for (const r of nb(q).keys()) if (r !== p && P.has(r)) out.push(r);
  return out;
}

/** triangle `p` `q` `r` lies over a face there already: on its plane (1.5°, a millimetre) and overlapping one of the
 *  triangles at its corners by more than a touch (a line across a face does not close a triangle on top of it) */
function overFace(T: Topo, p: number, q: number, r: number): boolean {
  const A = vpos(T, p), B = vpos(T, q), C = vpos(T, r);
  const n = new THREE.Vector3().crossVectors(B.clone().sub(A), C.clone().sub(A));
  if (n.lengthSq() < 1e-14) return true;
  n.normalize();
  const u = new THREE.Vector3().subVectors(B, A).normalize(), w = new THREE.Vector3().crossVectors(n, u);
  const flat = (v: THREE.Vector3): [number, number] => [v.x * u.x + v.y * u.y + v.z * u.z, v.x * w.x + v.y * w.y + v.z * w.z];
  const mine = [flat(A), flat(B), flat(C)], d0 = n.dot(A), x = new THREE.Vector3();
  const seen = new Set<number>();
  for (const v of [p, q, r]) for (const k of T.vTris[v]) {
    if (seen.has(k)) continue;
    seen.add(k);
    const ps = [0, 1, 2].map((c) => vpos(T, T.vOf[k * 3 + c], new THREE.Vector3()));
    if (!ps.every((y) => Math.abs(n.dot(y) - d0) < PLANE)) continue;
    const m = x.crossVectors(ps[1].clone().sub(ps[0]), ps[2].clone().sub(ps[0]));
    if (m.lengthSq() < 1e-14 || Math.abs(m.normalize().dot(n)) < COPLANAR) continue;
    if (overlap2(mine, ps.map(flat))) return true;
  }
  return false;
}

/** two triangles of the plane overlap by more than a touch (no axis of their sides parts them, 0.01 mm given) */
export function overlap2(a: readonly (readonly [number, number])[], b: readonly (readonly [number, number])[]): boolean {
  for (const t of [a, b]) for (let i = 0; i < 3; i++) {
    const [x0, y0] = t[i], [x1, y1] = t[(i + 1) % 3], L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-9) continue;
    const nx = (y0 - y1) / L, ny = (x1 - x0) / L;
    let lo1 = Infinity, hi1 = -Infinity, lo2 = Infinity, hi2 = -Infinity;
    for (const [x, y] of a) { const s = x * nx + y * ny; lo1 = Math.min(lo1, s); hi1 = Math.max(hi1, s); }
    for (const [x, y] of b) { const s = x * nx + y * ny; lo2 = Math.min(lo2, s); hi2 = Math.max(hi2, s); }
    if (hi1 <= lo2 + 1e-5 || hi2 <= lo1 + 1e-5) return false;
  }
  return true;
}

/** a line between vertices `p` and `q` (once its ends are vertices: splitEdgeAt), as SketchUp's line tool has it: along
 *  an edge there already, nothing; over a hidden edge, the face parted along it; else a new edge, and a face where it
 *  closes a flat loop. `eye`: the camera in the car's frame (a new face of the editor's lines alone faces it). `face`:
 *  a face was made (the line ends there) */
export function connect(T: Topo, p: number, q: number, eye: THREE.Vector3, look?: readonly number[]): { ops: GeoOp[]; face: boolean } {
  if (p < 0 || q < 0 || p === q) return { ops: [], face: false };
  const e = T.edgeOf(p, q);
  if (e >= 0) {
    if (!hidden(T, e)) return { ops: [], face: false };
    const f = T.face[T.edges[e].tris[0]], parts = partFace(T, f, e);
    if (!parts) return { ops: [lineOp(T, p, q)], face: false };
    const made: AddTri[] = [];
    parts.forEach((tris, fx) => { for (const k of tris) made.push({ f: fx, c: [own(T, k, 0), own(T, k, 1), own(T, k, 2)] }); });
    return { ops: [...del(T.faces[f].tris.map((k) => T.mesh.id[k])), ...add(made)], face: true };
  }
  // the triangles it closes over any edges seen (Kobina, 24 Oct 2026: a line joining two vertices "whose edges share a
  // common vertex on the opposite side, the triangle is closed with a face"), where the triangle does not lie over a face
  // there already; then the longer loops it closes (SketchUp: a face on each side where both close, flat): p, then a way
  // from q back round to p, over the editor's lines and the open edges. Two faces at most: an edge has two sides
  const made: Made[] = [], drop: number[] = [], used = new Set<number>();
  let sides = 0;
  for (const r of meeting(T, p, q)) {
    if (sides >= 2) break;
    if (overFace(T, p, q, r)) continue;
    const tris = loopFace(T, [p, q, r], eye, sides, drop);
    if (!tris) continue;
    made.push(...tris);
    used.add(T.edgeOf(p, r)).add(T.edgeOf(q, r));
    sides++;
  }
  for (; sides < 2; sides++) {
    const way = shortestWay(T, q, p, 7, used);
    if (!way) break;
    way.forEach((v, i) => { if (i) used.add(T.edgeOf(way[i - 1], v)); });
    const tris = loopFace(T, [p, ...way.slice(0, -1)], eye, sides, drop);
    if (tris) made.push(...tris);
  }
  if (made.length) return { ops: [...(drop.length ? [{ op: OP.UNEDGE, ids: [], drop: [...new Set(drop)] }] : []), ...addMade(made, look)], face: true };
  return { ops: [lineOp(T, p, q)], face: false };
}

/** edges `e1` and `e2`, which meet, closed into a triangle (Kobina, 24 Oct 2026: two edges selected that share a vertex,
 *  "Close ... completes the triangle with the last edge and its face"): the face over the two and the edge between their
 *  far ends, turned as an open edge of theirs has it, else facing `eye`; the editor's lines along it become its edges.
 *  Over a face there too, if asked (Kobina, 7 Nov 2026: "even if triangle will lie on face allow closing ... this should
 *  be a free editing tool; if it doesn't work I will undo"): `over` says it does. `why`: the reason there is no triangle
 *  to make (they do not meet, it is there already, they lie in a line) */
export function closeTriangle(T: Topo, e1: number, e2: number, eye: THREE.Vector3): { ops: GeoOp[]; over: boolean } | { why: string } {
  const A = T.edges[e1], B = T.edges[e2];
  if (!A || !B || e1 === e2) return { why: 'Select two edges that meet' };
  const r = A.a === B.a || A.a === B.b ? A.a : A.b === B.a || A.b === B.b ? A.b : -1;
  if (r < 0) return { why: 'The two edges do not meet' };
  const p = A.a === r ? A.b : A.a, q = B.a === r ? B.b : B.a;
  if (T.vTris[r].some((k) => [0, 1, 2].every((c) => [p, q, r].includes(T.vOf[k * 3 + c])))) return { why: 'Closed already: the face is there' };
  const a = vpos(T, p), n = new THREE.Vector3().crossVectors(vpos(T, q).sub(a), vpos(T, r).sub(a));
  if (n.lengthSq() < 1e-14) return { why: 'The two edges lie in a line' };
  const drop: number[] = [], tris = loopFace(T, [p, q, r], eye, 0, drop);
  if (!tris) return { why: 'No face fits there' };
  return { ops: [...(drop.length ? [{ op: OP.UNEDGE, ids: [], drop: [...new Set(drop)] }] : []), ...addMade(tris)], over: overFace(T, p, q, r) };
}

const other = (T: Topo, e: number, v: number) => (T.edges[e].a === v ? T.edges[e].b : T.edges[e].a);
/** the triangle `p` `q` `r` has its face already */
const closedAt = (T: Topo, p: number, q: number, r: number) => T.vTris[r].some((k) => [0, 1, 2].every((c) => [p, q, r].includes(T.vOf[k * 3 + c])));

/** the triangle `p` `q` `r` would close a gap: not there already, and not lying over a face there */
export const fills = (T: Topo, p: number, q: number, r: number): boolean => !closedAt(T, p, q, r) && !overFace(T, p, q, r);

/** the vertices joined to both `p` and `q` by edges (Kobina, 7 Nov 2026: "select common sibling vertex"), the one Close
 *  can fill a gap with first: around a gap the two ends share its corner and, as often, a vertex of the surface behind
 *  it, whose triangle with them lies over the faces between (Kobina: Close then said "the triangle would lie over a face
 *  there"). So, in order: those whose triangle `fills`; those whose two edges have a face on one side at most (a gap's
 *  rim, or the editor's lines) before those with faces on both; the nearest to the middle of the two */
export function siblings(T: Topo, p: number, q: number): number[] {
  const P = new Set(T.vEdges[p].map((e) => other(T, e, p)));
  const out = [...new Set(T.vEdges[q].map((e) => other(T, e, q)))].filter((r) => r !== p && P.has(r));
  const mid = vpos(T, p).add(vpos(T, q)).multiplyScalar(0.5);
  const full = (e: number) => Number(T.edges[e].tris.length >= 2);
  const key = new Map(out.map((r) => [r, [fills(T, p, q, r) ? 0 : 1, full(T.edgeOf(p, r)) + full(T.edgeOf(q, r)), vpos(T, r).distanceToSquared(mid)]]));
  return out.sort((a, b) => { const A = key.get(a)!, B = key.get(b)!; return A[0] - B[0] || A[1] - B[1] || A[2] - B[2]; });
}

/** two vertices that look as one and are not (corners are one vertex only within 0.02 mm: a model's seams leave pairs
 *  apart by a hair): an edge of `p`'s and an edge of `q`'s ending within `tol` of each other at two vertices, the
 *  nearest such pair and how far apart; null: none */
export function nearMiss(T: Topo, p: number, q: number, tol = 2e-3): { a: number; b: number; d: number } | null {
  let best: { a: number; b: number; d: number } | null = null;
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  for (const ea of T.vEdges[p]) {
    const a = other(T, ea, p);
    if (a === q) continue;
    for (const eb of T.vEdges[q]) {
      const b = other(T, eb, q);
      if (b === p || b === a) continue;
      const d = vpos(T, a, A).distanceTo(vpos(T, b, B));
      if (d < tol && (!best || d < best.d)) best = { a, b, d };
    }
  }
  return best;
}

/** in words, how far apart (mm) */
const mm = (d: number) => `${d * 1000 < 0.1 ? (d * 1000).toFixed(3) : (d * 1000).toFixed(2)} mm`;

/** why two vertices have no vertex joining them, for the editor to say */
export function noSiblingWhy(T: Topo, p: number, q: number): string {
  const m = nearMiss(T, p, q);
  return m ? `No vertex joins both: their edges end ${mm(m.d)} apart, at two vertices, not one. Select those two and Merge them first`
    : 'No vertex is joined to both by an edge';
}

/** three vertices closed into a triangle, its face and the edges it lacks (Kobina, 7 Nov 2026: Close "should work if all
 *  3 vertices of 2 edges with a common connected vertex are selected", then any three, edges or none: "Yes, any three").
 *  Two of their pairs joined by edges: closed as closeTriangle closes those two (edges seen before edges hidden inside a
 *  face). Else the face over the three as they are, turned as an open edge of theirs has it, else facing `eye`; `note`:
 *  a corner of it that is two vertices a hair apart (its other edges end at the other one: the face does not join them) */
export function closeVertices(T: Topo, vs: readonly number[], eye: THREE.Vector3): { ops: GeoOp[]; over: boolean; note?: string } | { why: string } {
  if (vs.length !== 3 || new Set(vs).size !== 3) return { why: 'Select three corners' };
  const es = [[0, 1], [1, 2], [0, 2]].map(([i, j]) => T.edgeOf(vs[i], vs[j])).filter((e) => e >= 0);
  if (es.length >= 2) {
    es.sort((a, b) => Number(hidden(T, a)) - Number(hidden(T, b)));
    return closeTriangle(T, es[0], es[1], eye);
  }
  const [p, q, r] = vs;
  if (closedAt(T, p, q, r)) return { why: 'Closed already: the face is there' };
  const a = vpos(T, p), n = new THREE.Vector3().crossVectors(vpos(T, q).sub(a), vpos(T, r).sub(a));
  if (n.lengthSq() < 1e-14) return { why: 'The three lie in a line' };
  const drop: number[] = [], tris = loopFace(T, [p, q, r], eye, 0, drop);
  if (!tris) return { why: 'No face fits there' };
  let note: string | undefined;
  for (let i = 0; i < 3 && !note; i++) {
    const m = nearMiss(T, vs[(i + 1) % 3], vs[(i + 2) % 3]);
    if (m && (m.a === vs[i] || m.b === vs[i])) note = `a corner of it is two vertices ${mm(m.d)} apart: Merge them to join it to the edges ending at the other`;
  }
  return { ops: [...(drop.length ? [{ op: OP.UNEDGE, ids: [], drop: [...new Set(drop)] }] : []), ...addMade(tris)], over: overFace(T, p, q, r), ...(note ? { note } : {}) };
}

/** a face filling `loop` (null: it is not flat within 1.5 mm, or crosses itself), face `f` of its operation; the editor's
 *  lines along it, now its edges, put in `drop`. Its corners on points of triangles (an add's), or where one is not
 *  (the end of a line in the air) at their places, the look the nearest point on a triangle's (a shape's) */
function loopFace(T: Topo, loop: number[], eye: THREE.Vector3, f: number, drop: number[]): Made[] | null {
  if (loop.length < 3) return null;
  // (its plane by Newell's sum)
  const pts = loop.map((v) => vpos(T, v)), n = new THREE.Vector3(), mid = new THREE.Vector3();
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y);
    mid.add(a);
  });
  mid.divideScalar(pts.length);
  if (n.lengthSq() < 1e-16) return null;
  n.normalize();
  if (!pts.every((a) => Math.abs(n.dot(new THREE.Vector3().subVectors(a, mid))) < 1.5e-3)) return null;
  // (turned as the faces it meets have it: an open edge it shares is gone round the other way; else facing the eye)
  let flip: boolean | null = null;
  for (let i = 0; i < loop.length && flip === null; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], x = T.edgeOf(a, b);
    if (x < 0 || !open(T, x)) continue;
    const k = T.edges[x].tris[0], ca = cornerOf(T, k, a), cb = cornerOf(T, k, b);
    flip = (ca + 1) % 3 === cb;
  }
  if (flip === null) flip = n.dot(new THREE.Vector3().subVectors(eye, mid)) < 0;
  const ring = flip ? [...loop].reverse() : loop;
  if (flip) n.negate();
  const cut = earClip(T, ring, n);
  if (!cut) return null;
  ring.forEach((a, i) => { const x = T.edgeOf(a, ring[(i + 1) % ring.length]); if (x >= 0) drop.push(...T.edges[x].loose); });
  const refs = ring.map((v) => refAt(T, v));
  if (refs.every((r) => r)) {
    const of = new Map(ring.map((v, i) => [v, refs[i]!]));
    return cut.map(([a, b, c]) => ({ f, c: [of.get(a)!, of.get(b)!, of.get(c)!] }));
  }
  // (the look: a corner's on a triangle, else the nearest vertex's that is on one, else none: -1, the look given)
  let r: Ref | null = refs.find((x) => x) ?? null;
  if (!r) {
    let best = Infinity;
    for (let v = 0; v < T.nV; v++) {
      if (!T.vTris[v].length) continue;
      const d = vpos(T, v).distanceToSquared(mid);
      if (d < best) { best = d; r = refAt(T, v); }
    }
  }
  const at = (v: number) => [T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]];
  return cut.map(([a, b, c]) => ({ f, r: r ?? [-1, 0, 0], p: [...at(a), ...at(b), ...at(c)] }));
}

/** the triangles of the faces on vertices `vs` and edges `es` (SketchUp's Select > Connected Faces), by id */
export function facesOn(T: Topo, vs: Iterable<number>, es: Iterable<number>): number[] {
  const ks = new Set<number>();
  for (const v of vs) for (const k of T.vTris[v] ?? []) ks.add(k);
  for (const e of es) for (const k of T.edges[e]?.tris ?? []) ks.add(k);
  const out = new Set<number>();
  for (const k of ks) for (const j of T.faces[T.face[k]].tris) out.add(T.mesh.id[j]);
  return [...out];
}
