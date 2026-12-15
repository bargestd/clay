// The model editor's document (Kobina, 18 Nov 2026: "let's build a model maker/editor ... so that I can hand edit a
// model, in game ... or in a modal without going to blender"). A model is its objects (the file's nodes that have a
// mesh: src/editor/model/glb.ts); an object is its triangles as the file has them (`base`, in the car editor's arrays)
// and the operations done to them since (src/editor/carMesh.ts, the same list the car editor keeps: its line, shape,
// push/pull, vertex and edge tools work here unchanged). Nothing is changed in place: an edit makes a new object record
// and a new document, so undo is the document before, and what was built for a record (its mesh, its vertices and
// edges) is found again when undo brings the record back.
import { create } from 'zustand';
import { OP, applyOps, type CarMesh, type GeoOp, type MeshArrays } from '../carMesh';
import { buildTopo, type Topo, type Weld } from '../carTopo';
import type { ModelFile, ModelObject, OverlayObject } from './glb';
import { lookOf } from './looks';

export type P3 = [number, number, number];

export interface Obj {
  /** its key in the document (never changes; a file's object: its name there) */
  key: string;
  /** its name, written to the file (the game reads how it stands from it: drape..., ground-<group>-...) */
  name: string;
  meshName: string;
  /** its parent's name in the file (null: none) and its ancestors', nearest first */
  parent: string | null;
  path: readonly string[];
  base: MeshArrays;
  nSrc: number;
  /** the operations done to `base`, in order (an array of this record's own: what is built is kept by it) */
  ops: readonly GeoOp[];
  /** its materials' names by slot (a vertex's first byte) */
  mats: readonly string[];
  uvBox: [number, number, number, number] | null;
  trs: ModelObject['trs'];
  world: readonly number[];
  inst: ModelObject['inst'];
  hidden: boolean;
  /** not as the Blender script makes it: edited here, now or in an earlier session */
  touched: boolean;
  /** made here (not one of the script's) */
  fresh: boolean;
  /** the layer it sits on (an object's key, or a group's): it keeps to that layer's surface, however either is moved
   *  or reshaped (src/editor/model/layers.ts) */
  sit?: string;
  /** locked: not taken in the picture (a click passes through it); its row in the list still takes it */
  locked?: boolean;
}

/** a group of objects, one layer in the list: selected, hidden or seated as one (src/editor/model/layers.ts). Its key
 *  begins `group:` */
export interface Group { key: string; name: string; members: readonly string[]; shut?: boolean; /** the layer it sits on, with its members */ sit?: string }

export interface Doc {
  order: readonly string[];
  objs: Readonly<Record<string, Obj>>;
  /** the script's objects taken away (their names in the file) */
  deleted: readonly string[];
  /** the groups of objects, by key (their members together in `order`) */
  groups?: Readonly<Record<string, Group>>;
  /** what the window hosting the editor keeps with the model, undone and done again with it (hosted.ts: the part
   *  editor's fabrics and stitches, Adam) */
  meta?: Readonly<Record<string, unknown>>;
}

/** a building's corners are one vertex within 0.3 mm (a model hundreds of metres across keeps its places to a few
 *  hundredths of a millimetre: a car's 0.02 mm would leave cracks) */
export const WELD: Weld = { cell: 4e-3, tol: 3e-4 };

// ---- what is built for an object's (base, operations): its mesh, and when asked its vertices, edges and faces
interface Built { mesh: CarMesh; topo?: Topo; drawOf?: Int32Array }
const builtBy = new WeakMap<readonly GeoOp[], Built>();

function builtOf(o: Obj): Built {
  let b = builtBy.get(o.ops);
  if (!b) { b = { mesh: applyOps(o.base, o.nSrc, o.ops) }; builtBy.set(o.ops, b); }
  return b;
}
/** the object as it is now */
export const meshOf = (o: Obj): CarMesh => builtOf(o).mesh;
/** its vertices, edges and faces (src/editor/carTopo.ts), made when first asked */
export function topoOf(o: Obj): Topo {
  const b = builtOf(o);
  return (b.topo ??= buildTopo(b.mesh, WELD));
}
/** each id's drawn triangle (-1: none) */
export function drawOf(o: Obj): Int32Array {
  const b = builtOf(o);
  if (!b.drawOf) {
    const d = new Int32Array(b.mesh.nIds).fill(-1);
    b.mesh.id.forEach((t, k) => { if (t >= 0) d[t] = k; });
    b.drawOf = d;
  }
  return b.drawOf;
}
/** the object with `extra` done too, not kept (a tool trying its next step) */
export const simulate = (o: Obj, extra: readonly GeoOp[]): Topo => buildTopo(applyOps(o.base, o.nSrc, [...o.ops, ...extra]), WELD);
export const trisOf = (o: Obj): number => meshOf(o).idx.length / 3;
export const allIds = (o: Obj): number[] => Array.from(meshOf(o).id).filter((t) => t >= 0);

