// The model editor's tools at work: what a press, a drag, a key does to the document, for the window and for the game
// alike (each hands its pointer here in the picture's own pixels; the camera is each one's own). The car editor's tools
// as they are there (src/editor/ui/VehiclesLibrary.tsx: Select with its picks, the gizmo, Vertices and Edges, Line, the
// shapes, Push/Pull, on src/editor/carTopo.ts and carShapes.ts), and those a building wants besides: objects picked
// whole, a face moved with what joins it, Inset, Slice, Measure, the paint bucket, the eraser, primitives, mirror,
// duplicate, separate and join.
import * as THREE from 'three';
import { create } from 'zustand';
import { OP, type GeoOp, type MeshArrays, type Ref } from '../carMesh';
import { boundaryLoops, closeTriangle, closeVertices, collapse, connect, coplanar, deleteEdges, edgeThrough, edgesOn, facesOn, refAt, splitEdgeAt, vpos, type Topo } from '../carTopo';
import { imprint, normalOf, planeOf, polygon, pushPull, rayPlane, rectangle, rimOf, standing, toPlane, type Plane } from '../carShapes';
import { gizmoMode } from '../gizmo';
import { addObj, addOps, allIds, drawOf, freeName, freshObj, lookOp, meshOf, simulate, slotAt, slotOf, topoOf, useModel, withObj, withOps, type Doc, type Obj, type P3, type Pick, type Tool, type ToolSettings } from './doc';
import { labelOf, lookOf } from './looks';
import { boxOf, vertsOfIds, moveOps, flatFace, shapeCorners, mergeFlatOps, chainOf, duplicateObj, duplicateOps, followOps, insetOps, insetRing, join, offsetOutOps, mirrorOps, moved as movedArrays, primitive, separate, sliceOps, PRIMITIVES } from './ops';
import { applyRemesh, loadTargets } from './remesh';
import { BRUSHES, Stroke } from './sculpt';
import { Blender, type ModalMark } from './blender';
import { Cage, type CageKind, type CageShape } from './cage';
import { groupOf, isGroup, layerBelow, layerName, layersOfSel, makeGroup, moveLayers, objsOf, renameGroup, shutGroup, sitOf, sitOn, ungroup } from './layers';
import { NEW_KEY, type GizmoDone, type GizmoTarget, type ModelStage, type Snap, type Surface } from './stage';
import { cutOps, rideRun, runsOf, surfOf, type Run } from './knife';
import { bevelOps, BEVEL_NAMES, type BevelOpts } from './bevel';
import { hostNow } from './hosted';
import { feelSnap } from '../../platform/haptics';

export type Pt = { x: number; y: number };
export interface Mods { add: boolean; alt: boolean; shift: boolean }
const rows = (m: THREE.Matrix4): number[] => { const e = m.elements; return [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]; };

export const SHAPES = new Set<Tool>(['rect', 'circle', 'poly', 'arc', 'spline']);
/** tools whose press is a click and whose drag draws (the camera stays) */
export const DRAWS = new Set<Tool>(['line', 'rect', 'circle', 'poly', 'arc', 'spline', 'push', 'inset', 'measure', 'slice', 'add', 'paint', 'erase', 'follow', 'sculpt', 'align']);
/** tools that show the edges of the object worked in */
const EDGE_TOOLS = new Set<Tool>(['vsel', 'line', 'rect', 'circle', 'poly', 'arc', 'spline', 'push', 'inset', 'erase', 'slice', 'measure', 'follow']);
export const PICKS: readonly Pick[] = ['object', 'face', 'triangle', 'joined', 'material'];
/** Photoshop's Skew and Distort: a frame on the selection (src/editor/model/cage.ts) */
export const CAGES: ReadonlySet<Tool> = new Set<Tool>(['skew', 'distort']);
/** what Select vertices and edges (A) takes, in the order of its keys 1 to 3 */
export const PATHS: readonly ToolSettings['path'][] = ['both', 'verts', 'edges'];
const SHAPE_NAMES: Partial<Record<Tool, string>> = { rect: 'rectangle', circle: 'ellipse', poly: 'polygon', arc: 'arc', spline: 'spline' };

/** a length as the bars show it: metres to the millimetre, without noughts at the end */
export const metres = (v: number): string => `${+v.toFixed(3)} m`;

/** a shape in hand. `key` NEW_KEY: on open ground, a new object's. `more`: an arc's far end; a spline's points after its first */
interface Draft { tool: Tool; key: string; P: Plane; a: THREE.Vector3; from: number; region: number[]; of: Topo | null; more: THREE.Vector3[] }
export interface PushFace { key: string; of: Topo; tris: number[]; n: THREE.Vector3; at: THREE.Vector3; rim: [THREE.Vector3, THREE.Vector3][]; free: boolean; from: number; sel: boolean; t0: number; p0: Pt }
interface InsetFace { key: string; of: Topo; tris: number[]; P: Plane; rim: [THREE.Vector3, THREE.Vector3][] }
/** what a point the Line tool takes is on: an end, a middle or a point of an edge or a line; a face; an axis through the
 *  line's start; the air (the plane through the start facing the eye); the ground */
export type PenKind = 'end' | 'mid' | 'edge' | 'face' | 'axis' | 'air' | 'ground';
/** a point the Line tool takes (Kobina, 30 Nov 2026: "draw arbitrary lines that can be later connected to make triangle
 *  like in sketchup"): the model's frame; `key` the object it is on (null: on none), `snap` its vertex or edge or line
 *  there, `surf` its face there, `axis` the axis kept to */
interface Pen { key: string | null; pos: THREE.Vector3; kind: PenKind; snap?: Snap; surf?: Surface; axis?: number }
/** an object of lines alone has no triangles */
const NO_TRIS = (): MeshArrays => ({ pos: new Float32Array(0), nrm: new Int8Array(0), col: new Uint8Array(0), pm: new Uint8Array(0), uv: null, idx: new Uint32Array(0) });
const AXIS_NAME = ['red', 'blue', 'green'];
/** the axis lock's ways, by axis */
const LOCK_NAME = ['east-west', 'up and down', 'north-south'];
const PEN_TIP: Record<PenKind, string> = { end: '', mid: '', edge: '', face: 'On Face', axis: '', air: 'In the air', ground: 'On the ground' };

/** what the tools show over the picture while they work (the window draws it; nothing of the document) */
export interface Live {
  pointer: Pt | null;
  hover: Snap | null;
  chain: Snap | null;
  /** a shape in hand: its outline as it would be made, its first point */
  outline: { key: string; pts: THREE.Vector3[]; first: THREE.Vector3 } | null;
  push: PushFace | null; pushOff: THREE.Vector3 | null;
  inset: { key: string; pts: THREE.Vector3[] } | null;
  /** edges offset over an object's surface (the Offset tool with edges selected): the copies as they would drop */
  ride: { key: string; segs: [THREE.Vector3, THREE.Vector3][] } | null;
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
  /** a move from the Blender keys in hand (G, R, S): its middle, its words, the proportional reach in pixels */
  modal: ModalMark | null;
  /** Alt held with Move or Turn: the pointer takes vertices and edges, as Select vertices and edges (A) does */
  points: boolean;
  /** Skew's or Distort's box round the selection (src/editor/model/cage.ts) */
  cage: CageShape | null;
  /** the Line tool's line in hand: from its start (null: none yet) to the point the pointer takes, what that point is
   *  on, the axis it keeps to (-1: none), and its words */
  pen: { a: { key: string; pos: THREE.Vector3 } | null; b: { key: string; pos: THREE.Vector3 }; kind: PenKind; axis: number; tip: string } | null;
  /** bumped when the camera moves, so the marks are drawn again */
  tick: number;
}
const LIVE0: Live = { pointer: null, hover: null, chain: null, outline: null, push: null, pushOff: null, inset: null, ride: null, measure: null, face: null, marquee: null, brush: null, modal: null, points: false, cage: null, pen: null, label: '', typed: '', working: '', tick: 0 };
export const useLive = create<Live>(() => ({ ...LIVE0 }));
const live = (p: Partial<Live>) => useLive.setState(p);
// (felt under the finger as what is being drawn or measured comes to a corner, a middle or an edge; not while the pointer only passes over them)
const lined = feelSnap();
useLive.subscribe((s, was) => {
  if (s.hover === was.hover && s.pen === was.pen) return;
  const h = s.hover, going = s.pen?.a || s.chain || s.outline || s.measure;
  lined(!going || !h ? null : h.kind === 'vertex' ? `${h.key} v${h.v}` : `${h.key} e${h.e}${h.mid ? ' mid' : ''}`);
});

