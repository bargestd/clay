// Skew and Distort (Kobina, 30 Nov 2026: "photoshop has transform tools distort and skew. I want those tools as well";
// then "give the distort and skew 3D cuboid-like gizmos that look like clay gizmos"): Photoshop's two, in three
// dimensions. The selection's box (the scene's frame, its ways the world's, as the gizmo's) is drawn as the editor's
// gizmos are: its edges in the colour of their way (red across, green up, blue the third), a yellow cube at each corner,
// a cube at the middle of each edge in the colour of its way, a see-through square on each face in the colour of the way
// it faces, yellow under the pointer. Both tools have every handle (Kobina, 30 Nov 2026: "the distort giz lacks handles
// at the middle of the edges. add them and their behavior. use the same gizmo for the skew tool and handle the
// behaviours"), each as Photoshop's: Distort drags a corner anywhere (across the view), an edge (its two corners
// together) or a face (its four). Skew moves a corner along one of its three edges (the one the drag goes most, as
// Photoshop's across or up), slides an edge along itself and a face along itself, the box leaning.
// Every vertex of the selection follows by where it sits in the box: the corners' moves mixed by how near it is to each
// (so a line along the box stays straight). Alt: the opposite corner, edge or face goes the other way, about the middle.
// Shift: along one way only, the one the drag goes most. A box with no depth (a flat thing) is a frame: its corners go with
// their twins across it, and it has no faces: its sides are edges (a frame's four sides, Photoshop's).
import * as THREE from 'three';
import { topoOf, useModel, withObj, withOps, type Doc, type Obj, type P3 } from './doc';
import { vertsOfIds } from './ops';
import { Stroke } from './sculpt';
import type { GizmoTarget, ModelStage } from './stage';

export type CageKind = 'skew' | 'distort';
type Axis = 0 | 1 | 2;
/** the box as it is drawn: the selection's box (the scene's frame), which of its ways have no depth, each corner's
 *  move so far, the handle under the pointer. Corner k: across at its far side with bit 0, up with bit 1, the third
 *  way with bit 2. Face f: way f >> 1, its far side with f & 1 */
export interface CageShape { kind: CageKind; box: THREE.Box3; flat: [boolean, boolean, boolean]; D: THREE.Vector3[]; hot: string | null }
/** a corner (c, its corner), an edge (e, its edge: along `way`) or a face (f, its face: facing `way`) */
export interface CageHandle { id: string; at: THREE.Vector3; part: 'c' | 'e' | 'f'; way: Axis | -1 }

const NAME: Record<CageKind, string> = { skew: 'Skew', distort: 'Distort' };
const bit = (k: number, a: number): number => (k >> a) & 1;
/** corner `k` and its twins across the box's flat ways (they go together) */
const twins = (k: number, flat: readonly boolean[]): number[] => {
  let out = [k];
  for (let a = 0; a < 3; a++) if (flat[a]) out = [...new Set(out.flatMap((j) => [j & ~(1 << a), j | (1 << a)]))];
  return out;
};

/** edge `e`'s two corners: along way e >> 2, from the corner made of the other two ways' bits e & 3 */
function edgeEnds(e: number): [number, number] {
  const a = e >> 2, rest = [0, 1, 2].filter((b) => b !== a), from = (bit(e & 3, 0) << rest[0]) | (bit(e & 3, 1) << rest[1]);
  return [from, from | (1 << a)];
}

/** the box's eight corners as moved so far (the scene's frame) */
export function cageCorners(c: CageShape): THREE.Vector3[] {
  const { min, max } = c.box;
  return Array.from({ length: 8 }, (_, k) => new THREE.Vector3(bit(k, 0) ? max.x : min.x, bit(k, 1) ? max.y : min.y, bit(k, 2) ? max.z : min.z).add(c.D[k]));
}
/** the box's handles, both tools': its corners, its edges' middles, its faces (one of twins; no edge along a flat way;
 *  no faces on a flat box, whose sides are its edges) */