/** an object's triangles now as arrays of their own (only the vertices drawn): what is written to the file, and the
 *  start of an object made from another */
export function bake(o: Obj, only?: ReadonlySet<number>): MeshArrays {
  const m = meshOf(o), nv = m.pos.length / 3, map = new Int32Array(nv).fill(-1);
  const keep: number[] = [];
  for (let k = 0; k < m.id.length; k++) if (m.id[k] >= 0 && (!only || only.has(m.id[k]))) keep.push(k);
  const idx = new Uint32Array(keep.length * 3);
  let n = 0;
  keep.forEach((k, i) => { for (let c = 0; c < 3; c++) { const v = m.idx[k * 3 + c]; if (map[v] < 0) map[v] = n++; idx[i * 3 + c] = map[v]; } });
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4), pm = new Uint8Array(n * 2), uv = m.uv ? new Uint16Array(n * 2) : null;
  for (let v = 0; v < nv; v++) {
    const d = map[v];
    if (d < 0) continue;
    for (let q = 0; q < 3; q++) { pos[d * 3 + q] = m.pos[v * 3 + q]; nrm[d * 3 + q] = m.nrm[v * 3 + q]; }
    for (let q = 0; q < 4; q++) col[d * 4 + q] = m.col[v * 4 + q];
    pm[d * 2] = m.pm[v * 2]; pm[d * 2 + 1] = m.pm[v * 2 + 1];
    if (uv) { uv[d * 2] = m.uv![v * 2]; uv[d * 2 + 1] = m.uv![v * 2 + 1]; }
  }
  return { pos, nrm, col, pm, uv, idx };
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const TRS0: ModelObject['trs'] = { t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] };

/** a new object of the editor's own, from arrays in the model's frame */
export function freshObj(key: string, name: string, base: MeshArrays, mats: readonly string[]): Obj {
  return { key, name, meshName: name, parent: null, path: [], base, nSrc: base.idx.length / 3, ops: [], mats: [...mats], uvBox: null, trs: TRS0, world: IDENTITY,
    inst: null, hidden: false, touched: true, fresh: true };
}

/** the document a file opens as; `touched`: the objects an earlier session's hand edits hold */
export function docOf(file: ModelFile, touched: ReadonlySet<string>, wasDeleted: readonly string[]): Doc {
  const objs: Record<string, Obj> = {}, order: string[] = [];
  for (const f of file.objects) {
    order.push(f.name);
    objs[f.name] = { key: f.name, name: f.name, meshName: f.meshName, parent: f.path[0] ?? null, path: f.path, base: f.mesh, nSrc: f.nSrc, ops: [], mats: f.mats, uvBox: f.uvBox,
      trs: f.trs, world: f.world, inst: f.inst, hidden: false, touched: touched.has(f.name), fresh: false };
  }
  return { order, objs, deleted: [...wasDeleted] };
}

/** the objects the model's hand edits hold, as the file's writer takes them */
export function overlayOf(doc: Doc): { objects: OverlayObject[]; names: string[]; deleted: string[] } {
  const objects: OverlayObject[] = [];
  for (const k of doc.order) {
    const o = doc.objs[k];
    if (!o.touched) continue;
    // (the materials still in use, their slots made again in that order)
    const mesh = bake(o), used = new Map<number, number>(), mats: string[] = [];
    for (let i = 0; i < mesh.idx.length; i++) {
      const v = mesh.idx[i], s = mesh.pm[v * 2];
      if (!used.has(s)) { used.set(s, mats.length); mats.push(o.mats[s] ?? ''); }
    }
    for (let v = 0; v < mesh.pm.length / 2; v++) mesh.pm[v * 2] = used.get(mesh.pm[v * 2]) ?? 0;
    if (!mesh.idx.length) continue;
    objects.push({ name: o.name, meshName: o.meshName, parent: o.parent, mesh, mats, uvBox: o.uvBox, trs: o.trs, world: [...o.world], inst: o.inst });
  }
  // (an object emptied here is one taken away)
  const emptied = doc.order.map((k) => doc.objs[k]).filter((o) => o.touched && !o.fresh && !trisOf(o)).map((o) => o.name);
  return { objects, names: objects.map((o) => o.name), deleted: [...new Set([...doc.deleted, ...emptied])] };
}

