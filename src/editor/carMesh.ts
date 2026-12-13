// A converted car's near level as the vehicles' viewer edits it (src/editor/ui/VehiclesLibrary.tsx; Kobina, 21 Oct 2026:
// "I want to be able to view the mesh and change the part a triangle belong to and also edit the triangles, move,
// color (change part association), delete, split etc."), and its number plates ("add tools to show where number plates
// will be and a way to edit them"). The packer does the same to the source (tools/npc/carpack.py apply_ops, plates), so
// what is drawn here is what the game will draw once the cars are packed again.
//
// Triangles go by their id: the source's in order (the near level's, which the packer keeps in that order), then the
// ones the edits make, numbered as they are made. The edits (src/npc/carEdits.ts `<id>:g`) are a list of operations on
// sets of ids, done in order:
//   move     an affine transform (move, turn, stretch) of the triangles, which come away from what they were joined to
//   delete   the triangles are gone (their ids are kept, unused)
//   split    each triangle into four, at its edges' middles: it keeps the corner one at its first corner, and the
//            other three are new ids, in the order made (a triangle's, then the next one's)
//   flip     the triangles turned to face the other way (their own vertices, their normals reversed)
// and the ones the edges' and vertices' tools make (Kobina, 22 Oct 2026: SketchUp's line tool, edges and vertices
// selected and deleted; src/editor/carTopo.ts), where a point is given as a triangle (as it is when the operation is
// done, alive or not) and its first two corners' weights, the third's the rest: what it carries (place, normal, colour,
// texture) is its corners' by those weights, so the packer finds the same point on the source:
//   add      new triangles, each from three such points, numbered on from the last id; those an operation gives one
//            face are one face (the edges between them hidden, as SketchUp's triangulation of a face)
//   vmove    corners (id, corner) moved by an affine transform; vset: put at one place (vertices merged)
//   edge     lines of the editor's own between two points (a SketchUp edge with no face: not drawn in the game, which
//            the packer leaves out); unedge: such lines taken away, by their place in the list of them
//   back     each triangle copied facing the other way (its corners turned round, its normals reversed), numbered on
//            from the last id: a panel's inside where the model has none (Kobina, 23 Oct 2026: "when you look through
//            the glass you don't see the back of the doors on the other side")
//   shape    new triangles at places of their own (the car's frame), each flat (its normal its own) and carrying what one
//            point carries otherwise (colour, texture, part), numbered on from the last id; those an operation gives one
//            face are one face: the shapes drawn and push/pull's walls (Kobina, 24 Oct 2026: "Add a tool group for shapes
//            (rectangle, circle, polygon ...), and a extrude/pull tool"; src/editor/carShapes.ts)
// Encoded as [1 (the format), the source's triangles, then per operation: its code, then for move, delete, split and
// flip its runs' count, the runs (first id, count) and for a move the transform's twelve numbers (three rows of four);
// for add its triangles' count and per triangle its face and three points (id, weight, weight); for vmove and vset its
// corners' count, the corners (id, corner), and the transform's twelve numbers or the place's three; for edge its lines'
// count and per line two points; for unedge the count and the lines' places; for shape its triangles' count and per
// triangle its face, its point (id, weight, weight) and its corners' places (nine numbers)].
import partColours from '../npc/partColours.json';
import * as THREE from 'three';

// (look and turn are the model editor's, src/editor/model: never made for a car, so the packer does not know them.
//   look     the triangles on vertices of their own carrying the two bytes given (`m`: the bytes, then a colour's four)
//   turn     the triangles' corners turned round, their normals left (a mirrored move's triangles facing out again)
//   wire     lines of the editor's own at places of their own (`m`: six numbers a line, the model's frame), their ends on
//            no triangle: drawn in the air, or from a line's end there (Kobina, 30 Nov 2026: "draw arbitrary lines that
//            can be later connected to make triangle like in sketchup"). And a shape's triangle on point -1 takes the
//            look given (`m`: two bytes, then a colour's four): a face of lines in an object with no triangles. And a
//            vmove's or vset's `pts` (three numbers a place): the editor's lines ending there go with it too, as those
//            ending at a moved corner do (an object moved whole, or the ends of lines in the air moved))
export const OP = { MOVE: 1, DELETE: 2, SPLIT: 3, FLIP: 4, ADD: 5, VMOVE: 6, VSET: 7, EDGE: 8, UNEDGE: 9, BACK: 10, SHAPE: 11, LOOK: 12, TURN: 13, VPUT: 14, WIRE: 15 } as const;
/** a point on a triangle: its id and its first two corners' weights (the third's the rest) */
export type Ref = [number, number, number];
/** an added triangle: its face within its operation, its three points */
export interface AddTri { f: number; c: [Ref, Ref, Ref] }
/** an added triangle's face from this on (to 4095): its corners keep their own points' normals and colours, not made flat
 *  in one (a cut's pieces, src/editor/model/knife.ts: a line cut into a smooth surface leaves it as smooth). The packer
 *  makes them flat as any other (tools/npc/carpack.py) */