export function cageHandles(c: CageShape): CageHandle[] {
  const P = cageCorners(c), out: CageHandle[] = [];
  for (let k = 0; k < 8; k++) if (twins(k, c.flat)[0] === k) out.push({ id: `c${k}`, at: P[k], part: 'c', way: -1 });
  for (let e = 0; e < 12; e++) {
    const a = (e >> 2) as Axis, [p, q] = edgeEnds(e);
    if (c.flat[a] || twins(p, c.flat)[0] !== p) continue;
    out.push({ id: `e${e}`, at: P[p].clone().add(P[q]).multiplyScalar(0.5), part: 'e', way: a });
  }
  if (!c.flat.some(Boolean)) for (let f = 0; f < 6; f++) {
    const a = (f >> 1) as Axis, sd = f & 1, at = new THREE.Vector3();
    for (let k = 0; k < 8; k++) if (bit(k, a) === sd) at.add(P[k]);
    out.push({ id: `f${f}`, at: at.multiplyScalar(0.25), part: 'f', way: a });
  }
  return out;
}

// ---- the box drawn: three's gizmo, as the editor's gizmos are (three/examples/jsm/controls/TransformControls.js,
// src/editor/gizmo.ts): its colours, its thin cylinders for lines (not GL lines, a pixel wide), its cubes and squares,
// all one size together for the screen, as far off as the box's middle (Kobina, 30 Nov 2026: "the rgb lines are too
// thin, that's one of the reasons I ask you to check the clay gizmos")

const AXIS_COLOUR = [0xff0000, 0x00ff00, 0x0000ff];
const HOT = 0xffff00;
/** the corners' yellow: the Stretch gizmo's cube for every way at once (src/editor/gizmo.ts) */
const CORNER = 0xffb000;
/** in the gizmo's own units (three's): a line's thickness (its cylinders' 0.0075 across the middle), a corner cube (its
 *  Stretch handles'), an edge's cube (a little smaller, its scale handles' in their way's colour), a face square (its
 *  plane handles') */
const LINE_R = 0.0075, CORNER_U = 0.08, EDGE_U = 0.065, FACE_U = 0.15;
const gizmoMat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();

/** the box in the picture: its twelve edges, its corner cubes, edge cubes and face squares */
export class CageGizmo extends THREE.Group {
  private readonly edges: { m: THREE.Mesh; len: number }[];
  private readonly corners: THREE.Mesh[];
  /** the edges' middles */
  private readonly mids: THREE.Mesh[];
  private readonly faces: THREE.Mesh[];
  private readonly mid = new THREE.Vector3();
  /** each handle's own colour and see-through, put back when the pointer leaves it */
  private readonly base = new Map<THREE.Mesh, [number, number]>();

  /** `unit`: the world's size of one of the gizmo's units at a point of the scene (three's: by its distance) */
  constructor(private readonly unit: (p: THREE.Vector3) => number) {
    super();
    this.name = 'model_cage';
    this.visible = false;
    const rod = new THREE.CylinderGeometry(LINE_R, LINE_R, 1, 3), cube = new THREE.BoxGeometry(CORNER_U, CORNER_U, CORNER_U), nub = new THREE.BoxGeometry(EDGE_U, EDGE_U, EDGE_U), square = new THREE.BoxGeometry(FACE_U, FACE_U, 0.01);
    // (edge e: along way e >> 2, from the corner made of the other two ways' bits e & 3)
    this.edges = Array.from({ length: 12 }, (_, e) => ({ m: this.handle(rod, AXIS_COLOUR[e >> 2], 1, 30), len: 0 }));
    this.corners = Array.from({ length: 8 }, () => this.handle(cube, CORNER, 1, 31));
    this.mids = Array.from({ length: 12 }, (_, e) => this.handle(nub, AXIS_COLOUR[e >> 2], 1, 31));
    this.faces = Array.from({ length: 6 }, (_, f) => {
      const m = this.handle(square, AXIS_COLOUR[f >> 1], 0.5, 31), a = f >> 1;
      // (a square faces the third way as made: turned to face its own, as three's plane handles are)
      if (a === 0) m.rotation.y = Math.PI / 2;
      else if (a === 1) m.rotation.x = -Math.PI / 2;
      return m;
    });
  }