// ---- materials
/** the slot of material `name` in `o`, added at its end where it has none: [slot, the object's materials] */
export function slotOf(o: Obj, name: string): [number, readonly string[]] {
  const i = o.mats.indexOf(name);
  return i >= 0 ? [i, o.mats] : [o.mats.length, [...o.mats, name]];
}
/** the operation that gives triangles `ids` the material in `slot` */
export function lookOp(ids: readonly number[], slot: number, name: string): GeoOp {
  const l = lookOf(name);
  return { op: OP.LOOK, ids: [...ids], m: [slot, 0, l.rgb[0], l.rgb[1], l.rgb[2], 255] };
}
/** the material of drawn triangle `k` */
export const slotAt = (m: CarMesh, k: number): number => m.pm[m.idx[k * 3] * 2];

// ---- the store
export type Tool = 'select' | 'move' | 'rotate' | 'scale' | 'skew' | 'distort' | 'vsel' | 'line' | 'rect' | 'circle' | 'poly' | 'push' | 'inset' | 'slice' | 'paint' | 'erase' | 'measure' | 'add' | 'arc' | 'spline' | 'follow' | 'sculpt' | 'align' | 'remesh' | 'orbit' | 'pan' | 'zoom';
export type Pick = 'object' | 'face' | 'triangle' | 'joined' | 'material';
export type Primitive = 'box' | 'cylinder' | 'cone' | 'sphere' | 'plane' | 'wedge' | 'stairs';
export type ViewMode = 'finish' | 'objects' | 'plain' | 'normals';
export type Brush = 'raise' | 'lower' | 'draw' | 'clay' | 'layer' | 'inflate' | 'crease' | 'pinch' | 'smooth' | 'flatten' | 'fill' | 'scrape' | 'grab' | 'snake' | 'nudge' | 'twist';
/** the window's tab groups: which tabs each holds, which shows (null: the group shut) */
export type ZoneId = 'lt' | 'lb' | 'rt' | 'rb';
export interface Zones { tabs: Record<ZoneId, string[]>; on: Record<ZoneId, string | null>; wl: number; wr: number; sl: number; sr: number }

export interface ToolSettings {
  tool: Tool; pick: Pick; path: 'both' | 'verts' | 'edges';
  shape: 'rect' | 'circle' | 'poly'; segs: number; sides: number; prim: Primitive;
  view: ViewMode; wire: boolean; through: boolean; alone: boolean;
  /** Move, Turn and Stretch take faces off what they join (else what joins them stretches with them) */
  apart: boolean;
  /** moves and drawings stop on a grid of this many metres (0: free) */
  grid: number;
  /** the material the paint tool lays, and new faces take */
  look: string;
  lib: boolean; ctl: boolean;
  /** the brush in hand, its reach (m) and its strength (0 to 1) */
  brush: Brush; radius: number; strength: number;
  /** how a brush fades from its middle to its edge, and whether it works mirrored across the object's middle too */
  falloff: 'soft' | 'sharp' | 'flat'; sym: 'off' | 'x' | 'z';
  /** a rectangle's or a polygon's corners: as drawn, rounded, scooped out or cut off, by `cornerR` metres along each side */
  corner: 'sharp' | 'round' | 'scallop' | 'chamfer'; cornerR: number;
  /** Align: the way the selection is levelled (0 east-west, 1 up, 2 north-south) */
  alignAxis: 0 | 1 | 2;
  /** Remesh: fewer triangles or even quads, the faces wanted as a share of those there, the angle kept sharp, relaxing */
  remesh: { mode: 'tris' | 'quads'; share: number; crease: number; smooth: number };
  /** the keys: the editor's own, or Blender's edit mode's (src/editor/model/blender.ts) */
  keys: 'clay' | 'blender';
  /** proportional editing (Blender's O): on, its reach (m) and how it fades */
  prop: boolean; propR: number; propFall: 'smooth' | 'sphere' | 'root' | 'linear' | 'sharp' | 'constant';
  /** what the Offset tool makes of edges offset over the surface when dropped: cut into it, an object of lines, or one
   *  of the hosting window's own (hosted.ts lineDrops) */
  rideDrop: string;
  /** edges rounded (bevel.ts): round (a fillet), bevelled flat, or scalloped; how far back each face is cut (m); the
   *  segments across a round */
  bevel: { kind: 'round' | 'chamfer' | 'scallop'; w: number; segs: number };
  zones: Zones;
  /** an axis lock (Kobina, 15 Dec 2026: "toggle axis lock when using any transform tool"): 0 east-west (X), 1 up (Y), 2
   *  north-south (Z), null none. Alt+X, Alt+Y, Alt+Z or an Alt-click on the view gizmo's ball turns it on and off. The
   *  gizmo shows that axis's handles alone; Move, Turn and Stretch with the keys, the Line tool and the rotation origin's
   *  drag keep to it. Not kept between sessions */
  lock: 0 | 1 | 2 | null;
  /** how much of the game round the model shows in the game's view (1: all of it, as drawn; less: the city faded
   *  toward the backdrop and the model drawn over it, so what is behind or under the city's surfaces shows). Not kept
   *  between sessions */
  worldFade: number;
}

