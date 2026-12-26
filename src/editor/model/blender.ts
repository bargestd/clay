// The model editor's Blender keys (Kobina, 29 Nov 2026, of the tools to edit Adam's garments in this editor: "3
// directional nodes (with axis locking like in blender) ... Also add some more blender tools (like filling 2 edges with
// F) that are useful"). With the keys set to Blender's (the Options bar, or the host's), a key does what it does in
// Blender's edit mode:
//   G R S          move, turn, stretch the selection with the pointer, no handle held: X, Y or Z then locks it to that
//                  axis (twice: the selection's own, its normal for Z), Shift with one keeps it off that axis (the plane
//                  of the other two); a number typed is the amount (m, or with cm or mm; degrees; times), - turns it
//                  round; Ctrl steps it; Enter or a click keeps it, Esc or a right click puts it back
//   O              proportional editing: what is round the selection follows, fading over its reach (the wheel, or
//                  Page Up and Page Down, while moving)
//   Alt+S          shrink or fatten: the selection moved along its normals
//   E              extrude: the edges selected drawn out into a strip, then moved
//   F              fill: two edges into a face between them, three corners into a triangle, a ring of edges or of
//                  vertices into a face across it (curved as the cloth is)
//   M              merge at their middle;  Alt+M  merge those within 1 mm of each other
//   X, Delete      delete;  A  all;  Alt+A  none;  Ctrl+I  invert
//   L              everything joined to what is under the pointer;  Ctrl+L  everything joined to the selection
//   Ctrl+= Ctrl+-  the selection grown or shrunk by a ring
//   H Alt+H Shift+H  the objects selected hidden; all shown; all the others hidden
//   Shift+D        duplicate, then move
//   Tab            objects or faces;  1 2 3  vertices, edges, faces
//   Ctrl+M         mirror: then X, Y or Z
//   P  Ctrl+J      the selection made an object of its own; the objects joined
//   K  I           the editor's Slice and Offset
// and the clean-up tools (the Edit tab's): Straighten, Make round, Even out, Relax, Flatten. With the editor's own keys
// (Clay's, the default) the same tools are on keys of their own that the editor's do not take: `clayKey`.
import * as THREE from 'three';
import { OP, type AddTri, type GeoOp, type Ref } from '../carMesh';
import { ownKey } from '../frame/docKeys';
import { cornerOf, earClip, open as openEdge, refAt, vpos, type Topo } from '../carTopo';
import { addOps, drawOf, meshOf, topoOf, useModel, type Obj, type P3 } from './doc';
import { Stroke } from './sculpt';
import type { GizmoTarget, ModelStage } from './stage';

export type Pt = { x: number; y: number };
type Kind = 'grab' | 'rotate' | 'scale' | 'fatten';
type Axis = 0 | 1 | 2;
const IDENTITY = new THREE.Matrix4(), AXIS = ['X', 'Y', 'Z'], AXIS_COLOUR = [0xff3653, 0x8adb00, 0x2c8fff];
const KIND_NAME: Record<Kind, string> = { grab: 'Move', rotate: 'Turn', scale: 'Stretch', fatten: 'Shrink/Fatten' };
const KIND_HOW: Record<Kind, string> = { grab: 'moved', rotate: 'turned', scale: 'stretched', fatten: 'shrunk or fattened' };