  private handle(g: THREE.BufferGeometry, colour: number, opacity: number, order: number): THREE.Mesh {
    const m = new THREE.Mesh(g, gizmoMat(colour, opacity));
    m.frustumCulled = false;
    m.renderOrder = order;
    this.base.set(m, [colour, opacity]);
    this.add(m);
    return m;
  }

  /** the box as `c` has it (null: none) */
  set(c: CageShape | null): void {
    this.visible = !!c;
    if (!c) return;
    const P = cageCorners(c);
    this.mid.set(0, 0, 0);
    for (const p of P) this.mid.add(p);
    this.mid.multiplyScalar(1 / 8);
    this.edges.forEach((x, e) => {
      const a = e >> 2, [i, j] = edgeEnds(e), p = P[i], q = P[j];
      _d.subVectors(q, p);
      x.len = _d.length();
      // (no edges along a flat way: they would be points)
      x.m.visible = !c.flat[a] && x.len > 1e-7;
      if (!x.m.visible) return;
      x.m.position.addVectors(p, q).multiplyScalar(0.5);
      x.m.quaternion.setFromUnitVectors(_up, _d.normalize());
    });
    const H = new Map(cageHandles(c).map((h) => [h.id, h]));
    const show = (m: THREE.Mesh, id: string) => {
      const h = H.get(id), mat = m.material as THREE.MeshBasicMaterial, [colour, opacity] = this.base.get(m)!;
      m.visible = !!h;
      if (!h) return;
      m.position.copy(h.at);
      // (under the pointer, or in hand: three's yellow, full)
      mat.color.setHex(c.hot === id ? HOT : colour);
      mat.opacity = c.hot === id ? 1 : opacity;
    };
    this.corners.forEach((m, k) => show(m, `c${k}`));
    this.mids.forEach((m, e) => show(m, `e${e}`));
    this.faces.forEach((m, f) => show(m, `f${f}`));
  }

  /** (as three's gizmo does: every part sized for the screen as it is drawn, by how far off the box's middle is) */
  override updateMatrixWorld(force?: boolean): void {
    if (this.visible) {
      const u = this.unit(this.mid);
      for (const x of this.edges) if (x.m.visible) x.m.scale.set(u, x.len, u);
      for (const m of [...this.corners, ...this.mids, ...this.faces]) if (m.visible) m.scale.setScalar(u);
    }
    super.updateMatrixWorld(force);
  }

  /** its geometry and materials let go */
  free(): void {
    const gs = new Set<THREE.BufferGeometry>();
    for (const m of [...this.edges.map((x) => x.m), ...this.corners, ...this.mids, ...this.faces]) { gs.add(m.geometry); (m.material as THREE.Material).dispose(); }
    for (const g of gs) g.dispose();
  }
}

export interface CageHost {
  readonly stage: ModelStage;
  /** the selection as the gizmo takes it */
  target(): GizmoTarget | null;
  say(x: string): void;
  apply(): void;
  /** the box shown as it is now (null: none) */
  live(c: CageShape | null): void;
}

/** an object the box moves: its vertices (the welded ones), where each sits in the box, its stroke */
interface Held { key: string; o: Obj; L: THREE.Matrix3; F: THREE.Matrix4; stroke: Stroke; vs: number[]; st: Float64Array }

/** where point `p` sits in box `b` along each way (0 to 1; the middle where the box has no depth) */
function inBox(p: THREE.Vector3, b: THREE.Box3, out: number[]): number[] {
  for (let a = 0; a < 3; a++) { const lo = b.min.getComponent(a), w = b.max.getComponent(a) - lo; out[a] = w > 1e-7 ? (p.getComponent(a) - lo) / w : 0.5; }
  return out;
}
/** how far along the line through `at` along `u` (a unit way) the point nearest `ray` is (null: the line is seen end on) */
function lineT(at: THREE.Vector3, u: THREE.Vector3, ray: THREE.Ray): number | null {
  const v = ray.direction, w = _d.subVectors(at, ray.origin), b = u.dot(v), den = 1 - b * b;
  if (den < 0.02) return null;
  return (b * v.dot(w) - u.dot(w)) / den;
}
/** the move of a point at (s, t, u) in the box: the corners' moves mixed by how near it is to each */
function mix(D: readonly THREE.Vector3[], s: number, t: number, u: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  for (let k = 0; k < 8; k++) out.addScaledVector(D[k], (bit(k, 0) ? s : 1 - s) * (bit(k, 1) ? t : 1 - t) * (bit(k, 2) ? u : 1 - u));
  return out;
}