export interface ModelOpen {
  /** a landmark's file, a document another tool lent the editor (src/editor/model/hosted.ts), or a model of the asset
   *  library: a new one, one read from a file, or one of the library's own (src/editor/model/assetModel.ts) */
  kind: 'landmark' | 'host' | 'asset';
  /** the model's id (src/hero/landmarks.gen.ts) and which of its files: the model, its far version, what cars hit */
  id: string; level: 'full' | 'low' | 'col';
  /** the file's stem under landmarks/ */
  stem: string; title: string;
  where: 'window' | 'world';
  /** an asset's: where it stands in the game (x east, y north, its base's height, its turn, its stretch) and the
   *  placement it is (null: a spot of its own, at the middle of the view as it opened); its id in the library ('' until
   *  it is added) */
  spot?: { x: number; y: number; z: number; turn: number; scale: [number, number, number]; place: string | null; /** how far its own frame is raised
   *  before it is stretched (a placement on the ground stands on its lowest point: src/render/assetGeo.ts) */ lift: number };
  asset?: string;
}

interface Step { label: string; doc: Doc }

export interface ModelState {
  open: ModelOpen | null;
  loading: string | null;
  doc: Doc | null;
  /** the document as the file has it (as opened, or as last saved) */
  saved: Doc | null;
  past: Step[]; future: Step[];
  /** the object worked in, its triangles selected (ids), its vertices and edges selected (by place) */
  active: string | null;
  sel: number[];
  vsel: P3[]; esel: [P3, P3][];
  /** objects selected whole */
  osel: string[];
  status: string;
  tk: ToolSettings;
  /** the triangles the file had when opened */
  tris0: number;
  /** objects drawn see-through while working (Kobina, 15 Dec 2026: "control the opacity of an object/part of a model
   *  ... while drawing so that I won't have to hide it but still see it and what's below it"): its opacity by key (0.05
   *  to 1; absent, solid). The view's alone: not in the file, not undone */
  fade: Readonly<Record<string, number>>;
  setFade(keys: readonly string[], a: number): void;
  setTk(p: Partial<ToolSettings>): void;
  say(s: string): void;
  /** a step: the document `next` in place of this one, named for the undo list */
  commit(label: string, next: Doc, keep?: Partial<Pick2>): void;
  undo(): void; redo(): void;
  select(p: Partial<Pick2>): void;
}
type Pick2 = { active: string | null; sel: number[]; vsel: P3[]; esel: [P3, P3][]; osel: string[] };

const TK_KEY = 'accra.model.tk';
const TK0: ToolSettings = { tool: 'select', pick: 'face', path: 'both', shape: 'rect', segs: 24, sides: 6, prim: 'box', view: 'finish', wire: true, through: false, alone: false,
  apart: false, grid: 0, look: 'op_render_f0ede4_r75_w25', lib: true, ctl: true, brush: 'draw', radius: 1, strength: 1, falloff: 'soft', sym: 'off', corner: 'sharp', cornerR: 0.5, alignAxis: 1, bevel: { kind: 'round', w: 0.02, segs: 4 }, remesh: { mode: 'tris', share: 0.5, crease: 30, smooth: 2 }, keys: 'clay', prop: false, propR: 0.05, propFall: 'smooth', rideDrop: 'cut', lock: null, worldFade: 1,
  zones: { tabs: { lt: ['objects'], lb: [], rt: ['edit', 'remesh', 'model'], rb: ['material'] }, on: { lt: 'objects', lb: null, rt: 'edit', rb: 'material' }, wl: 270, wr: 330, sl: 0.6, sr: 0.5 } };
function tkFrom(): ToolSettings {
  try { return { ...TK0, ...(JSON.parse(localStorage.getItem(TK_KEY) ?? '{}') as Partial<ToolSettings>), tool: 'select', lock: null, worldFade: 1 }; } catch { return TK0; }
}