export const ADD_SMOOTH = 2048;
/** a shape's triangle: its face within its operation, the point whose look it takes, its corners' places (nine numbers) */
export interface ShapeTri { f: number; r: Ref; p: number[] }
export interface GeoOp {
  op: number; ids: number[]; m?: number[];
  tris?: AddTri[];
  shape?: ShapeTri[];
  /** vmove, vset: the corners (id, corner, id, corner ...) */
  corners?: number[];
  at?: [number, number, number];
  edges?: [Ref, Ref][];
  drop?: number[];
  /** vmove, vset: places (three numbers each) whose lines of the editor's own go with the move */
  pts?: number[];
}
/** a line of the editor's own (`edge`, `wire`): its ends (the car's frame) and the points they were made from (null: a
 *  wire's, at a place of its own) */
export interface Loose { a: [number, number, number]; b: [number, number, number]; ra: Ref | null; rb: Ref | null; alive: boolean }

/** the ids there are once `ops` are done: the source's and those the splits and adds make */
export const idsAfter = (ops: readonly GeoOp[], nSrc: number): number =>
  ops.reduce((n, g) => n + (g.op === OP.SPLIT ? 3 * g.ids.length : g.op === OP.ADD ? g.tris?.length ?? 0 : g.op === OP.SHAPE ? g.shape?.length ?? 0 : g.op === OP.BACK ? new Set(g.ids).size : 0), nSrc);

const w6 = (v: number) => +v.toFixed(6);
const refOut = (r: Ref) => [r[0], w6(r[1]), w6(r[2])];

/** ids as runs [first, count, ...], sorted */
export function runsOf(ids: Iterable<number>): number[] {
  const s = [...new Set(ids)].sort((a, b) => a - b), out: number[] = [];
  for (let k = 0; k < s.length;) {
    let e = k + 1;
    while (e < s.length && s[e] === s[e - 1] + 1) e++;
    out.push(s[k], e - k);
    k = e;
  }
  return out;
}
export const idsOfRuns = (r: readonly number[]): number[] => {
  const out: number[] = [];
  for (let k = 0; k + 1 < r.length; k += 2) for (let i = 0; i < r[k + 1]; i++) out.push(r[k] + i);
  return out;
};

export function opsFrom(arr: readonly number[] | undefined, nSrc: number): GeoOp[] {
  if (!arr || arr[0] !== 1 || arr[1] !== nSrc) return [];
  const out: GeoOp[] = [];
  for (let k = 2; k < arr.length;) {
    const op = arr[k], n = arr[k + 1];
    k += 2;
    const ref = (o: number): Ref => [arr[o], arr[o + 1], arr[o + 2]];
    if (op === OP.ADD) {
      const tris: AddTri[] = [];
      for (let i = 0; i < n; i++, k += 10) tris.push({ f: arr[k], c: [ref(k + 1), ref(k + 4), ref(k + 7)] });
      out.push({ op, ids: [], tris });
      continue;
    }
    if (op === OP.SHAPE) {
      const shape: ShapeTri[] = [];
      for (let i = 0; i < n; i++, k += 13) shape.push({ f: arr[k], r: ref(k + 1), p: arr.slice(k + 4, k + 13) });
      out.push({ op, ids: [], shape });
      continue;
    }
    if (op === OP.VMOVE || op === OP.VSET) {
      const corners = arr.slice(k, k + n * 2);
      k += n * 2;
      if (op === OP.VMOVE) { out.push({ op, ids: [], corners, m: arr.slice(k, k + 12) }); k += 12; }
      else { out.push({ op, ids: [], corners, at: [arr[k], arr[k + 1], arr[k + 2]] }); k += 3; }
      continue;
    }
    if (op === OP.EDGE) {
      const edges: [Ref, Ref][] = [];
      for (let i = 0; i < n; i++, k += 6) edges.push([ref(k), ref(k + 3)]);
      out.push({ op, ids: [], edges });
      continue;
    }
    if (op === OP.UNEDGE) { out.push({ op, ids: [], drop: arr.slice(k, k + n) }); k += n; continue; }
    const runs = arr.slice(k, k + n * 2);
    k += n * 2;
    const g: GeoOp = { op, ids: idsOfRuns(runs) };
    if (op === OP.MOVE) { g.m = arr.slice(k, k + 12); k += 12; }
    out.push(g);
  }
  return out;
}

export function opsArray(ops: readonly GeoOp[], nSrc: number): number[] {
  if (!ops.length) return [];
  const out = [1, nSrc];
  for (const g of ops) {
    if (g.op === OP.ADD) { const t = g.tris ?? []; out.push(g.op, t.length, ...t.flatMap((x) => [x.f, ...x.c.flatMap(refOut)])); continue; }
    if (g.op === OP.SHAPE) { const t = g.shape ?? []; out.push(g.op, t.length, ...t.flatMap((x) => [x.f, ...refOut(x.r), ...x.p.map(w6)])); continue; }
    if (g.op === OP.VMOVE || g.op === OP.VSET) {
      const c = g.corners ?? [];
      out.push(g.op, c.length / 2, ...c);
      if (g.op === OP.VMOVE) out.push(...(g.m ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]).map(w6)); else out.push(...(g.at ?? [0, 0, 0]).map(w6));
      continue;
    }
    if (g.op === OP.EDGE) { const e = g.edges ?? []; out.push(g.op, e.length, ...e.flatMap(([a, b]) => [...refOut(a), ...refOut(b)])); continue; }
    if (g.op === OP.UNEDGE) { const d = g.drop ?? []; out.push(g.op, d.length, ...d); continue; }
    const r = runsOf(g.ids);
    out.push(g.op, r.length / 2, ...r);
    if (g.op === OP.MOVE) out.push(...(g.m ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]).map(w6));
  }
  return out;
}