export class Cage {
  private drag: { handle: string; shape: CageShape; plane: THREE.Plane; a: THREE.Vector3; objs: Held[]; q: { x: number; y: number }; alt: boolean; shift: boolean } | null = null;
  constructor(private readonly h: CageHost) {}

  get active(): boolean { return !!this.drag; }

  /** the objects of `t` with the vertices of each the box moves, and each object's frame (the model's to the scene's) */
  private parts(t: GizmoTarget): { key: string; o: Obj; vs: number[]; F: THREE.Matrix4 }[] {
    const doc = useModel.getState().doc;
    if (!doc) return [];
    const keys = t.kind === 'objects' ? t.keys : [t.key], out: { key: string; o: Obj; vs: number[]; F: THREE.Matrix4 }[] = [];
    for (const key of keys) {
      const o = doc.objs[key];
      if (!o || o.inst) continue;
      const T = topoOf(o);
      const vs = t.kind === 'verts' ? t.verts : t.kind === 'ids' ? vertsOfIds(o, t.ids) : Array.from({ length: T.nV }, (_, v) => v).filter((v) => T.vTris[v].length > 0);
      if (!vs.length) continue;
      const mid = new THREE.Vector3();
      for (const v of vs) mid.x += T.vp[v * 3], mid.y += T.vp[v * 3 + 1], mid.z += T.vp[v * 3 + 2];
      out.push({ key, o, vs, F: this.h.stage.frameOf(key, mid.divideScalar(vs.length)) });
    }
    return out;
  }