/** what the editor's session lends the keys */
export interface BlenderHost {
  readonly stage: ModelStage;
  /** the selection as the gizmo takes it (null: nothing) */
  gizmoTarget(): GizmoTarget | null;
  /** the welded vertices of the selection in the object worked in */
  selVerts(o: Obj): number[];
  apply(): void;
  say(x: string): void;
  live(p: { label?: string; modal?: ModalMark | null; brush?: null }): void;
  del(): void; duplicate(): void; selectAll(): void; selectNone(): void; invert(): void; separate(): void; join(): void;
  setHidden(keys: readonly string[], hidden: boolean): void;
  setTool(tool: 'select' | 'vsel' | 'slice' | 'inset' | 'add'): void;
  /** where the pointer is over the picture (null: off it) */
  pointer(): Pt | null;
  mirror(axis: 0 | 1 | 2, copy: boolean): void;
  /** everything joined to what is under the pointer */
  linkedAt(q: Pt): boolean;
  /** the camera along an axis (the studio's), or home */
  look?(key: 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-' | 'home'): void;
  /** the camera framed on the selection */
  frame?(): void;
}

/** what the marks draw while a key's move is in hand: the line from its middle to the pointer, its words, the reach */
export interface ModalMark { pivot: Pt; text: string; reach: number }

interface Modal {
  kind: Kind;
  target: GizmoTarget;
  /** the middle the move is about (the scene's frame), and where it is in the picture */
  pivot: THREE.Vector3; c: Pt;
  q0: Pt; q: Pt;
  axis: Axis | null; plane: boolean; local: boolean;
  /** the selection's own axes (the scene's frame: Blender's Normal orientation), its normal the third; the scene's own
   *  are taken until an axis is pressed twice */
  own: THREE.Matrix4;
  typed: string; neg: boolean;
  /** a turn's angle gone round so far (unwrapped) and the pointer's last angle */
  turn: number; lastA: number;
  /** proportional editing (or a fatten): the object's vertices put by hand, each one's distance from the selection */
  prop: { key: string; st: Stroke; dist: Float64Array; sel: Set<number>; touched: Set<number>; frame: THREE.Matrix4 } | null;
  ctrl: boolean;
}

const typedLength = (x: string): number | null => {
  const m = /^(-?[\d.]+)\s*(mm|cm|m)?$/.exec(x.trim());
  if (!m) return null;
  const v = parseFloat(m[1]);
  return Number.isFinite(v) ? v * (m[2] === 'mm' ? 0.001 : m[2] === 'cm' ? 0.01 : 1) : null;
};
const p3 = (v: THREE.Vector3): P3 => [v.x, v.y, v.z];
const MANY: Record<string, string> = { vertex: 'vertices' };
const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : MANY[one] ?? `${one}s`}`;

/** how much of a move a vertex `d` from the selection takes, over reach `r` (Blender's proportional falloffs) */
export function propWeight(d: number, r: number, how: 'smooth' | 'sphere' | 'root' | 'linear' | 'sharp' | 'constant'): number {
  if (d <= 0) return 1;
  if (d >= r) return 0;
  const t = 1 - d / r;
  switch (how) {
    case 'sphere': return Math.sqrt(Math.max(0, 1 - (d / r) ** 2));
    case 'root': return Math.sqrt(t);
    case 'linear': return t;
    case 'sharp': return t * t;
    case 'constant': return 1;
    default: return t * t * (3 - 2 * t);
  }
}

export class Blender {
  private m: Modal | null = null;
  /** Ctrl+M pressed: the next X, Y or Z is the mirror's */
  private mirrorNext = false;
  /** the words the step a key's move made is named by (the session's gizmo names its own by the tool) */
  how: string | null = null;

  constructor(private readonly h: BlenderHost) {}

  get active(): boolean { return !!this.m; }
  private get s() { return useModel.getState(); }
  private obj(key: string | null): Obj | null { return key ? this.s.doc?.objs[key] ?? null : null; }

  // ---- the keys

  /** a key (true: taken). Mid-move every key is the move's; else only with Blender's keys on */
  key(e: KeyboardEvent): boolean {
    if (this.m) return this.modalKey(e);
    const s = this.s;
    if (s.tk.keys !== 'blender' || !s.doc || ownKey(e)) return false;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, code = e.code;
    if (this.mirrorNext) {
      this.mirrorNext = false;
      const a = 'xyz'.indexOf(k);
      if (a >= 0) { this.h.mirror(a as Axis, false); return true; }
      this.h.say('Mirror: let go');
      if (k === 'escape') return true;
    }
    // (the numbers' pad: the views)
    if (this.h.look && /^Numpad[137]$/.test(code)) {
      const n = code.slice(-1), back = mod;
      this.h.look(n === '1' ? (back ? 'z-' : 'z+') : n === '3' ? (back ? 'x-' : 'x+') : back ? 'y-' : 'y+');
      return true;
    }
    if (this.h.look && code === 'Numpad0') { this.h.look('home'); return true; }
    if (code === 'NumpadDecimal' && this.h.frame) { this.h.frame(); return true; }
    if (mod) {
      if (k === 'i') { this.h.invert(); return true; }
      if (k === 'l') { this.linked(); return true; }
      if (k === '=' || k === '+' || code === 'NumpadAdd') { this.grow(1); return true; }
      if (k === '-' || code === 'NumpadSubtract') { this.grow(-1); return true; }
      if (k === 'm') { this.mirrorNext = true; this.h.say('Mirror: X, Y or Z'); return true; }
      if (k === 'j') { this.h.join(); return true; }
      return false;
    }
    if (e.altKey) {
      if (k === 's' || code === 'KeyS') return this.begin('fatten');
      if (k === 'a' || code === 'KeyA') { this.h.selectNone(); return true; }
      if (k === 'h' || code === 'KeyH') { this.h.setHidden(s.doc.order, false); return true; }
      if (k === 'm' || code === 'KeyM') { this.mergeByDistance(0.001); return true; }
      return false;
    }
    if (e.shiftKey) {
      if (k === 'd') { this.h.duplicate(); return this.begin('grab'); }
      if (k === 'h') { this.h.setHidden(s.doc.order.filter((x) => !s.osel.includes(x)), true); return true; }
      return false;
    }
    switch (k) {
      case 'g': return this.begin('grab');
      case 'r': return this.begin('rotate');
      case 's': return this.begin('scale');
      case 'e': return this.extrude();
      case 'f': this.fill(); return true;
      case 'm': this.merge(); return true;
      case 'x': case 'delete': this.h.del(); return true;
      case 'a': this.h.selectAll(); return true;
      case 'l': { const q = this.h.pointer(); if (q && !this.h.linkedAt(q)) this.h.say('Linked: point at the cloth to take'); return true; }
      case 'h': if (s.osel.length) this.h.setHidden(s.osel, true); return true;
      case 'o': s.setTk({ prop: !s.tk.prop }); this.h.say(`Proportional editing ${!s.tk.prop ? 'on' : 'off'} (${Math.round(s.tk.propR * 1000)} mm)`); return true;
      case 'p': this.h.separate(); return true;
      case 'k': this.h.setTool('slice'); return true;
      case 'i': this.h.setTool('inset'); return true;
      case 'tab': s.setTk({ tool: 'select', pick: s.tk.pick === 'object' ? 'triangle' : 'object' }); return true;
      case '1': s.setTk({ tool: 'vsel', path: 'verts' }); return true;
      case '2': s.setTk({ tool: 'vsel', path: 'edges' }); return true;
      case '3': s.setTk({ tool: 'select', pick: 'triangle' }); return true;
      default: return false;
    }
  }

  /** with the editor's own keys (Clay's, the default: Kobina, 30 Nov 2026, "the tools which have no clay shortcut and
   *  whose blender shortcut won't conflict with another clay one should use the blender one, other assign them something
   *  new. some shortcuts should be contextual"): what Blender's keys do that the editor's own had no key for.
   *    M R S again   with Move, Turn or Stretch in hand: that move with the pointer, no handle (Blender's G R S; X Y Z,
   *                  a number, O and the wheel as there)
   *    Alt+S         shrink/fatten;  Alt+E  extrude;  Alt+F  fill;  Alt+M  merge;  Alt+Shift+M  merge within 1 mm
   *    Shift+O       proportional editing
   *    Ctrl+L        everything joined to the selection;  Alt+L  to what is under the pointer
   *    Ctrl+= Ctrl+- the selection grown or shrunk by a ring;  Ctrl+M  mirror, then X, Y or Z;  Alt+A  none
   *    Alt+H         the objects selected hidden (none selected: all shown);  Alt+Shift+H  the others hidden
   *    Tab           with Select: objects or faces
   *    Num 1 3 7, 0, .  the views, home, the selection framed (as Blender's)
   *  The editor's own keys keep theirs: G adds a shape, E is the Eraser, F frames, L draws a line, H pans, O orbits. */
  clayKey(e: KeyboardEvent): boolean {
    if (this.m) return this.modalKey(e);
    const s = this.s;
    if ((s.tk.keys !== 'clay' && !ownKey(e)) || !s.doc) return false;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, code = e.code, letter = /^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : k;
    if (this.mirrorNext) {
      this.mirrorNext = false;
      const a = 'xyz'.indexOf(k);
      if (a >= 0) { this.h.mirror(a as Axis, false); return true; }
      this.h.say('Mirror: let go');
      if (k === 'escape') return true;
    }
    if (this.h.look && /^Numpad[137]$/.test(code)) {
      const n = code.slice(-1), back = mod;
      this.h.look(n === '1' ? (back ? 'z-' : 'z+') : n === '3' ? (back ? 'x-' : 'x+') : back ? 'y-' : 'y+');
      return true;
    }
    if (this.h.look && code === 'Numpad0') { this.h.look('home'); return true; }
    if (code === 'NumpadDecimal' && this.h.frame) { this.h.frame(); return true; }
    if (mod) {
      if (e.altKey || e.shiftKey) return false;
      if (letter === 'l') { this.linked(); return true; }
      if (k === '=' || k === '+' || code === 'NumpadAdd') { this.grow(1); return true; }
      if (k === '-' || code === 'NumpadSubtract') { this.grow(-1); return true; }
      if (letter === 'm') { this.mirrorNext = true; this.h.say('Mirror: X, Y or Z'); return true; }
      return false;
    }
    if (e.altKey) {
      switch (letter) {
        case 's': return this.begin('fatten');
        case 'e': return this.extrude();
        case 'f': this.fill(); return true;
        case 'm': if (e.shiftKey) this.mergeByDistance(0.001); else this.merge(); return true;
        case 'l': { const q = this.h.pointer(); if (q && !this.h.linkedAt(q)) this.h.say('Linked: point at what to take'); return true; }
        case 'a': this.h.selectNone(); return true;
        case 'h':
          if (e.shiftKey) this.h.setHidden(s.doc.order.filter((x) => !s.osel.includes(x)), true);
          else if (s.osel.length) this.h.setHidden(s.osel, true);
          else this.h.setHidden(s.doc.order, false);
          return true;
        default: return false;
      }
    }
    if (e.shiftKey) {
      if (letter === 'o') { s.setTk({ prop: !s.tk.prop }); this.h.say(`Proportional editing ${!s.tk.prop ? 'on' : 'off'} (${Math.round(s.tk.propR * 1000)} mm)`); return true; }
      return false;
    }
    // (a transform tool's key again: that move with the pointer)
    const t = s.tk.tool;
    if ((k === 'm' && t === 'move') || (k === 'r' && t === 'rotate') || (k === 's' && t === 'scale')) return this.begin(k === 'm' ? 'grab' : k === 'r' ? 'rotate' : 'scale');
    if (k === 'tab' && t === 'select') { s.setTk({ pick: s.tk.pick === 'object' ? 'face' : 'object' }); return true; }
    return false;
  }

  private modalKey(e: KeyboardEvent): boolean {
    const m = this.m!, k = e.key.toLowerCase();
    m.ctrl = e.ctrlKey || e.metaKey;
    if (k === 'escape') { this.cancel(); return true; }
    if (k === 'enter' || k === ' ') { this.confirm(); return true; }
    const a = 'xyz'.indexOf(k);
    if (a >= 0 && k.length === 1 && m.kind !== 'fatten') {
      // (the same axis again: the selection's own; a third time: free)
      if (m.axis === a && m.plane === e.shiftKey) { if (!m.local) m.local = true; else { m.axis = null; m.local = false; } }
      else { m.axis = a as Axis; m.plane = e.shiftKey; m.local = false; }
      this.update();
      return true;
    }
    if (/^[\d.]$/.test(e.key) || ((k === 'm' || k === 'c') && /\d$/.test(m.typed)) || (k === 'm' && /[cm]$/.test(m.typed))) { m.typed += e.key; this.update(); return true; }
    if (e.key === '-') { m.neg = !m.neg; this.update(); return true; }
    if (e.key === 'Backspace') { m.typed = m.typed.slice(0, -1); this.update(); return true; }
    if (e.key === 'PageUp' || e.key === 'PageDown') { this.reach(e.key === 'PageUp' ? 1.15 : 1 / 1.15); return true; }
    if (k === 'o' && m.kind !== 'fatten') { this.s.setTk({ prop: !this.s.tk.prop }); this.restart(); return true; }
    if (k === 'control' || k === 'meta') { this.update(); return true; }
    // (every other key waits: the move is in hand)
    return true;
  }
  /** a key let go mid-move (Ctrl's steps end) */
  keyUp(e: KeyboardEvent): void { if (this.m && (e.key === 'Control' || e.key === 'Meta')) { this.m.ctrl = false; this.update(); } }

  // ---- the pointer while a move is in hand

  move(q: Pt, ctrl?: boolean): boolean {
    if (!this.m) return false;
    this.m.q = q;
    if (ctrl !== undefined) this.m.ctrl = ctrl;
    this.update();
    return true;
  }
  /** the wheel mid-move: the proportional reach (true: taken) */
  wheel(dy: number): boolean {
    if (!this.m) return false;
    if (this.m.prop && this.m.kind !== 'fatten') this.reach(dy < 0 ? 1.12 : 1 / 1.12);
    return true;
  }
  private reach(f: number): void {
    const s = this.s;
    s.setTk({ propR: Math.min(2, Math.max(0.002, +(s.tk.propR * f).toPrecision(3))) });
    this.update();
  }

  // ---- a move begun, shown, kept or let go

  begin(kind: Kind, at?: Pt): boolean {
    const st = this.h.stage, s = this.s;
    if (!s.doc || this.m) return false;
    const target = this.h.gizmoTarget();
    if (!target) { this.h.say(`${KIND_NAME[kind]}: select something first`); return true; }
    if (kind === 'fatten' && target.kind === 'objects') { this.h.say('Shrink/Fatten: select vertices or faces of an object'); return true; }
    const q = at ?? this.h.pointer() ?? this.center(target);
    // (proportional editing, and a fatten, on vertices put one by one; else the gizmo's own drag)
    const usesProp = (kind === 'fatten' || s.tk.prop) && target.kind !== 'objects';
    let prop: Modal['prop'] = null, pivot: THREE.Vector3;
    if (usesProp) {
      const key = target.key, o = this.obj(key)!;
      const T = topoOf(o), sel = new Set(target.kind === 'verts' ? target.verts : this.idsVerts(o, target.ids));
      if (!sel.size) return true;
      const stroke = new Stroke(o, []);
      const frame = st.frameOf(key, this.middle(T, sel));
      const dist = new Float64Array(T.nV).fill(Infinity);
      const S = [...sel];
      for (let v = 0; v < T.nV; v++) {
        if (sel.has(v)) { dist[v] = 0; continue; }
        const x = T.vp[v * 3], y = T.vp[v * 3 + 1], z = T.vp[v * 3 + 2];
        let best = Infinity;
        for (const w of S) { const dx = T.vp[w * 3] - x, dy = T.vp[w * 3 + 1] - y, dz = T.vp[w * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
        dist[v] = Math.sqrt(best);
      }
      if (!st.sculptBegin(key)) return true;
      pivot = this.middle(T, sel).applyMatrix4(frame);
      prop = { key, st: stroke, dist, sel, touched: new Set(), frame };
    } else {
      st.attach(kind === 'rotate' ? 'rotate' : kind === 'scale' ? 'scale' : 'translate', target);
      if (!st.modalStart()) { this.h.say(`${KIND_NAME[kind]}: nothing to take`); return true; }
      pivot = st.pivot()!;
    }
    const c0 = st.screenOfWorld(pivot), c = { x: c0.x, y: c0.y };
    // (a press of the key with the pointer on the pivot: start a little off it, as Blender does, so a turn has a way)
    const qq = Math.hypot(q.x - c.x, q.y - c.y) < 4 ? { x: c.x + 60, y: c.y } : q;
    this.m = { kind, target, pivot, c, q0: qq, q: qq, axis: s.tk.lock, plane: false, local: false, own: this.basisOf(target), typed: '', neg: false, turn: 0, lastA: Math.atan2(qq.y - c.y, qq.x - c.x), prop, ctrl: false };
    this.update();
    return true;
  }

  /** the move in hand begun again (proportional editing turned on or off mid-move) */
  private restart(): void {
    const m = this.m;
    if (!m) return;
    const keep = { axis: m.axis, plane: m.plane, local: m.local, typed: m.typed, neg: m.neg, q: m.q, q0: m.q0 };
    this.cancel(true);
    if (!this.begin(m.kind, keep.q0) || !this.m) return;
    Object.assign(this.m, keep);
    this.update();
  }

  confirm(): void {
    const m = this.m;
    if (!m) return;
    const D = this.delta();
    this.m = null;
    this.h.live({ modal: null, label: '' });
    this.h.stage.guideLines(null, []);
    const how = `${KIND_HOW[m.kind]}${m.axis !== null ? ` along ${m.plane ? `the ${AXIS.filter((_, i) => i !== m.axis).join('')} plane` : AXIS[m.axis]}${m.local ? ' (its own)' : ''}` : ''}`;
    if (m.prop) {
      const ops = m.prop.st.ops(), key = m.prop.key, o = this.obj(key);
      this.h.stage.sculptEnd();
      if (!ops || !o) { this.h.apply(); return; }
      // (the vertices selected kept with the move: by place)
      const M = m.prop.frame.clone().invert().multiply(D).multiply(m.prop.frame);
      const s = this.s, mv = (p: P3): P3 => (m.kind === 'fatten' ? this.fattened(m, p) : p3(new THREE.Vector3(...p).applyMatrix4(M)));
      addOps(key, ops, `${o.name}: ${plural(m.prop.sel.size, 'vertex')} ${how}${m.kind !== 'fatten' ? `, ${(m.prop.touched.size - m.prop.sel.size).toLocaleString()} more after them` : ''}`,
        { vsel: s.vsel.map(mv), esel: s.esel.map(([a, b]) => [mv(a), mv(b)] as [P3, P3]) });
      return;
    }
    this.how = how;
    try { this.h.stage.modalEnd(true); } finally { this.how = null; }
  }

  cancel(quiet = false): void {
    const m = this.m;
    if (!m) return;
    this.m = null;
    this.h.live({ modal: null, label: '' });
    this.h.stage.guideLines(null, []);
    if (m.prop) { this.h.stage.sculptEnd(); this.h.apply(); } else this.h.stage.modalEnd(false);
    if (!quiet) this.h.say(`${KIND_NAME[m.kind]}: put back`);
  }

  /** the move as the pointer and the keys have it now: shown, and its words */
  private update(): void {
    const m = this.m, st = this.h.stage;
    if (!m) return;
    const D = this.delta();
    if (m.prop) {
      const { st: stroke, dist, frame, touched } = m.prop, T = stroke.T, R = this.s.tk.propR, fall = this.s.tk.propFall;
      const M = frame.clone().invert().multiply(D).multiply(frame), v3 = new THREE.Vector3(), n = new THREE.Vector3();
      const d = m.kind === 'fatten' ? this.fattenBy(m) : 0;
      const now = new Set<number>();
      for (let v = 0; v < T.nV; v++) {
        const w = m.kind === 'fatten' ? (m.prop.sel.has(v) ? 1 : 0) : propWeight(dist[v], R, fall);
        const x0 = stroke.vp0[v * 3], y0 = stroke.vp0[v * 3 + 1], z0 = stroke.vp0[v * 3 + 2];
        if (w <= 0) { if (touched.has(v)) stroke.put(v, x0, y0, z0); continue; }
        now.add(v);
        if (m.kind === 'fatten') { stroke.normal(v, n); stroke.put(v, x0 + n.x * d, y0 + n.y * d, z0 + n.z * d); continue; }
        v3.set(x0, y0, z0).applyMatrix4(M);
        stroke.put(v, x0 + (v3.x - x0) * w, y0 + (v3.y - y0) * w, z0 + (v3.z - z0) * w);
      }
      for (const v of touched) if (!now.has(v)) touched.delete(v);
      for (const v of now) touched.add(v);
      st.sculptShow(stroke);
    } else st.modalSet(D);
    // (the axis it is locked to, through its middle)
    if (m.axis !== null && m.kind !== 'fatten') {
      const B = this.axes(m), ax = new THREE.Vector3().setFromMatrixColumn(B, m.axis), lines: THREE.Vector3[] = [];
      if (m.plane) for (let i = 0; i < 3; i++) { if (i === m.axis) continue; const b = new THREE.Vector3().setFromMatrixColumn(B, i); lines.push(m.pivot.clone().addScaledVector(b, -20), m.pivot.clone().addScaledVector(b, 20)); }
      else lines.push(m.pivot.clone().addScaledVector(ax, -20), m.pivot.clone().addScaledVector(ax, 20));
      st.guideLines(null, lines, AXIS_COLOUR[m.axis]);
    } else st.guideLines(null, []);
    const text = this.words(D);
    this.h.live({ modal: { pivot: m.c, text, reach: m.prop && m.kind !== 'fatten' ? this.s.tk.propR / Math.max(1e-6, this.pixel(m.pivot)) : 0 }, label: '' });
    this.h.say(text);
  }

  // ---- the move from the pointer, the axis and the figures typed

  private typedValue(): number | null {
    const m = this.m!;
    if (!m.typed) return null;
    const v = m.kind === 'grab' || m.kind === 'fatten' ? typedLength(m.typed) : parseFloat(m.typed);
    return v === null || !Number.isFinite(v) ? null : m.neg ? -v : v;
  }

  /** a metre at the pivot, in pixels' worth: how many metres one pixel is there */
  private pixel(p: THREE.Vector3): number {
    const st = this.h.stage, a = st.screenOfWorld(p), cam = st.v.camera;
    return (2 * Math.max(1e-3, a.w) * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / st.v.size().h;
  }

  private delta(): THREE.Matrix4 {
    const m = this.m!, st = this.h.stage, D = new THREE.Matrix4(), P = m.pivot, typed = this.typedValue();
    const axisW = (a: Axis) => new THREE.Vector3().setFromMatrixColumn(this.axes(m), a).normalize();
    if (m.kind === 'fatten') return D;
    if (m.kind === 'grab') {
      let t = new THREE.Vector3();
      if (typed !== null && !m.plane) t = axisW(m.axis ?? 0).multiplyScalar(typed);
      else if (m.axis !== null && !m.plane) {
        // (along the axis: the pointer's move along the axis as the picture shows it)
        const a = axisW(m.axis), s0 = st.screenOfWorld(P), s1 = st.screenOfWorld(P.clone().add(a));
        const sx = s1.x - s0.x, sy = s1.y - s0.y, L2 = sx * sx + sy * sy;
        let along: number;
        if (L2 < 4) along = 0;
        else along = ((m.q.x - m.q0.x) * sx + (m.q.y - m.q0.y) * sy) / L2;
        if (m.ctrl) along = this.stepOf(along);
        t = a.multiplyScalar(along);
      } else {
        const n = m.plane && m.axis !== null ? axisW(m.axis) : st.v.camera.getWorldDirection(new THREE.Vector3());
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, P), a = new THREE.Vector3(), b = new THREE.Vector3();
        const ra = st.ray(m.q0.x, m.q0.y), rb = st.ray(m.q.x, m.q.y);
        // (a plane seen edge on: the picture's own plane, flattened onto it)
        if (Math.abs(ra.direction.dot(n)) < 0.08 && m.plane) {
          const view = new THREE.Plane().setFromNormalAndCoplanarPoint(st.v.camera.getWorldDirection(new THREE.Vector3()), P);
          if (ra.intersectPlane(view, a) && rb.intersectPlane(view, b)) { t.subVectors(b, a); t.addScaledVector(n, -t.dot(n)); }
        } else if (ra.intersectPlane(plane, a) && rb.intersectPlane(plane, b)) t.subVectors(b, a);
        if (m.ctrl) { t.x = this.stepOf(t.x); t.y = this.stepOf(t.y); t.z = this.stepOf(t.z); }
      }
      return D.makeTranslation(t.x, t.y, t.z);
    }
    if (m.kind === 'rotate') {
      // (the pointer's angle about the middle, gone round as far as it has)
      const a = Math.atan2(m.q.y - m.c.y, m.q.x - m.c.x);
      let da = a - m.lastA;
      if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
      m.turn += da; m.lastA = a;
      const toEye = st.v.camera.getWorldPosition(new THREE.Vector3()).sub(P).normalize();
      const ax = m.axis !== null ? axisW(m.axis) : toEye;
      // (anticlockwise in the picture turns anticlockwise about the way it faces: the picture's y runs down)
      let ang = typed !== null ? THREE.MathUtils.degToRad(typed) : -m.turn * (ax.dot(toEye) < 0 ? -1 : 1);
      if (m.ctrl && typed === null) ang = THREE.MathUtils.degToRad(Math.round(THREE.MathUtils.radToDeg(ang) / 5) * 5);
      return D.makeTranslation(P.x, P.y, P.z).multiply(new THREE.Matrix4().makeRotationAxis(ax, ang)).multiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z));
    }
    // (stretch: how far the pointer is from the middle, against how far it was)
    const r0 = Math.max(1, Math.hypot(m.q0.x - m.c.x, m.q0.y - m.c.y)), r1 = Math.hypot(m.q.x - m.c.x, m.q.y - m.c.y);
    let f = typed ?? r1 / r0;
    if (m.ctrl && typed === null) f = Math.round(f * 10) / 10;
    const k = [f, f, f];
    if (m.axis !== null) { if (m.plane) k[m.axis] = 1; else { k[0] = k[1] = k[2] = 1; k[m.axis] = f; } }
    const B = this.axes(m), Bi = B.clone().invert();
    return D.makeTranslation(P.x, P.y, P.z).multiply(B).multiply(new THREE.Matrix4().makeScale(k[0], k[1], k[2])).multiply(Bi).multiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z));
  }

  /** a step of Ctrl's: the grid's, or a centimetre */
  private stepOf(x: number): number { const g = this.s.tk.grid > 0 ? this.s.tk.grid : 0.01; return Math.round(x / g) * g; }

  /** a fatten's distance (m): the pointer's way from the middle against where it started, or the figure typed */
  private fattenBy(m: Modal): number {
    const typed = this.typedValue();
    if (typed !== null) return typed;
    const r0 = Math.hypot(m.q0.x - m.c.x, m.q0.y - m.c.y), r1 = Math.hypot(m.q.x - m.c.x, m.q.y - m.c.y);
    let d = (r1 - r0) * this.pixel(m.pivot) * 0.5;
    if (m.ctrl) d = Math.round(d / 0.001) * 0.001;
    return d;
  }
  private fattened(m: Modal, p: P3): P3 {
    const st = m.prop!.st, T = st.T, v = T.find(p[0], p[1], p[2]);
    if (v < 0) return p;
    return [st.vp[v * 3], st.vp[v * 3 + 1], st.vp[v * 3 + 2]];
  }

  private words(D: THREE.Matrix4): string {
    const m = this.m!, typed = m.typed ? `${m.neg ? '-' : ''}${m.typed}` : '';
    const lock = m.axis === null ? '' : ` along ${m.plane ? `the ${AXIS.filter((_, i) => i !== m.axis).join('')} plane` : AXIS[m.axis]}${m.local ? ' (its own)' : ''}`;
    const prop = m.prop && m.kind !== 'fatten' ? ` · proportional ${Math.round(this.s.tk.propR * 1000)} mm (wheel)` : '';
    let amount: string;
    if (m.kind === 'grab') { const t = new THREE.Vector3().setFromMatrixPosition(D); amount = `${(t.length() * 1000).toFixed(1)} mm`; }
    else if (m.kind === 'fatten') amount = `${(this.fattenBy(m) * 1000).toFixed(1)} mm`;
    else if (m.kind === 'rotate') { const q = new THREE.Quaternion().setFromRotationMatrix(D); amount = `${THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(q.w)))).toFixed(1)}°`; }
    else { const e = D.elements; amount = `× ${Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])).toFixed(3)}`; }
    return `${KIND_NAME[m.kind]}${lock}: ${typed || amount}${prop} · Enter keeps it, Esc puts it back`;
  }

  // ---- the selection's middle and axes

  private idsVerts(o: Obj, ids: readonly number[]): number[] {
    const T = topoOf(o), d = drawOf(o), vs = new Set<number>();
    for (const t of ids) { const k = d[t] ?? -1; if (k >= 0) for (let c = 0; c < 3; c++) vs.add(T.vOf[k * 3 + c]); }
    return [...vs];
  }
  private middle(T: Topo, vs: Iterable<number>): THREE.Vector3 {
    const b = new THREE.Box3(), p = new THREE.Vector3();
    for (const v of vs) b.expandByPoint(vpos(T, v, p));
    return b.getCenter(new THREE.Vector3());
  }
  private center(t: GizmoTarget): Pt {
    const st = this.h.stage, b = st.bounds(t.kind === 'objects' ? t.keys : [t.key]);
    const c = st.screenOfWorld(b.getCenter(new THREE.Vector3()));
    return { x: c.x + 80, y: c.y };
  }

  /** the selection's own axes in the scene's frame (Blender's Normal orientation): its faces' normal the third, the first
   *  the scene's X laid square to it */
  private basisOf(t: GizmoTarget): THREE.Matrix4 {
    const st = this.h.stage, n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const add = (o: Obj, ks: Iterable<number>, F: THREE.Matrix4) => {
      const T = topoOf(o), nm = new THREE.Matrix3().getNormalMatrix(F);
      for (const k of ks) {
        if (T.vOf[k * 3] < 0) continue;
        vpos(T, T.vOf[k * 3], a); vpos(T, T.vOf[k * 3 + 1], b); vpos(T, T.vOf[k * 3 + 2], c);
        n.add(b.sub(a).cross(c.sub(a)).applyMatrix3(nm));
      }
    };
    if (t.kind === 'objects') for (const key of t.keys) { const o = this.obj(key); if (o) add(o, topoOf(o).vTris.flatMap((x) => x), st.frameOf(key)); }
    else {
      const o = this.obj(t.key);
      if (o) {
        const T = topoOf(o), d = drawOf(o), ks = new Set<number>();
        if (t.kind === 'ids') for (const id of t.ids) { const k = d[id] ?? -1; if (k >= 0) ks.add(k); }
        else for (const v of t.verts) for (const k of T.vTris[v]) ks.add(k);
        add(o, ks, st.frameOf(t.key));
      }
    }
    if (n.lengthSq() < 1e-20) n.set(0, 0, 1);
    n.normalize();
    const x = new THREE.Vector3(1, 0, 0);
    if (Math.abs(x.dot(n)) > 0.9) x.set(0, 1, 0);
    x.addScaledVector(n, -x.dot(n)).normalize();
    const y = new THREE.Vector3().crossVectors(n, x);
    return new THREE.Matrix4().makeBasis(x, y, n);
  }
  /** the axes a move locks to: the scene's, or the selection's own */
  private axes(m: Modal): THREE.Matrix4 { return m.local ? m.own : IDENTITY; }

  // ---- the mesh's own tools

  private worked(): { o: Obj; T: Topo; vs: number[] } | null {
    const s = this.s, o = this.obj(s.active);
    if (!o || o.inst) return null;
    return { o, T: topoOf(o), vs: this.h.selVerts(o) };
  }

  /** E: the open edges selected drawn out into a strip (a hem's or a flap's edge lengthened), then moved */
  extrude(): boolean {
    const a = this.worked(), s = this.s;
    if (!a) { this.h.say('Extrude: select the edges of an object first'); return true; }
    const { o, T } = a;
    const es = this.selEdges(o, T).filter((e) => openEdge(T, e));
    if (!es.length) { this.h.say('Extrude: select open edges (the cloth\'s edge: a hem, a flap\'s, an opening\'s)'); return true; }
    // (each edge's strip: out along the surface, away from the face it is the edge of, 5 mm to begin with)
    const out = new Map<number, THREE.Vector3>(), p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
    for (const e of es) {
      const E = T.edges[e], k = E.tris[0];
      const third = [0, 1, 2].map((c) => T.vOf[k * 3 + c]).find((v) => v !== E.a && v !== E.b)!;
      vpos(T, E.a, p); vpos(T, E.b, q); vpos(T, third, r);
      const along = q.clone().sub(p).normalize(), mid = p.clone().add(q).multiplyScalar(0.5), away = mid.clone().sub(r);
      away.addScaledVector(along, -away.dot(along)).normalize();
      for (const v of [E.a, E.b]) { const w = out.get(v) ?? new THREE.Vector3(); out.set(v, w.add(away)); }
    }
    const moved = new Map<number, THREE.Vector3>();
    for (const [v, w] of out) moved.set(v, vpos(T, v).addScaledVector(w.normalize(), 0.005));
    const shape: { f: number; r: Ref; p: number[] }[] = [];
    for (const e of es) {
      const E = T.edges[e], k = E.tris[0], ca = cornerOf(T, k, E.a), cb = cornerOf(T, k, E.b);
      // (wound as the face it leaves: its edge gone round the other way)
      const [x, y] = (ca + 1) % 3 === cb ? [E.b, E.a] : [E.a, E.b];
      const ref: Ref = [T.mesh.id[k], 1 / 3, 1 / 3];
      const X = vpos(T, x), Y = vpos(T, y), X2 = moved.get(x)!, Y2 = moved.get(y)!;
      const f = shape.length / 2;
      shape.push({ f, r: ref, p: [...X.toArray(), ...Y.toArray(), ...Y2.toArray()] }, { f, r: ref, p: [...X.toArray(), ...Y2.toArray(), ...X2.toArray()] });
    }
    const ops: GeoOp[] = [{ op: OP.SHAPE, ids: [], shape }];
    const vsel = [...moved.values()].map(p3), esel = es.map((e) => { const E = T.edges[e]; return [p3(moved.get(E.a)!), p3(moved.get(E.b)!)] as [P3, P3]; });
    addOps(o.key, ops, `${o.name}: ${plural(es.length, 'edge')} extruded`, { vsel, esel, sel: [], osel: [] });
    if (s.tk.tool !== 'vsel') s.setTk({ tool: 'vsel' });
    return this.begin('grab');
  }

  /** the edges of the selection in the object worked in (those selected, and those between vertices selected) */
  private selEdges(o: Obj, T: Topo): number[] {
    const s = this.s, es = new Set<number>(), vs = new Set(s.vsel.map((q) => T.find(q[0], q[1], q[2])).filter((v) => v >= 0));
    for (const [a, b] of s.esel) { const e = T.edgeOf(T.find(a[0], a[1], a[2]), T.find(b[0], b[1], b[2])); if (e >= 0) es.add(e); }
    for (const v of vs) for (const e of T.vEdges[v]) { const E = T.edges[e]; if (vs.has(E.a) && vs.has(E.b)) es.add(e); }
    if (!es.size && s.sel.length && s.active === o.key) {
      const d = drawOf(o), ks = new Set(s.sel.map((t) => d[t] ?? -1).filter((k) => k >= 0));
      for (const k of ks) for (let c = 0; c < 3; c++) { const e = T.edgeOf(T.vOf[k * 3 + c], T.vOf[k * 3 + (c + 1) % 3]); if (e >= 0 && T.edges[e].tris.some((j) => !ks.has(j))) es.add(e); }
    }
    return [...es];
  }

  /** F: a face where the selection says (Blender's Fill / Make Edge-Face) */
  fill(): void {
    const a = this.worked();
    if (!a) { this.h.say('Fill: select the edges or vertices of an object first'); return; }
    const { o, T } = a, eye = this.h.stage.eyeIn(o.key);
    const es = this.selEdges(o, T), vs = new Set(a.vs);
    const ref = (v: number) => refAt(T, v)!;
    // (wound as the faces it meets have it: an open edge it shares gone round the other way; else facing the eye)
    const wind = (loop: number[]): number[] => {
      for (let i = 0; i < loop.length; i++) {
        const x = loop[i], y = loop[(i + 1) % loop.length], e = T.edgeOf(x, y);
        if (e < 0 || !openEdge(T, e)) continue;
        const k = T.edges[e].tris[0], cx = cornerOf(T, k, x), cy = cornerOf(T, k, y);
        return (cx + 1) % 3 === cy ? [...loop].reverse() : loop;
      }
      const P = loop.map((v) => vpos(T, v)), n = new THREE.Vector3(), mid = new THREE.Vector3();
      P.forEach((p, i) => { const q = P[(i + 1) % P.length]; n.x += (p.y - q.y) * (p.z + q.z); n.y += (p.z - q.z) * (p.x + q.x); n.z += (p.x - q.x) * (p.y + q.y); mid.add(p); });
      mid.divideScalar(P.length);
      return n.dot(eye.clone().sub(mid)) < 0 ? [...loop].reverse() : loop;
    };
    const made = (loop: number[], what: string) => {
      const ring = wind(loop), P = ring.map((v) => vpos(T, v)), n = new THREE.Vector3();
      P.forEach((p, i) => { const q = P[(i + 1) % P.length]; n.x += (p.y - q.y) * (p.z + q.z); n.y += (p.z - q.z) * (p.x + q.x); n.z += (p.x - q.x) * (p.y + q.y); });
      if (n.lengthSq() < 1e-20) { this.h.say('Fill: those lie in a line'); return; }
      const tris = ring.length === 3 ? [ring as [number, number, number]] : earClip(T, ring, n.normalize());
      if (!tris) { this.h.say('Fill: no face fits that ring (it crosses itself as seen across it)'); return; }
      const add: AddTri[] = tris.map(([x, y, z]) => ({ f: 0, c: [ref(x), ref(y), ref(z)] }));
      addOps(o.key, [{ op: OP.ADD, ids: [], tris: add }], `${o.name}: ${what} filled (${plural(add.length, 'triangle')})`, { vsel: [], esel: [] });
    };
    // two edges apart: the face between them, the way round that does not cross
    if (es.length === 2) {
      const A = T.edges[es[0]], B = T.edges[es[1]], shared = [A.a, A.b].filter((v) => v === B.a || v === B.b);
      if (shared.length === 1) { const s0 = shared[0], x = A.a === s0 ? A.b : A.a, y = B.a === s0 ? B.b : B.a; made([x, s0, y], 'two edges'); return; }
      const d = (u: number, v: number) => vpos(T, u).distanceTo(vpos(T, v));
      const straight = d(A.a, B.a) + d(A.b, B.b) <= d(A.a, B.b) + d(A.b, B.a);
      made(straight ? [A.a, A.b, B.b, B.a] : [A.a, A.b, B.a, B.b], 'two edges');
      return;
    }
    // a ring of edges: the face across it
    if (es.length >= 3) {
      const ring = this.ringOf(T, es);
      if (ring) { made(ring, `a ring of ${es.length} edges`); return; }
    }
    // vertices: three a triangle; more, in the order of the open edges round them
    if (vs.size === 3) { made([...vs], 'three corners'); return; }
    if (vs.size > 3) {
      const ring = this.ringOf(T, this.selEdgesOfVerts(T, vs)) ?? this.orderRound(T, [...vs]);
      made(ring, `${vs.size} corners`);
      return;
    }
    this.h.say('Fill: select two edges, three corners, or a ring of edges or vertices');
  }
  private selEdgesOfVerts(T: Topo, vs: Set<number>): number[] {
    const es: number[] = [];
    for (const v of vs) for (const e of T.vEdges[v]) { const E = T.edges[e]; if (E.a === v && vs.has(E.b)) es.push(e); }
    return es;
  }
  /** edges `es` in order round a ring (null: they do not make one) */
  private ringOf(T: Topo, es: number[]): number[] | null {
    const nb = new Map<number, number[]>();
    for (const e of es) { const E = T.edges[e]; for (const [x, y] of [[E.a, E.b], [E.b, E.a]]) { const l = nb.get(x) ?? []; l.push(y); nb.set(x, l); } }
    if ([...nb.values()].some((l) => l.length !== 2)) return null;
    const start = T.edges[es[0]].a, ring = [start];
    let prev = -1, cur = start;
    for (;;) {
      const l = nb.get(cur)!, next = l[0] === prev ? l[1] : l[0];
      if (next === start) break;
      if (ring.includes(next)) return null;
      ring.push(next); prev = cur; cur = next;
    }
    return ring.length === nb.size ? ring : null;
  }
  /** vertices with no edges between them put in order round their middle, as seen along their normal */
  private orderRound(T: Topo, vs: number[]): number[] {
    const P = vs.map((v) => vpos(T, v)), mid = P.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(P.length);
    const n = new THREE.Vector3();
    for (let i = 0; i < P.length; i++) n.add(P[i].clone().sub(mid).cross(P[(i + 1) % P.length].clone().sub(mid)));
    if (n.lengthSq() < 1e-20) n.set(0, 0, 1);
    n.normalize();
    const u = new THREE.Vector3(1, 0, 0);
    if (Math.abs(u.dot(n)) > 0.9) u.set(0, 1, 0);
    u.addScaledVector(n, -u.dot(n)).normalize();
    const w = new THREE.Vector3().crossVectors(n, u);
    return vs.map((v, i) => ({ v, a: Math.atan2(P[i].clone().sub(mid).dot(w), P[i].clone().sub(mid).dot(u)) })).sort((a, b) => a.a - b.a).map((x) => x.v);
  }

  /** M: the selection's vertices met at their middle */
  merge(): void {
    const a = this.worked();
    if (!a || a.vs.length < 2) { this.h.say('Merge: select two vertices or more'); return; }
    const { o, T, vs } = a, mid = this.middle(T, vs);
    const st = new Stroke(o, []);
    for (const v of vs) st.put(v, mid.x, mid.y, mid.z);
    const ops = st.ops();
    if (ops) addOps(o.key, [...ops, ...this.collapsed(T, [vs])], `${o.name}: ${plural(vs.length, 'vertex')} merged at their middle`, { vsel: [p3(mid)], esel: [] });
  }

  /** the triangles a merge leaves with no area (two of their corners in one group met), taken away as Blender does */
  private collapsed(T: Topo, groups: number[][]): GeoOp[] {
    const ids = new Set<number>();
    for (const g of groups) {
      const in_ = new Set(g);
      for (const v of g) for (const k of T.vTris[v]) {
        let n = 0;
        for (let c = 0; c < 3; c++) if (in_.has(T.vOf[k * 3 + c])) n++;
        const id = T.mesh.id[k];
        if (n >= 2 && id >= 0) ids.add(id);
      }
    }
    return ids.size ? [{ op: OP.DELETE, ids: [...ids] }] : [];
  }

  /** Alt+M: the selection's vertices within `d` of each other met (the editor welds what meets) */
  mergeByDistance(d: number): void {
    const a = this.worked();
    if (!a) { this.h.say('Merge by distance: select vertices first'); return; }
    const { o, T } = a, vs = a.vs.length ? a.vs : Array.from({ length: T.nV }, (_, v) => v).filter((v) => T.vTris[v].length);
    const st = new Stroke(o, []), done = new Set<number>(), groups: number[][] = [];
    let n = 0;
    for (const v of vs) {
      if (done.has(v)) continue;
      const P = vpos(T, v), group = [v];
      for (const w of vs) if (w !== v && !done.has(w) && vpos(T, w).distanceTo(P) <= d) group.push(w);
      for (const w of group) done.add(w);
      if (group.length < 2) continue;
      const mid = this.middle(T, group);
      for (const w of group) st.put(w, mid.x, mid.y, mid.z);
      groups.push(group);
      n += group.length - 1;
    }
    const ops = st.ops();
    if (ops && n) addOps(o.key, [...ops, ...this.collapsed(T, groups)], `${o.name}: ${plural(n, 'vertex')} merged (within ${d * 1000} mm)`, { vsel: [], esel: [] });
    else this.h.say(`Merge by distance: none within ${d * 1000} mm`);
  }

  /** Ctrl+L: everything joined to the selection */
  linked(): void {
    const a = this.worked(), s = this.s;
    if (!a) return;
    const { o, T } = a, m = meshOf(o), d = drawOf(o), nt = m.idx.length / 3, seen = new Uint8Array(nt), todo: number[] = [];
    for (const v of a.vs) for (const k of T.vTris[v]) if (!seen[k]) { seen[k] = 1; todo.push(k); }
    for (const t of s.sel) { const k = d[t] ?? -1; if (k >= 0 && !seen[k]) { seen[k] = 1; todo.push(k); } }
    for (let h = 0; h < todo.length; h++) for (let c = 0; c < 3; c++) for (const j of T.vTris[T.vOf[todo[h] * 3 + c]] ?? []) if (!seen[j]) { seen[j] = 1; todo.push(j); }
    if (s.tk.tool === 'vsel') { const vs = new Set<number>(); for (const k of todo) for (let c = 0; c < 3; c++) vs.add(T.vOf[k * 3 + c]); s.select({ vsel: [...vs].map((v) => p3(vpos(T, v))), esel: [] }); }
    else s.select({ sel: todo.map((k) => m.id[k]), osel: [], vsel: [], esel: [] });
    this.h.say(`${o.name}: everything joined selected`);
  }

  /** Ctrl+= and Ctrl+-: the selection a ring of triangles (or vertices) larger or smaller */
  grow(by: 1 | -1): void {
    const a = this.worked(), s = this.s;
    if (!a) return;
    const { o, T } = a;
    if (s.tk.tool === 'vsel' || s.vsel.length) {
      const vs = new Set(a.vs), out = new Set<number>();
      if (by > 0) { for (const v of vs) { out.add(v); for (const e of T.vEdges[v]) { out.add(T.edges[e].a); out.add(T.edges[e].b); } } }
      else for (const v of vs) if (T.vEdges[v].every((e) => vs.has(T.edges[e].a) && vs.has(T.edges[e].b))) out.add(v);
      s.select({ vsel: [...out].map((v) => p3(vpos(T, v))), esel: [] });
      return;
    }
    const m = meshOf(o), d = drawOf(o), ks = new Set(s.sel.map((t) => d[t] ?? -1).filter((k) => k >= 0)), out = new Set<number>();
    const touches = (k: number, f: (j: number) => boolean) => { for (let c = 0; c < 3; c++) for (const j of T.vTris[T.vOf[k * 3 + c]]) if (f(j)) return true; return false; };
    if (by > 0) for (const k of ks) { out.add(k); for (let c = 0; c < 3; c++) for (const j of T.vTris[T.vOf[k * 3 + c]]) out.add(j); }
    else for (const k of ks) if (!touches(k, (j) => !ks.has(j))) out.add(k);
    s.select({ sel: [...out].map((k) => m.id[k]) });
  }

  // ---- the clean-up tools: the vertices selected put in order

  /** a chain of the selected vertices from one end to the other (along their edges; else by nearness), and whether it
   *  closes on itself */
  chain(T: Topo, vs: number[]): { list: number[]; closed: boolean } {
    const set = new Set(vs), nb = new Map<number, number[]>();
    for (const v of vs) nb.set(v, T.vEdges[v].map((e) => (T.edges[e].a === v ? T.edges[e].b : T.edges[e].a)).filter((w) => set.has(w)));
    // (along the open edges first where the selection is a piece's outline)
    const open = (v: number) => (nb.get(v) ?? []).filter((w) => { const e = T.edgeOf(v, w); return e >= 0 && openEdge(T, e); });
    const next = (v: number) => (open(v).length ? open(v) : nb.get(v) ?? []);
    const ends = vs.filter((v) => next(v).length === 1);
    const start = ends[0] ?? vs[0], list = [start], seen = new Set([start]);
    for (let cur = start; ;) {
      const n = next(cur).find((w) => !seen.has(w));
      if (n === undefined) break;
      list.push(n); seen.add(n); cur = n;
    }
    if (list.length < vs.length) {
      // (vertices with no edges between them: nearest next)
      const rest = vs.filter((v) => !seen.has(v));
      while (rest.length) {
        const last = vpos(T, list[list.length - 1]);
        let bi = 0, bd = Infinity;
        rest.forEach((v, i) => { const d = vpos(T, v).distanceToSquared(last); if (d < bd) { bd = d; bi = i; } });
        list.push(rest.splice(bi, 1)[0]);
      }
    }
    const closed = !ends.length && list.length > 2 && next(list[list.length - 1]).includes(list[0]);
    return { list, closed };
  }

  /** the vertices selected put in order (their chain) and each moved where `f` says (a string: why not) */
  private reshape(label: string, f: (T: Topo, list: number[], closed: boolean) => string | ((i: number) => THREE.Vector3)): void {
    const a = this.worked();
    if (!a || a.vs.length < 3) { this.h.say(`${label}: select three vertices or more (a run of an edge, an outline)`); return; }
    const { o, T, vs } = a, { list, closed } = this.chain(T, vs), st = new Stroke(o, []);
    const to = f(T, list, closed);
    if (typeof to === 'string') { this.h.say(`${label}: ${to}`); return; }
    const places = list.map((_, i) => to(i));
    list.forEach((v, i) => st.put(v, places[i].x, places[i].y, places[i].z));
    const ops = st.ops();
    if (!ops) { this.h.say(`${label}: nothing to change`); return; }
    const vsel = vs.map((v) => p3(new THREE.Vector3(st.vp[v * 3], st.vp[v * 3 + 1], st.vp[v * 3 + 2])));
    addOps(o.key, ops, `${o.name}: ${plural(vs.length, 'vertex')} ${label.toLowerCase()}`, { vsel, esel: [] });
  }

  /** the run of vertices onto the straight line between its ends, spaced as they were along it */
  straighten(): void {
    this.reshape('Straightened', (T, list, closed) => {
      if (closed) return 'a ring has no ends: select a run with two';
      const A = vpos(T, list[0]), B = vpos(T, list[list.length - 1]), L = this.lengths(T, list), tot = L[L.length - 1] || 1;
      return (i: number) => A.clone().lerp(B, L[i] / tot);
    });
  }
  /** the vertices onto the circle that fits them best (LoopTools' Circle), their order kept */
  round(): void {
    this.reshape('Made round', (T, list, closed) => {
      const P = list.map((v) => vpos(T, v)), mid = P.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(P.length);
      const n = this.normalOf(P, mid), u = P[0].clone().sub(mid);
      u.addScaledVector(n, -u.dot(n));
      if (u.lengthSq() < 1e-16) return 'they lie at one point';
      u.normalize();
      const w = new THREE.Vector3().crossVectors(n, u);
      const r = P.reduce((s, p) => s + Math.hypot(p.clone().sub(mid).dot(u), p.clone().sub(mid).dot(w)), 0) / P.length;
      // (each where it was round the ring, the gaps between them evened; an open run along its arc)
      const ang = P.map((p) => Math.atan2(p.clone().sub(mid).dot(w), p.clone().sub(mid).dot(u)));
      const unwrap = [ang[0]];
      for (let i = 1; i < ang.length; i++) { let d = ang[i] - ang[i - 1]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; unwrap.push(unwrap[i - 1] + d); }
      const span = closed ? Math.sign(unwrap[unwrap.length - 1] - unwrap[0] || 1) * 2 * Math.PI : unwrap[unwrap.length - 1] - unwrap[0];
      const N = closed ? list.length : list.length - 1;
      return (i: number) => { const a = unwrap[0] + (span * i) / N; return mid.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); };
    });
  }
  /** the vertices spaced evenly along the line through them (LoopTools' Space), the line's shape kept */
  even(): void {
    this.reshape('Evened out', (T, list, closed) => {
      const ring = closed ? [...list, list[0]] : list, P = ring.map((v) => vpos(T, v)), L = this.lengths(T, ring), tot = L[L.length - 1];
      if (tot <= 0) return 'they lie at one point';
      const at = (s: number) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const t = (s - L[i - 1]) / Math.max(1e-12, L[i] - L[i - 1]); return P[i - 1].clone().lerp(P[i], t); };
      const N = ring.length - 1;
      return (i: number) => at((tot * i) / N);
    });
  }
  /** the line through the vertices smoothed (LoopTools' Relax): each to the middle of its neighbours, a few times, the
   *  ends of an open run kept */
  relax(times = 4): void {
    this.reshape('Relaxed', (T, list, closed) => {
      let P = list.map((v) => vpos(T, v));
      for (let k = 0; k < times; k++) {
        P = P.map((p, i) => {
          if (!closed && (i === 0 || i === P.length - 1)) return p;
          const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length];
          return p.clone().lerp(a.clone().add(b).multiplyScalar(0.5), 0.5);
        });
      }
      return (i: number) => P[i];
    });
  }
  /** the vertices onto the flat that fits them best */
  flatten(): void {
    this.reshape('Flattened', (T, list) => {
      const P = list.map((v) => vpos(T, v)), mid = P.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(P.length), n = this.normalOf(P, mid);
      return (i: number) => P[i].clone().addScaledVector(n, -P[i].clone().sub(mid).dot(n));
    });
  }
  private lengths(T: Topo, list: number[]): number[] {
    const L = [0];
    for (let i = 1; i < list.length; i++) L.push(L[i - 1] + vpos(T, list[i]).distanceTo(vpos(T, list[i - 1])));
    return L;
  }
  private normalOf(P: THREE.Vector3[], mid: THREE.Vector3): THREE.Vector3 {
    const n = new THREE.Vector3();
    for (let i = 0; i < P.length; i++) n.add(P[i].clone().sub(mid).cross(P[(i + 1) % P.length].clone().sub(mid)));
    if (n.lengthSq() < 1e-20) n.set(0, 1, 0);
    return n.normalize();
  }
}