/** a car's near level as arrays (the game's vertex layout: src/npc/assets.ts) */
export interface CarMesh {
  pos: Float32Array; nrm: Int8Array; col: Uint8Array; pm: Uint8Array; uv: Uint16Array | null;
  /** three vertices a drawn triangle */
  idx: Uint32Array;
  /** each drawn triangle's id (-1: one of the packer's own, which is not edited: the tyres it made for a car without) */
  id: Int32Array;
  /** ids in all, the source's and those the edits made */
  nIds: number;
  /** the vertices the last operation made (a move in hand moves these) */
  last: [number, number];
  /** each drawn triangle's face: -1 one of its own, else the face an add made it part of (the edges between a face's
   *  triangles are hidden) */
  face: Int32Array;
  /** the lines of the editor's own, in the order made (those taken away not alive) */
  loose: Loose[];
}

/** a near level's arrays, before any edit */
export type MeshArrays = Omit<CarMesh, 'id' | 'nIds' | 'last' | 'face' | 'loose'>;

/** `base` (the packed near level: its first `nSrc` triangles the source's, any after them the packer's own) with `ops`
 *  done to it */
export function applyOps(base: MeshArrays, nSrc: number, ops: readonly GeoOp[]): CarMesh {
  const nv0 = base.pos.length / 3, ntB = base.idx.length / 3;
  // room for what the operations make
  let addV = 0, addT = 0;
  for (const g of ops) {
    addV += g.ids.length * 3 + (g.tris?.length ?? 0) * 3 + (g.shape?.length ?? 0) * 3 + (g.corners?.length ?? 0) / 2;
    if (g.op === OP.SPLIT) addT += g.ids.length * 3;
    if (g.op === OP.ADD) addT += g.tris?.length ?? 0;
    if (g.op === OP.SHAPE) addT += g.shape?.length ?? 0;
    if (g.op === OP.BACK) addT += g.ids.length;
  }
  const cap = nv0 + addV, nIdsMax = nSrc + addT;
  const pos = new Float32Array(cap * 3), nrm = new Int8Array(cap * 3), col = new Uint8Array(cap * 4), pm = new Uint8Array(cap * 2);
  const uv = base.uv ? new Uint16Array(cap * 2) : null;
  pos.set(base.pos); nrm.set(base.nrm); col.set(base.col); pm.set(base.pm); if (uv) uv.set(base.uv!);
  const tri = new Int32Array(nIdsMax * 3), alive = new Uint8Array(nIdsMax), face = new Int32Array(nIdsMax).fill(-1);
  for (let k = 0; k < nSrc * 3; k++) tri[k] = base.idx[k];
  alive.fill(1, 0, nSrc);
  const loose: Loose[] = [];
  let nv = nv0, nIds = nSrc, last: [number, number] = [nv0, nv0];
  const copy = (d: number, s: number) => {
    pos[d * 3] = pos[s * 3]; pos[d * 3 + 1] = pos[s * 3 + 1]; pos[d * 3 + 2] = pos[s * 3 + 2];
    nrm[d * 3] = nrm[s * 3]; nrm[d * 3 + 1] = nrm[s * 3 + 1]; nrm[d * 3 + 2] = nrm[s * 3 + 2];
    for (let q = 0; q < 4; q++) col[d * 4 + q] = col[s * 4 + q];
    pm[d * 2] = pm[s * 2]; pm[d * 2 + 1] = pm[s * 2 + 1];
    if (uv) { uv[d * 2] = uv[s * 2]; uv[d * 2 + 1] = uv[s * 2 + 1]; }
  };
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), p = new THREE.Vector3(), n = new THREE.Vector3();
  /** (a point's place, from its triangle's corners as they are now) */
  const placeOf = (r: Ref): [number, number, number] => {
    const t = r[0], w0 = r[1], w1 = r[2], w2 = 1 - w0 - w1, a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
    return [w0 * pos[a] + w1 * pos[b] + w2 * pos[c], w0 * pos[a + 1] + w1 * pos[b + 1] + w2 * pos[c + 1], w0 * pos[a + 2] + w1 * pos[b + 2] + w2 * pos[c + 2]];
  };
  /** (a new vertex `d` at a point: what it carries its corners' by their weights; its part byte the heaviest corner's) */
  const point = (d: number, r: Ref) => {
    const t = r[0], w = [r[1], r[2], 1 - r[1] - r[2]], v = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]];
    const heavy = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2;
    copy(d, v[heavy]);
    const P = placeOf(r);
    pos[d * 3] = P[0]; pos[d * 3 + 1] = P[1]; pos[d * 3 + 2] = P[2];
    n.set(0, 0, 0);
    for (let c = 0; c < 3; c++) n.x += w[c] * nrm[v[c] * 3], n.y += w[c] * nrm[v[c] * 3 + 1], n.z += w[c] * nrm[v[c] * 3 + 2];
    if (n.lengthSq() > 1e-9) { n.normalize().multiplyScalar(127); nrm[d * 3] = Math.round(n.x); nrm[d * 3 + 1] = Math.round(n.y); nrm[d * 3 + 2] = Math.round(n.z); }
    for (let q = 0; q < 4; q++) col[d * 4 + q] = Math.round(w[0] * col[v[0] * 4 + q] + w[1] * col[v[1] * 4 + q] + w[2] * col[v[2] * 4 + q]);
    if (uv) for (let q = 0; q < 2; q++) uv[d * 2 + q] = Math.round(w[0] * uv[v[0] * 2 + q] + w[1] * uv[v[1] * 2 + q] + w[2] * uv[v[2] * 2 + q]);
  };
  const near = (a: readonly number[], b: readonly number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 < 4e-10;
  for (let gi = 0; gi < ops.length; gi++) {
    const g = ops[gi];
    const ids = g.ids.filter((t) => t < nIds && alive[t]);
    const v0 = nv;
    if (g.op === OP.ADD) {
      for (const x of g.tris ?? []) {
        // (a point on an id not yet made: the triangle is left out, its id kept)
        const ok = x.c.every((r) => r[0] >= 0 && r[0] < nIds);
        if (ok) {
          const d0 = nv;
          for (let c = 0; c < 3; c++) { point(nv, x.c[c]); tri[nIds * 3 + c] = nv++; }
          // (one part for the triangle, the one two of its corners have, else its first's: a part between corners would
          // blend across it)
          const pa = pm[d0 * 2], pb = pm[(d0 + 1) * 2], pc = pm[(d0 + 2) * 2], part = pb === pc ? pb : pa;
          for (let c = 0; c < 3; c++) pm[(d0 + c) * 2] = part;
          // (a cut's piece: its corners as the points they are on)
          if (x.f >= ADD_SMOOTH) { alive[nIds] = 1; face[nIds++] = gi * 4096 + x.f; continue; }
          // (and flat, in one colour: that corner's. Each corner its own point's normal and colour, a face joining a
          // window's frame, its glass and the cabin drew a gradient across it: Kobina, 7 Nov 2026. The packer does the
          // same: tools/npc/carpack.py apply_ops)
          const k = d0 + (pb === pc ? 1 : 0);
          const ax = pos[(d0 + 1) * 3] - pos[d0 * 3], ay = pos[(d0 + 1) * 3 + 1] - pos[d0 * 3 + 1], az = pos[(d0 + 1) * 3 + 2] - pos[d0 * 3 + 2];
          const bx = pos[(d0 + 2) * 3] - pos[d0 * 3], by = pos[(d0 + 2) * 3 + 1] - pos[d0 * 3 + 1], bz = pos[(d0 + 2) * 3 + 2] - pos[d0 * 3 + 2];
          n.set(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
          if (n.lengthSq() > 1e-20) {
            n.normalize().multiplyScalar(127);
            for (let c = 0; c < 3; c++) { nrm[(d0 + c) * 3] = Math.round(n.x); nrm[(d0 + c) * 3 + 1] = Math.round(n.y); nrm[(d0 + c) * 3 + 2] = Math.round(n.z); }
          }
          for (let c = 0; c < 3; c++) if (d0 + c !== k) for (let q = 0; q < 4; q++) col[(d0 + c) * 4 + q] = col[k * 4 + q];
        }
        alive[nIds] = ok ? 1 : 0;
        face[nIds++] = gi * 4096 + x.f;
      }
      last = [v0, nv];
      continue;
    }
    if (g.op === OP.SHAPE) {
      for (const x of g.shape ?? []) {
        // (as an add's: a point on an id not yet made leaves the triangle out, its id kept. Point -1: the look given)
        const own = x.r[0] < 0 && !!g.m && g.m.length >= 6;
        const ok = (own || (x.r[0] >= 0 && x.r[0] < nIds)) && x.p.length === 9;
        if (ok) {
          const q = x.p;
          n.set((q[4] - q[1]) * (q[8] - q[2]) - (q[5] - q[2]) * (q[7] - q[1]), (q[5] - q[2]) * (q[6] - q[0]) - (q[3] - q[0]) * (q[8] - q[2]), (q[3] - q[0]) * (q[7] - q[1]) - (q[4] - q[1]) * (q[6] - q[0]));
          if (n.lengthSq() > 1e-20) n.normalize().multiplyScalar(127);
          const nx = Math.round(n.x), ny = Math.round(n.y), nz = Math.round(n.z);
          for (let c = 0; c < 3; c++) {
            if (own) {
              const m = g.m!;
              pm[nv * 2] = m[0]; pm[nv * 2 + 1] = m[1];
              for (let i = 0; i < 4; i++) col[nv * 4 + i] = m[2 + i];
              if (uv) uv[nv * 2] = uv[nv * 2 + 1] = 0;
            } else point(nv, x.r);
            pos[nv * 3] = q[c * 3]; pos[nv * 3 + 1] = q[c * 3 + 1]; pos[nv * 3 + 2] = q[c * 3 + 2];
            nrm[nv * 3] = nx; nrm[nv * 3 + 1] = ny; nrm[nv * 3 + 2] = nz;
            tri[nIds * 3 + c] = nv++;
          }
        }
        alive[nIds] = ok ? 1 : 0;
        face[nIds++] = gi * 4096 + x.f;
      }
      last = [v0, nv];
      continue;
    }
    if (g.op === OP.VMOVE || g.op === OP.VSET) {
      const m = g.m ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], at = g.at ?? [0, 0, 0], set = g.op === OP.VSET;
      m4.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1);
      n3.getNormalMatrix(m4);
      const made = new Map<number, number>(), was: number[][] = [];
      const cs = g.corners ?? [];
      for (let i = 0; i + 1 < cs.length; i += 2) {
        const t = cs[i], c = cs[i + 1];
        if (t < 0 || t >= nIds || !alive[t] || c < 0 || c > 2) continue;
        const v = tri[t * 3 + c];
        let w = made.get(v);
        if (w === undefined) {
          w = nv++;
          made.set(v, w);
          copy(w, v);
          was.push([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
          if (set) { pos[w * 3] = at[0]; pos[w * 3 + 1] = at[1]; pos[w * 3 + 2] = at[2]; }
          else {
            p.set(pos[w * 3], pos[w * 3 + 1], pos[w * 3 + 2]).applyMatrix4(m4);
            pos[w * 3] = p.x; pos[w * 3 + 1] = p.y; pos[w * 3 + 2] = p.z;
            n.set(nrm[w * 3], nrm[w * 3 + 1], nrm[w * 3 + 2]).applyMatrix3(n3).normalize().multiplyScalar(127);
            nrm[w * 3] = Math.round(n.x); nrm[w * 3 + 1] = Math.round(n.y); nrm[w * 3 + 2] = Math.round(n.z);
          }
        }
        tri[t * 3 + c] = w;
      }
      // (the editor's lines ending where a moved vertex was go with it)
      for (let i = 0; i + 2 < (g.pts?.length ?? 0); i += 3) was.push([g.pts![i], g.pts![i + 1], g.pts![i + 2]]);
      for (const L of loose) {
        if (!L.alive) continue;
        for (const e of [L.a, L.b]) {
          if (!was.some((q) => near(q, e))) continue;
          if (set) { e[0] = at[0]; e[1] = at[1]; e[2] = at[2]; } else { p.set(e[0], e[1], e[2]).applyMatrix4(m4); e[0] = p.x; e[1] = p.y; e[2] = p.z; }
        }
      }
      last = [v0, nv];
      continue;
    }
    if (g.op === OP.EDGE) {
      for (const [ra, rb] of g.edges ?? []) {
        if (ra[0] < 0 || ra[0] >= nIds || rb[0] < 0 || rb[0] >= nIds) continue;
        loose.push({ a: placeOf(ra), b: placeOf(rb), ra, rb, alive: true });
      }
      last = [nv, nv];
      continue;
    }
    if (g.op === OP.WIRE) {
      const m = g.m ?? [];
      for (let i = 0; i + 5 < m.length; i += 6) loose.push({ a: [m[i], m[i + 1], m[i + 2]], b: [m[i + 3], m[i + 4], m[i + 5]], ra: null, rb: null, alive: true });
      last = [nv, nv];
      continue;
    }
    if (g.op === OP.UNEDGE) { for (const i of g.drop ?? []) if (loose[i]) loose[i].alive = false; last = [nv, nv]; continue; }
    if (g.op === OP.BACK) {
      // (each its own new id, in the order of the ids: those not there take theirs unused)
      for (const t of [...new Set(g.ids)].sort((a, b) => a - b)) {
        const ok = t < nIds && alive[t] === 1;
        if (ok) for (const [c, src] of [[0, 0], [1, 2], [2, 1]]) {
          const v = tri[t * 3 + src];
          copy(nv, v);
          nrm[nv * 3] = -nrm[v * 3]; nrm[nv * 3 + 1] = -nrm[v * 3 + 1]; nrm[nv * 3 + 2] = -nrm[v * 3 + 2];
          tri[nIds * 3 + c] = nv++;
        }
        alive[nIds] = ok ? 1 : 0;
        nIds++;
      }
      last = [v0, nv];
      continue;
    }
    if (g.op === OP.DELETE) { for (const t of ids) alive[t] = 0; last = [nv, nv]; continue; }
    if (g.op === OP.LOOK) {
      const m = g.m ?? [];
      for (const t of ids) for (let c = 0; c < 3; c++) {
        copy(nv, tri[t * 3 + c]);
        pm[nv * 2] = m[0] ?? 0; pm[nv * 2 + 1] = m[1] ?? 0;
        if (m.length >= 6) for (let q = 0; q < 4; q++) col[nv * 4 + q] = m[2 + q];
        tri[t * 3 + c] = nv++;
      }
      last = [v0, nv];
      continue;
    }
    // (the model editor's brushes: each corner listed on a vertex of its own, at a place and with a normal: six numbers a corner)
    if (g.op === OP.VPUT) {
      const cs = g.corners ?? [], m = g.m ?? [];
      for (let i = 0, j = 0; i + 1 < cs.length; i += 2, j += 6) {
        const t = cs[i], c = cs[i + 1];
        if (t < 0 || t >= nIds || !alive[t] || c < 0 || c > 2) continue;
        const w = nv++;
        copy(w, tri[t * 3 + c]);
        pos[w * 3] = m[j]; pos[w * 3 + 1] = m[j + 1]; pos[w * 3 + 2] = m[j + 2];
        nrm[w * 3] = m[j + 3]; nrm[w * 3 + 1] = m[j + 4]; nrm[w * 3 + 2] = m[j + 5];
        tri[t * 3 + c] = w;
      }
      last = [v0, nv];
      continue;
    }
    if (g.op === OP.TURN) { for (const t of ids) { const b = tri[t * 3 + 1]; tri[t * 3 + 1] = tri[t * 3 + 2]; tri[t * 3 + 2] = b; } last = [nv, nv]; continue; }
    if (g.op === OP.MOVE || g.op === OP.FLIP) {
      const m = g.m ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
      m4.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1);
      n3.getNormalMatrix(m4);
      const made = new Map<number, number>();
      for (const t of ids) {
        for (let c = 0; c < 3; c++) {
          const v = tri[t * 3 + c];
          let w = made.get(v);
          if (w === undefined) {
            w = nv++;
            made.set(v, w);
            copy(w, v);
            p.set(pos[w * 3], pos[w * 3 + 1], pos[w * 3 + 2]).applyMatrix4(m4);
            pos[w * 3] = p.x; pos[w * 3 + 1] = p.y; pos[w * 3 + 2] = p.z;
            n.set(nrm[w * 3], nrm[w * 3 + 1], nrm[w * 3 + 2]).applyMatrix3(n3).normalize().multiplyScalar(g.op === OP.FLIP ? -127 : 127);
            nrm[w * 3] = Math.round(n.x); nrm[w * 3 + 1] = Math.round(n.y); nrm[w * 3 + 2] = Math.round(n.z);
          }
          tri[t * 3 + c] = w;
        }
        if (g.op === OP.FLIP) { const b = tri[t * 3 + 1]; tri[t * 3 + 1] = tri[t * 3 + 2]; tri[t * 3 + 2] = b; }
      }
    } else if (g.op === OP.SPLIT) {
      const mids = new Map<number, number>();
      const mid = (a: number, b: number) => {
        const key = Math.min(a, b) * 4294967296 + Math.max(a, b);
        let w = mids.get(key);
        if (w !== undefined) return w;
        w = nv++;
        mids.set(key, w);
        copy(w, a);
        for (let q = 0; q < 3; q++) pos[w * 3 + q] = (pos[a * 3 + q] + pos[b * 3 + q]) / 2;
        n.set(nrm[a * 3] + nrm[b * 3], nrm[a * 3 + 1] + nrm[b * 3 + 1], nrm[a * 3 + 2] + nrm[b * 3 + 2]).normalize().multiplyScalar(127);
        nrm[w * 3] = Math.round(n.x); nrm[w * 3 + 1] = Math.round(n.y); nrm[w * 3 + 2] = Math.round(n.z);
        for (let q = 0; q < 4; q++) col[w * 4 + q] = Math.round((col[a * 4 + q] + col[b * 4 + q]) / 2);
        if (uv) for (let q = 0; q < 2; q++) uv[w * 2 + q] = Math.round((uv[a * 2 + q] + uv[b * 2 + q]) / 2);
        return w;
      };
      for (const t of ids) {
        const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        tri.set([a, ab, ca], t * 3);
        for (const k of [[ab, b, bc], [ca, bc, c], [ab, bc, ca]]) { tri.set(k, nIds * 3); alive[nIds++] = 1; }
      }
    }
    last = [v0, nv];
  }
  // drawn: the live ids in order, then the packer's own triangles
  let nt = ntB - nSrc;
  for (let t = 0; t < nIds; t++) nt += alive[t];
  const idx = new Uint32Array(nt * 3), id = new Int32Array(nt), fc = new Int32Array(nt).fill(-1);
  let k = 0;
  for (let t = 0; t < nIds; t++) {
    if (!alive[t]) continue;
    idx[k * 3] = tri[t * 3]; idx[k * 3 + 1] = tri[t * 3 + 1]; idx[k * 3 + 2] = tri[t * 3 + 2];
    fc[k] = face[t];
    id[k++] = t;
  }
  for (let t = nSrc; t < ntB; t++) {
    idx[k * 3] = base.idx[t * 3]; idx[k * 3 + 1] = base.idx[t * 3 + 1]; idx[k * 3 + 2] = base.idx[t * 3 + 2];
    id[k++] = -1;
  }
  return { pos: pos.subarray(0, nv * 3), nrm: nrm.subarray(0, nv * 3), col: col.subarray(0, nv * 4), pm: pm.subarray(0, nv * 2), uv: uv ? uv.subarray(0, nv * 2) : null,
    idx, id, nIds, last, face: fc, loose };
}