  /** the box on selection `t` (null: nothing to box) */
  shapeOf(kind: CageKind, t: GizmoTarget | null): CageShape | null {
    if (!t) return null;
    const box = new THREE.Box3(), p = new THREE.Vector3();
    for (const { o, vs, F } of this.parts(t)) { const T = topoOf(o); for (const v of vs) box.expandByPoint(p.set(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]).applyMatrix4(F)); }
    if (box.isEmpty()) return null;
    // (a way with no depth to speak of, a fiftieth of the largest or under a millimetre: flat)
    const size = box.getSize(new THREE.Vector3()), most = Math.max(size.x, size.y, size.z), thin = Math.max(1e-3, most * 0.02);
    const flat: [boolean, boolean, boolean] = [size.x < thin, size.y < thin, size.z < thin];
    return { kind, box, flat, D: Array.from({ length: 8 }, () => new THREE.Vector3()), hot: null };
  }

  /** the handle of box `c` under (`q`) (null: none): a corner before an edge before a face where they are near, the
   *  nearer of two */
  handleAt(q: { x: number; y: number }, c: CageShape): string | null {
    const st = this.h.stage;
    let best: string | null = null, score = Infinity;
    for (const hd of cageHandles(c)) {
      const s = st.screenOfWorld(hd.at);
      if (s.w <= 0) continue;
      const d = Math.hypot(s.x - q.x, s.y - q.y), reach = hd.part === 'f' ? 12 : 9;
      if (d > reach) continue;
      const sc = d - (hd.part === 'c' ? 6 : hd.part === 'e' ? 3 : 0) + s.w * 1e-3;
      if (sc < score) { score = sc; best = hd.id; }
    }
    return best;
  }

  /** the plane handle `hd` is dragged on: a face's own for Skew's face (unless it is seen edge on), else across the view */
  private planeFor(kind: CageKind, hd: CageHandle, q: { x: number; y: number }): THREE.Plane {
    const st = this.h.stage, ray = st.ray(q.x, q.y), at = hd.at;
    if (kind === 'skew' && hd.part === 'f') {
      const n = new THREE.Vector3().setComponent(hd.way, 1);
      if (Math.abs(ray.direction.dot(n)) > 0.15) return new THREE.Plane().setFromNormalAndCoplanarPoint(n, at);
    }
    return new THREE.Plane().setFromNormalAndCoplanarPoint(st.v.camera.getWorldDirection(new THREE.Vector3()), at);
  }

  /** a press on handle `handle` of box `c` at (`q`): the selection taken in hand (false: nothing to take) */
  begin(handle: string, q: { x: number; y: number }, c: CageShape, mods: { alt: boolean; shift: boolean }): boolean {
    const t = this.h.target(), st = this.h.stage, hd = cageHandles(c).find((x) => x.id === handle);
    if (!t || !hd || this.drag) return false;
    const plane = this.planeFor(c.kind, hd, q), a = st.ray(q.x, q.y).intersectPlane(plane, new THREE.Vector3());
    if (!a) return false;
    const objs: Held[] = [], p = new THREE.Vector3(), w = [0, 0, 0];
    for (const { key, o, vs, F } of this.parts(t)) {
      if (!st.sculptBegin(key)) continue;
      const T = topoOf(o), stv = new Float64Array(vs.length * 3);
      vs.forEach((v, i) => { inBox(p.set(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]).applyMatrix4(F), c.box, w); stv[i * 3] = w[0]; stv[i * 3 + 1] = w[1]; stv[i * 3 + 2] = w[2]; });
      objs.push({ key, o, F, L: new THREE.Matrix3().setFromMatrix4(F.clone().invert()), stroke: new Stroke(o, []), vs, st: stv });
    }
    if (!objs.length) { st.sculptEnd(); this.h.say(`${NAME[c.kind]}: nothing to take (an object drawn many times is not reshaped here)`); return false; }
    this.drag = { handle, shape: { ...c, D: Array.from({ length: 8 }, () => new THREE.Vector3()), hot: handle }, plane, a, objs, q, alt: mods.alt, shift: mods.shift };
    this.h.live(this.drag.shape);
    return true;
  }

  /** the pointer at (`q`) with the drag in hand (null: where it was, Alt or Shift changed): the corners' moves, and
   *  every vertex after them */
  move(q: { x: number; y: number } | null, mods?: { alt: boolean; shift: boolean }): void {
    const g = this.drag;
    if (!g) return;
    if (q) g.q = q;
    if (mods) { g.alt = mods.alt; g.shift = mods.shift; }
    const b = this.h.stage.ray(g.q.x, g.q.y).intersectPlane(g.plane, new THREE.Vector3());
    if (!b) return;
    const m = this.handMove(b.sub(g.a)), D = this.cornerMoves(g.handle, m, g.shape, g.alt);
    g.shape = { ...g.shape, D };
    const e = new THREE.Vector3();
    for (const x of g.objs) {
      const T = x.stroke.T;
      x.vs.forEach((v, i) => {
        mix(D, x.st[i * 3], x.st[i * 3 + 1], x.st[i * 3 + 2], e).applyMatrix3(x.L);
        x.stroke.put(v, T.vp[v * 3] + e.x, T.vp[v * 3 + 1] + e.y, T.vp[v * 3 + 2] + e.z);
      });
      this.h.stage.sculptShow(x.stroke);
    }
    this.h.live(g.shape);
    this.h.say(`${NAME[g.shape.kind]}: ${(m.length() * 1000).toFixed(1)} mm${g.alt ? ' · about the middle (Alt)' : ''}${g.shift ? ' · one way (Shift)' : ''} · let go to keep it, Esc puts it back`);
  }

  /** the handle in hand's own move for the pointer's `d` on its plane (the scene's frame), by the tool's rules */
  private handMove(d: THREE.Vector3): THREE.Vector3 {
    const g = this.drag!, c = g.shape, part = g.handle[0], n = Number(g.handle.slice(1)), m = d.clone();
    // (Skew's face: slides along itself, never off it; Shift, the one way of its two the drag goes most)
    if (c.kind === 'skew' && part === 'f') {
      const face = n >> 1;
      m.setComponent(face, 0);
      if (g.shift) {
        let best = -1;
        for (let a = 0; a < 3; a++) if (a !== face && (best < 0 || Math.abs(m.getComponent(a)) > Math.abs(m.getComponent(best)))) best = a;
        for (let a = 0; a < 3; a++) if (a !== best) m.setComponent(a, 0);
      }
      return m;
    }
    // (one way only: Skew's edge, along itself; Skew's corner, along the one of its edges the drag goes most, never off
    // a flat box (Photoshop's: across or up, not both); Shift, either tool's, the way the drag goes most)
    let way = -1;
    if (c.kind === 'skew' && part === 'e') way = n >> 2;
    else if ((c.kind === 'skew' && part === 'c') || g.shift) {
      for (let a = 0; a < 3; a++) if (!(c.kind === 'skew' && c.flat[a]) && (way < 0 || Math.abs(d.getComponent(a)) > Math.abs(d.getComponent(way)))) way = a;
    }
    if (way < 0) return m;
    // (as far along it as the pointer is: the point of its line nearest the pointer's ray, not the drag's share of it
    // across the view, short where the way runs off into the picture)
    const u = new THREE.Vector3().setComponent(way, 1), t = lineT(g.a, u, this.h.stage.ray(g.q.x, g.q.y));
    return u.multiplyScalar(t ?? d.getComponent(way));
  }

  /** each corner's move for handle `handle` moved by `m` (the scene's frame): a corner its own, an edge its two, a face
   *  its four; Alt, the opposite one's the other way */
  private cornerMoves(handle: string, m: THREE.Vector3, c: CageShape, alt: boolean): THREE.Vector3[] {
    const D = Array.from({ length: 8 }, () => new THREE.Vector3()), part = handle[0], n = Number(handle.slice(1));
    const put = (ks: number[], v: THREE.Vector3) => { for (const k of ks) for (const j of twins(k, c.flat)) D[j].copy(v); };
    const ks = part === 'c' ? [n] : part === 'e' ? edgeEnds(n) : [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => bit(k, n >> 1) === (n & 1));
    put(ks, m);
    // (the opposite corner, edge or face: each corner's across the middle)
    if (alt) put(ks.map((k) => k ^ 7), m.clone().negate());
    return D;
  }

  /** let go: the moves made one step (`commit`), or put back */
  end(commit: boolean): void {
    const g = this.drag;
    if (!g) return;
    this.drag = null;
    const st = this.h.stage, s = useModel.getState();
    const ops = commit ? g.objs.map((x) => ({ x, ops: x.stroke.ops() })).filter((y) => !!y.ops) : [];
    st.sculptEnd();
    if (!ops.length || !s.doc) { this.h.live(null); this.h.apply(); if (!commit) this.h.say(`${NAME[g.shape.kind]}: put back`); return; }
    let doc: Doc = s.doc;
    for (const { x, ops: o } of ops) doc = withObj(doc, x.key, (ob) => withOps(ob, o!));
    // (the vertices and edges selected, kept by place, go with them)
    const one = g.objs.length === 1 ? g.objs[0] : null, D = g.shape.D, box = g.shape.box, w = [0, 0, 0], e = new THREE.Vector3();
    const mv = (q: P3): P3 => {
      if (!one) return q;
      inBox(new THREE.Vector3(...q).applyMatrix4(one.F), box, w);
      mix(D, w[0], w[1], w[2], e).applyMatrix3(one.L);
      return [q[0] + e.x, q[1] + e.y, q[2] + e.z];
    };
    const name = g.objs.length === 1 ? g.objs[0].o.name : `${g.objs.length} objects`;
    s.commit(`${name} ${g.shape.kind === 'skew' ? 'skewed' : 'distorted'}${g.alt ? ' about the middle' : ''}`, doc, { vsel: s.vsel.map(mv), esel: s.esel.map(([a, b]) => [mv(a), mv(b)] as [P3, P3]) });
  }
}