const NONE: Pick2 = { active: null, sel: [], vsel: [], esel: [], osel: [] };
/** what every step is passed through before it is taken (the layers' settling: src/editor/model/layers.ts) */
let beforeCommit: ((prev: Doc, next: Doc) => Doc) | null = null;
export const setBeforeCommit = (f: ((prev: Doc, next: Doc) => Doc) | null): void => { beforeCommit = f; };
const LIMIT = 80;

export const useModel = create<ModelState>((set, get) => ({
  open: null, loading: null, doc: null, saved: null, past: [], future: [], ...NONE, status: '', tk: tkFrom(), tris0: 0, fade: {},
  setFade(keys, a) {
    const fade = { ...get().fade }, v = Math.min(1, Math.max(0.05, a));
    for (const k of keys) { if (v >= 1) delete fade[k]; else fade[k] = v; }
    set({ fade });
  },
  setTk(p) {
    const tk = { ...get().tk, ...p };
    set({ tk });
    try { localStorage.setItem(TK_KEY, JSON.stringify(tk)); } catch { /* private window */ }
  },
  say(status) { set({ status }); },
  commit(label, next, keep) {
    const s = get();
    if (!s.doc || next === s.doc) return;
    // (what sits on another layer settled on it again: src/editor/model/layers.ts)
    if (beforeCommit) next = beforeCommit(s.doc, next);
    set({ doc: next, past: [...s.past.slice(-LIMIT + 1), { label, doc: s.doc }], future: [], status: label, ...keep });
  },
  undo() {
    const s = get(), last = s.past[s.past.length - 1];
    if (!s.doc || !last) return;
    set({ doc: last.doc, past: s.past.slice(0, -1), future: [{ label: last.label, doc: s.doc }, ...s.future], sel: [], vsel: [], esel: [],
      osel: s.osel.filter((k) => last.doc.objs[k]), active: s.active && last.doc.objs[s.active] ? s.active : null, status: `Undone: ${last.label}` });
  },
  redo() {
    const s = get(), next = s.future[0];
    if (!s.doc || !next) return;
    set({ doc: next.doc, future: s.future.slice(1), past: [...s.past, { label: next.label, doc: s.doc }], sel: [], vsel: [], esel: [],
      osel: s.osel.filter((k) => next.doc.objs[k]), active: s.active && next.doc.objs[s.active] ? s.active : null, status: `Done again: ${next.label}` });
  },
  select(p) { set(p); },
}));

/** whether the document differs from the file */
export const isDirty = (s: { doc: Doc | null; saved: Doc | null }): boolean => s.doc !== s.saved;

// ---- steps on the document
/** `doc` with object `key` changed by `f` (null: taken away) */
export function withObj(doc: Doc, key: string, f: (o: Obj) => Obj | null): Doc {
  const o = doc.objs[key];
  if (!o) return doc;
  const n = f(o);
  if (n === o) return doc;
  const objs = { ...doc.objs };
  if (n) { objs[key] = n; return { ...doc, objs }; }
  delete objs[key];
  return { ...doc, order: doc.order.filter((k) => k !== key), objs, deleted: o.fresh || doc.deleted.includes(o.name) ? doc.deleted : [...doc.deleted, o.name] };
}
/** `doc` with a new object after the others */
export const addObj = (doc: Doc, o: Obj): Doc => ({ ...doc, order: [...doc.order, o.key], objs: { ...doc.objs, [o.key]: o } });
/** operations added to an object: it is the hand's from now on */
export const withOps = (o: Obj, gs: readonly GeoOp[], mats?: readonly string[]): Obj => (gs.length || mats ? { ...o, ops: [...o.ops, ...gs], mats: mats ?? o.mats, touched: true } : o);

/** operations `gs` done to object `key` as one step */
export function addOps(key: string, gs: readonly GeoOp[], label: string, keep?: Partial<Pick2>, mats?: readonly string[]): boolean {
  const s = useModel.getState();
  if (!s.doc || !s.doc.objs[key] || (!gs.length && !mats)) return false;
  s.commit(label, withObj(s.doc, key, (o) => withOps(o, gs, mats)), keep);
  return true;
}

/** a key and a name no object of `doc` has, from `stem` */
export function freeName(doc: Doc, stem: string): string {
  const has = (n: string) => doc.order.some((k) => k === n || doc.objs[k].name === n) || doc.deleted.includes(n);
  if (!has(stem)) return stem;
  for (let i = 2; ; i++) if (!has(`${stem}-${i}`)) return `${stem}-${i}`;
}

/** the document's triangles as drawn (an instanced object's shape times its count) */
export function docTris(doc: Doc): number {
  let n = 0;
  for (const k of doc.order) { const o = doc.objs[k]; n += trisOf(o) * (o.inst?.count ?? 1); }
  return n;
}