/** parts set by id (255: as packed), each such triangle on vertices of its own with its new part (its wheel's marks
 *  kept) and its colour as the packer sets it for that part (white under paint, dark tyres) */
/** a part's usual colour (sRGB), which a surface made that part takes (src/npc/partColours.json: the packer reads it too) */
const PART_COLOUR = new Map(Object.entries(partColours).filter(([k]) => k !== '_').map(([k, v]) => [Number(k), v as number[]]));
const WHITE = [255, 255, 255];

export function withParts(m: CarMesh, parts: Uint8Array | null, livery: readonly number[] | null = null): CarMesh {
  if (!parts) return m;
  const list: number[] = [];
  for (let k = 0; k < m.id.length; k++) { const t = m.id[k]; if (t >= 0 && t < parts.length && parts[t] !== 255) list.push(k); }
  if (!list.length) return m;
  const nv = m.pos.length / 3, n = nv + list.length * 3;
  const grow = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(a: T, size: number): T => {
    const b = new (a.constructor as new (n: number) => T)(n * size);
    b.set(a);
    return b;
  };
  const pos = grow(m.pos, 3), nrm = grow(m.nrm, 3), col = grow(m.col, 4), pm = grow(m.pm, 2), uv = m.uv ? grow(m.uv, 2) : null;
  const idx = new Uint32Array(m.idx);
  list.forEach((k, j) => {
    const p = parts![m.id[k]];
    for (let c = 0; c < 3; c++) {
      const v = m.idx[k * 3 + c], d = nv + j * 3 + c;
      for (let q = 0; q < 3; q++) { pos[d * 3 + q] = pos[v * 3 + q]; nrm[d * 3 + q] = nrm[v * 3 + q]; }
      for (let q = 0; q < 4; q++) col[d * 4 + q] = col[v * 4 + q];
      // (a part set takes the colour that goes with it, whatever the surface was (Kobina, 7 Nov 2026: "why does it not
      // just change to what I make it"): paint white, which the shader multiplies by the car's paint; a police vehicle's
      // paint and police paint its livery, as tools/npc/police.py repaint packs them; rubber dark)
      const q = livery && (p === 1 || p === 24 || p === 25) ? 25 : p;
      pm[d * 2] = (pm[v * 2] & 0xe0) | q; pm[d * 2 + 1] = pm[v * 2 + 1];
      if (uv) { uv[d * 2] = uv[v * 2]; uv[d * 2 + 1] = uv[v * 2 + 1]; }
      const usual = q === 25 && livery ? livery : p === 1 || p === 24 ? WHITE : PART_COLOUR.get(p);
      if (usual) { col[d * 4] = usual[0]; col[d * 4 + 1] = usual[1]; col[d * 4 + 2] = usual[2]; }
      idx[k * 3 + c] = d;
    }
  });
  return { ...m, pos, nrm, col, pm, uv, idx };
}

