// The model editor's tools at work: what a press, a drag, a key does to the document, for the window and for the game
// alike (each hands its pointer here in the picture's own pixels; the camera is each one's own). The car editor's tools
// as they are there (src/editor/ui/VehiclesLibrary.tsx: Select with its picks, the gizmo, Vertices and Edges, Line, the
// shapes, Push/Pull, on src/editor/carTopo.ts and carShapes.ts), and those a building wants besides: objects picked
// whole, a face moved with what joins it, Inset, Slice, Measure, the paint bucket, the eraser, primitives, mirror,
// duplicate, separate and join.
import * as THREE from 'three';
import { create } from 'zustand';
import { OP, type GeoOp } from '../carMesh';
import { boundaryLoops, closeTriangle, closeVertices, collapse, connect, coplanar, deleteEdges, edgeThrough, edgesOn, facesOn, splitEdgeAt, vpos, type Topo } from '../carTopo';
import { imprint, normalOf, planeOf, polygon, pushPull, rayPlane, rectangle, rimOf, standing, toPlane, type Plane } from '../carShapes';
import { gizmoMode } from '../gizmo';
import { addObj, addOps, allIds, drawOf, freeName, freshObj, lookOp, meshOf, simulate, slotAt, slotOf, topoOf, useModel, withObj, withOps, type Doc, type Obj, type P3, type Pick, type Tool } from './doc';
import { labelOf } from './looks';
import { boxOf, vertsOfIds, moveOps, flatFace, shapeCorners, mergeFlatOps, chainOf, duplicateObj, duplicateOps, followOps, insetOps, insetRing, join, offsetOutOps, mirrorOps, moved as movedArrays, primitive, separate, sliceOps, PRIMITIVES } from './ops';
import { applyRemesh, loadTargets } from './remesh';
import { BRUSHES, Stroke } from './sculpt';
import { NEW_KEY, type GizmoDone, type GizmoTarget, type ModelStage, type Snap, type Surface } from './stage';

export type Pt = { x: number; y: number };
export interface Mods { add: boolean; alt: boolean; shift: boolean }
const rows = (m: THREE.Matrix4): number[] => { const e = m.elements; return [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]; };

export const SHAPES = new Set<Tool>(['rect', 'circle', 'poly', 'arc', 'spline']);
/** tools whose press is a click and whose drag draws (the camera stays) */
export const DRAWS = new Set<Tool>(['line', 'rect', 'circle', 'poly', 'arc', 'spline', 'push', 'inset', 'measure', 'slice', 'add', 'paint', 'erase', 'follow', 'sculpt', 'align']);
/** tools that show the edges of the object worked in */
const EDGE_TOOLS = new Set<Tool>(['vsel', 'line', 'rect', 'circle', 'poly', 'arc', 'spline', 'push', 'inset', 'erase', 'slice', 'measure', 'follow']);
export const PICKS: readonly Pick[] = ['object', 'face', 'triangle', 'joined', 'material'];
const SHAPE_NAMES: Partial<Record<Tool, string>> = { rect: 'rectangle', circle: 'ellipse', poly: 'polygon', arc: 'arc', spline: 'spline' };

/** a length as the bars show it: metres to the millimetre, without noughts at the end */
export const metres = (v: number): string => `${+v.toFixed(3)} m`;

/** a shape in hand. `key` NEW_KEY: on open ground, a new object's. `more`: an arc's far end; a spline's points after its first */
interface Draft { tool: Tool; key: string; P: Plane; a: THREE.Vector3; from: number; region: number[]; of: Topo | null; more: THREE.Vector3[] }
export interface PushFace { key: string; of: Topo; tris: number[]; n: THREE.Vector3; at: THREE.Vector3; rim: [THREE.Vector3, THREE.Vector3][]; free: boolean; from: number; sel: boolean; t0: number; p0: Pt }
interface InsetFace { key: string; of: Topo; tris: number[]; P: Plane; rim: [THREE.Vector3, THREE.Vector3][] }

/** what the tools show over the picture while they work (the window draws it; nothing of the document) */
export interface Live {
  pointer: Pt | null;
  hover: Snap | null;
  chain: Snap | null;
  /** a shape in hand: its outline as it would be made, its first point */
  outline: { key: string; pts: THREE.Vector3[]; first: THREE.Vector3 } | null;
  push: PushFace | null; pushOff: THREE.Vector3 | null;
  inset: { key: string; pts: THREE.Vector3[] } | null;
  measure: { key: string; a: THREE.Vector3; b: THREE.Vector3 | null } | null;
  /** the face a tool would take under the pointer: its rim */
  face: { key: string; rim: [THREE.Vector3, THREE.Vector3][] } | null;
  marquee: [number, number, number, number] | null;
  /** a sculpting brush over the model: where it is on the surface (the object's frame), the way it faces, its reach */
  brush: { key: string; at: THREE.Vector3; n: THREE.Vector3; r: number } | null;
  label: string;
  typed: string;
  /** work going on off the page (a remesh): what it is doing ('' when none) */
  working: string;
  /** bumped when the camera moves, so the marks are drawn again */
  tick: number;
}
const LIVE0: Live = { pointer: null, hover: null, chain: null, outline: null, push: null, pushOff: null, inset: null, measure: null, face: null, marquee: null, brush: null, label: '', typed: '', working: '', tick: 0 };
export const useLive = create<Live>(() => ({ ...LIVE0 }));
const live = (p: Partial<Live>) => useLive.setState(p);