const p3 = (v: THREE.Vector3): P3 => [v.x, v.y, v.z];
const same3 = (a: P3, b: P3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 6e-5;
const sameE = (a: [P3, P3], b: [P3, P3]) => (same3(a[0], b[0]) && same3(a[1], b[1])) || (same3(a[0], b[1]) && same3(a[1], b[0]));
const MAC_KEY = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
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
  private press: { q: Pt; mods: Mods; draw: boolean; began: boolean; t: number; points?: boolean; cage?: boolean } | null = null;
  /** Alt held with Move, Turn or Stretch (Kobina, 30 Nov 2026: "just like hovering over edges and vertices with the
   *  select vertices and edges tool (A) highlights them and makes them available for selection, the move tool, should be
   *  able to do same when holding down the alt key so that I can both select and move with just the move tool"): the
   *  vertices and edges shown and taken as A's are (its Both, Vertices or Edges), the gizmo standing aside while it is */
  private points = false;
  private draft: Draft | null = null;
  private insetFace: InsetFace | null = null;
  /** edges offset over the surface in hand: the object, its topology then, the runs of edges, where the press was, Alt held */
  private ride: { key: string; of: Topo; runs: Run[]; at: THREE.Vector3 | null; alt: boolean; d: number } | null = null;
  private painted: { key: string; ops: GeoOp[]; mats: readonly string[] | null; faces: Set<number>; ids: Set<number> } | null = null;
  private held = false;
  /** the Line tool's line in hand: its start (it goes on from each point taken, until a face is made, Esc or a double click) */
  private pen: Pen | null = null;
  /** how far Push/Pull went last (a double click on a face goes as far again) */
  private lastPush = 0;
  private lastShape: { before: Doc; after: Doc; dr: Draft; base: THREE.Vector3[]; label: string; corner: string; r: number } | null = null;
  /** edges being rounded with the pointer (⌘B): the document before, the runs (how far the pointer is from them), the
   *  edges by place, how far back now, a picture of it waiting for the next frame */
  private bev: { key: string; before: Doc; runs: Run[]; esel: [P3, P3][]; w: number; pending: boolean } | null = null;
  /** the edges rounded last: their settings can still change it (the same undo step) */
  private lastBevel: { before: Doc; after: Doc; key: string; esel: [P3, P3][]; opt: BevelOpts } | null = null;
  private reshaping = false;
  private followFace: { key: string; of: Topo; tris: number[] } | null = null;
  private stroke: { s: Stroke; key: string; kind: string; last: THREE.Vector3; at0: THREE.Vector3; plane: THREE.Plane; invert: boolean; sym: { axis: 0 | 2; at: number } | null } | null = null;
  private unsub: () => void;
  /** ask the window to frame the camera on the selection */
  onFrame: (() => void) | null = null;
  /** in the game's view: W, A, D, X and Space fly the camera there, so they are not tools' keys (their buttons are) */
  flyKeys = false;
  /** the camera along an axis, or home (the window's studio) */
  onLook: ((key: 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-' | 'home') => void) | null = null;
  /** Blender's keys (src/editor/model/blender.ts): G, R, S with axis locks, proportional editing, E, F, M and the rest */
  readonly blender: Blender;
  readonly cage: Cage;

  constructor(readonly stage: ModelStage) {
    this.blender = new Blender({
      stage, gizmoTarget: () => this.gizmoTarget(), selVerts: (o) => this.selVerts(o), apply: () => this.apply(), say: (x) => this.say(x),
      live: (p) => live(p), del: () => this.del(), duplicate: () => this.duplicate(), selectAll: () => this.selectAll(), selectNone: () => this.selectNone(),
      invert: () => this.invert(), separate: () => this.separate(), join: () => this.join(), setHidden: (k, h) => this.setHidden(k, h),
      setTool: (t) => this.setTool(t), mirror: (a, c) => this.mirror(a, c), linkedAt: (q) => this.linkedAt(q), pointer: () => useLive.getState().pointer,
      look: (k) => this.onLook?.(k), frame: () => this.onFrame?.(),
    });
    this.cage = new Cage({ stage, target: () => this.gizmoTarget(), say: (x) => this.say(x), apply: () => this.apply(), live: (c) => this.showCage(c) });
    stage.onGizmo = (d) => this.gizmoDone(d);
    stage.onStale = () => this.apply();
    this.unsub = useModel.subscribe(() => this.apply());
    this.apply();
  }
  dispose(): void { if (this.bev) { useModel.setState({ doc: this.bev.before }); this.bev = null; } this.cage.end(false); this.blender.cancel(true); this.unsub(); this.stage.onGizmo = null; this.stage.onStale = null; useLive.setState({ ...LIVE0 }); }

  private get s() { return useModel.getState(); }
  private obj(key: string | null): Obj | null { return key ? this.s.doc?.objs[key] ?? null : null; }
  private say(x: string): void { this.s.say(x); }

  // ---- the picture kept up with the document

  /** the picture, the marks and the gizmo brought up to the store */
  apply(): void {
    // (a move from the keys in hand holds the picture as it has it: it is brought up as the move is kept or put back)
    if (this.blender?.active) return;
    this.reshape();
    this.rebevel();
    const s = this.s, st = this.stage, t = s.tk;
    st.active = s.active;
    st.view = t.view; st.wire = t.wire; st.through = t.through; st.alone = t.alone;
    st.fade = s.fade; st.worldFade = t.worldFade;
    st.setLock(t.lock);
    // (a selection of other things: Turn about its own middle again, the rotation origin let go)
    const sig = `${s.active}|${s.osel.join()}|${s.sel.length}|${s.sel[0]}|${s.vsel.length}|${s.esel.length}`;
    if (sig !== this.selSig) { this.selSig = sig; st.setRotOrigin(null); }
    if (this.points && !Session.picksPoints(t.tool)) { this.points = false; live({ points: false }); }
    st.showEdges = t.wire || EDGE_TOOLS.has(t.tool) || this.points;
    st.showDots = t.tool === 'vsel' || this.points;
    st.gizmo.translationSnap = t.grid > 0 ? t.grid : null;
    st.gizmo.rotationSnap = t.grid > 0 ? Math.PI / 12 : null;
    st.sync(s.doc, s.sel, s.osel);
    const o = this.obj(s.active);
    if (o && !o.inst && (s.vsel.length || s.esel.length)) { const r = this.resolve(topoOf(o)); st.markPath(r.vs, r.es); } else st.markPath([], []);
    this.refreshGizmo();
    if (this.points) st.holdGizmo();
    // (Skew's and Distort's box round the selection as it is now; held as it is while a drag is in hand)
    if (!this.cage.active) {
      const c = CAGES.has(t.tool) ? this.cage.shapeOf(t.tool as CageKind, this.gizmoTarget()) : null, was = useLive.getState().cage;
      if (c || was) this.showCage(c ? { ...c, hot: was?.kind === c.kind ? was.hot : null } : null);
    }
  }

  /** Skew's or Distort's box, in the marks and drawn */
  private showCage(c: CageShape | null): void { live({ cage: c }); this.stage.cageShow(c); }
  /** the tools Alt turns to vertices and edges: Move and Turn (Stretch's Alt stretches from the middle) */
  private selSig = '';
  /** the axis lock turned on (`a`), or off where it is on that axis already (Alt+X, Y, Z; Alt-click on the view gizmo) */
  toggleLock(a: 0 | 1 | 2): void {
    const s = this.s, on = s.tk.lock === a ? null : a;
    s.setTk({ lock: on });
    this.say(on === null ? 'Axis lock off' : `Locked to ${'XYZ'[on]} (${LOCK_NAME[on]}): Move, Turn, Stretch, the keys' moves, the Line tool and the rotation origin keep to it · Alt+${'XYZ'[on]} again lets go`);
    if (this.pen && this.s.tk.tool === 'line') { const q = useLive.getState().pointer; if (q) this.penHover(q); }
  }
  private static picksPoints(tool: Tool): boolean { return tool === 'move' || tool === 'rotate'; }
  /** the tools whose click selects as Select's does (its picks, 1 to 5) and whose drag turns the view */
  private static clicks(tool: Tool): boolean { return tool === 'select' || !!gizmoMode(tool) || CAGES.has(tool); }
  /** Alt held or let go (a key, or the pointer's own word for it): the vertices and edges shown, or put away */
  private setPoints(on: boolean): void {
    on = on && Session.picksPoints(this.s.tk.tool) && !this.blender.active && !this.stage.dragging;
    if (on === this.points) return;
    this.points = on;
    live({ points: on, ...(on ? {} : { hover: null }) });
    this.apply();
    const q = useLive.getState().pointer;
    if (on && q) this.hover(q);
  }
  /** a key let go */
  keyUp(e: KeyboardEvent): void {
    if (e.key === 'Alt') { this.setPoints(false); this.stage.setFromMiddle(false); if (this.cage.active) this.cage.move(null, { alt: false, shift: e.shiftKey }); }
    if (e.key === 'Shift' && this.cage.active) this.cage.move(null, { alt: e.altKey, shift: false });
    this.blender.keyUp(e);
  }

  private refreshGizmo(): void {
    const s = this.s, mode = gizmoMode(s.tk.tool), st = this.stage;
    if (!mode || !s.doc) { st.attach(null, null); return; }
    st.attach(mode, this.gizmoTarget());
  }
  /** the selection as the gizmo (and the Blender keys' moves) take it: whole objects, vertices, or triangles */
  gizmoTarget(): GizmoTarget | null {
    const s = this.s, o = this.obj(s.active);
    if (!s.doc) return null;
    if (s.osel.length) { const keys = s.osel.filter((k) => !s.doc!.objs[k]?.inst); return keys.length ? { kind: 'objects', keys } : null; }
    if (o && !o.inst && (s.vsel.length || s.esel.length)) { const T = topoOf(o), r = this.resolve(T), verts = this.pathVerts(T, r); return verts.length ? { kind: 'verts', key: o.key, verts } : null; }
    if (o && !o.inst && s.sel.length) return { kind: 'ids', key: o.key, ids: s.sel, apart: s.tk.apart };
    return null;
  }
  /** the welded vertices of the selection in object `o` (its vertices and edges, else its triangles') */
  selVerts(o: Obj): number[] {
    const s = this.s;
    if (s.active !== o.key) return [];
    const T = topoOf(o);
    if (s.vsel.length || s.esel.length) return this.pathVerts(T, this.resolve(T));
    return s.sel.length ? vertsOfIds(o, s.sel) : [];
  }
  /** everything joined to what is under the pointer, selected (Blender's L) */
  linkedAt(q: Pt): boolean {
    const surf = this.stage.surfaceAt(q.x, q.y, 6), o = surf ? this.obj(surf.key) : null, s = this.s;
    if (!surf || !o || o.inst) return false;
    const m = meshOf(o), ks = joined(o, surf.k);
    if (s.tk.tool === 'vsel') {
      const T = topoOf(o), vs = new Set<number>();
      for (const k of ks) for (let c = 0; c < 3; c++) vs.add(T.vOf[k * 3 + c]);
      const add = s.active === o.key;
      s.select({ active: o.key, vsel: [...(add ? s.vsel : []), ...[...vs].map((v) => p3(vpos(T, v)))], esel: add ? s.esel : [], sel: [], osel: [] });
    } else {
      const add = s.active === o.key ? s.sel : [];
      s.select({ active: o.key, sel: [...new Set([...add, ...ks.map((k) => m.id[k])])], osel: [], vsel: [], esel: [] });
    }
    this.say(`${o.name}: everything joined to it selected`);
    return true;
  }

  private gizmoDone(d: GizmoDone): void {
    const s = this.s;
    if (!s.doc) return;
    const how = this.blender.how ?? (s.tk.tool === 'rotate' ? 'turned' : s.tk.tool === 'scale' ? 'stretched' : 'moved');
    if (d.kind === 'objects') {
      let doc = s.doc;
      for (const k of d.keys) {
        const m = this.stage.inModel(k, d.m);
        // (its lines of the editor's own with it: a move of triangles leaves them where they were)
        const lines = (o: Obj): GeoOp[] => { const pts = meshOf(o).loose.filter((L) => L.alive).flatMap((L) => [...L.a, ...L.b]); return pts.length ? [{ op: OP.VMOVE, ids: [], corners: [], m: rows(m), pts }] : []; };
        doc = withObj(doc, k, (o) => withOps(o, [{ op: OP.MOVE, ids: allIds(o), m: rows(m) }, ...lines(o), ...(m.determinant() < 0 ? [{ op: OP.TURN, ids: allIds(o) }] : [])]));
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
    // (and the ends of lines there, those in the air on no corner)
    const pts = [...s.vsel.flat(), ...s.esel.flatMap(([a, b]) => [...a, ...b])];
    addOps(d.key, [{ op: OP.VMOVE, ids: [], corners: d.corners, m: rows(d.m), ...(pts.length ? { pts } : {}) }], `Vertices ${how}`, { vsel: s.vsel.map(mv), esel: s.esel.map(([a, b]) => [mv(a), mv(b)] as [P3, P3]) });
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
    return t.tool === 'vsel' || this.points ? { verts: t.path !== 'edges', edges: t.path !== 'verts', mid: false, loose: true }
      : t.tool === 'erase' ? { verts: true, edges: true, mid: false, loose: true } : { verts: true, edges: true, mid: true, loose: false };
  }

  /** the object a tool at `q` works in: the one under the pointer (made the one worked in), else the one worked in */
  private objectAt(q: Pt, r = 12): { key: string; surf: Surface | null } | null {
    const surf = this.stage.surfaceAt(q.x, q.y, r), s = this.s;
    const key = surf?.key ?? s.active;
    // (the one worked in, locked: a tool does not work in it)
    if (!key || !this.obj(key) || this.obj(key)!.inst || this.obj(key)!.locked) return null;
    if (key !== s.active) s.select({ active: key, sel: [], vsel: [], esel: [], osel: [] });
    return { key, surf };
  }

  // ---- the pointer

  /** a left press at `q`. 'take': a tool has it (its moves and its release come here); 'gizmo': the gizmo's own drag;
   *  'camera': the drag turns the camera, and a press let go without one is a click (`click`); 'nav': a camera tool's */
  down(q: Pt, mods: Mods): 'take' | 'gizmo' | 'camera' | 'nav' {
    const tool = this.s.tk.tool;
    // (a move from the keys in hand: a click keeps it)
    if (this.blender.active) { this.blender.move(q); this.blender.confirm(); return 'take'; }
    // (edges being rounded with the pointer: a click keeps it)
    if (this.bev) { this.bevelMove(q); this.finishBevel(true); return 'take'; }
    this.held = mods.add;
    // (Alt with Move or Turn: a click takes a vertex or an edge, a drag a box of them, as A's do; with Stretch, the
    // stretch from the middle)
    if (Session.picksPoints(tool)) this.setPoints(mods.alt);
    this.stage.setFromMiddle(mods.alt);
    // (Skew, Distort: a press on a corner or a face of the box takes it; elsewhere, as Move's)
    if (CAGES.has(tool)) {
      const c = useLive.getState().cage, hd = c ? this.cage.handleAt(q, c) : null;
      if (c && hd && this.cage.begin(hd, q, c, mods)) { this.press = { q, mods, draw: false, began: true, t: performance.now(), cage: true }; return 'take'; }
      return 'camera';
    }
    if (this.points) { this.press = { q, mods, draw: false, began: false, t: performance.now(), points: true }; return 'take'; }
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
    if (this.blender.move(q)) { live({ pointer: q }); return; }
    if (this.bev) { live({ pointer: q }); this.bevelMove(q); return; }
    const p = this.press, tool = this.s.tk.tool;
    live({ pointer: q });
    if (p?.cage) { this.cage.move(q, mods); return; }
    if (this.stage.dragging) { this.stage.setFromMiddle(mods.alt); return; }
    if (!p && Session.picksPoints(tool)) this.setPoints(mods.alt);
    if (p && !p.draw && Math.hypot(q.x - p.q.x, q.y - p.q.y) > 4) { live({ marquee: [p.q.x, p.q.y, q.x, q.y] }); return; }
    if (p && tool === 'paint') { this.paintAt(q, false); return; }
    if (tool === 'sculpt' && this.stroke) { this.sculptMove(q); return; }
    // (the eraser with Shift held: whatever it passes over, the button down or not)
    if (tool === 'erase') { if (mods.shift) { this.eraseSweep(q); return; } this.sweep = null; }
    if (this.ride) this.ride.alt = mods.alt;
    this.hover(q);
  }

  up(q: Pt, mods: Mods): void {
    const p = this.press, mq = useLive.getState().marquee;
    this.press = null;
    this.held = mods.add;
    if (!p) return;
    if (p.cage) { this.cage.move(q, mods); this.cage.end(true); return; }
    // (Alt is what took the vertices: with it, Shift or Ctrl (⌘) adds one, or takes it out if it was in)
    const pm: Mods = p.points ? { add: p.mods.add || p.mods.shift, alt: false, shift: false } : p.mods;
    if (mq) { live({ marquee: null }); this.boxSelect(mq, pm, p.points); return; }
    if (this.painted) { this.endPaint(); return; }
    if (this.stroke) { this.sculptEnd(); return; }
    if (!p.draw) { if (this.s.tk.tool === 'vsel' || p.points) this.clickPath(q, pm); else this.clickSelect(q, p.mods); return; }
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
    if (s.tk.tool === 'line' && this.pen) { this.endPen(); return true; }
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
    if (CAGES.has(tool)) {
      const c = useLive.getState().cage, hot = c ? this.cage.handleAt(q, c) : null;
      if (c && hot !== c.hot) this.showCage({ ...c, hot });
      return;
    }
    if (tool === 'line') { this.penHover(q); return; }
    if (this.points || tool === 'vsel' || tool === 'erase' || tool === 'measure' || tool === 'slice' || tool === 'align' || SHAPES.has(tool)) {
      const key = this.draft?.key ?? useLive.getState().chain?.key ?? useLive.getState().measure?.key ?? st.surfaceAt(q.x, q.y, 10)?.key ?? this.s.active;
      let sn = key && this.obj(key) ? st.snap(q.x, q.y, key, this.snapWant()) : null;
      // (lines drawn in the air are on no triangle under the pointer: taken from wherever they are)
      if ((this.points || tool === 'vsel' || tool === 'erase') && sn?.kind !== 'vertex') sn = st.wireSnap(q.x, q.y, false) ?? sn;
      live({ hover: sn });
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
      if (this.ride) { this.rideShow(q); return; }
      if (this.rideReady()) { live({ face: null, label: 'press, then move: the edges offset over the surface' }); return; }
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
    if (!surf || !o) {
      // (an object's lines in the air, under the pointer: the object, whole)
      const w = this.stage.wireSnap(q.x, q.y, false), wo = w ? this.obj(w.key) : null;
      if (wo) { const osel = this.combine(s.osel, [wo.key], mods); s.select({ osel, active: osel.includes(wo.key) ? wo.key : osel[osel.length - 1] ?? s.active, sel: [], vsel: [], esel: [] }); return; }
      if (!mods.add && !mods.alt) s.select({ sel: [], osel: [], vsel: [], esel: [] });
      return;
    }
    if (s.tk.pick === 'object' || o.inst) {
      // (an object of a group (src/editor/model/layers.ts): the whole group; again, with the group taken whole, that one
      // alone)
      const g = s.doc ? groupOf(s.doc, o.key) : null, ms = g && s.doc ? objsOf(s.doc, g.key).filter((k) => k === o.key || !s.doc!.objs[k].locked) : [o.key];
      const whole = !!g && ms.length === s.osel.length && ms.every((k) => s.osel.includes(k)), alone = s.osel.length === 1 && s.osel[0] === o.key;
      const osel = this.combine(s.osel, g && !whole && !alone ? ms : [o.key], mods);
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

  private boxSelect(rect: [number, number, number, number], mods: Mods, points = false): void {
    const s = this.s, st = this.stage;
    if (s.tk.tool === 'vsel' || points) {
      const a = this.obj(s.active), o = a && !a.locked ? a : this.obj(st.under(0, 0, 0, rect)[0]?.key ?? null);
      if (!o || o.inst || o.locked) return;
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
    // (the object of the vertex or edge shown under the pointer, where one is: what is shown is what is taken, not a
    // piece beside it that the wider look round the pointer finds first)
    const h = useLive.getState().hover, ho = h ? this.obj(h.key) : null;
    if (ho && !ho.inst && ho.key !== this.s.active) this.s.select({ active: ho.key, sel: [], vsel: [], esel: [], osel: [] });
    const s = this.s, at = ho && !ho.inst ? { key: ho.key } : this.objectAt(q), o = at ? this.obj(at.key) : null;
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
    if (tool === 'inset') {
      if (this.ride) { this.finishRide(q); return false; }
      if (!this.insetFace) return pressed && (this.rideReady() ? this.startRide(q) : this.startInset(q));
      this.finishInset(q);
      return false;
    }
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

  // ---- the Line tool (SketchUp's): lines from any point to any point, a face where they close a flat loop

  /** the point the Line tool takes at `q`, from the line's start `from` (SketchUp's inferences): an end, a middle or a
   *  point of an edge of the object under the pointer or of any object's lines; else a point of the face under it; else,
   *  from a start, along an axis through it (within 8 px of it), or in the air (the plane through the start facing the
   *  eye; the ground from a point on it); else the ground */
  private penAt(q: Pt, from: Pen | null): Pen | null {
    const st = this.stage, want = { verts: true, edges: true, mid: true, loose: true };
    // (the axis lock: the next point is on that axis through the last, where the pointer, or a point it snaps to, comes
    // nearest it, as SketchUp's arrow keys hold an inference)
    const lock = this.s.tk.lock;
    if (from && lock !== null) {
      const k = from.key ?? NEW_KEY, d = new THREE.Vector3().setComponent(lock, 1), g = this.s.tk.grid;
      const near = st.surfaceAt(q.x, q.y, 10), sn = near ? st.snap(q.x, q.y, near.key, want) : st.wireSnap(q.x, q.y);
      let t = sn && sn.key === k ? sn.pos.clone().sub(from.pos).dot(d) : axisT(from.pos, d, st.rayIn(q.x, q.y, k, from.pos));
      if (!Number.isFinite(t)) return null;
      if (g > 0) t = Math.round(t / g) * g;
      return { key: null, pos: from.pos.clone().addScaledVector(d, t), kind: 'axis', axis: lock };
    }
    const near = st.surfaceAt(q.x, q.y, 10), no = near ? this.obj(near.key) : null;
    const own = near && no && !no.inst ? st.snap(q.x, q.y, near.key, want) : null;
    const sn = own?.kind === 'vertex' ? own : st.wireSnap(q.x, q.y) ?? own;
    if (sn) return { key: sn.key, pos: sn.pos.clone(), kind: sn.kind === 'vertex' ? 'end' : sn.mid ? 'mid' : 'edge', snap: sn };
    const f = st.surfaceAt(q.x, q.y, 0), fo = f ? this.obj(f.key) : null;
    if (f && fo && !fo.inst) return { key: f.key, pos: f.at.clone(), kind: 'face', surf: f };
    if (from) {
      const ax = this.axisAt(q, from);
      if (ax) return { key: null, pos: ax.pos, kind: 'axis', axis: ax.axis };
      if (Math.abs(from.pos.y) < 1e-4) { const g = this.groundAt(q); if (g) return { key: null, pos: g, kind: 'ground' }; }
      const k = from.key ?? NEW_KEY, ray = st.rayIn(q.x, q.y, k, from.pos), n = st.eyeIn(k, from.pos).sub(from.pos).normalize();
      const den = n.dot(ray.direction), t = Math.abs(den) > 1e-6 ? n.dot(from.pos.clone().sub(ray.origin)) / den : -1;
      return t > 0 ? { key: null, pos: ray.at(t, new THREE.Vector3()), kind: 'air' } : null;
    }
    // (a first point on nothing: the ground, where the pointer meets it near enough; else the plane through the middle of
    // what is drawn facing the eye: a garment's editor looks across at it, not down at a floor)
    const g = this.groundAt(q), mid = this.middle(), eye = st.eyeIn(NEW_KEY);
    if (g && (!mid || g.distanceTo(eye) <= 3 * mid.distanceTo(eye))) return { key: null, pos: g, kind: 'ground' };
    if (!mid) return null;
    const ray = st.rayIn(q.x, q.y, NEW_KEY), n = eye.clone().sub(mid).normalize(), den = n.dot(ray.direction);
    const t = Math.abs(den) > 1e-6 ? n.dot(mid.clone().sub(ray.origin)) / den : -1;
    return t > 0 ? { key: null, pos: ray.at(t, new THREE.Vector3()), kind: 'air' } : null;
  }
  private mid: { doc: Doc; p: THREE.Vector3 | null } | null = null;
  /** the middle of what is drawn, in the model's frame (null: nothing) */
  private middle(): THREE.Vector3 | null {
    const doc = this.s.doc;
    if (!doc) return null;
    if (this.mid?.doc !== doc) {
      const b = this.stage.bounds();
      this.mid = { doc, p: b.isEmpty() ? null : b.getCenter(new THREE.Vector3()).applyMatrix4(this.stage.frameOf(NEW_KEY).invert()) };
    }
    return this.mid.p?.clone() ?? null;
  }
  /** the point along an axis through `from` (x red, y up blue, z green) nearest the pointer, where it is within 8 px of
   *  the axis in the picture (on the grid's steps where there is one) */
  private axisAt(q: Pt, from: Pen): { pos: THREE.Vector3; axis: number } | null {
    const st = this.stage, k = from.key ?? NEW_KEY, a = st.screenOf(k, from.pos), g = this.s.tk.grid;
    if (a.w <= 0 || Math.hypot(q.x - a.x, q.y - a.y) < 10) return null;
    const ray = st.rayIn(q.x, q.y, k, from.pos), reach = st.pixelSize(k, from.pos) * 100;
    let best: { pos: THREE.Vector3; axis: number } | null = null, bd = 8;
    for (let ax = 0; ax < 3; ax++) {
      const d = new THREE.Vector3().setComponent(ax, 1), b = st.screenOf(k, from.pos.clone().addScaledVector(d, reach));
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
      // (an axis pointing at the eye is a point in the picture: no line to keep to)
      if (b.w <= 0 || L < 25) continue;
      const off = Math.abs((q.x - a.x) * dy - (q.y - a.y) * dx) / L;
      if (off >= bd) continue;
      let t = axisT(from.pos, d, ray);
      if (!Number.isFinite(t)) continue;
      if (g > 0) t = Math.round(t / g) * g;
      bd = off;
      best = { pos: from.pos.clone().addScaledVector(d, t), axis: ax };
    }
    return best;
  }
  /** the Line tool's marks for the pointer at `q` */
  private penHover(q: Pt): void {
    const a = this.pen, b = this.penAt(q, a), L = useLive.getState();
    if (!b) { live({ hover: null, pen: null }); return; }
    const len = a ? metres(a.pos.distanceTo(b.pos)) : '';
    const what = b.kind === 'axis' ? `On ${AXIS_NAME[b.axis ?? 0][0].toUpperCase()}${AXIS_NAME[b.axis ?? 0].slice(1)} Axis` : PEN_TIP[b.kind];
    const tip = L.typed ? L.typed : [what, len].filter(Boolean).join(' · ');
    live({ hover: b.snap ?? null, pen: { a: a ? { key: a.key ?? NEW_KEY, pos: a.pos } : null, b: { key: b.key ?? a?.key ?? NEW_KEY, pos: b.pos }, kind: b.kind, axis: b.kind === 'axis' ? b.axis ?? -1 : -1, tip } });
  }
  /** the line in hand let go */
  private endPen(): void {
    this.pen = null;
    live({ pen: null, label: '' });
  }
  private lineClick(q: Pt): void {
    const b = this.penAt(q, this.pen);
    if (!b) return;
    if (!this.pen) { this.pen = b; this.penHover(q); return; }
    this.penTo(b);
    this.penHover(q);
  }
  /** the line in hand drawn to `b`; it goes on from there (SketchUp's), unless a face was made */
  private penTo(b: Pen): void {
    const a = this.pen;
    if (!a) return;
    const r = this.drawLine(a, b);
    if (!r) return;
    this.pen = r.face ? null : { key: r.key, pos: b.pos.clone(), kind: 'end' };
    if (r.face) live({ pen: null });
  }
  /** the point `p` as a point on a triangle of object `o` (null: it is on none of them) */
  private refOn(o: Obj, p: Pen, T: Topo): Ref | null {
    if (p.key !== o.key) return null;
    if (p.snap?.kind === 'vertex') { const v = T.find(p.pos.x, p.pos.y, p.pos.z); return v >= 0 ? refAt(T, v) : null; }
    const f = p.surf, m = meshOf(o);
    if (!f || f.k >= m.idx.length / 3 || m.id[f.k] !== f.id) return null;
    const P = (c: number) => new THREE.Vector3().fromArray(m.pos, m.idx[f.k * 3 + c] * 3), w = new THREE.Vector3();
    if (!new THREE.Triangle(P(0), P(1), P(2)).getBarycoord(f.at, w)) return null;
    return [f.id, w.x, w.y];
  }
  /** a line from `a` to `b` (SketchUp's): in the object either is on (the start's first), else in the line's own object
   *  of lines, made where there is none. Its ends split the edges and lines they are on; between two vertices it is
   *  joined as the car editor's line is (a face where it closes a flat loop, over lines in the air too); else a line of
   *  its own, its ends on the object's triangles (an edge) or at places of their own (a wire). Null: nothing drawn */
  private drawLine(a: Pen, b: Pen): { key: string; face: boolean } | null {
    const s = this.s;
    if (!s.doc || a.pos.distanceToSquared(b.pos) < 1e-10) return null;
    let doc = s.doc, made = '';
    let key = [a.key, b.key].find((k): k is string => !!k && !!doc.objs[k] && !doc.objs[k].inst && !doc.objs[k].locked) ?? null;
    if (!key) {
      key = made = freeName(doc, 'lines');
      doc = addObj(doc, freshObj(key, key, NO_TRIS(), [s.tk.look]));
    }
    const o = doc.objs[key];
    let T = topoOf(o);
    const extra: GeoOp[] = [];
    // (an end on an edge or a line of the object: split there)
    for (const p of [a, b]) {
      const sn = p.snap;
      if (p.key !== key || sn?.kind !== 'edge' || T.find(p.pos.x, p.pos.y, p.pos.z) >= 0) continue;
      const T0 = sn.of, E = T0.edges[sn.e], ends = E ? [vpos(T0, E.a), vpos(T0, E.b)] : [];
      const hit = edgeThrough(T, p.pos, ends.map((x) => T.find(x.x, x.y, x.z)).filter((x) => x >= 0));
      if (!hit) continue;
      const H = T.edges[hit.e];
      if (H.tris.length) extra.push(...splitEdgeAt(T, hit.e, hit.s));
      else {
        const x = vpos(T, H.a), y = vpos(T, H.b), q = p.pos;
        extra.push({ op: OP.UNEDGE, ids: [], drop: [...H.loose] }, { op: OP.WIRE, ids: [], m: [x.x, x.y, x.z, q.x, q.y, q.z, q.x, q.y, q.z, y.x, y.y, y.z] });
      }
      T = simulate(o, extra);
    }
    const pv = T.find(a.pos.x, a.pos.y, a.pos.z), qv = T.find(b.pos.x, b.pos.y, b.pos.z);
    let face = false;
    if (pv >= 0 && qv >= 0) {
      const c = lookOf(o.mats[0] ?? s.tk.look).rgb, r = connect(T, pv, qv, this.stage.eyeIn(key, a.pos), [0, 0, c[0], c[1], c[2], 255]);
      extra.push(...r.ops);
      face = r.face;
    } else {
      const ra = this.refOn(o, a, T), rb = this.refOn(o, b, T);
      extra.push(ra && rb ? { op: OP.EDGE, ids: [], edges: [[ra, rb]] } : { op: OP.WIRE, ids: [], m: [a.pos.x, a.pos.y, a.pos.z, b.pos.x, b.pos.y, b.pos.z] });
    }
    // (along an edge there already: nothing to draw; the line goes on from its end)
    if (!extra.length) return { key, face: false };
    s.commit(`${o.name}: a line drawn${face ? ', a face made' : ''}${made ? ' (an object of lines of its own)' : ''}`, withObj(doc, key, (x) => withOps(x, extra)), { active: key, sel: [], osel: [], vsel: [], esel: [] });
    return { key, face };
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

  // ---- edges offset over the surface (Kobina, 3 Dec 2026: "do what we do in offset to selected edges ... they will be
  // duplicated but only move around (sitting on) the source object. dropping these edges ... now edits the topology or
  // mesh of the source"): the Offset tool with edges selected. A press takes them; the pointer's distance from them over
  // the surface (or a figure typed) is how far across their copies go, a few millimetres at a time on the surface; with
  // Alt they slide with the pointer instead. A click drops them as Options says: cut into the surface (knife.ts), an
  // object of lines, or the host's own (a garment's stitching)

  private rideReady(): boolean {
    const s = this.s, o = this.obj(s.active);
    return !!o && !o.inst && s.esel.length > 0 && !s.sel.length && !s.osel.length;
  }
  private startRide(q: Pt): boolean {
    const o = this.obj(this.s.active);
    if (!o || o.inst) return false;
    const T = topoOf(o), es = this.resolve(T).es;
    if (!es.length) { this.say('Offset: the edges selected are not on the object as it is'); return false; }
    const runs = runsOf(T, es);
    this.ride = { key: o.key, of: T, runs, at: this.rideAt(q, o.key, runs), alt: false, d: 0 };
    live({ typed: '', face: null });
    this.rideShow(q);
    return true;
  }
  /** the pointer's point on the object's surface (else on the plane of the edges' first point) */
  private rideAt(q: Pt, key: string, runs: readonly Run[]): THREE.Vector3 | null {
    const surf = this.stage.surfaceAt(q.x, q.y, 0, key);
    if (surf) return surf.at.clone();
    const p0 = runs[0]?.pts[0], n0 = runs[0]?.ns[0];
    return p0 && n0 ? rayPlane(planeOf(p0, n0), this.stage.rayIn(q.x, q.y, key, p0)) : null;
  }
  /** how far across the runs point `p` is, along the surface there (less than none: their right) */
  private rideBy(runs: readonly Run[], p: THREE.Vector3): number {
    let best = Infinity, out = 0;
    const ab = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), sd = new THREE.Vector3();
    for (const R of runs) {
      const k = R.pts.length, segs = R.closed ? k : Math.max(1, k - 1);
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % k, a = R.pts[i], b = R.pts[j];
        ab.subVectors(b, a);
        const L2 = ab.lengthSq(), t = L2 > 1e-14 ? Math.max(0, Math.min(1, v.subVectors(p, a).dot(ab) / L2)) : 0;
        v.subVectors(p, a).addScaledVector(ab, -t);
        n.copy(R.ns[i]).lerp(R.ns[j], t).normalize();
        v.addScaledVector(n, -v.dot(n));
        const d = v.length();
        if (d < best) { best = d; out = Math.sign(v.dot(sd.copy(R.side[i]).lerp(R.side[j], t))) * d; }
      }
    }
    const g = this.s.tk.grid;
    return g > 0 ? Math.round(out / g) * g : Math.round(out * 1000) / 1000;
  }
  /** the copies as they are with the pointer at `q` (or a figure typed): their points, how far across, the slide */
  private rideLines(q: Pt | null, typed?: number): { lines: THREE.Vector3[][]; d: number; slide: THREE.Vector3 | null } {
    const r = this.ride!, p = q ? this.rideAt(q, r.key, r.runs) : null;
    let d = 0, slide: THREE.Vector3 | null = null;
    if (typed !== undefined) d = (r.d < 0 ? -1 : 1) * typed;
    else if (r.alt) slide = p && r.at ? p.clone().sub(r.at) : null;
    else d = p ? this.rideBy(r.runs, p) : 0;
    if (typed === undefined && !r.alt) r.d = d;
    const S = surfOf(r.of);
    return { lines: r.runs.map((R) => (slide || d ? rideRun(S, R, d, slide) : R.pts)), d, slide };
  }
  private rideShow(q: Pt): void {
    const r = this.ride!, o = this.obj(r.key);
    if (!o || topoOf(o) !== r.of) { this.ride = null; live({ ride: null, label: '' }); return; }
    const { lines, d, slide } = this.rideLines(q);
    const segs: [THREE.Vector3, THREE.Vector3][] = [];
    lines.forEach((pts, i) => { const k = pts.length, n = r.runs[i].closed ? k : k - 1; for (let j = 0; j < n; j++) segs.push([pts[j], pts[(j + 1) % k]]); });
    live({ ride: { key: r.key, segs }, label: slide ? 'slid over the surface (let go of Alt to offset across)' : d ? `offset ${metres(Math.abs(d))} ${d > 0 ? 'left' : 'right'} over the surface · ${this.dropName()}` : 'move off the edges, or type how far' });
  }
  private dropName(): string {
    const k = this.s.tk.rideDrop;
    return k === 'lines' ? 'drops as lines' : k === 'cut' ? 'cuts into the surface' : `drops as ${hostNow()?.lineDrops?.find((x) => x.id === k)?.label.toLowerCase() ?? 'cut'}`;
  }
  private finishRide(q: Pt | null, typed?: number): void {
    const r = this.ride, o = r ? this.obj(r.key) : null;
    if (!r || !o) { this.ride = null; live({ ride: null }); return; }
    const { lines, d, slide } = this.rideLines(q, typed);
    if (!slide && Math.abs(d) < 1e-3) return;
    this.ride = null;
    live({ ride: null, typed: '', label: '' });
    if (topoOf(o) !== r.of) return;
    this.dropLines(o, lines.map((pts, i) => ({ pts, closed: r.runs[i].closed })), slide ? 'slid over its surface' : `offset ${metres(Math.abs(d))} over its surface`);
  }
  /** an object of lines alone, those given (the model's frame) */
  private linesObject(doc: Doc, stem: string, L: readonly { pts: readonly THREE.Vector3[]; closed: boolean }[]): { doc: Doc; key: string } {
    const key = freeName(doc, stem), m: number[] = [];
    for (const l of L) { const n = l.pts.length, segs = l.closed ? n : n - 1; for (let i = 0; i < segs; i++) { const a = l.pts[i], b = l.pts[(i + 1) % n]; m.push(a.x, a.y, a.z, b.x, b.y, b.z); } }
    return { doc: withObj(addObj(doc, freshObj(key, key, NO_TRIS(), [this.s.tk.look])), key, (x) => withOps(x, [{ op: OP.WIRE, ids: [], m }])), key };
  }
  /** lines over object `o`'s surface dropped as the Offset tool's options say */
  private dropLines(o: Obj, L: { pts: THREE.Vector3[]; closed: boolean }[], how: string): void {
    const s = this.s, doc = s.doc, kind = s.tk.rideDrop, n = L.reduce((x, l) => x + l.pts.length - (l.closed ? 0 : 1), 0);
    if (!doc) return;
    if (kind === 'lines') {
      const r = this.linesObject(doc, `${o.name} lines`, L);
      s.commit(`${o.name}: ${plural(n, 'edge')} ${how}, as lines (Cut lines into cuts them in)`, r.doc, { active: r.key, osel: [r.key], sel: [], vsel: [], esel: [] });
      return;
    }
    const host = kind !== 'cut' ? hostNow()?.lineDrops?.find((x) => x.id === kind) : undefined;
    if (host) {
      const r = host.drop(doc, o.key, L.map((l) => ({ pts: l.pts.map(p3), closed: l.closed })));
      if ('why' in r) { this.say(`${host.label}: ${r.why}`); return; }
      s.commit(r.label, r.doc, r.osel ? { osel: r.osel, active: r.osel[0] ?? s.active, sel: [], vsel: [], esel: [] } : undefined);
      return;
    }
    const c = cutOps(topoOf(o), L);
    if ('why' in c) { this.say(`${o.name}: ${c.why}`); return; }
    const missed = c.missed ? ` (${c.missed === 1 ? 'a stretch' : `${c.missed} stretches`} found no way over it)` : '';
    if (!c.ops.length) { s.select({ esel: c.edges, vsel: [], sel: [], osel: [] }); this.say(`${o.name}: the lines run along its edges already${missed}`); return; }
    addOps(o.key, c.ops, `${o.name}: ${plural(n, 'edge')} ${how}, cut into it (${plural(c.crossed)} made again)${missed}`, { esel: c.edges, vsel: [], sel: [], osel: [] });
  }
  /** lines cut into an object's surface (Kobina, 3 Dec 2026): objects of lines selected with the one to cut (the lines
   *  objects taken away), or an object's own lines drawn on it */
  cutLines(): void {
    const s = this.s, doc = s.doc;
    if (!doc) return;
    const objs = (s.osel.length ? s.osel : s.active ? [s.active] : []).map((k) => this.obj(k)).filter((o): o is Obj => !!o && !o.inst);
    const alive = (o: Obj) => meshOf(o).loose.map((L, i) => ({ L, i })).filter((x) => x.L.alive);
    const segs = (o: Obj) => alive(o).map(({ L }) => ({ pts: [new THREE.Vector3(...L.a), new THREE.Vector3(...L.b)], closed: false }));
    const lineObjs = objs.filter((o) => meshOf(o).idx.length === 0 && alive(o).length), targets = objs.filter((o) => meshOf(o).idx.length > 0);
    if (lineObjs.length && targets.length === 1) {
      const t = targets[0], c = cutOps(topoOf(t), lineObjs.flatMap(segs));
      if ('why' in c) { this.say(`Cut lines into ${t.name}: ${c.why}`); return; }
      let d2 = withObj(doc, t.key, (x) => withOps(x, c.ops));
      for (const lo of lineObjs) d2 = withObj(d2, lo.key, () => null);
      s.commit(`${t.name}: ${lineObjs.length === 1 ? lineObjs[0].name : `${lineObjs.length} objects of lines`} cut into it (${plural(c.crossed)} made again${c.missed ? `, ${c.missed} missed` : ''})`, d2, { active: t.key, osel: [], sel: [], vsel: [], esel: c.edges });
      return;
    }
    const own = objs.length === 1 && targets.length === 1 ? targets[0] : null;
    const mine = own ? alive(own) : [];
    if (own && mine.length) {
      const c = cutOps(topoOf(own), segs(own));
      if ('why' in c) { this.say(`Cut lines into ${own.name}: ${c.why}`); return; }
      addOps(own.key, [{ op: OP.UNEDGE, ids: [], drop: mine.map((x) => x.i) }, ...c.ops], `${own.name}: its lines cut into it (${plural(c.crossed)} made again${c.missed ? `, ${c.missed} missed` : ''})`, { osel: [], sel: [], vsel: [], esel: c.edges });
      return;
    }
    this.say('Cut lines into: select an object of lines with the object to cut (Shift-click both), or an object with lines drawn on it');
  }

  // ---- edges rounded, bevelled or scalloped (Kobina, 3 Dec 2026: "round/bevel/filet/scallop an edge or selected edges
  // to change the shape there. controllable by amount"): bevel.ts. Round edges (the Edit tab, the right-click menu) does
  // it by the settings; ⌘B with the pointer: how far the pointer is from the edges over the surface is how far back, the
  // wheel the segments, a figure typed how far; a click or Enter keeps it, Esc puts it back. The settings changed after
  // (the kind, how far, the segments) change the one just made, in the same undo step

  /** edges `esel` (by place) of object `key` in `doc` shaped by `opt` */
  private bevelOn(doc: Doc, key: string, esel: readonly [P3, P3][], opt: BevelOpts): { doc: Doc; label: string; made: number[] } | { why: string } {
    const o = doc.objs[key];
    if (!o || o.inst) return { why: 'select edges of an object first' };
    const es = this.resolve(topoOf(o), [], esel).es;
    if (!es.length) return { why: 'the edges selected are not on the object as it is' };
    const r = bevelOps(o, es, opt);
    if ('why' in r) return r;
    const how = `${BEVEL_NAMES[opt.kind]} ${metres(opt.w)}${opt.kind !== 'chamfer' ? `, ${opt.segs} segments` : ''}`;
    const extra = [r.corners ? `${plural(r.corners, 'corner')} of the outline` : '', r.left ? `${r.left} left, with no room` : ''].filter(Boolean).join(', ');
    return { doc: withObj(doc, key, (x) => withOps(x, r.ops)), label: `${o.name}: ${plural(es.length, 'edge')} ${how}${extra ? ` (${extra})` : ''}`, made: r.made };
  }
  /** the edges selected shaped as the settings have it (Round edges) */
  roundEdges(): void {
    const s = this.s, o = this.obj(s.active);
    if (!s.doc || !o || o.inst || !s.esel.length) { this.say('Round edges: select edges first (A, or Alt with Move), then Round edges or ⌘B'); return; }
    const before = s.doc, esel = s.esel, opt = { ...s.tk.bevel };
    const r = this.bevelOn(before, o.key, esel, opt);
    if ('why' in r) { this.say(`Round edges: ${r.why}`); return; }
    s.commit(r.label, r.doc, { active: o.key, sel: r.made, vsel: [], esel: [], osel: [] });
    this.lastBevel = { before, after: this.s.doc!, key: o.key, esel, opt };
  }
  /** the settings changed with the edges rounded last still the last step: made again with them (the same undo step) */
  private rebevel(): void {
    const L = this.lastBevel, s = this.s, b = s.tk.bevel;
    if (!L || this.reshaping || this.bev || s.doc !== L.after || (b.kind === L.opt.kind && b.w === L.opt.w && b.segs === L.opt.segs)) return;
    this.reshaping = true;
    try {
      const r = this.bevelOn(L.before, L.key, L.esel, { ...b });
      if ('why' in r) { this.lastBevel = { ...L, opt: { ...b } }; this.say(`Round edges: ${r.why} (left as it was)`); return; }
      const past = s.past[s.past.length - 1]?.doc === L.before ? s.past.slice(0, -1) : s.past;
      useModel.setState({ doc: L.before, past });
      useModel.getState().commit(r.label, r.doc, { sel: r.made });
      this.lastBevel = { ...L, after: useModel.getState().doc!, opt: { ...b } };
    } finally { this.reshaping = false; }
  }
  /** whether the edges rounded last can still be changed by the settings */
  get bevelLive(): boolean { return !!this.lastBevel && this.s.doc === this.lastBevel.after; }
  /** ⌘B: the edges selected rounded with the pointer */
  startBevel(): void {
    const s = this.s, o = this.obj(s.active);
    if (this.bev) return;
    if (!s.doc || !o || o.inst || !s.esel.length) { this.say('Round edges: select edges first (A, or Alt with Move), then ⌘B'); return; }
    const T = topoOf(o), es = this.resolve(T).es;
    if (!es.length) { this.say('Round edges: the edges selected are not on the object as it is'); return; }
    this.cancelDraw();
    this.bev = { key: o.key, before: s.doc, runs: runsOf(T, es), esel: s.esel, w: s.tk.bevel.w, pending: false };
    live({ typed: '' });
    this.bevelPreview();
  }
  private bevelMove(q: Pt): void {
    const b = this.bev, p = b ? this.rideAt(q, b.key, b.runs) : null;
    if (!b || !p) return;
    const d = Math.abs(this.rideBy(b.runs, p));
    if (d < 1.5e-3 || Math.abs(d - b.w) < 1e-6) return;
    b.w = d;
    this.bevelPreview();
  }
  /** the wheel while rounding with the pointer: more or fewer segments (true: taken) */
  bevelWheel(dy: number): boolean {
    if (!this.bev) return false;
    const t = this.s.tk.bevel;
    this.s.setTk({ bevel: { ...t, segs: Math.min(32, Math.max(2, t.segs + (dy < 0 ? 1 : -1))) } });
    this.bevelPreview();
    return true;
  }
  /** the rounding in hand shown (at the next frame: the pointer moves faster than it is made) */
  private bevelPreview(): void {
    const b = this.bev;
    if (!b || b.pending) return;
    b.pending = true;
    requestAnimationFrame(() => {
      const c = this.bev;
      if (!c) return;
      c.pending = false;
      const opt = { ...this.s.tk.bevel, w: c.w }, r = this.bevelOn(c.before, c.key, c.esel, opt);
      if ('why' in r) { useModel.setState({ doc: c.before }); live({ label: `${metres(c.w)}: ${r.why}` }); return; }
      useModel.setState({ doc: r.doc });
      live({ label: `${BEVEL_NAMES[opt.kind]} ${metres(c.w)}${opt.kind !== 'chamfer' ? ` · ${opt.segs} segments (wheel)` : ''} · move for more or less, or type how far · click or Enter keeps it, Esc puts it back` });
    });
  }
  private finishBevel(keep: boolean, typed?: number): void {
    const b = this.bev;
    if (!b) return;
    this.bev = null;
    live({ label: '', typed: '' });
    useModel.setState({ doc: b.before });
    if (!keep) { this.say('Round edges: put back'); return; }
    const s = this.s, opt = { ...s.tk.bevel, w: typed ?? b.w };
    s.setTk({ bevel: opt });
    const r = this.bevelOn(b.before, b.key, b.esel, opt);
    if ('why' in r) { this.say(`Round edges: ${r.why}`); return; }
    s.commit(r.label, r.doc, { active: b.key, sel: r.made, vsel: [], esel: [], osel: [] });
    this.lastBevel = { before: b.before, after: this.s.doc!, key: b.key, esel: b.esel, opt };
  }

  /** another model's objects added (Add a model): each a fresh object where it stood in its own model, a group of
   *  them named after it, selected with Move in hand (false: nothing in it to add) */
  addModel(name: string, pieces: readonly { name: string; base: MeshArrays; mats: readonly string[]; uvBox?: [number, number, number, number] | null }[]): boolean {
    const s = this.s;
    let doc = s.doc;
    if (!doc) return false;
    const keys: string[] = [];
    let tris = 0;
    for (const p of pieces) {
      if (!p.base.idx.length) continue;
      const key = freeName(doc, p.name || name);
      doc = addObj(doc, { ...freshObj(key, key, p.base, p.mats.length ? p.mats : [s.tk.look]), uvBox: p.uvBox ?? null });
      keys.push(key);
      tris += p.base.idx.length / 3;
    }
    if (!keys.length) return false;
    if (keys.length > 1) { const g = makeGroup(doc, keys); if (g) doc = renameGroup(g.doc, g.key, name); }
    s.commit(`${name} added: ${plural(keys.length, 'object')}, ${plural(tris)} (move it into place)`, doc, { osel: keys, active: keys[0], sel: [], vsel: [], esel: [] });
    s.setTk({ tool: 'move' });
    this.onFrame?.();
    return true;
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
    // (the line or vertex shown under the pointer, where one is: a line in the air is on no triangle the pick finds)
    const h = useLive.getState().hover, ho = h && h.key !== this.s.active ? this.obj(h.key) : null;
    if (ho && !ho.inst) this.s.select({ active: ho.key, sel: [], vsel: [], esel: [], osel: [] });
    const at = ho && !ho.inst ? { key: ho.key, surf: null } : this.objectAt(q, 8), o = at ? this.obj(at.key) : null;
    if (!o) return;
    const T = topoOf(o), sn0 = this.stage.snap(q.x, q.y, o.key, this.snapWant()), sn = sn0 && sn0.key === o.key ? sn0 : null;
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
    // (edges: their copies an object of lines of its own, to move off or cut into an object: Kobina, 3 Dec 2026)
    if (o && !o.inst && s.esel.length && !s.sel.length) {
      const T = topoOf(o), es = this.resolve(T).es;
      if (!es.length) return;
      const r = this.linesObject(s.doc, `${o.name} edges`, runsOf(T, es));
      s.commit(`${o.name}: ${plural(es.length, 'edge')} duplicated as lines (move them off, or Cut lines into an object)`, r.doc, { osel: [r.key], active: r.key, sel: [], vsel: [], esel: [] });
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

  // ---- the layers (src/editor/model/layers.ts): objects and groups of them, one sat on another below it
  /** the layers selected: a group whose every object is selected as one, each other object its own */
  selLayers(): string[] {
    const s = this.s;
    return s.doc ? layersOfSel(s.doc, s.osel.length ? s.osel : s.active ? [s.active] : []) : [];
  }
  /** the objects selected made one group (Kobina, 30 Nov 2026: "can also be a group host that can contain a number of
   *  objects (in which case you can select the entire group and do to all the members an action ...)") */
  group(): void {
    const s = this.s, keys = s.osel.length ? s.osel : s.active ? [s.active] : [];
    if (!s.doc || !keys.length) { this.say('Group: select the objects first (rows, or in the picture with the Object pick)'); return; }
    const r = makeGroup(s.doc, keys);
    if (!r) return;
    const g = r.doc.groups![r.key];
    s.commit(`${g.name} made: ${g.members.length === 1 ? '1 object' : `${g.members.length} objects`} (a click on one in the picture takes them all; again, that one)`, r.doc, { osel: [...g.members], sel: [] });
  }
  /** the groups selected let go of (their objects stay where they are) */
  ungroup(): void {
    const s = this.s;
    if (!s.doc) return;
    const gs = [...new Set((s.osel.length ? s.osel : s.active ? [s.active] : []).map((k) => groupOf(s.doc!, k)?.key).filter((g): g is string => !!g))];
    if (!gs.length) { this.say('Ungroup: select a group first'); return; }
    s.commit(`${gs.map((g) => layerName(s.doc!, g)).join(', ')} ungrouped`, ungroup(s.doc, gs));
  }
  renameGroup(key: string, name: string): void {
    const s = this.s;
    if (!s.doc) return;
    const doc = renameGroup(s.doc, key, name);
    if (doc !== s.doc) s.commit(`${layerName(s.doc, key)} renamed ${name.trim()}`, doc);
  }
  /** a group folded in the list or opened (the list's, not an edit: no undo step) */
  shutGroup(key: string, shut: boolean): void {
    const s = this.s;
    if (!s.doc) return;
    const doc = shutGroup(s.doc, key, shut);
    if (doc !== s.doc) useModel.setState({ doc, saved: s.saved === s.doc ? doc : s.saved });
  }
  /** `layers` (the selected ones) sat on `on`, kept to its surface; `on` null, let go (Kobina, 30 Nov 2026: "you can
   *  select a layer and choose to make it sit/attached on/to another layer below, in which case it always sticks to the
   *  surface of the layer, no matter where you move unless you detach it") */
  sitOn(on: string | null, layers: readonly string[] = this.selLayers()): void {
    const s = this.s;
    if (!s.doc || !layers.length) { this.say('Sit: select a layer first'); return; }
    const was = layers.map((l) => sitOf(s.doc!, l)).find((x) => x) ?? null;
    const doc = sitOn(s.doc, layers, on);
    if (doc === s.doc) { this.say(on ? `${layerName(s.doc, layers[0])} cannot sit on ${layerName(s.doc, on)} (it sits on it already, or that sits on it)` : 'Nothing selected sits on a layer'); return; }
    const who = layers.length === 1 ? layerName(s.doc, layers[0]) : `${layers.length} layers`;
    s.commit(on ? `${who} ${layers.length === 1 ? 'sits' : 'sit'} on ${layerName(s.doc, on)}: kept to its surface, however either is moved or reshaped` : `${who} let go${was ? ` of ${layerName(s.doc, was)}` : ''}`, doc);
  }
  /** the selected objects locked, or unlocked where every one of them is (Kobina, 30 Nov 2026: "object
   *  locking/unlocking ... that prevents it from being selected on the canvas"): a locked object is not taken by a click
   *  or a box in the picture (they pass through it), nor by Select all; its row in the list still takes it */
  lock(on?: boolean, keys: readonly string[] = this.s.osel.length ? this.s.osel : this.s.active ? [this.s.active] : []): void {
    const s = this.s;
    if (!s.doc) return;
    const ks = keys.filter((k) => s.doc!.objs[k]);
    if (!ks.length) { this.say('Lock: select an object first (its row, or in the picture)'); return; }
    const to = on ?? !ks.every((k) => s.doc!.objs[k].locked);
    let doc = s.doc;
    for (const k of ks) doc = withObj(doc, k, (o) => (!!o.locked === to ? o : to ? { ...o, locked: true } : (({ locked: _, ...x }) => x)(o)));
    if (doc === s.doc) return;
    const who = ks.length === 1 ? s.doc.objs[ks[0]].name : `${ks.length} objects`;
    // (locking the one worked in lets go of its triangles, vertices and edges selected: none of them can be taken now)
    const drop = to && !!s.active && ks.includes(s.active) ? { sel: [], vsel: [], esel: [] } : undefined;
    s.commit(to ? `${who} locked: not taken in the picture (a click passes through; the list still takes ${ks.length === 1 ? 'it' : 'them'}; ⇧${MAC_KEY}L unlocks)` : `${who} unlocked`, doc, drop);
  }
  /** every object unlocked */
  unlockAll(): void {
    const s = this.s;
    if (!s.doc) return;
    const ks = s.doc.order.filter((k) => s.doc!.objs[k].locked);
    if (!ks.length) { this.say('Nothing is locked'); return; }
    this.lock(false, ks);
  }

  /** the selected layers sat on the layer under the lowest of them (Photoshop's clipping mask, ⌘⌥G); again, let go */
  sitBelow(): void {
    const s = this.s, layers = this.selLayers();
    if (!s.doc || !layers.length) { this.say('Sit on the layer below: select a layer first'); return; }
    if (layers.every((l) => sitOf(s.doc!, l))) { this.sitOn(null, layers); return; }
    const on = layerBelow(s.doc, layers);
    if (!on) { this.say(`Sit on the layer below: nothing under ${layers.length === 1 ? layerName(s.doc, layers[0]) : 'them'} to sit on (drag a layer under it in the list)`); return; }
    this.sitOn(on, layers);
  }
  /** `layers` moved in the list (before or after `target`, or into the group `target`) */
  moveLayers(layers: readonly string[], target: string, where: 'before' | 'after' | 'into'): void {
    const s = this.s;
    if (!s.doc) return;
    const doc = moveLayers(s.doc, layers, target, where);
    if (doc === s.doc) return;
    const who = layers.length === 1 ? layerName(s.doc, layers[0]) : `${layers.length} layers`;
    s.commit(`${who} moved ${where === 'into' ? 'into' : where} ${layerName(s.doc, target)}${isGroup(target) && where !== 'into' ? ' (the group)' : ''}`, doc);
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
    const s = this.s, a = this.obj(s.active), o = a && !a.locked ? a : null;
    if (!s.doc) return;
    if (!o && a && s.tk.tool === 'vsel') { this.say(`${a.name} is locked: its vertices and edges are not taken (⇧${MAC_KEY}L unlocks it)`); return; }
    if (s.tk.tool === 'vsel' && o) { const T = topoOf(o); s.select({ vsel: Array.from({ length: T.nV }, (_, v) => p3(vpos(T, v))).filter((_, v) => T.vEdges[v].length > 0), esel: [], sel: [] }); return; }
    if (s.tk.pick === 'object' || !o) s.select({ osel: s.doc.order.filter((k) => !s.doc!.objs[k].hidden && !s.doc!.objs[k].locked), sel: [], vsel: [], esel: [] });
    else s.select({ sel: allIds(o), osel: [], vsel: [], esel: [] });
  }
  selectNone(): void { this.s.select({ sel: [], osel: [], vsel: [], esel: [] }); }
  invert(): void {
    const s = this.s, a = this.obj(s.active), o = a && !a.locked ? a : null;
    if (!s.doc) return;
    if (s.osel.length || !o) { s.select({ osel: s.doc.order.filter((k) => !s.osel.includes(k) && !s.doc!.objs[k].hidden && !s.doc!.objs[k].locked) }); return; }
    const was = new Set(s.sel);
    s.select({ sel: allIds(o).filter((t) => !was.has(t)) });
  }

  setTool(tool: Tool): void {
    this.cancelDraw();
    this.s.setTk(SHAPES.has(tool) ? { tool, shape: tool as 'rect' | 'circle' | 'poly' } : { tool });
  }
  /** what a drawing tool has in hand let go; true where there was something */
  cancelDraw(): boolean {
    if (this.blender.active) { this.blender.cancel(); return true; }
    if (this.bev) { this.finishBevel(false); return true; }
    if (this.cage.active) { this.press = null; this.cage.end(false); return true; }
    const L = useLive.getState(), had = !!(this.draft || this.pen || this.insetFace || this.ride || this.followFace || this.stroke || L.push || L.chain || (L.measure && !L.measure.b));
    if (this.stroke) { this.stroke = null; this.press = null; this.stage.sculptEnd(); this.apply(); }
    if (this.followFace) { this.followFace = null; this.apply(); }
    this.draft = null; this.insetFace = null; this.ride = null; this.painted = null; this.pen = null;
    this.stage.guideLines(null, []);
    live({ chain: null, outline: null, push: null, pushOff: null, inset: null, ride: null, measure: null, face: null, brush: null, pen: null, label: '', typed: '', marquee: null });
    return had;
  }

  /** a measurement typed while drawing, made */
  private applyTyped(): void {
    const L = useLive.getState(), x = L.typed.trim(), s = this.s;
    live({ typed: '' });
    // (Enter with nothing typed closes a spline, and lets the line in hand go)
    if (!x && this.draft?.tool === 'spline') { this.finishShape(null); return; }
    if (!x && this.pen) { this.endPen(); return; }
    if (this.draft && this.draft.tool !== 'rect' && /^\d+s$/.test(x)) {
      const round = this.draft.tool !== 'poly', n = Math.min(round ? 96 : 32, Math.max(3, parseInt(x, 10)));
      s.setTk(round ? { segs: n } : { sides: n });
      return;
    }
    const nums = x.split(',').map(typedLength).filter((v): v is number => v !== null);
    if (!nums.length) return;
    // (a line: as long as typed, the way the pointer has it)
    if (this.pen && !this.draft) {
      const a = this.pen, b = L.pointer ? this.penAt(L.pointer, a) : null, d = b ? b.pos.clone().sub(a.pos) : null;
      if (!d || d.lengthSq() < 1e-12) return;
      const at = a.pos.clone().addScaledVector(d.normalize(), Math.abs(nums[0]));
      this.penTo({ key: null, pos: at, kind: b!.kind === 'axis' ? 'axis' : 'air' });
      if (L.pointer) this.penHover(L.pointer);
      return;
    }
    if (this.draft) this.finishShape(L.pointer, nums.map(Math.abs));
    else if (L.push) this.finishPush(L.pointer, nums[0]);
    else if (this.insetFace) this.finishInset(L.pointer, nums[0]);
    else if (this.ride) this.finishRide(L.pointer, nums[0]);
    else if (this.bev) this.finishBevel(true, Math.abs(nums[0]));
  }
  /** whether a tool has something in hand that takes typed figures */
  get typing(): boolean { return !!(this.draft || this.bev || this.insetFace || this.ride || useLive.getState().push || (this.pen && this.s.tk.tool === 'line')); }

  /** something in hand that figures or X, Y, Z are typed into: every key is its own */
  get busy(): boolean { return this.typing || this.blender.active || this.cage.active; }

  /** a key: true where it was taken */
  key(e: KeyboardEvent): boolean {
    const s = this.s, k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, L = useLive.getState();
    this.held = mod;
    if (!s.doc) return false;
    // (a move from the Blender keys in hand: every key is its own)
    if (this.blender.active) return this.blender.key(e);
    // (edges being rounded with the pointer: Enter keeps it, 4s four segments, a figure how far; every other key waits)
    if (this.bev) {
      if (e.key === 'Escape') { this.finishBevel(false); return true; }
      if (e.key === 'Enter' && !L.typed.trim()) { this.finishBevel(true); return true; }
      if (e.key === 'Enter' && /^\d+s$/.test(L.typed.trim())) { const b = s.tk.bevel; s.setTk({ bevel: { ...b, segs: Math.min(32, Math.max(2, parseInt(L.typed, 10))) } }); live({ typed: '' }); this.bevelPreview(); return true; }
      if (mod || !(/^[\d.,\-]$/.test(e.key) || e.key === 'Enter' || e.key === 'Backspace' || /^[smc]$/.test(k))) return true;
    }
    // figures typed while a shape, a push or an inset is in hand
    if (this.typing && !mod) {
      // (a unit after the figure: m, cm or mm; s, a count of sides)
      if (/^[\d.,\-]$/.test(e.key) || (/^[smc]$/.test(k) && /\d$/.test(L.typed)) || (k === 'm' && /\d[cm]$/.test(L.typed))) { live({ typed: L.typed + e.key }); return true; }
      if (e.key === 'Backspace' && L.typed) { live({ typed: L.typed.slice(0, -1) }); return true; }
      if (e.key === 'Enter') { this.applyTyped(); return true; }
    }
    // (Skew's or Distort's drag in hand: Esc puts it back; Alt, about the middle; Shift, straight)
    if (this.cage.active) {
      if (e.key === 'Escape') { this.press = null; this.cage.end(false); return true; }
      if (e.key === 'Alt' || e.key === 'Shift') { this.cage.move(null, { alt: e.altKey || e.key === 'Alt', shift: e.shiftKey || e.key === 'Shift' }); return true; }
      return true;
    }
    // (Alt+X, Alt+Y, Alt+Z: the axis lock, on or off. By the key's place: Alt with a letter types another sign on a Mac)
    if (e.altKey && !mod && !e.shiftKey && /^Key[XYZ]$/.test(e.code)) { this.toggleLock('XYZ'.indexOf(e.code[3]) as 0 | 1 | 2); return true; }
    // (Alt with Move or Turn: the vertices and edges to take; with a Stretch handle held, the stretch from the middle)
    if (e.key === 'Alt') { if (this.stage.dragging) { this.stage.setFromMiddle(true); return true; } this.setPoints(true); return this.points; }
    // (Blender's keys, where they are on: theirs first, the editor's own for the rest; with the editor's own, Blender's
    // for what they have no key of their own for)
    // (⇧⌘L: the selection locked, or unlocked where all of it is; ⌥⇧⌘L every object unlocked. ⌘L is Select linked.
    // Before Blender's keys, whose Ctrl+L takes Shift too)
    if (mod && e.shiftKey && e.code === 'KeyL') { if (e.altKey) this.unlockAll(); else this.lock(); return true; }
    if (this.blender.key(e) || this.blender.clayKey(e)) return true;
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
      // (⌘⌥G: sit on the layer below, or let go: Photoshop's clipping mask. Alt changes the letter, not its key)
      if (e.code === 'KeyG' && e.altKey) { this.sitBelow(); return true; }
      // (Kobina, 30 Nov 2026: "ctrl/cmd+g for group pls, ctrl/cmd+u for ungroup"; the selection made an object of its
      // own, with Shift)
      if (k === 'g' && e.shiftKey) { this.separate(); return true; }
      if (k === 'g') { this.group(); return true; }
      if (k === 'u') { this.ungroup(); return true; }
      if (k === 'j') { this.join(); return true; }
      if (k === 'i') { this.invert(); return true; }
      if (k === 'b') { this.startBevel(); return true; }
      return false;
    }
    // (1 to 5, the tool in hand's (Kobina, 30 Nov 2026: "only changes modes for select tool (V) if it's the active one or
    // the select vertices and edges tool (A) if it's the one active"; then "in the case of the move tool. the modes for
    // the select vertices and edges tool (A) and the select tool (V) should be available"): Select's picks; A's Both,
    // Vertices, Edges; with Move, Turn or Stretch, whose click takes as Select's does and whose Alt-click as A's does,
    // 1 to 5 Select's and Alt with 1 to 3 A's. The key's place, not its letter: Alt with a digit types another sign)
    const n = /^Digit\d$/.test(e.code) ? Number(e.code.slice(5)) : !e.code ? Number(e.key) : NaN;
    if (n >= 1 && n <= 5 && !e.shiftKey) {
      const tool = s.tk.tool, mover = Session.picksPoints(tool);
      if (e.altKey ? mover || tool === 'vsel' : tool === 'vsel') {
        if (n > PATHS.length) return false;
        s.setTk({ path: PATHS[n - 1] });
        return true;
      }
      if (!e.altKey && Session.clicks(tool)) { const pick = PICKS[n - 1]; s.setTk({ pick }); if (pick === 'object' && s.active && !s.osel.length && s.sel.length) s.select({ osel: [s.active], sel: [] }); return true; }
      return false;
    }
    if (e.altKey) return false;
    if (this.flyKeys && (k === 'w' || k === 'a' || k === 'd' || k === 'x' || k === ' ')) return false;
    if (k === 'v') { if (s.tk.tool === 'select') s.setTk({ pick: PICKS[(PICKS.indexOf(s.tk.pick) + 1) % PICKS.length] }); else this.setTool('select'); return true; }
    // (D: Distort; again, Skew; again, Distort)
    if (k === 'd' && CAGES.has(s.tk.tool) && !e.shiftKey && !this.flyKeys) { this.setTool(s.tk.tool === 'distort' ? 'skew' : 'distort'); return true; }
    if (k === 'a' && s.tk.tool === 'vsel' && !e.shiftKey) { s.setTk({ path: PATHS[(PATHS.indexOf(s.tk.path) + 1) % PATHS.length] }); return true; }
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

export const TOOL_KEYS: Record<string, Tool> = { d: 'distort', m: 'move', r: 'rotate', s: 'scale', a: 'vsel', l: 'line', c: 'circle', n: 'poly', p: 'push', i: 'inset', k: 'slice', t: 'measure', b: 'paint', e: 'erase', o: 'orbit', h: 'pan', g: 'add', u: 'follow', q: 'sculpt', z: 'zoom', j: 'align', y: 'remesh' };