/** wheels set by id (src/npc/carEdits.ts `<id>:j`: 1 front left, 2 front right, 3 rear left, 4 rear right; 255 as
 *  packed), each such triangle on vertices of its own marked as its wheel's (bit 128, the axle above bit 32), as the
 *  packer marks them: the parts view tints them as it does the wheels */
export function withWheels(m: CarMesh, wheels: Uint8Array | null): CarMesh {
  if (!wheels) return m;
  const list: number[] = [];
  for (let k = 0; k < m.id.length; k++) { const t = m.id[k]; if (t >= 0 && t < wheels.length && wheels[t] >= 1 && wheels[t] <= 4) list.push(k); }
  if (!list.length) return m;
  const nv = m.pos.length / 3, n = nv + list.length * 3;
  const grow = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(a: T, size: number): T => {
    const b = new (a.constructor as new (n: number) => T)(n * size);
    b.set(a);
    return b;
  };
  const pos = grow(m.pos, 3), nrm = grow(m.nrm, 3), col = grow(m.col, 4), pm = grow(m.pm, 2), uv = m.uv ? grow(m.uv, 2) : null;
  const idx = new Uint32Array(m.idx);
  list.forEach((k, j) => {
    const axle = wheels[m.id[k]] <= 2 ? 0 : 1;
    for (let c = 0; c < 3; c++) {
      const v = m.idx[k * 3 + c], d = nv + j * 3 + c;
      for (let q = 0; q < 3; q++) { pos[d * 3 + q] = pos[v * 3 + q]; nrm[d * 3 + q] = nrm[v * 3 + q]; }
      for (let q = 0; q < 4; q++) col[d * 4 + q] = col[v * 4 + q];
      pm[d * 2] = (pm[v * 2] & 31) | 128 | (axle << 5); pm[d * 2 + 1] = pm[v * 2 + 1];
      if (uv) { uv[d * 2] = uv[v * 2]; uv[d * 2 + 1] = uv[v * 2 + 1]; }
      idx[k * 3 + c] = d;
    }
  });
  return { ...m, pos, nrm, col, pm, uv, idx };
}