const p3 = (v: THREE.Vector3): P3 => [v.x, v.y, v.z];
const same3 = (a: P3, b: P3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 6e-5;
const sameE = (a: [P3, P3], b: [P3, P3]) => (same3(a[0], b[0]) && same3(a[1], b[1])) || (same3(a[0], b[1]) && same3(a[1], b[0]));
const plural = (n: number, one = 'triangle') => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;

/** how far along the line through `at` facing `n` the ray passes nearest it */
function axisT(at: THREE.Vector3, n: THREE.Vector3, ray: THREE.Ray): number {
  const w = at.clone().sub(ray.origin), b = n.dot(ray.direction), d0 = n.dot(w), e = ray.direction.dot(w), den = 1 - b * b;
  return den > 1e-9 ? (b * e - d0) / den : NaN;
}

/** the face drawn triangle `k` is part of: one the editor made, whole; else the triangles in its plane, of its material,
 *  that join it (a wall's flat triangulation is one face, as SketchUp has it) */
export function faceRegion(o: Obj, k: number, max = 40000): number[] {
  const T = topoOf(o), m = T.mesh, f0 = T.face[k];
  if (f0 < 0) return [];
  if (m.face[k] >= 0) return T.faces[f0].tris.slice();
  const slot = slotAt(m, k), seen = new Set([f0]), todo = [f0], out: number[] = [];
  while (todo.length && out.length < max) {
    const f = todo.pop()!;
    for (const j of T.faces[f].tris) {
      out.push(j);
      for (let c = 0; c < 3; c++) {
        const e = T.edgeOf(T.vOf[j * 3 + c], T.vOf[j * 3 + (c + 1) % 3]);
        if (e < 0 || T.edges[e].tris.length !== 2) continue;
        for (const i of T.edges[e].tris) {
          const g = T.face[i];
          if (g < 0 || seen.has(g) || m.face[i] >= 0 || slotAt(m, i) !== slot || !coplanar(T, f0, g)) continue;
          seen.add(g);
          todo.push(g);
        }
      }
    }
  }
  return out;
}
/** every drawn triangle joined to `k` through shared vertices */
function joined(o: Obj, k: number): number[] {
  const T = topoOf(o), nt = T.mesh.idx.length / 3, seen = new Uint8Array(nt), out = [k];
  seen[k] = 1;
  for (let h = 0; h < out.length; h++) for (let c = 0; c < 3; c++) for (const j of T.vTris[T.vOf[out[h] * 3 + c]] ?? []) if (!seen[j]) { seen[j] = 1; out.push(j); }
  return out;
}

/** a length typed: metres, or with mm or cm after it (null: not a number) */
function typedLength(x: string): number | null {
  const m = /^(-?[\d.]+)\s*(mm|cm|m)?$/.exec(x.trim());
  if (!m) return null;
  const v = parseFloat(m[1]);
  return Number.isFinite(v) ? v * (m[2] === 'mm' ? 0.001 : m[2] === 'cm' ? 0.01 : 1) : null;
}

export class Session {
  private press: { q: Pt; mods: Mods; draw: boolean; began: boolean; t: number } | null = null;
  private draft: Draft | null = null;
  private insetFace: InsetFace | null = null;
  private painted: { key: string; ops: GeoOp[]; mats: readonly string[] | null; faces: Set<number>; ids: Set<number> } | null = null;
  private held = false;
  /** the Line tool's points on open ground: closed, they make a face of a new object */
  private loop: THREE.Vector3[] = [];
  /** how far Push/Pull went last (a double click on a face goes as far again) */
  private lastPush = 0;
  private lastShape: { before: Doc; after: Doc; dr: Draft; base: THREE.Vector3[]; label: string; corner: string; r: number } | null = null;
  private reshaping = false;
  private followFace: { key: string; of: Topo; tris: number[] } | null = null;
  private stroke: { s: Stroke; key: string; kind: string; last: THREE.Vector3; at0: THREE.Vector3; plane: THREE.Plane; invert: boolean; sym: { axis: 0 | 2; at: number } | null } | null = null;
  private unsub: () => void;
  /** ask the window to frame the camera on the selection */
  onFrame: (() => void) | null = null;
  /** in the game's view: W, A, D, X and Space fly the camera there, so they are not tools' keys (their buttons are) */
  flyKeys = false;

  constructor(readonly stage: ModelStage) {
    stage.onGizmo = (d) => this.gizmoDone(d);
    stage.onStale = () => this.apply();
    this.unsub = useModel.subscribe(() => this.apply());
    this.apply();
  }
  dispose(): void { this.unsub(); this.stage.onGizmo = null; this.stage.onStale = null; useLive.setState({ ...LIVE0 }); }

  private get s() { return useModel.getState(); }
  private obj(key: string | null): Obj | null { return key ? this.s.doc?.objs[key] ?? null : null; }
  private say(x: string): void { this.s.say(x); }

  // ---- the picture kept up with the document

  /** the picture, the marks and the gizmo brought up to the store */
  apply(): void {
    this.reshape();
    const s = this.s, st = this.stage, t = s.tk;
    st.active = s.active;
    st.view = t.view; st.wire = t.wire; st.through = t.through; st.alone = t.alone;
    st.showEdges = t.wire || EDGE_TOOLS.has(t.tool);
    st.showDots = t.tool === 'vsel';
    st.gizmo.translationSnap = t.grid > 0 ? t.grid : null;
    st.gizmo.rotationSnap = t.grid > 0 ? Math.PI / 12 : null;
    st.sync(s.doc, s.sel, s.osel);
    const o = this.obj(s.active);
    if (o && !o.inst && (s.vsel.length || s.esel.length)) { const r = this.resolve(topoOf(o)); st.markPath(r.vs, r.es); } else st.markPath([], []);
    this.refreshGizmo();
  }

  private refreshGizmo(): void {
    const s = this.s, mode = gizmoMode(s.tk.tool), st = this.stage;
    if (!mode || !s.doc) { st.attach(null, null); return; }
    let target: GizmoTarget | null = null;
    const o = this.obj(s.active);
    if (s.osel.length) target = { kind: 'objects', keys: s.osel.filter((k) => !s.doc!.objs[k]?.inst) };
    else if (o && (s.vsel.length || s.esel.length)) { const T = topoOf(o), r = this.resolve(T); target = { kind: 'verts', key: o.key, verts: this.pathVerts(T, r) }; }
    else if (o && s.sel.length) target = { kind: 'ids', key: o.key, ids: s.sel, apart: s.tk.apart };
    st.attach(mode, target);
  }

  private gizmoDone(d: GizmoDone): void {
    const s = this.s;
    if (!s.doc) return;
    const how = s.tk.tool === 'rotate' ? 'turned' : s.tk.tool === 'scale' ? 'stretched' : 'moved';
    if (d.kind === 'objects') {
      let doc = s.doc;
      for (const k of d.keys) {
        const m = this.stage.inModel(k, d.m);
        doc = withObj(doc, k, (o) => withOps(o, [{ op: OP.MOVE, ids: allIds(o), m: rows(m) }, ...(m.determinant() < 0 ? [{ op: OP.TURN, ids: allIds(o) }] : [])]));
      }
      s.commit(`${d.keys.length === 1 ? s.doc.objs[d.keys[0]]?.name ?? 'Object' : `${d.keys.length} objects`} ${how}`, doc);
      return;
    }
    const turn: GeoOp[] = d.m.determinant() < 0 && d.kind === 'ids' ? [{ op: OP.TURN, ids: d.ids }] : [];
    if (d.kind === 'ids') {
      addOps(d.key, d.apart ? [{ op: OP.MOVE, ids: d.ids, m: rows(d.m) }, ...turn] : [{ op: OP.VMOVE, ids: [], corners: d.corners, m: rows(d.m) }, ...turn], `${plural(d.ids.length)} ${how}${d.apart ? ', lifted off' : ''}`);
      return;
    }
    // (the vertices selected go with the move: they are kept by place)
    const mv = (q: P3): P3 => p3(new THREE.Vector3(...q).applyMatrix4(d.m));
    addOps(d.key, [{ op: OP.VMOVE, ids: [], corners: d.corners, m: rows(d.m) }], `Vertices ${how}`, { vsel: s.vsel.map(mv), esel: s.esel.map(([a, b]) => [mv(a), mv(b)] as [P3, P3]) });
  }

  // ---- vertices and edges, kept by place and found again in the model as it is

  private resolve(T: Topo, V: readonly P3[] = this.s.vsel, Es: readonly [P3, P3][] = this.s.esel): { vs: number[]; es: number[] } {
    return {
      vs: [...new Set(V.map((q) => T.find(q[0], q[1], q[2])).filter((x) => x >= 0))],
      es: [...new Set(Es.map(([a, b]) => T.edgeOf(T.find(a[0], a[1], a[2]), T.find(b[0], b[1], b[2]))).filter((x) => x >= 0))],
    };
  }
  private pathVerts(T: Topo, r: { vs: number[]; es: number[] }): number[] { return [...new Set([...r.vs, ...r.es.flatMap((e) => [T.edges[e].a, T.edges[e].b])])]; }
  private snapWant() {
    const t = this.s.tk;
    return t.tool === 'vsel' ? { verts: t.path !== 'edges', edges: t.path !== 'verts', mid: false, loose: true }
      : t.tool === 'erase' ? { verts: true, edges: true, mid: false, loose: true } : { verts: true, edges: true, mid: true, loose: false };
  }

  /** the object a tool at `q` works in: the one under the pointer (made the one worked in), else the one worked in */
  private objectAt(q: Pt, r = 12): { key: string; surf: Surface | null } | null {
    const surf = this.stage.surfaceAt(q.x, q.y, r), s = this.s;
    const key = surf?.key ?? s.active;
    if (!key || !this.obj(key) || this.obj(key)!.inst) return null;
    if (key !== s.active) s.select({ active: key, sel: [], vsel: [], esel: [], osel: [] });
    return { key, surf };
  }

  // ---- the pointer

  /** a left press at `q`. 'take': a tool has it (its moves and its release come here); 'gizmo': the gizmo's own drag;
   *  'camera': the drag turns the camera, and a press let go without one is a click (`click`); 'nav': a camera tool's */
  down(q: Pt, mods: Mods): 'take' | 'gizmo' | 'camera' | 'nav' {
    const tool = this.s.tk.tool;
    this.held = mods.add;
    if (this.stage.gizmoActive) return 'gizmo';
    if (tool === 'orbit' || tool === 'pan' || tool === 'zoom') return 'nav';
    if (tool !== 'select' && gizmoMode(tool)) return 'camera';
    this.press = { q, mods, draw: DRAWS.has(tool), began: false, t: performance.now() };
    if (this.press.draw) this.press.began = this.drawAt(q, true, mods);
    return 'take';
  }
  /** a click with a tool whose drag is the camera's (Move, Turn, Stretch): what is under it selected */
  click(q: Pt, mods: Mods): void { this.clickSelect(q, mods); }

  move(q: Pt, mods: Mods): void {
    this.held = mods.add;
    const p = this.press, tool = this.s.tk.tool;
    live({ pointer: q });
    if (this.stage.dragging) return;
    if (p && !p.draw && Math.hypot(q.x - p.q.x, q.y - p.q.y) > 4) { live({ marquee: [p.q.x, p.q.y, q.x, q.y] }); return; }
    if (p && tool === 'paint') { this.paintAt(q, false); return; }
    if (tool === 'sculpt' && this.stroke) { this.sculptMove(q); return; }
    // (the eraser with Shift held: whatever it passes over, the button down or not)
    if (tool === 'erase') { if (mods.shift) { this.eraseSweep(q); return; } this.sweep = null; }
    this.hover(q);
  }

  up(q: Pt, mods: Mods): void {
    const p = this.press, mq = useLive.getState().marquee;
    this.press = null;
    this.held = mods.add;
    if (!p) return;
    if (mq) { live({ marquee: null }); this.boxSelect(mq, p.mods); return; }
    if (this.painted) { this.endPaint(); return; }
    if (this.stroke) { this.sculptEnd(); return; }
    if (!p.draw) { if (this.s.tk.tool === 'vsel') this.clickPath(q, p.mods); else this.clickSelect(q, p.mods); return; }
    // (a drawing tool's release after a drag is its next click)
    if (Math.hypot(q.x - p.q.x, q.y - p.q.y) > 6) this.drawAt(q, false, mods);
  }

  /** the pointer gone from the picture */
  leave(): void { if (!this.press) live({ pointer: null, hover: null, face: null, brush: null }); }

  /** a double click: everything joined to what is under the pointer */
  double(q: Pt): boolean {
    const s = this.s;
    // (a double click closes a spline, and a loop of lines on open ground)
    if (this.draft?.tool === 'spline') { this.finishShape(null); return true; }
    if (s.tk.tool === 'line' && this.loop.length >= 3) { this.closeLoop(); return true; }
    // (SketchUp's: a double click on a face with Push/Pull pulls it as far as the last pull went)
    if (s.tk.tool === 'push' && this.lastPush) {
      const f = this.faceAt(q);
      if (!f) return false;
      live({ push: { ...f, t0: 0, p0: q }, pushOff: new THREE.Vector3() });
      this.finishPush(null, this.lastPush);
      return true;
    }
    if (s.tk.tool !== 'select') return false;
    const surf = this.stage.surfaceAt(q.x, q.y, 3), o = surf ? this.obj(surf.key) : null;
    if (!surf || !o || o.inst) return false;
    const m = meshOf(o);
    s.select({ active: o.key, sel: joined(o, surf.k).map((k) => m.id[k]), osel: [], vsel: [], esel: [] });
    this.say(`${o.name}: everything joined to it selected`);
    return true;
  }

  /** what the pointer would take, shown before a press */
  private hover(q: Pt): void {
    const tool = this.s.tk.tool, st = this.stage;
    if (tool === 'vsel' || tool === 'line' || tool === 'erase' || tool === 'measure' || tool === 'slice' || tool === 'align' || SHAPES.has(tool)) {
      const key = this.draft?.key ?? useLive.getState().chain?.key ?? useLive.getState().measure?.key ?? st.surfaceAt(q.x, q.y, 10)?.key ?? this.s.active;
      const sn = key && this.obj(key) ? st.snap(q.x, q.y, key, this.snapWant()) : null;
      live({ hover: sn });
      if (tool === 'line' && this.loop.length) { const p = this.groundAt(q); live({ outline: { key: NEW_KEY, pts: p ? [...this.loop, p] : [...this.loop], first: this.loop[0] } }); }
      if (this.draft) {
        const o = this.outlineOf(this.draft, q, sn);
        live({ outline: o ? { key: this.draft.key, pts: o.pts, first: this.draft.a } : null, label: o?.label ?? '' });
      }
      const ms = useLive.getState().measure;
      if (tool === 'measure' && ms && !ms.b) {
        const b = sn?.pos ?? st.surfaceAt(q.x, q.y, 0, ms.key)?.at ?? null;
        st.guideLines(ms.key, b ? [ms.a, b] : []);
        live({ label: b ? this.spanLabel(ms.a, b) : '' });
      }
      if (tool === 'slice') this.slicePreview(q, sn);
      return;
    }
    if (tool === 'push') {
      const pu = useLive.getState().push;
      if (pu) { const d = this.pushBy(pu, q); live({ pushOff: pu.n.clone().multiplyScalar(d), label: `${d >= 0 ? 'out' : 'in'} ${metres(Math.abs(d))}` }); return; }
      const f = this.faceAt(q);
      live({ face: f ? { key: f.key, rim: f.rim } : null });
      return;
    }
    if (tool === 'sculpt') {
      const surf = st.surfaceAt(q.x, q.y, 0), o = surf ? this.obj(surf.key) : null;
      live({ brush: surf && o && !o.inst ? { key: surf.key, at: surf.at, n: surf.n, r: this.s.tk.radius } : null });
      return;
    }
    if (tool === 'follow') {
      const surf = st.surfaceAt(q.x, q.y, 0), o = surf ? this.obj(surf.key) : null;
      if (surf && o && !o.inst && !(this.followFace && this.followFace.key !== o.key)) { const T = topoOf(o), tris = faceRegion(o, surf.k); live({ face: { key: o.key, rim: rimOf(T, tris).map(({ a, b }) => [vpos(T, a), vpos(T, b)]) } }); } else live({ face: null });
      return;
    }
    if (tool === 'inset') {
      const f = this.insetFace;
      if (f) {
        const o = this.obj(f.key), d = this.insetBy(f, q), ring = o && d !== 0 && topoOf(o) === f.of ? insetRing(o, f.tris, d) : null;
        live({ inset: ring ? { key: f.key, pts: ring } : null, label: d ? `offset ${d > 0 ? 'in' : 'out'} ${metres(Math.abs(d))}` : '' });
        return;
      }
      const surf = st.surfaceAt(q.x, q.y, 0), o = surf ? this.obj(surf.key) : null;
      if (surf && o && !o.inst) { const T = topoOf(o), tris = faceRegion(o, surf.k); live({ face: { key: o.key, rim: rimOf(T, tris).map(({ a, b }) => [vpos(T, a), vpos(T, b)]) } }); } else live({ face: null });
      return;
    }
    if (useLive.getState().hover || useLive.getState().face) live({ hover: null, face: null });
  }

  // ---- selecting

  private pickIds(o: Obj, surf: Surface): number[] {
    const m = meshOf(o), pick = this.s.tk.pick;
    if (pick === 'triangle') return [surf.id];
    if (pick === 'joined') return joined(o, surf.k).map((k) => m.id[k]);
    if (pick === 'material') { const slot = slotAt(m, surf.k), out: number[] = []; for (let k = 0; k < m.id.length; k++) if (m.id[k] >= 0 && slotAt(m, k) === slot) out.push(m.id[k]); return out; }
    return faceRegion(o, surf.k).map((k) => m.id[k]);
  }

  /** what a click took put with what was selected: Ctrl or ⌘ adds it, or takes it out if it was all there; Alt takes out */
  private combine<T>(was: readonly T[], got: readonly T[], mods: Mods, eq: (a: T, b: T) => boolean = (a, b) => a === b): T[] {
    const has = (x: T) => was.some((y) => eq(x, y));
    if (mods.alt) return was.filter((x) => !got.some((y) => eq(x, y)));
    if (!mods.add) return [...got];
    return got.length && got.every(has) ? was.filter((x) => !got.some((y) => eq(x, y))) : [...was, ...got.filter((x) => !has(x))];
  }

  private clickSelect(q: Pt, mods: Mods): void {
    const s = this.s, surf = this.stage.surfaceAt(q.x, q.y, 3), o = surf ? this.obj(surf.key) : null;
    if (!surf || !o) { if (!mods.add && !mods.alt) s.select({ sel: [], osel: [], vsel: [], esel: [] }); return; }
    if (s.tk.pick === 'object' || o.inst) {
      const osel = this.combine(s.osel, [o.key], mods);
      s.select({ osel, active: osel.includes(o.key) ? o.key : osel[osel.length - 1] ?? s.active, sel: [], vsel: [], esel: [] });
      return;
    }
    const ids = this.pickIds(o, surf);
    if (o.key !== s.active) { s.select({ active: o.key, sel: mods.alt ? [] : ids, osel: [], vsel: [], esel: [] }); return; }
    // (a set: a wall's thousands of triangles are looked up, not searched)
    const was = new Set(s.sel), all = ids.every((t) => was.has(t));
    let sel: number[];
    if (mods.alt || (mods.add && all)) { const got = new Set(ids); sel = s.sel.filter((t) => !got.has(t)); }
    else if (mods.add) sel = [...s.sel, ...ids.filter((t) => !was.has(t))];
    else sel = ids;
    s.select({ sel, osel: [], vsel: [], esel: [] });
  }

  private boxSelect(rect: [number, number, number, number], mods: Mods): void {
    const s = this.s, st = this.stage;
    if (s.tk.tool === 'vsel') {
      const o = this.obj(s.active) ?? this.obj(st.under(0, 0, 0, rect)[0]?.key ?? null);
      if (!o || o.inst) return;
      const T = topoOf(o), inside = new Set(st.vertsIn(o.key, rect)), path = s.tk.path;
      const vs = path === 'edges' ? [] : [...inside].map((v) => p3(vpos(T, v)));
      const es: [P3, P3][] = path === 'verts' ? [] : T.edges.flatMap((E, e): [P3, P3][] => (inside.has(E.a) && inside.has(E.b) && st.seen(T, e) ? [[p3(vpos(T, E.a)), p3(vpos(T, E.b))]] : []));
      s.select({ active: o.key, sel: [], osel: [], vsel: this.combine(s.vsel, vs, mods, same3), esel: this.combine(s.esel, es, mods, sameE) });
      return;
    }
    const hits = st.under(0, 0, 0, rect);
    if (s.tk.pick === 'object') { s.select({ osel: this.combine(s.osel, [...new Set(hits.map((x) => x.key))], mods), sel: [], vsel: [], esel: [] }); return; }
    // (the object worked in where the box holds any of it; else the one the box holds most of)
    const by = new Map<string, number[]>();
    for (const x of hits) { if (this.obj(x.key)?.inst) continue; let l = by.get(x.key); if (!l) by.set(x.key, l = []); l.push(x.id); }
    const key = s.active && by.has(s.active) ? s.active : [...by].sort((a, b) => b[1].length - a[1].length)[0]?.[0];
    const o = this.obj(key ?? null);
    if (!o || !key) { if (!mods.add && !mods.alt) s.select({ sel: [] }); return; }
    let ids = by.get(key)!;
    if (s.tk.pick === 'face') {
      const m = meshOf(o), d = drawOf(o), seen = new Set<number>(), out: number[] = [];
      for (const t of ids) { const k = d[t] ?? -1; if (k < 0 || seen.has(k)) continue; for (const j of faceRegion(o, k)) if (!seen.has(j)) { seen.add(j); out.push(m.id[j]); } }
      ids = out;
    }
    const was = new Set(key === s.active ? s.sel : []), got = new Set(ids);
    const sel = mods.alt ? [...was].filter((t) => !got.has(t)) : mods.add ? [...was, ...ids.filter((t) => !was.has(t))] : ids;
    s.select({ active: key, sel, osel: [], vsel: [], esel: [] });
  }

  private clickPath(q: Pt, mods: Mods): void {
    const s = this.s, at = this.objectAt(q), o = at ? this.obj(at.key) : null;
    if (!o) { if (!mods.add && !mods.alt) s.select({ vsel: [], esel: [] }); return; }
    const T = topoOf(o), sn = this.stage.snap(q.x, q.y, o.key, this.snapWant());
    if (!sn) { if (!mods.add && !mods.alt) this.s.select({ vsel: [], esel: [], sel: [] }); return; }
    const cur = this.s;
    if (sn.kind === 'vertex') cur.select({ sel: [], osel: [], vsel: this.combine(cur.vsel, [p3(sn.pos)], mods, same3), esel: mods.add || mods.alt ? cur.esel : [] });
    else cur.select({ sel: [], osel: [], esel: this.combine(cur.esel, [[p3(vpos(T, T.edges[sn.e].a)), p3(vpos(T, T.edges[sn.e].b))] as [P3, P3]], mods, sameE), vsel: mods.add || mods.alt ? cur.vsel : [] });
  }

  // ---- the drawing tools

  /** a press (`pressed`) or, after a drag, a release of a drawing tool at `q`, as a click; true where the press began something */
  private drawAt(q: Pt, pressed: boolean, mods: Mods): boolean {
    const tool = this.s.tk.tool, L = useLive.getState();
    if (tool === 'line') { this.lineClick(q); return true; }
    if (tool === 'arc' || tool === 'spline') {
      if (!this.draft) return pressed && this.startShape(q);
      const dr = this.draft, p = this.onDraft(dr, q, this.obj(dr.key) ? this.stage.snap(q.x, q.y, dr.key, this.snapWant()) : null);
      if (!p || p.distanceTo(dr.more[dr.more.length - 1] ?? dr.a) < 1e-4) return false;
      // (an arc: its far end, then how far it bows. A spline: point after point; a click on its first point closes it)
      if (tool === 'arc') { if (!dr.more.length) dr.more.push(p); else this.finishShape(q); return false; }
      const a = this.stage.screenOf(dr.key, dr.a);
      if (dr.more.length >= 2 && Math.hypot(a.x - q.x, a.y - q.y) < 12) this.finishShape(null); else dr.more.push(p);
      return false;
    }
    if (SHAPES.has(tool)) { if (!this.draft) return pressed && this.startShape(q); this.finishShape(q); return false; }
    if (tool === 'push') { if (!L.push) return pressed && this.startPush(q); this.finishPush(q); return false; }
    if (tool === 'inset') { if (!this.insetFace) return pressed && this.startInset(q); this.finishInset(q); return false; }
    if (tool === 'measure') { if (pressed || L.measure) this.measureClick(q); return true; }
    if (tool === 'slice') { if (pressed) this.sliceClick(q); return false; }
    if (tool === 'add') { if (pressed) this.addClick(q); return false; }
    if (tool === 'erase') { if (pressed) this.eraseClick(q); return false; }
    if (tool === 'paint') { if (pressed) this.paintAt(q, mods.alt); return true; }
    if (tool === 'follow') { if (pressed) this.followClick(q); return false; }
    if (tool === 'align') { if (pressed) this.alignClick(q); return false; }
    if (tool === 'sculpt') return pressed && this.sculptBegin(q, mods);
    return false;
  }

  /** the line tool's segment from `a` to `b` (SketchUp's): its ends made vertices where they are on edges, then joined */
  private lineTo(a: Snap, b: Snap): 'face' | 'line' | 'none' {
    const o = this.obj(a.key);
    if (!o || a.key !== b.key || a.pos.distanceToSquared(b.pos) < 1e-10) return 'none';
    let T: Topo = topoOf(o);
    const extra: GeoOp[] = [];
    for (const sn of [a, b]) {
      if (sn.kind !== 'edge' || T.find(sn.pos.x, sn.pos.y, sn.pos.z) >= 0) continue;
      const T0 = sn.of, E = T0.edges[sn.e], ends = E ? [vpos(T0, E.a), vpos(T0, E.b)] : [];
      const hit = edgeThrough(T, sn.pos, ends.map((p) => T.find(p.x, p.y, p.z)).filter((x) => x >= 0));
      if (!hit) continue;
      extra.push(...splitEdgeAt(T, hit.e, hit.s));
      T = simulate(o, extra);
    }
    const r = connect(T, T.find(a.pos.x, a.pos.y, a.pos.z), T.find(b.pos.x, b.pos.y, b.pos.z), this.stage.eyeIn(o.key, a.pos));
    extra.push(...r.ops);
    if (!extra.length) return 'none';
    addOps(o.key, extra, `${o.name}: a line drawn${r.face ? ', a face made' : ''}`);
    return r.face ? 'face' : 'line';
  }
  private lineClick(q: Pt): void {
    const chain = useLive.getState().chain, at = chain ? { key: chain.key } : this.objectAt(q);
    const sn = at ? this.stage.snap(q.x, q.y, at.key, this.snapWant()) : null;
    if (!sn) {
      // (off the model, or with a loop on open ground in hand: a point on the ground; back at the first, a face)
      if (chain || (!this.loop.length && this.stage.surfaceAt(q.x, q.y, 6))) { if (!chain) this.say('Line: on the model it goes from vertices and edges (click near one); on open ground it draws a loop that becomes a face'); return; }
      const p = this.groundAt(q);
      if (!p) return;
      const first = this.loop[0] ? this.stage.screenOf(NEW_KEY, this.loop[0]) : null;
      if (first && this.loop.length >= 3 && Math.hypot(first.x - q.x, first.y - q.y) < 12) { this.closeLoop(); return; }
      this.loop.push(p);
      live({ outline: { key: NEW_KEY, pts: [...this.loop], first: this.loop[0] }, label: `${this.loop.length} points: click the first again (or Enter) to close` });
      return;
    }
    if (!chain) { live({ chain: sn }); return; }
    const r = this.lineTo(chain, sn);
    // (a face made ends the line, as SketchUp's does; else it goes on from this point: found again in the model as it is)
    const o = this.obj(sn.key), T = o ? topoOf(o) : null, v = T ? T.find(sn.pos.x, sn.pos.y, sn.pos.z) : -1;
    live({ chain: r === 'face' || !T || v < 0 ? null : { kind: 'vertex', v, pos: sn.pos.clone(), of: T, key: sn.key } });
  }

  /** the point of the open ground (the model's own level) under `q`, on the grid */
  private groundAt(q: Pt): THREE.Vector3 | null {
    const ray = this.stage.rayIn(q.x, q.y, NEW_KEY), g = this.s.tk.grid;
    if (Math.abs(ray.direction.y) < 1e-5) return null;
    const t = -ray.origin.y / ray.direction.y;
    if (t <= 0) return null;
    const p = ray.at(t, new THREE.Vector3());
    if (g > 0) { p.x = Math.round(p.x / g) * g; p.z = Math.round(p.z / g) * g; }
    p.y = 0;
    return p;
  }
  /** an outline on open ground made a new object: one flat face, facing up */
  private newFace(pts: readonly THREE.Vector3[], what: string): boolean {
    const s = this.s, doc = s.doc, arrays = doc ? flatFace(pts, new THREE.Vector3(0, 1, 0), s.tk.look) : null;
    if (!doc || !arrays) { this.say(`The ${what} crosses itself (or has no area): not made`); return false; }
    const name = freeName(doc, what.replace(/\s.*$/, ''));
    s.commit(`${/^[aeiou]/.test(what) ? 'An' : 'A'} ${what} drawn on the ground: a new object, ${name} (Push/Pull raises it)`, addObj(doc, freshObj(name, name, arrays, [s.tk.look])), { active: name, osel: [], sel: [], vsel: [], esel: [] });
    return true;
  }
  private closeLoop(): void {
    const pts = this.loop;
    this.loop = [];
    live({ outline: null, label: '' });
    if (pts.length >= 3) this.newFace(pts, 'face');
  }

  private onDraft(dr: Draft, q: Pt | null, sn: Snap | null): THREE.Vector3 | null {
    if (sn && sn.key === dr.key && Math.abs(sn.pos.clone().sub(dr.P.o).dot(dr.P.n)) < 1e-3) return sn.pos.clone();
    const p = q ? rayPlane(dr.P, this.stage.rayIn(q.x, q.y, dr.key, dr.a)) : dr.a.clone().add(dr.P.u).add(dr.P.w);
    const g = this.s.tk.grid;
    if (!p || g <= 0) return p;
    // (on the grid: steps along the plane's own axes from the first point)
    const [x, y] = toPlane(dr.P, p), [ax, ay] = toPlane(dr.P, dr.a), r = (v: number, a: number) => a + Math.round((v - a) / g) * g;
    return dr.P.o.clone().addScaledVector(dr.P.u, r(x, ax)).addScaledVector(dr.P.w, r(y, ay));
  }
  private outlineOf(dr: Draft, q: Pt | null, sn: Snap | null, size?: readonly number[]): { pts: THREE.Vector3[]; label: string; big: number; base?: THREE.Vector3[] } | null {
    const b = this.onDraft(dr, q, sn), t = this.s.tk;
    if (!b) return null;
    if (dr.tool === 'rect') {
      const r = rectangle(dr.P, dr.a, b, this.held, size?.length ? [size[0], size[1] ?? size[0]] : undefined);
      return { pts: shapeCorners(r.pts, t.corner, t.cornerR, t.segs), base: r.pts, label: `${metres(r.w)} × ${metres(r.h)}`, big: Math.min(r.w, r.h) };
    }
    if (dr.tool === 'circle') {
      // (an ellipse in the box from corner to corner; Ctrl or ⌘: a circle)
      const r = rectangle(dr.P, dr.a, b, this.held, size?.length ? [size[0], size[1] ?? size[0]] : undefined), c = r.pts[0].clone().add(r.pts[2]).multiplyScalar(0.5);
      const u = r.pts[1].clone().sub(r.pts[0]).multiplyScalar(0.5), w = r.pts[3].clone().sub(r.pts[0]).multiplyScalar(0.5), n = Math.max(3, t.segs);
      return { pts: Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return c.clone().addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a)); }), label: `${metres(r.w)} × ${metres(r.h)} · ${n} sides`, big: Math.min(r.w, r.h) };
    }
    if (dr.tool === 'arc') {
      const far = dr.more[0];
      if (!far) return { pts: [dr.a.clone(), b], label: `chord ${metres(dr.a.distanceTo(b))}`, big: 0 };
      // (through its two ends, bowed as far as the pointer is from the line between them)
      const mid = dr.a.clone().add(far).multiplyScalar(0.5), ch = far.clone().sub(dr.a), c = ch.length(), perp = new THREE.Vector3().crossVectors(dr.P.n, ch).normalize();
      const sag = size?.length ? size[0] : b.clone().sub(mid).dot(perp), h = Math.abs(sag);
      if (h < 1e-4 || c < 1e-4) return { pts: [dr.a.clone(), far.clone()], label: 'move off the line to bow it', big: 0 };
      const R = (c * c / 4 + h * h) / (2 * h), centre = mid.clone().addScaledVector(perp, Math.sign(sag) * (h - R)), half = Math.atan2(c / 2, R - h) , n = Math.max(2, Math.round(t.segs * (half / Math.PI)) || 2);
      const from = dr.a.clone().sub(centre), q = new THREE.Quaternion(), turn = (Math.sign(sag) > 0 ? -1 : 1) * 2 * half;
      return { pts: Array.from({ length: n + 1 }, (_, i) => centre.clone().add(from.clone().applyQuaternion(q.setFromAxisAngle(dr.P.n, (turn * i) / n)))), label: `bow ${metres(h)} · radius ${metres(R)} · ${n} sides`, big: h };
    }
    if (dr.tool === 'spline') {
      const ctl = [dr.a, ...dr.more, ...(q ? [b] : [])].filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 1e-4);
      if (ctl.length < 3) return { pts: ctl.map((p) => p.clone()), label: `${ctl.length} point${ctl.length === 1 ? '' : 's'}`, big: 0 };
      const pts = new THREE.CatmullRomCurve3(ctl, true, 'centripetal').getPoints(ctl.length * 8).slice(0, -1);
      return { pts, label: `${ctl.length} points: click the first again (or Enter) to close`, big: 1 };
    }
    const r = polygon(dr.P, dr.a, b, t.sides, this.held, size?.[0]);
    return { pts: shapeCorners(r.pts, t.corner, t.cornerR, t.segs), base: r.pts, label: `radius ${metres(r.r)} · ${r.pts.length} sides`, big: r.r };
  }
  private startShape(q: Pt): boolean {
    const tool = this.s.tk.tool, at = this.objectAt(q), o = at ? this.obj(at.key) : null, surf = at?.surf;
    if (!o || !surf || surf.key !== o.key) {
      // (off the model: on open ground, where it becomes a new object: Kobina, 19 Nov 2026, "I've not been able to draw a shape")
      const a = this.groundAt(q);
      if (!a) { this.say(`The ${SHAPE_NAMES[tool]}: click a face, or the open ground`); return false; }
      this.draft = { tool, key: NEW_KEY, P: planeOf(a, new THREE.Vector3(0, 1, 0)), a, from: -1, region: [], of: null, more: [] };
      live({ typed: '', outline: null, face: null });
      return true;
    }
    const T = topoOf(o), sn = this.stage.snap(q.x, q.y, o.key, this.snapWant()), a = sn?.pos.clone() ?? surf.at.clone(), n = surf.n.clone();
    if (n.dot(this.stage.eyeIn(o.key, surf.at).sub(surf.at)) < 0) n.negate();
    this.draft = { tool, key: o.key, P: planeOf(a, n), a, from: surf.id, region: faceRegion(o, surf.k), of: T, more: [] };
    live({ typed: '', outline: null, face: null });
    return true;
  }
  private finishShape(q: Pt | null, size?: readonly number[]): void {
    const dr = this.draft, o = dr ? this.obj(dr.key) : null;
    if (!dr || (dr.key !== NEW_KEY && !o)) { this.draft = null; return; }
    const out = this.outlineOf(dr, q, q && o ? this.stage.snap(q.x, q.y, dr.key, this.snapWant()) : null, size);
    if (!out || out.big < 1e-3 || out.pts.length < 3) return;
    this.draft = null;
    live({ typed: '', outline: null, label: '' });
    const before = this.s.doc;
    if (!this.makeShape(dr, out.pts, out.label) || !before) return;
    // (a rectangle or a polygon just drawn: its corners can still be shaped, from the options bar)
    this.lastShape = dr.tool === 'rect' || dr.tool === 'poly' ? { before, after: this.s.doc!, dr, base: out.base ?? out.pts, label: out.label, corner: this.s.tk.corner, r: this.s.tk.cornerR } : null;
  }
  /** outline `pts` of the shape drawn as `dr` made: a new object on open ground, else cut into its face or standing on it */
  private makeShape(dr: Draft, pts: readonly THREE.Vector3[], label: string): boolean {
    const name = SHAPE_NAMES[dr.tool] ?? 'shape';
    if (dr.key === NEW_KEY) return this.newFace(pts, name);
    const o = this.obj(dr.key);
    if (!o || topoOf(o) !== dr.of) return false;
    const cut = imprint(dr.of, dr.region, pts), own = cut ? null : standing(pts, dr.P.n, [dr.from, 1 / 3, 1 / 3]);
    if (!cut && !own) { this.say(`The ${name} crosses itself: not made`); return false; }
    return addOps(o.key, cut ?? [own!], `${o.name}: ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name} drawn${cut ? ' into its face' : ''} (${label})`, cut ? { sel: [], vsel: [], esel: [] } : undefined);
  }
  /** the corners' setting changed with the shape just drawn still the last step: the shape made again with them (the
   *  same undo step). Kobina, 19 Nov 2026: "I should be able to edit the corner shaping value after the shape has been
   *  drawn" */
  private reshape(): void {
    const L = this.lastShape, s = this.s, t = s.tk;
    if (!L || this.reshaping || s.doc !== L.after || (t.corner === L.corner && t.cornerR === L.r)) return;
    this.reshaping = true;
    try {
      const past = s.past[s.past.length - 1]?.doc === L.before ? s.past.slice(0, -1) : s.past;
      useModel.setState({ doc: L.before, past });
      if (this.makeShape(L.dr, shapeCorners(L.base, t.corner, t.cornerR, t.segs), L.label)) this.lastShape = { ...L, after: this.s.doc!, corner: t.corner, r: t.cornerR };
      else { useModel.setState({ doc: L.after, past: s.past }); this.lastShape = { ...L, corner: t.corner, r: t.cornerR }; this.say('The corners do not fit the face that way: left as they were'); }
    } finally { this.reshaping = false; }
  }
  /** whether a shape just drawn can still have its corners shaped */
  get shapeLive(): boolean { return !!this.lastShape && this.s.doc === this.lastShape.after; }

  /** the face Push/Pull takes at `q`: the triangles selected, where the pointer is on one of them; else the face there */
  private faceAt(q: Pt): Omit<PushFace, 't0' | 'p0'> | null {
    const s = this.s, surf = this.stage.surfaceAt(q.x, q.y), o = surf ? this.obj(surf.key) : null;
    if (!surf || !o || o.inst) return null;
    const T = topoOf(o), d = drawOf(o), inSel = o.key === s.active && s.sel.includes(surf.id);
    const tris = inSel ? s.sel.map((t) => d[t] ?? -1).filter((k) => k >= 0) : faceRegion(o, surf.k);
    if (!tris.length) return null;
    const n = normalOf(T, tris), rim = rimOf(T, tris);
    if (n.lengthSq() < 0.5) n.copy(surf.n);
    return { key: o.key, of: T, tris, n, at: surf.at, rim: rim.map(({ a, b }) => [vpos(T, a), vpos(T, b)]), free: rim.every((r) => r.open), from: surf.id, sel: inSel };
  }
  private pushBy(pu: PushFace, q: Pt | null): number {
    if (!q) return 0;
    const ray = this.stage.rayIn(q.x, q.y, pu.key, pu.at), b = pu.n.dot(ray.direction), at = axisT(pu.at, pu.n, ray);
    let d = 1 - b * b > 0.004 && Number.isFinite(at) && Number.isFinite(pu.t0) ? at - pu.t0 : (pu.p0.y - q.y) * this.stage.pixelSize(pu.key, pu.at);
    const g = this.s.tk.grid;
    if (g > 0) d = Math.round(d / g) * g;
    return Math.round(d * 1000) / 1000;
  }
  private startPush(q: Pt): boolean {
    const f = this.faceAt(q);
    if (!f) { this.say('Push/Pull: press on a face'); return false; }
    if (f.key !== this.s.active) this.s.select({ active: f.key, sel: [], vsel: [], esel: [], osel: [] });
    live({ push: { ...f, t0: axisT(f.at, f.n, this.stage.rayIn(q.x, q.y, f.key, f.at)), p0: q }, pushOff: new THREE.Vector3(), typed: '', face: null });
    return true;
  }
  private finishPush(q: Pt | null, typedD?: number): void {
    const pu = useLive.getState().push, o = pu ? this.obj(pu.key) : null;
    if (!pu || !o) { live({ push: null, pushOff: null }); return; }
    const d = typedD ?? this.pushBy(pu, q);
    if (Math.abs(d) < 5e-4) return;
    this.lastPush = d;
    live({ push: null, pushOff: null, typed: '', label: '' });
    if (topoOf(o) !== pu.of) return;
    const keep = pu.free || this.held;
    // (where every face round it runs along the pull, they stretch after it and no new walls are made: a box's top
    // pulled up is a taller box, as SketchUp has it. Kobina, 19 Nov 2026)
    if (!keep && this.wallsAlong(pu)) {
      addOps(o.key, moveOps(o, pu.tris.map((k) => pu.of.mesh.id[k]), new THREE.Matrix4().makeTranslation(pu.n.x * d, pu.n.y * d, pu.n.z * d), false), `${o.name}: ${pu.sel ? plural(pu.tris.length) : 'a face'} ${d > 0 ? 'pulled out' : 'pushed in'} ${metres(Math.abs(d))}, its walls stretched`);
      return;
    }
    addOps(o.key, pushPull(pu.of, pu.tris, pu.n, d, keep), `${o.name}: ${pu.sel ? plural(pu.tris.length) : 'a face'} ${d > 0 ? 'pulled out' : 'pushed in'} ${metres(Math.abs(d))}${keep ? ', its floor kept' : ''}`);
  }

  /** whether every face round the one in hand runs along its pull (so they can stretch after it) */
  private wallsAlong(pu: PushFace): boolean {
    const T = pu.of, inSet = new Set(pu.tris);
    for (const r of rimOf(T, pu.tris)) {
      if (r.open) return false;
      for (const j of T.edges[T.edgeOf(r.a, r.b)].tris) { if (inSet.has(j)) continue; const f = T.face[j]; if (f < 0 || Math.abs(T.faces[f].n.dot(pu.n)) > 0.03) return false; }
    }
    return true;
  }

  // ---- inset: a face's rim drawn again inside it

  private startInset(q: Pt): boolean {
    const surf = this.stage.surfaceAt(q.x, q.y), o = surf ? this.obj(surf.key) : null;
    if (!surf || !o || o.inst) { this.say('Offset: press on a face'); return false; }
    if (o.key !== this.s.active) this.s.select({ active: o.key, sel: [], vsel: [], esel: [], osel: [] });
    const T = topoOf(o), tris = faceRegion(o, surf.k), n = normalOf(T, tris);
    if (n.lengthSq() < 0.5) { this.say('Offset: that face is not flat'); return false; }
    this.insetFace = { key: o.key, of: T, tris, P: planeOf(vpos(T, T.vOf[tris[0] * 3]), n), rim: rimOf(T, tris).map(({ a, b }) => [vpos(T, a), vpos(T, b)]) };
    live({ typed: '', face: null });
    return true;
  }
  /** how far in the rim is drawn with the pointer at `q`: the pointer's distance from the face's nearest side */
  private insetBy(f: InsetFace, q: Pt | null): number {
    if (!q) return 0;
    const p = rayPlane(f.P, this.stage.rayIn(q.x, q.y, f.key, f.P.o));
    if (!p) return 0;
    let best = Infinity;
    const ab = new THREE.Vector3(), ap = new THREE.Vector3();
    for (const [a, b] of f.rim) {
      ab.subVectors(b, a); ap.subVectors(p, a);
      const t = Math.max(0, Math.min(1, ap.dot(ab) / Math.max(1e-12, ab.lengthSq())));
      best = Math.min(best, ap.addScaledVector(ab, -t).length());
    }
    const g = this.s.tk.grid;
    if (g > 0) best = Math.round(best / g) * g;
    if (!Number.isFinite(best)) return 0;
    // (inside the face, or outside it: how many of its sides a line from the pointer crosses)
    const [x, y] = toPlane(f.P, p);
    let cross = 0;
    for (const [a, b] of f.rim) { const [ax, ay] = toPlane(f.P, a), [bx, by] = toPlane(f.P, b); if ((ay > y) !== (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) cross++; }
    return (cross % 2 ? 1 : -1) * Math.round(best * 1000) / 1000;
  }
  private finishInset(q: Pt | null, typedD?: number): void {
    const f = this.insetFace, o = f ? this.obj(f.key) : null;
    if (!f || !o) { this.insetFace = null; return; }
    const d = typedD ?? this.insetBy(f, q);
    if (Math.abs(d) < 1e-3) return;
    this.insetFace = null;
    live({ inset: null, typed: '', label: '' });
    if (topoOf(o) !== f.of) return;
    if (d < 0) {
      const out = offsetOutOps(o, f.tris, -d);
      if ('why' in out) { this.say(`Offset out ${metres(-d)}: ${out.why}`); return; }
      addOps(o.key, out.ops, `${o.name}: a face's edge offset ${metres(-d)} outwards`, { sel: out.made, vsel: [], esel: [], osel: [] });
      return;
    }
    const r = insetOps(o, f.tris, d);
    if (!r) { this.say(`Offset in ${metres(d)}: the face has no room for it (or has a hole in it)`); return; }
    addOps(o.key, r.ops, `${o.name}: a face's edge offset ${metres(d)} inwards`, { sel: r.inner, vsel: [], esel: [], osel: [] });
  }

  // ---- follow me: a face carried along a path (SketchUp's)

  private followClick(q: Pt): void {
    const s = this.s, surf = this.stage.surfaceAt(q.x, q.y), o = surf ? this.obj(surf.key) : null;
    if (!surf || !o || o.inst) { this.say('Follow Me: click the face to carry (its profile)'); return; }
    const T = topoOf(o), d = drawOf(o), inSel = o.key === s.active && s.sel.includes(surf.id);
    const first = this.followFace && this.followFace.key === o.key && this.followFace.of === T ? this.followFace : null;
    const run = (tris: number[], pts: THREE.Vector3[], closed: boolean) => {
      this.followFace = null;
      live({ face: null });
      const r = followOps(o, tris, pts, closed);
      if ('why' in r) { this.say(`Follow Me: ${r.why}`); return; }
      addOps(o.key, r.ops, `${o.name}: a face carried along ${closed ? 'a closed path' : 'a path'} of ${pts.length} points (${plural(r.n)})`, { sel: [], vsel: [], esel: [], osel: [] });
    };
    if (first) {
      // (the second click: the face whose edge is the path)
      const loops = boundaryLoops(T, faceRegion(o, surf.k));
      if (!loops?.length) { this.say('Follow Me: that face\'s edge cannot be followed'); return; }
      const L = loops.reduce((a, b) => (b.length > a.length ? b : a));
      run(first.tris, L.map((v) => vpos(T, v)), true);
      return;
    }
    const tris = inSel ? s.sel.map((t) => d[t] ?? -1).filter((k) => k >= 0) : faceRegion(o, surf.k);
    // (edges selected on this object: they are the path, as SketchUp has it)
    const es = o.key === s.active && s.esel.length ? this.resolve(T).es : [];
    if (es.length) {
      const c = chainOf(T, es);
      if (!c) { this.say('Follow Me: the edges selected are not one path (they branch, or are apart)'); return; }
      run(tris, c.pts, c.closed);
      return;
    }
    if (o.key !== s.active) s.select({ active: o.key, sel: [], vsel: [], esel: [], osel: [] });
    this.followFace = { key: o.key, of: T, tris };
    this.stage.preview(o.key, tris.map((k) => T.mesh.id[k]));
    this.say('Follow Me: now click the face whose edge it goes round (or first select the edges of its path with Select Vertices and Edges)');
  }

  // ---- sculpting: brushes on the object's vertices (src/editor/model/sculpt.ts)

  /** one touch of the brush, and its mirror image where the brush works mirrored */
  private dab(kind: string, at: THREE.Vector3, n: THREE.Vector3, amount: number, dir?: THREE.Vector3): void {
    const k = this.stroke, t = this.s.tk;
    if (!k) return;
    k.s.dab(kind as typeof t.brush, at, n, t.radius, amount, k.invert, dir);
    if (!k.sym) return;
    const flip = (v: THREE.Vector3, point: boolean) => { const c = v.clone(); c.setComponent(k.sym!.axis, (point ? 2 * k.sym!.at : 0) - c.getComponent(k.sym!.axis)); return c; };
    // (a mirror turns a twist the other way)
    if (kind === 'twist') k.s.dab('twist', flip(at, true), flip(n, false), t.radius, amount, !k.invert);
    else k.s.dab(kind as typeof t.brush, flip(at, true), flip(n, false), t.radius, amount, k.invert, dir ? flip(dir, false) : undefined);
  }
  private sculptBegin(q: Pt, mods: Mods): boolean {
    const s = this.s, surf = this.stage.surfaceAt(q.x, q.y), o = surf ? this.obj(surf.key) : null;
    if (!surf || !o || o.inst) { this.say('Sculpt: press on the object to shape'); return false; }
    if (o.key !== s.active) s.select({ active: o.key, sel: [], vsel: [], esel: [], osel: [] });
    if (!this.stage.sculptBegin(o.key)) return false;
    const t = s.tk, kind = mods.shift ? 'smooth' : t.brush, st = new Stroke(o, o.key === s.active ? this.s.sel : []);
    st.falloff = t.falloff;
    const eye = this.stage.eyeIn(o.key, surf.at).sub(surf.at).normalize();
    const axis = t.sym === 'x' ? 0 : 2, sym = t.sym === 'off' ? null : { axis: axis as 0 | 2, at: boxOf(o).getCenter(new THREE.Vector3()).getComponent(axis) };
    this.stroke = { s: st, key: o.key, kind, last: surf.at.clone(), at0: surf.at.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(eye, surf.at), invert: mods.alt, sym };
    if (kind === 'grab') {
      st.hold(surf.at, t.radius);
      if (sym) { const m = surf.at.clone(); m.setComponent(sym.axis, 2 * sym.at - m.getComponent(sym.axis)); st.hold(m, t.radius, sym.axis); }
    } else if (kind !== 'snake' && kind !== 'nudge') this.dab(kind, surf.at, surf.n, t.strength * 0.6);
    this.stage.sculptShow(st);
    live({ brush: { key: o.key, at: surf.at, n: surf.n, r: t.radius } });
    return true;
  }
  private sculptMove(q: Pt): void {
    const k = this.stroke, t = this.s.tk;
    if (!k) return;
    if (k.kind === 'grab' || k.kind === 'snake') {
      // (in the plane facing the eye through where the stroke began)
      const p = this.stage.rayIn(q.x, q.y, k.key, k.at0).intersectPlane(k.plane, new THREE.Vector3());
      if (!p) return;
      if (k.kind === 'grab') k.s.carry(p.sub(k.at0), 0.25 + 0.75 * t.strength);
      else {
        const by = p.clone().sub(k.last);
        if (by.length() < t.radius * 0.02) return;
        this.dab('snake', k.last, k.plane.normal, 1, by);
        k.last.copy(p);
        live({ brush: { key: k.key, at: p, n: k.plane.normal, r: t.radius } });
      }
      this.stage.sculptShow(k.s);
      return;
    }
    const surf = this.stage.surfaceAt(q.x, q.y, 0, k.key);
    if (!surf) return;
    const far = surf.at.distanceTo(k.last);
    if (far < t.radius * 0.06) return;
    this.dab(k.kind, surf.at, surf.n, t.strength * Math.min(1.5, far / (t.radius * 0.35)), k.kind === 'nudge' ? surf.at.clone().sub(k.last) : undefined);
    k.last.copy(surf.at);
    this.stage.sculptShow(k.s);
    live({ brush: { key: k.key, at: surf.at, n: surf.n, r: t.radius } });
  }
  private sculptEnd(): void {
    const k = this.stroke, o = k ? this.obj(k.key) : null;
    this.stroke = null;
    if (!k) return;
    const ops = o && topoOf(o) === k.s.T ? k.s.ops() : null;
    this.stage.sculptEnd();
    if (o && ops) addOps(o.key, ops, `${o.name}: sculpted (${BRUSHES.find((b) => b.id === k.kind)?.name ?? k.kind}, ${plural(k.s.count, 'vertex').replace('vertexs', 'vertices')})`);
    else { this.apply(); if (o && !k.s.count) this.say(`${o.name} has no vertex under the brush there: make the brush larger ( ] ), or give the surface more detail (More detail, in the options)`); }
  }
  /** the selection's triangles (or all of the object worked in) each split in four: more for the brushes to move */
  moreDetail(): void {
    const s = this.s, o = this.obj(s.active);
    if (this.targets().length) { this.split(); return; }
    if (!o || o.inst) { this.say('More detail: select an object, or some of its faces'); return; }
    const ids = allIds(o);
    if (ids.length * 4 > 600000) { this.say(`${o.name} would have ${(ids.length * 4).toLocaleString()} triangles: select the part to sculpt, and split that`); return; }
    addOps(o.key, [{ op: OP.SPLIT, ids }], `${o.name}: every triangle split in four (${plural(ids.length * 4)})`, { sel: [] });
  }

  // ---- align: the selection brought to one level, or flat

  /** the vertices Align works on in object `o`: the vertices and edges selected, else the faces selected, else (the
   *  object selected whole) all of it */
  private alignVerts(o: Obj): number[] {
    const s = this.s, T = topoOf(o);
    if (o.key === s.active && (s.vsel.length || s.esel.length)) return this.pathVerts(T, this.resolve(T));
    if (o.key === s.active && s.sel.length) return vertsOfIds(o, s.sel);
    if (s.osel.includes(o.key)) return Array.from({ length: T.nV }, (_, v) => v).filter((v) => T.vTris[v].length > 0);
    return [];
  }
  /** the selection levelled along the axis in hand: to its lowest, middle or highest, to the level given, or (`flat`)
   *  onto its own flat. What joins it stretches after it */
  align(to: 'min' | 'mid' | 'max' | 'flat' | number): void {
    const s = this.s, axis = s.tk.alignAxis;
    if (!s.doc) return;
    const keys = s.osel.length ? s.osel : s.active ? [s.active] : [];
    let doc = s.doc, n = 0, at = 0;
    for (const key of keys) {
      const o = this.obj(key);
      if (!o || o.inst) continue;
      const vs = this.alignVerts(o);
      if (vs.length < 2) continue;
      const st = new Stroke(o, []);
      at = st.level(vs, axis, to);
      const ops = st.ops();
      if (!ops) continue;
      doc = withObj(doc, key, (x) => withOps(x, ops));
      n += st.count;
    }
    if (!keys.length || (!n && doc === s.doc)) { this.say(n === 0 && keys.length ? 'Align: they are level already (or nothing is selected: select faces, vertices or objects first)' : 'Align: select faces, vertices or objects first'); return; }
    const way = ['east to west', 'in height', 'north to south'][axis], what = to === 'flat' ? 'made flat (onto the flat through their middle)' : `brought level ${way}, to ${to === 'min' ? 'the lowest' : to === 'max' ? 'the highest' : to === 'mid' ? 'the middle' : 'the point clicked'} (${metres(at)})`;
    s.commit(`${plural(n, 'vertex').replace('vertexs', 'vertices')} ${what}`, doc, { vsel: [], esel: [] });
  }
  /** the Align tool's click: the selection goes to the level of the point clicked */
  private alignClick(q: Pt): void {
    const surf = this.stage.surfaceAt(q.x, q.y, 4), key = surf?.key ?? this.s.active;
    const p = key && this.obj(key) ? this.stage.snap(q.x, q.y, key, { verts: true, edges: true, mid: true, loose: false })?.pos ?? (surf?.key === key ? surf.at : null) : null;
    if (!p || !key) { this.say('Align: click the point whose level the selection takes'); return; }
    // (the point is in its own object's frame; the selection's objects stand in the same model)
    this.align(p.getComponent(this.s.tk.alignAxis));
  }

  // ---- remesh: Kobina's remesher on the selection (src/editor/model/remesh.ts)

  /** what Remesh would work on now: the objects selected whole, else the faces selected, else every object */
  remeshWhat(): { list: [Obj, number[] | null][]; name: string } {
    const s = this.s, doc = s.doc;
    if (!doc) return { list: [], name: 'nothing' };
    const whole = (keys: readonly string[]): [Obj, null][] => keys.map((k) => doc.objs[k]).filter((o) => o && !o.inst && !o.hidden).map((o) => [o, null]);
    if (s.osel.length) { const l = whole(s.osel); return { list: l, name: l.length === 1 ? l[0][0].name : `${l.length} objects` }; }
    const o = this.obj(s.active);
    if (o && !o.inst && s.sel.length) return { list: [[o, s.sel]], name: `the ${plural(s.sel.length)} selected` };
    const l = whole(doc.order);
    return { list: l, name: `the whole model (${l.length} objects)` };
  }
  /** what Remesh would work on, read into the remesher (nothing done where it has it already) */
  remeshLoad(): void {
    const doc = this.s.doc, what = this.remeshWhat();
    if (doc) loadTargets(doc, what.list, what.name);
  }
  /** the remeshed result put into the model */
  remeshApply(): void {
    const why = applyRemesh();
    if (why) this.say(why);
  }

  // ---- measure

  private spanLabel(a: THREE.Vector3, b: THREE.Vector3): string {
    const d = b.clone().sub(a);
    return `${metres(d.length())}  ·  along ${metres(Math.hypot(d.x, d.z))}, up ${metres(Math.abs(d.y))}`;
  }
  private measureClick(q: Pt): void {
    const ms = useLive.getState().measure, at = ms && !ms.b ? { key: ms.key, surf: this.stage.surfaceAt(q.x, q.y, 0, ms.key) } : this.objectAt(q);
    if (!at) return;
    const p = this.stage.snap(q.x, q.y, at.key, this.snapWant())?.pos ?? at.surf?.at;
    if (!p) return;
    if (!ms || ms.b) { live({ measure: { key: at.key, a: p.clone(), b: null }, label: '' }); this.stage.guideLines(null, []); return; }
    live({ measure: { ...ms, b: p.clone() }, label: this.spanLabel(ms.a, p) });
    this.stage.guideLines(ms.key, [ms.a, p]);
    this.say(`Measured ${this.spanLabel(ms.a, p)}`);
  }

  // ---- slice: an edge cut all the way round at a level, or across

  private slicePlane(q: Pt, sn: Snap | null): { key: string; p: THREE.Vector3; n: THREE.Vector3 } | null {
    const surf = this.stage.surfaceAt(q.x, q.y, 6), key = sn?.key ?? surf?.key, p = sn?.pos ?? surf?.at;
    if (!key || !p || this.obj(key)?.inst) return null;
    const g = this.s.tk.grid, at = p.clone(), axis = sliceAxis;
    if (g > 0) at.setComponent(axis, Math.round(at.getComponent(axis) / g) * g);
    return { key, p: at, n: new THREE.Vector3().setComponent(axis, 1) };
  }
  private sliceTris(o: Obj): number[] {
    const s = this.s, d = drawOf(o), m = meshOf(o);
    if (o.key === s.active && s.sel.length) return s.sel.map((t) => d[t] ?? -1).filter((k) => k >= 0);
    const out: number[] = [];
    for (let k = 0; k < m.id.length; k++) if (m.id[k] >= 0) out.push(k);
    return out;
  }
  private slicePreview(q: Pt, sn: Snap | null): void {
    const pl = this.slicePlane(q, sn), o = pl ? this.obj(pl.key) : null;
    if (!pl || !o) { this.stage.guideLines(null, []); live({ label: '' }); return; }
    // (where the plane crosses the triangles: a segment each)
    const T = topoOf(o), pts: THREE.Vector3[] = [], a = new THREE.Vector3();
    for (const k of this.sliceTris(o)) {
      const P = [0, 1, 2].map((c) => vpos(T, T.vOf[k * 3 + c], new THREE.Vector3())), d = P.map((x) => pl.n.dot(a.subVectors(x, pl.p)));
      const cut: THREE.Vector3[] = [];
      for (let c = 0; c < 3; c++) { const e = (c + 1) % 3; if ((d[c] > 0) !== (d[e] > 0)) cut.push(P[c].clone().lerp(P[e], d[c] / (d[c] - d[e]))); }
      if (cut.length === 2) pts.push(cut[0], cut[1]);
      if (pts.length > 12000) break;
    }
    this.stage.guideLines(o.key, pts);
    live({ label: `${SLICE_NAMES[sliceAxis]} at ${metres(pl.p.getComponent(sliceAxis))}` });
  }
  private sliceClick(q: Pt): void {
    const sn = useLive.getState().hover, pl = this.slicePlane(q, sn), o = pl ? this.obj(pl.key) : null;
    if (!pl || !o) { this.say('Slice: click where the cut goes, on the model'); return; }
    if (o.key !== this.s.active) this.s.select({ active: o.key, sel: [], vsel: [], esel: [], osel: [] });
    const r = sliceOps(o, this.sliceTris(o), pl.p, pl.n);
    if (!r) { this.say('Slice: the cut crosses nothing there'); return; }
    this.stage.guideLines(null, []);
    addOps(o.key, r.ops, `${o.name}: sliced ${SLICE_NAMES[sliceAxis].toLowerCase()} at ${metres(pl.p.getComponent(sliceAxis))} (${plural(r.cut)} cut)`, { sel: [], vsel: [], esel: [] });
  }

  // ---- the paint bucket and the eraser

  /** the face under `q` given the material in hand (`pick`: the material under it taken in hand instead) */
  private paintAt(q: Pt, pick: boolean): void {
    const s = this.s, surf = this.stage.surfaceAt(q.x, q.y), o = surf ? this.obj(surf.key) : null;
    if (!surf || !o || o.inst) return;
    const m = meshOf(o);
    if (pick) { const name = o.mats[slotAt(m, surf.k)] ?? ''; if (name) { s.setTk({ look: name }); this.say(`${labelOf(name)} in hand (${name})`); } return; }
    let p = this.painted;
    if (p && p.key !== o.key) { this.endPaint(); p = null; }
    if (!p) p = this.painted = { key: o.key, ops: [], mats: null, faces: new Set(), ids: new Set() };
    if (p.ids.has(surf.id)) return;
    const ids = (s.tk.pick === 'triangle' ? [surf.k] : faceRegion(o, surf.k)).map((k) => m.id[k]).filter((t) => !p!.ids.has(t));
    if (!ids.length) return;
    for (const t of ids) p.ids.add(t);
    this.stage.preview(o.key, [...p.ids]);
  }
  private endPaint(): void {
    const p = this.painted, o = p ? this.obj(p.key) : null;
    this.painted = null;
    if (!p || !o || !p.ids.size) return;
    this.applyLook(this.s.tk.look, o.key, [...p.ids]);
  }
  /** the eraser with Shift held (Kobina, 19 Nov 2026: "keeps deleting anything it can delete in its path while shift
   *  is held down"): what is under the pointer erased as it moves, the whole pass one undo step */
  private sweep: { from: Doc; last: Doc; at: Pt; n: number } | null = null;
  private eraseSweep(q: Pt): void {
    const w = this.sweep;
    if (w && Math.hypot(q.x - w.at.x, q.y - w.at.y) < 4) return;
    const before = this.s.doc;
    if (!before) return;
    this.eraseClick(q);
    const s = this.s, after = s.doc;
    if (w) w.at = q;
    if (!after || after === before) { if (!w) this.sweep = { from: before, last: before, at: q, n: 0 }; return; }
    if (w && w.last === before && w.n > 0 && s.past[s.past.length - 1]?.doc === before) {
      // (this erasure and the pass's earlier ones: one step, back to the model as the pass found it)
      const past = s.past.slice(0, -1), n = w.n + 1;
      if (past.length && past[past.length - 1].doc === w.from) past[past.length - 1] = { doc: w.from, label: `Erased along a pass of the eraser (${n} things)` };
      useModel.setState({ past, status: `Erased along the pass: ${n} things (Shift held)` });
      this.sweep = { from: w.from, last: after, at: q, n };
    } else this.sweep = { from: before, last: after, at: q, n: 1 };
  }
  private eraseClick(q: Pt): void {
    const at = this.objectAt(q, 8), o = at ? this.obj(at.key) : null;
    if (!o) return;
    const T = topoOf(o), sn = this.stage.snap(q.x, q.y, o.key, this.snapWant());
    if (sn) {
      const es = sn.kind === 'vertex' ? edgesOn(T, [sn.v]) : [sn.e], gs = deleteEdges(T, new Set(es));
      if (gs.length) addOps(o.key, gs, `${o.name}: ${sn.kind === 'vertex' ? 'a vertex' : 'an edge'} erased`, { sel: [], vsel: [], esel: [] });
      live({ hover: null });
      return;
    }
    if (at?.surf && at.surf.key === o.key) {
      const m = meshOf(o), ids = faceRegion(o, at.surf.k).map((k) => m.id[k]);
      addOps(o.key, [{ op: OP.DELETE, ids }], `${o.name}: a face erased`, { sel: [], vsel: [], esel: [] });
    }
  }

  // ---- primitives

  private addClick(q: Pt): void {
    const s = this.s, doc = s.doc, st = this.stage;
    if (!doc) return;
    const kind = s.tk.prim, name = freeName(doc, PRIMITIVES.find((p) => p.id === kind)?.name.toLowerCase() ?? kind);
    // (where it stands: on the face under the pointer, else on the ground through the model's own zero; in the model's
    // frame of an object of its own, which stands at the model's ground)
    const ghost = freshObj(name, name, primitive('plane', 1, 1, 1, 4, s.tk.look), [s.tk.look]);
    const F = st.frameFor(ghost).invert(), surf = st.surfaceAt(q.x, q.y), ray = st.ray(q.x, q.y).applyMatrix4(F);
    let at: THREE.Vector3 | null = surf ? surf.at.clone().applyMatrix4(st.frameOf(surf.key, surf.at)).applyMatrix4(F) : null;
    if (!at && Math.abs(ray.direction.y) > 1e-4) { const t = -ray.origin.y / ray.direction.y; if (t > 0) at = ray.at(t, new THREE.Vector3()); }
    if (!at) { this.say('Add: click on the model or on the ground'); return; }
    const g = s.tk.grid;
    if (g > 0) { at.x = Math.round(at.x / g) * g; at.z = Math.round(at.z / g) * g; }
    // (a size that reads at this distance: a twelfth of the picture's height, to a round number)
    const px = (2 * Math.max(0.5, ray.origin.distanceTo(at)) * Math.tan(THREE.MathUtils.degToRad(st.v.camera.fov / 2))) / st.v.size().h;
    const raw = px * st.v.size().h / 12, pow = 10 ** Math.floor(Math.log10(Math.max(0.05, raw))), size = Math.max(0.1, Math.round(raw / pow) * pow);
    const flat = kind === 'plane', h = flat ? 0 : kind === 'wedge' ? size / 2 : kind === 'stairs' ? Math.max(0.17, size / 2) : size;
    const base = movedArrays(primitive(kind, size, h, size, kind === 'cone' ? Math.min(s.tk.segs, 24) : s.tk.segs, s.tk.look), new THREE.Matrix4().makeTranslation(at.x, at.y + (flat ? 0.01 : 0), at.z));
    const o = freshObj(name, name, base, [s.tk.look]);
    s.commit(`${PRIMITIVES.find((p) => p.id === kind)?.name ?? kind} added (${metres(size)})`, addObj(doc, o), { active: name, osel: [name], sel: [], vsel: [], esel: [] });
    s.setTk({ pick: 'object', tool: 'scale' });
  }

  // ---- what the panel, the menu and the keys do

  /** the selection as triangles of one object: [object, ids] (the objects selected whole: each, all of it) */
  private targets(): [Obj, number[]][] {
    const s = this.s;
    if (s.osel.length) return s.osel.map((k) => this.obj(k)).filter((o): o is Obj => !!o && !o.inst).map((o) => [o, allIds(o)]);
    const o = this.obj(s.active);
    return o && s.sel.length ? [[o, s.sel]] : [];
  }

  /** the material `name` on the selection (or on `ids` of object `key`) */
  applyLook(name: string, key?: string, ids?: readonly number[]): void {
    const s = this.s;
    if (!s.doc) return;
    const list: [Obj, readonly number[]][] = key && ids ? [[s.doc.objs[key], ids]] : this.targets();
    if (!list.length) { s.setTk({ look: name }); return; }
    let doc = s.doc, n = 0;
    for (const [o, t] of list) {
      const [slot, mats] = slotOf(o, name);
      doc = withObj(doc, o.key, (x) => withOps(x, [lookOp(t, slot, name)], mats));
      n += t.length;
    }
    s.commit(`${labelOf(name)} on ${plural(n)}`, doc);
    if (s.tk.look !== name) s.setTk({ look: name });
  }

  /** material `was` made `now` wherever the object worked in has it (`all`: wherever the model has it) */
  changeLook(was: string, now: string, all: boolean, label: string | null): void {
    const s = this.s;
    if (!s.doc || was === now) return;
    let doc = s.doc;
    for (const k of all ? s.doc.order : s.active ? [s.active] : []) {
      doc = withObj(doc, k, (o) => (o.mats.includes(was) ? { ...o, mats: o.mats.map((x) => (x === was ? now : x)), touched: true } : o));
    }
    if (doc === s.doc) return;
    // (a drag's steps after the first are the same undo step)
    if (label) s.commit(label, doc); else useModel.setState({ doc });
    if (s.tk.look === was) s.setTk({ look: now });
  }

  del(): void {
    const s = this.s, o = this.obj(s.active);
    if (!s.doc) return;
    if (o && (s.vsel.length || s.esel.length)) { this.erasePath(); return; }
    if (s.osel.length) {
      let doc = s.doc;
      for (const k of s.osel) doc = withObj(doc, k, () => null);
      s.commit(`${s.osel.length === 1 ? s.doc.objs[s.osel[0]]?.name ?? 'Object' : `${s.osel.length} objects`} deleted`, doc, { osel: [], sel: [], active: s.active && doc.objs[s.active] ? s.active : null });
      return;
    }
    if (o && s.sel.length) addOps(o.key, [{ op: OP.DELETE, ids: [...s.sel] }], `${o.name}: ${plural(s.sel.length)} deleted`, { sel: [] });
  }

  duplicate(): void {
    const s = this.s, o = this.obj(s.active);
    if (!s.doc) return;
    if (s.osel.length) {
      let doc = s.doc;
      const made: string[] = [];
      for (const k of s.osel) { const r = duplicateObj(doc, k); if (r) { doc = r.doc; made.push(r.key); } }
      s.commit(`${made.length === 1 ? 'Object' : `${made.length} objects`} duplicated (move the cop${made.length === 1 ? 'y' : 'ies'} off)`, doc, { osel: made, active: made[0] ?? s.active });
      s.setTk({ tool: 'move' });
      return;
    }
    if (!o || !s.sel.length) return;
    const r = duplicateOps(o, s.sel);
    addOps(o.key, r.ops, `${o.name}: ${plural(s.sel.length)} duplicated (move the copies off)`, { sel: r.made });
    s.setTk({ tool: 'move', apart: true });
  }

  mirror(axis: 0 | 1 | 2, copy: boolean): void {
    const s = this.s;
    if (!s.doc) return;
    const list = this.targets();
    if (!list.length) return;
    const box = new THREE.Box3();
    for (const [o, ids] of list) box.union(boxOf(o, ids));
    const at = box.getCenter(new THREE.Vector3()).getComponent(axis);
    let doc = s.doc, sel = s.sel;
    for (const [o, ids] of list) {
      const r = mirrorOps(o, ids, axis, copy && !s.osel.length ? box.max.getComponent(axis) : at, copy);
      doc = withObj(doc, o.key, (x) => withOps(x, r.ops));
      if (!s.osel.length) sel = r.made;
    }
    s.commit(`Mirrored ${['east to west', 'top to bottom', 'north to south'][axis]}${copy ? ', the original kept' : ''}`, doc, { sel });
  }

  private simple(op: number, verb: string): void {
    const s = this.s;
    if (!s.doc) return;
    let doc = s.doc, n = 0;
    for (const [o, ids] of this.targets()) { doc = withObj(doc, o.key, (x) => withOps(x, [{ op, ids: [...ids] }])); n += ids.length; }
    if (n) s.commit(`${plural(n)} ${verb}`, doc, op === OP.SPLIT ? { sel: [] } : undefined);
  }
  /** the selection's triangles merged where they form flat faces: each face made again with as few as it takes */
  mergeFlat(): void {
    const s = this.s;
    if (!s.doc) return;
    let doc = s.doc, was = 0, now = 0, faces = 0;
    for (const [o, ids] of this.targets()) {
      const r = mergeFlatOps(o, ids);
      if (!r) continue;
      doc = withObj(doc, o.key, (x) => withOps(x, r.ops));
      was += r.was; now += r.now; faces += r.faces;
    }
    if (!faces) { this.say(this.targets().length ? 'Merge: nothing to gain there (the triangles selected do not form a flat face of one material, or it is as few as it can be)' : 'Merge: select the triangles of a flat face first (or whole objects)'); return; }
    s.commit(`${plural(was)} merged into ${now.toLocaleString()} (${plural(faces, 'flat face')}: ${(was - now).toLocaleString()} fewer)`, doc, { sel: [], vsel: [], esel: [] });
  }
  flip(): void { this.simple(OP.FLIP, 'flipped'); }
  twoSided(): void { this.simple(OP.BACK, 'given a back'); }
  split(): void { this.simple(OP.SPLIT, 'split in four'); }

  erasePath(): void {
    const o = this.obj(this.s.active);
    if (!o) return;
    const T = topoOf(o), r = this.resolve(T), gs = deleteEdges(T, new Set([...r.es, ...edgesOn(T, r.vs)]));
    if (gs.length) addOps(o.key, gs, `${o.name}: ${r.vs.length} vertices, ${r.es.length} edges erased`, { vsel: [], esel: [] });
    else this.s.select({ vsel: [], esel: [] });
  }
  mergePath(): void {
    const o = this.obj(this.s.active);
    if (!o) return;
    const T = topoOf(o), vs = this.pathVerts(T, this.resolve(T)), gs = collapse(T, vs);
    if (!gs.length) return;
    const mid = new THREE.Vector3();
    for (const v of vs) mid.add(vpos(T, v));
    addOps(o.key, gs, `${o.name}: ${vs.length} vertices merged`, { vsel: [p3(mid.divideScalar(vs.length))], esel: [] });
  }
  /** what closing the selection into a triangle would do, or why it cannot (null: not a selection Close is for) */
  closing(): { ops: GeoOp[]; over: boolean; note?: string } | { why: string } | null {
    const s = this.s, o = this.obj(s.active);
    if (!o) return null;
    const T = topoOf(o), r = this.resolve(T), corners = new Set(this.pathVerts(T, r)).size;
    if (s.esel.length === 2 && !s.vsel.length) return r.es.length === 2 ? closeTriangle(T, r.es[0], r.es[1], this.stage.eyeIn(o.key)) : { why: 'Select two edges that meet' };
    if (corners !== 3) return null;
    return closeVertices(T, this.pathVerts(T, r), this.stage.eyeIn(o.key));
  }
  closePath(): void {
    const c = this.closing(), o = this.obj(this.s.active);
    if (!o || !c) return;
    if ('ops' in c) addOps(o.key, c.ops, `${o.name}: a triangle closed${c.over ? ' over a face' : ''}`); else this.say(`Not closed: ${c.why.toLowerCase()}`);
  }
  facesOfPath(): void {
    const o = this.obj(this.s.active);
    if (!o) return;
    const T = topoOf(o), r = this.resolve(T);
    this.s.select({ sel: facesOn(T, r.vs, r.es), vsel: [], esel: [] });
    this.s.setTk({ tool: 'select' });
  }

  /** the selection made an object of its own */
  separate(): void {
    const s = this.s;
    if (!s.doc || !s.active || !s.sel.length) return;
    const r = separate(s.doc, s.active, s.sel);
    if (r) s.commit(`${plural(s.sel.length)} made an object: ${r.key}`, r.doc, { active: r.key, osel: [r.key], sel: [] });
  }
  /** the objects selected made one */
  join(): void {
    const s = this.s;
    if (!s.doc || s.osel.length < 2) return;
    const doc = join(s.doc, s.osel);
    if (doc) s.commit(`${s.osel.length} objects joined into ${s.doc.objs[s.osel[0]]?.name}`, doc, { osel: [s.osel[0]], active: s.osel[0], sel: [] });
  }

  setHidden(keys: readonly string[], hidden: boolean): void {
    const s = this.s;
    if (!s.doc) return;
    // (what is shown is the picture's, not an edit: no undo step, nothing to save)
    let doc = s.doc;
    for (const k of keys) doc = withObj(doc, k, (o) => ({ ...o, hidden }));
    const same = (d: Doc | null) => (d === s.doc ? doc : d);
    useModel.setState({ doc, saved: same(s.saved), osel: hidden ? s.osel.filter((k) => !keys.includes(k)) : s.osel });
  }
  rename(key: string, name: string): void {
    const s = this.s, o = this.obj(key), n = name.trim();
    if (!s.doc || !o || !n || n === o.name) return;
    if (s.doc.order.some((k) => k !== key && s.doc!.objs[k].name === n)) { this.say(`Another object is called ${n}`); return; }
    s.commit(`${o.name} renamed ${n}`, withObj(s.doc, key, (x) => ({ ...x, name: n, meshName: x.fresh ? n : x.meshName, touched: true })));
  }

  selectAll(): void {
    const s = this.s, o = this.obj(s.active);
    if (!s.doc) return;
    if (s.tk.tool === 'vsel' && o) { const T = topoOf(o); s.select({ vsel: Array.from({ length: T.nV }, (_, v) => p3(vpos(T, v))).filter((_, v) => T.vEdges[v].length > 0), esel: [], sel: [] }); return; }
    if (s.tk.pick === 'object' || !o) s.select({ osel: s.doc.order.filter((k) => !s.doc!.objs[k].hidden), sel: [], vsel: [], esel: [] });
    else s.select({ sel: allIds(o), osel: [], vsel: [], esel: [] });
  }
  selectNone(): void { this.s.select({ sel: [], osel: [], vsel: [], esel: [] }); }
  invert(): void {
    const s = this.s, o = this.obj(s.active);
    if (!s.doc) return;
    if (s.osel.length || !o) { s.select({ osel: s.doc.order.filter((k) => !s.osel.includes(k) && !s.doc!.objs[k].hidden) }); return; }
    const was = new Set(s.sel);
    s.select({ sel: allIds(o).filter((t) => !was.has(t)) });
  }

  setTool(tool: Tool): void {
    this.cancelDraw();
    this.s.setTk(SHAPES.has(tool) ? { tool, shape: tool as 'rect' | 'circle' | 'poly' } : { tool });
  }
  /** what a drawing tool has in hand let go; true where there was something */
  cancelDraw(): boolean {
    const L = useLive.getState(), had = !!(this.draft || this.loop.length || this.insetFace || this.followFace || this.stroke || L.push || L.chain || (L.measure && !L.measure.b));
    if (this.stroke) { this.stroke = null; this.press = null; this.stage.sculptEnd(); this.apply(); }
    if (this.followFace) { this.followFace = null; this.apply(); }
    this.draft = null; this.insetFace = null; this.painted = null; this.loop = [];
    this.stage.guideLines(null, []);
    live({ chain: null, outline: null, push: null, pushOff: null, inset: null, measure: null, face: null, brush: null, label: '', typed: '', marquee: null });
    return had;
  }

  /** a measurement typed while drawing, made */
  private applyTyped(): void {
    const L = useLive.getState(), x = L.typed.trim(), s = this.s;
    live({ typed: '' });
    // (Enter with nothing typed closes a spline)
    if (!x && this.draft?.tool === 'spline') { this.finishShape(null); return; }
    if (this.draft && this.draft.tool !== 'rect' && /^\d+s$/.test(x)) {
      const round = this.draft.tool !== 'poly', n = Math.min(round ? 96 : 32, Math.max(3, parseInt(x, 10)));
      s.setTk(round ? { segs: n } : { sides: n });
      return;
    }
    const nums = x.split(',').map(typedLength).filter((v): v is number => v !== null);
    if (!nums.length) return;
    if (this.draft) this.finishShape(L.pointer, nums.map(Math.abs));
    else if (L.push) this.finishPush(L.pointer, nums[0]);
    else if (this.insetFace) this.finishInset(L.pointer, nums[0]);
  }
  /** whether a tool has something in hand that takes typed figures */
  get typing(): boolean { return !!(this.draft || this.insetFace || useLive.getState().push); }

  /** a key: true where it was taken */
  key(e: KeyboardEvent): boolean {
    const s = this.s, k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, L = useLive.getState();
    this.held = mod;
    if (!s.doc) return false;
    // figures typed while a shape, a push or an inset is in hand
    if (this.typing && !mod) {
      if (/^[\d.,\-]$/.test(e.key) || (/^[smc]$/.test(k) && /\d$/.test(L.typed))) { live({ typed: L.typed + e.key }); return true; }
      if (e.key === 'Backspace' && L.typed) { live({ typed: L.typed.slice(0, -1) }); return true; }
      if (e.key === 'Enter') { this.applyTyped(); return true; }
    }
    if (e.key === 'Enter' && this.loop.length >= 3) { this.closeLoop(); return true; }
    if (e.key === 'Escape') {
      if (this.cancelDraw()) return true;
      if (s.sel.length || s.osel.length || s.vsel.length || s.esel.length) { this.selectNone(); return true; }
      if (s.tk.tool !== 'select') { this.setTool('select'); return true; }
      return false;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { this.del(); return true; }
    if (mod) {
      if (k === 'z') { if (e.shiftKey) s.redo(); else s.undo(); return true; }
      if (k === 'y') { s.redo(); return true; }
      if (k === 'a') { this.selectAll(); return true; }
      if (k === 'd') { this.duplicate(); return true; }
      if (k === 'g') { this.separate(); return true; }
      if (k === 'j') { this.join(); return true; }
      if (k === 'i') { this.invert(); return true; }
      return false;
    }
    if (e.altKey) return false;
    if (this.flyKeys && (k === 'w' || k === 'a' || k === 'd' || k === 'x' || k === ' ')) return false;
    const pick = PICKS[Number(e.key) - 1];
    if (pick) { s.setTk({ pick, tool: 'select' }); this.cancelDraw(); if (pick === 'object' && s.active && !s.osel.length && s.sel.length) s.select({ osel: [s.active], sel: [] }); return true; }
    if (k === 'v') { if (s.tk.tool === 'select') s.setTk({ pick: PICKS[(PICKS.indexOf(s.tk.pick) + 1) % PICKS.length] }); else this.setTool('select'); return true; }
    if (e.shiftKey) {
      // (Shift and a letter: the shapes beyond the first, and each brush)
      const shape: Record<string, Tool> = { r: 'rect', a: 'arc', s: 'spline' };
      if (shape[k]) { this.setTool(shape[k]); return true; }
      const brush = BRUSHES.find((b) => b.key === k);
      if (brush) { this.cancelDraw(); s.setTk({ brush: brush.id, tool: 'sculpt' }); return true; }
    }
    // (a tool's key again: the next of its kind)
    if (k === 'g' && s.tk.tool === 'add' && !this.flyKeys) { s.setTk({ prim: PRIMITIVES[(PRIMITIVES.findIndex((p) => p.id === s.tk.prim) + 1) % PRIMITIVES.length].id }); return true; }
    if (k === 'q' && s.tk.tool === 'sculpt') { s.setTk({ brush: BRUSHES[(BRUSHES.findIndex((b) => b.id === s.tk.brush) + 1) % BRUSHES.length].id }); return true; }
    if (e.key === '/') { s.setTk({ alone: !s.tk.alone }); return true; }
    const tool = TOOL_KEYS[k];
    if (tool) { this.setTool(tool); return true; }
    if (k === 'x') { s.setTk({ through: !s.tk.through }); return true; }
    if (k === 'w') { s.setTk({ wire: !s.tk.wire }); return true; }
    if (k === 'f') { this.onFrame?.(); return true; }
    if ((e.key === '[' || e.key === ']') && s.tk.tool === 'sculpt') { s.setTk({ radius: Math.min(50, Math.max(0.02, +(s.tk.radius * (e.key === ']' ? 1.25 : 0.8)).toPrecision(3))) }); return true; }
    if (k === 'tab') { if (s.tk.tool === 'slice') { sliceAxis = ((sliceAxis + 1) % 3) as 0 | 1 | 2; live({ tick: L.tick + 1 }); return true; } return false; }
    return false;
  }
}

/** the way a slice cuts: 1 level (the plane faces up), 0 across east to west, 2 across north to south */
export let sliceAxis: 0 | 1 | 2 = 1;
export const setSliceAxis = (a: 0 | 1 | 2): void => { sliceAxis = a; live({ tick: useLive.getState().tick + 1 }); };
export const SLICE_NAMES = ['Upright, facing east', 'Level', 'Upright, facing north'];

export const TOOL_KEYS: Record<string, Tool> = { m: 'move', r: 'rotate', s: 'scale', a: 'vsel', l: 'line', c: 'circle', n: 'poly', p: 'push', i: 'inset', k: 'slice', t: 'measure', b: 'paint', e: 'erase', o: 'orbit', h: 'pan', g: 'add', u: 'follow', q: 'sculpt', z: 'zoom', j: 'align', y: 'remesh' };