/** materials set by id (src/npc/carEdits.ts `<id>:u`, slots 1 to 15; 0 or 255: none), each such triangle on vertices
 *  of its own marked with the atlas coordinate (1, slot), which the near programs read the car's material table by
 *  (src/npc/materials.ts; tools/npc/carpack.py marks them the same) */
export function withMaterials(m: CarMesh, mats: Uint8Array | null): CarMesh {
  if (!mats) return m;
  const list: number[] = [];
  for (let k = 0; k < m.id.length; k++) { const t = m.id[k]; if (t >= 0 && t < mats.length && mats[t] > 0 && mats[t] < 16) list.push(k); }
  if (!list.length) return m;
  const nv = m.pos.length / 3, n = nv + list.length * 3;
  const grow = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(a: T, size: number): T => {
    const b = new (a.constructor as new (n: number) => T)(n * size);
    b.set(a);
    return b;
  };
  const pos = grow(m.pos, 3), nrm = grow(m.nrm, 3), col = grow(m.col, 4), pm = grow(m.pm, 2), uv = m.uv ? grow(m.uv, 2) : new Uint16Array(n * 2);
  const idx = new Uint32Array(m.idx);
  list.forEach((k, j) => {
    const slot = mats[m.id[k]];
    for (let c = 0; c < 3; c++) {
      const v = m.idx[k * 3 + c], d = nv + j * 3 + c;
      for (let q = 0; q < 3; q++) { pos[d * 3 + q] = pos[v * 3 + q]; nrm[d * 3 + q] = nrm[v * 3 + q]; }
      for (let q = 0; q < 4; q++) col[d * 4 + q] = col[v * 4 + q];
      pm[d * 2] = pm[v * 2]; pm[d * 2 + 1] = pm[v * 2 + 1];
      uv[d * 2] = 65535; uv[d * 2 + 1] = slot;
      idx[k * 3 + c] = d;
    }
  });
  return { ...m, pos, nrm, col, pm, uv, idx };
}

// ---- number plates (src/npc/carEdits.ts `<id>:n`): front and rear, each [on, x, y, z (its middle, m), its turn as a
// quaternion, width, height (m)]. A plate faces along its own +X with its text's right along its −Z, so the front one
// is unturned and the rear one turned half round; it stands 4 mm out from where it is put. The atlas's plates are 4:1.

export interface Plate { on: boolean; at: THREE.Vector3; q: THREE.Quaternion; w: number; h: number }
export const PLATE_W = 0.52, PLATE_H = 0.13;

export function platesFrom(a: readonly number[] | undefined): [Plate, Plate] | null {
  if (!a || a.length < 20) return null;
  const one = (o: number): Plate => ({ on: a[o] > 0.5, at: new THREE.Vector3(a[o + 1], a[o + 2], a[o + 3]), q: new THREE.Quaternion(a[o + 4], a[o + 5], a[o + 6], a[o + 7]).normalize(), w: a[o + 8], h: a[o + 9] });
  return [one(0), one(10)];
}
export function platesArray(p: readonly [Plate, Plate]): number[] {
  return p.flatMap((x) => [x.on ? 1 : 0, x.at.x, x.at.y, x.at.z, x.q.x, x.q.y, x.q.z, x.q.w, x.w, x.h].map((v) => +v.toFixed(5)));
}

/** where the plates go when none are set: on the bumpers' faces, low at the front and a little higher behind, 4:1 */
export function defaultPlates(m: Pick<CarMesh, 'pos'>): [Plate, Plate] {
  const pos = m.pos, n = pos.length / 3;
  let fx = -Infinity, rx = Infinity;
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    if (Math.abs(z) > 0.25) continue;
    if (y > 0.3 && y < 0.55 && x > fx) fx = x;
    if (y > 0.45 && y < 0.8 && x < rx) rx = x;
  }
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  return [
    { on: true, at: new THREE.Vector3(Number.isFinite(fx) ? fx : 2, 0.42, 0), q: new THREE.Quaternion(), w: PLATE_W, h: PLATE_H },
    { on: true, at: new THREE.Vector3(Number.isFinite(rx) ? rx : -2, 0.6, 0), q: turn, w: PLATE_W, h: PLATE_H },
  ];
}

/** the plates as the game's near level has them (part 23, the atlas's white plate's tile), four vertices and two
 *  triangles a plate shown */
export function plateMesh(p: readonly Plate[], atlas: { white: number[]; tile: number[] }): MeshArrays {
  const on = p.filter((x) => x.on), n = on.length * 4;
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4).fill(255), pm = new Uint8Array(n * 2), uv = new Uint16Array(n * 2);
  const idx = new Uint32Array(on.length * 6), v = new THREE.Vector3(), nn = new THREE.Vector3();
  on.forEach((x, k) => {
    nn.set(1, 0, 0).applyQuaternion(x.q);
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, t], c) => {
      const i = k * 4 + c;
      v.set(0.004, (0.5 - t) * x.h, -(u - 0.5) * x.w).applyQuaternion(x.q).add(x.at);
      pos.set([v.x, v.y, v.z], i * 3);
      nrm.set([Math.round(nn.x * 127), Math.round(nn.y * 127), Math.round(nn.z * 127)], i * 3);
      pm[i * 2] = 23;
      uv[i * 2] = Math.round((atlas.white[0] + u * atlas.tile[0]) * 65535);
      uv[i * 2 + 1] = Math.round((atlas.white[1] + t * atlas.tile[1]) * 65535);
    });
    // (counter-clockwise seen from in front of it: along +X)
    idx.set([k * 4, k * 4 + 2, k * 4 + 1, k * 4, k * 4 + 3, k * 4 + 2], k * 6);
  });
  return { pos, nrm, col, pm, uv, idx };
}

/** the plates where the model's own are (the triangles it packed as plates, facing ahead and behind), at the atlas's
 *  shape (4:1, as wide as the model's); where it has none, on the bumpers (defaultPlates) */
export function platesFromModel(m: CarMesh): [Plate, Plate] {
  const out = defaultPlates(m);
  for (const [k, sign] of [[0, 1], [1, -1]] as const) {
    const b = new THREE.Box3(), v = new THREE.Vector3();
    let n = 0;
    for (let t = 0; t < m.idx.length / 3; t++) {
      const a = m.idx[t * 3];
      if ((m.pm[a * 2] & 31) !== 23 || m.nrm[a * 3] * sign < 90) continue;
      for (let c = 0; c < 3; c++) { const i = m.idx[t * 3 + c] * 3; b.expandByPoint(v.set(m.pos[i], m.pos[i + 1], m.pos[i + 2])); }
      n++;
    }
    if (n < 2) continue;
    const w = Math.max(0.2, Math.min(0.6, b.max.z - b.min.z)), at = b.getCenter(new THREE.Vector3());
    out[k] = { ...out[k], at, w, h: w / 4 };
  }
  return out;
}
