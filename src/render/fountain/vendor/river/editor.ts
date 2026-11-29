// The river tool. Rivers are paths of nodes: each node a centre point with a width handle either side (the outer
// nodes) and its own depth, level, fall and speed; each river its own settings. The handles are drawn over the
// picture, but not where the picture has something in front of them (overlay.ts), and picked on the screen.
//
// Rivers and rocks are entities as Clay has them (the sculptor's store, flight-sim/src/sculptor): a click on any part
// of one selects it, a click on nothing deselects (a drag is the camera's, not a click), Esc deselects. Only the
// selected river shows its path, its nodes and its banks. Each can be hidden (not in the scene at all: not built,
// nothing to click; still saved), locked (drawn and pickable, but no handles) and deleted: from the layers list (eye,
// padlock, bin; a double-click renames), from the menu a right-click on one opens, or Delete.
//
// The input follows Clay's (Kobina, 6 Nov 2026): a press on a node selects it and drags the selection; Ctrl or ⌘ adds
// a node to the selection or takes it out (a click toggles, a drag on empty ground boxes nodes in); Shift picks the
// range along the river from the node clicked before; Shift never adds. A double-click on a node takes it out, on the
// river between two nodes puts one in. A bank handle drags anywhere: across the flow it sets that side's width, along
// it where along the river that width applies (spine.ts; Shift keeps it to whichever of the two it moved most, Alt
// does both sides alike, a double-click puts it back square across from its node). F switches the way the selected
// river runs (not a river with falls: its water would climb them). Chevrons along each centre path point downstream.
// Draw river (D):
// click along the ground, Enter or a double-click to finish, Esc to drop it. Rocks (R): click to put one down, drag to
// move, double-click to take it away. Delete takes out the selected nodes (or rock); Ctrl/⌘ Z undoes, Shift Ctrl/⌘ Z
// redoes. E hides or shows the tool. Every change rebuilds the rivers (in the worker; the latest change wins).
// A selected river's falls show their lip: the edge the water goes over, a curve across the river with a handle at
// each bank and one in the middle (cyan). It follows the cliff's edge until one is dragged; dragging moves that
// handle along the flow (out over the drop or back from it), and the node it belongs to keeps the lip's shape.
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { BED_LABELS, DEFAULT_SETTINGS, TINT_LABELS, defaultWorld, inScene, isLocked, isShown, newId, reversed, type River, type RiverNode, type RiverWorld, type Rock } from './model';
import type { RiverScene } from './scene';
import { MIN_SPEED, lipCurve, type FallOut } from './build';
import { KEY_GAP, capOut, capT, nearestOn, pointAt, spine, widthAt, type Spine } from './spine';
import { EditorOverlay } from './overlay';
import { EntityMenu, LayersPanel, type LayerHost, type LayerItem } from './layers';

type Mode = 'select' | 'draw' | 'rocks';
/** a handle: a node, its banks, a rock; or a point of a fall's lip (i: the fall in the last build, j: 0 its left
 *  end, 1 its middle, 2 its right end) */
interface Handle { kind: 'node' | 'left' | 'right' | 'rock' | 'lip' | 'cap' | 'shore'; river: string; i: number; j?: number; p: THREE.Vector3; pt: number }

/** an end of a river (its first node or its last), as its outline is drawn from: the node, out away from the river
 *  and the river's left across, the node's widths; the most its corners may go back (short of the next node) */
interface EndFrame { x: number; z: number; tx: number; tz: number; lx: number; lz: number; wl: number; wr: number; back: number }

const SQUARE: [number, number][] = [[-1, 0], [1, 0]];
/** an end's outline points (its corners at least) */
const capOf = (nd: RiverNode): [number, number][] => (nd.cap ?? SQUARE).map(([t, o]) => [t, o] as [number, number]);
/** an outline put back on its node: none if it is square */
const setCap = (nd: RiverNode, cap: [number, number][]) => { if (cap.length === 2 && !cap[0][1] && !cap[1][1]) delete nd.cap; else nd.cap = cap; };

const PICK = 11;
/** how far a press may move and still be a click (px): further, it was the camera's drag */
const CLICK = 5;
type RGB = [number, number, number];
/** the selected river's nodes (pale blue), the ones picked (amber), its banks (orange), its path; its ends' outlines
 *  and their points (violet, as Clay's outline ring) */
// ACCRA: the centre path in Clay's paths' deep yellow (0xffd21a; Kobina, 12 Nov 2026)
const NODE: RGB = [0.6, 0.85, 1], NODE_ON: RGB = [1, 0.85, 0.2], BANK: RGB = [1, 0.5, 0.15], PATH: RGB = [1, 0.824, 0.102], BANK_LINE: RGB = [1, 0.55, 0.2], DRAWING: RGB = [0.4, 1, 0.6];
const CAP: RGB = [0.73, 0.55, 1];
/** ACCRA: each bank's shore (Kobina, 13 Nov 2026: "an outer node's shore length"): a handle out past its bank handle
 *  where the bank meets the ground as it was (sand; brighter where the node sets its own), its line along the river */
const SHORE: RGB = [0.85, 0.72, 0.45], SHORE_ON: RGB = [1, 0.86, 0.55], SHORE_LINE: RGB = [0.78, 0.66, 0.42];

/** ACCRA: the tool run inside another editor (the game's, Clay): it routes the presses, double-clicks and keys to the tool
 *  (down, double, key), keeps the undo and the rivers (each change given to it), and shows the tool's messages. The tool
 *  draws and drags its handles as it does on its own page, and builds nothing itself */
export interface RiverEditorHost {
  /** a change begins (one undo step: a drag's first move, a click's change) */
  begin(label: string): void;
  /** the rivers as the change leaves them (a drag's every move, `final` at its end and for a click's change) */
  changed(world: RiverWorld, final: boolean): void;
  /** a message for the status line (`warn`: a refusal) */
  say(msg: string, warn: boolean): void;
}

export class RiverEditor implements LayerHost {
  private readonly draw: EditorOverlay;
  get overlay(): THREE.Scene { return this.draw.scene; }
  world: RiverWorld;
  private mode: Mode = 'select';
  private shown = true;
  private sel = { river: null as string | null, nodes: new Set<number>(), anchor: -1, rock: null as string | null };
  handles: Handle[] = [];
  private readonly undo: string[] = [];
  private readonly redo: string[] = [];
  private drawing: RiverNode[] | null = null;
  private drag: {
    h: Handle; start: Map<number, [number, number]>; y: number; from: THREE.Vector3; alt: boolean; moved: boolean; lip?: { f: FallOut; base: THREE.Vector3; shape: [number, number, number] };
    /** a bank's: the river's path as the press found it, and the handle's width and offset along it then (at an end,
     *  its corner: how far out); an end's, the frame its outline is drawn in */
    bank?: { sp: Spine; w0: number; o0: number; end?: EndFrame };
    cap?: EndFrame;
    /** ACCRA: a shore's: its bank handle's point and the way out across from it */
    shore?: { base: THREE.Vector3; dx: number; dz: number };
  } | null = null;
  private box: { x0: number; y0: number; el: HTMLDivElement } | null = null;
  private readonly ray = new THREE.Raycaster();
  /** a press that may be a click (left: pick what is under it; right: its menu), until it moves */
  private press: { x: number; y: number; b: number } | null = null;
  private readonly layers: LayersPanel;
  private readonly menu = new EntityMenu();
  private dirty = true;
  private rebuildAt = 0;
  private readonly status: HTMLDivElement;
  /** a message that stays a few seconds at the top of the screen (a river that cannot be switched, ...) */
  private readonly toast: HTMLDivElement;
  private toastTimer = 0;
  private folder: GUI;
  private riverFolder: GUI | null = null;
  private nodeFolder: GUI | null = null;

  constructor(initial: RiverWorld, private readonly rivers: RiverScene, private readonly camera: THREE.PerspectiveCamera, private readonly canvas: HTMLCanvasElement,
    private readonly controls: OrbitControls, gui: GUI, private readonly host: RiverEditorHost | null = null) {
    this.world = structuredClone(initial);
    // (a world saved before a setting existed takes its default)
    for (const r of this.world.rivers) r.settings = { ...DEFAULT_SETTINGS, ...r.settings };
    this.draw = new EditorOverlay(canvas);
    this.status = document.createElement('div');
    Object.assign(this.status.style, { position: 'fixed', left: '10px', bottom: '10px', padding: '6px 9px', borderRadius: '6px', font: '11px/1.4 ui-monospace, Menlo, monospace', color: '#e8eef2', background: 'rgba(10,14,18,0.62)', pointerEvents: 'none', whiteSpace: 'pre' });
    if (!host) document.body.appendChild(this.status);   // ACCRA: the host's status line instead
    this.toast = document.createElement('div');
    Object.assign(this.toast.style, {
      position: 'fixed', left: '50%', top: '14px', transform: 'translateX(-50%)', maxWidth: 'min(640px, calc(100vw - 32px))', padding: '9px 13px', borderRadius: '7px',
      font: '12px/1.45 ui-monospace, Menlo, monospace', color: '#eaf3f7', background: 'rgba(10,14,18,0.86)', border: '1px solid rgba(160,200,220,0.45)',
      pointerEvents: 'none', whiteSpace: 'pre-wrap', display: 'none', zIndex: '20',
    });
    if (!host) document.body.appendChild(this.toast);
    // the panel
    this.folder = gui.addFolder('river tool');
    const actions = {
      select: () => this.setMode('select'), draw: () => this.setMode('draw'), rocks: () => this.setMode('rocks'),
      save: () => void this.save(), reset: () => this.change(() => { this.world = defaultWorld(); this.deselect(); }),
      deleteRiver: () => { if (this.sel.river) this.remove(this.sel.river); },
      toggle: () => this.toggle(), switchFlow: () => this.switchFlow(),
    };
    this.folder.add(actions, 'select').name('select / move (V)');
    this.folder.add(actions, 'draw').name('draw a river (D)');
    this.folder.add(actions, 'rocks').name('rocks (R)');
    this.folder.add(actions, 'toggle').name('show / hide the tool (E)');
    this.folder.add(actions, 'switchFlow').name('switch flow direction (F)');
    this.folder.add(actions, 'deleteRiver').name('delete the river');
    this.folder.add(actions, 'save').name('save');
    this.folder.add(actions, 'reset').name('back to the default');
    // the layers: every river and rock, each shown or hidden, locked or free, deleted (Clay's Layers panel)
    const lf = this.folder.addFolder('layers');
    this.layers = new LayersPanel(lf.$children, this);
    this.folder.open();
    gui.open();
    // ACCRA: inside a host its presses, double-clicks and keys are the host's to route (down, double, key)
    if (!host) window.addEventListener('pointerdown', this.onDown, { capture: true });
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    if (!host) window.addEventListener('dblclick', this.onDouble, { capture: true });
    if (!host) window.addEventListener('keydown', this.onKey);
    // (the right button is the camera's drag, and a click of it the menu: never the browser's)
    if (!host) canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    rivers.onBuilt = ((prev) => (b) => { prev?.(b); this.dirty = true; })(rivers.onBuilt);
    this.panels();
  }

  // ------------------------------------------------------------------------------------------------ the frame

  frame(_dt: number): void {
    void _dt;
    if (!this.host && this.rebuildAt && performance.now() > this.rebuildAt) { this.rebuildAt = 0; this.rivers.build(inScene(this.world)); }
    if (this.dirty) { this.dirty = false; this.redraw(); }
    this.draw.visible = this.shown;
    this.draw.frame(this.camera);
    this.layers.refresh();
  }

  /** the scene's depth: what is in front of the handles hides them */
  setDepth(t: THREE.Texture | null): void { this.draw.setDepth(t); }

  /** after the overlay is drawn: which handles were seen, for picking */
  afterDraw(renderer: THREE.WebGLRenderer): void { this.draw.afterDraw(renderer, this.camera); }

  /** the river whose water is at (x, z) (nearest centre), or null (one in the scene) */
  riverAt(x: number, z: number): River | null {
    let best: River | null = null, bd = Infinity;
    for (const r of this.world.rivers) if (isShown(r)) for (const n of r.nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = r; } }
    return best;
  }

  // ------------------------------------------------------------------------------------------------ changes

  /** a change: kept for undo, then the handles and (shortly, unless `soon` is null: nothing built changed) the rivers
   *  rebuilt */
  private change(fn: () => void, soon: number | null = 40): void {
    // ACCRA: inside a host: its undo step, the change given to it
    if (this.host) { this.host.begin('Reshape river'); fn(); this.took = true; this.host.changed(this.world, true); this.touched(null); return; }
    this.undo.push(JSON.stringify(this.world));
    if (this.undo.length > 200) this.undo.shift();
    this.redo.length = 0;
    fn();
    this.touched(soon);
  }

  /** the handles redrawn and the panels; the rivers rebuilt after `soon` ms (null: not, a build already due stays) */
  private touched(soon: number | null = 40): void {
    this.dirty = true;
    if (soon !== null && !this.host) this.rebuildAt = performance.now() + soon;
    this.panels();
  }

  private restore(from: string[], to: string[]): void {
    const s = from.pop();
    if (!s) return;
    to.push(JSON.stringify(this.world));
    this.world = JSON.parse(s) as RiverWorld;
    if (!this.world.rivers.some((r) => r.id === this.sel.river)) { this.sel.river = null; this.sel.nodes.clear(); }
    this.touched(0);
  }

  private async save(): Promise<void> {
    const r = await fetch('/__save/rivers', { method: 'POST', body: JSON.stringify(this.world, null, 1) }).catch(() => null);
    this.say(r?.ok ? 'saved to public/rivers.json' : 'could not save (the dev server saves; a build cannot)');
  }

  private setMode(m: Mode): void {
    if (this.drawing && m !== 'draw') this.drawing = null;
    this.mode = m;
    if (m === 'draw') this.drawing = [];
    this.shown = true;
    this.dirty = true;
    this.say();
  }

  private toggle(): void { this.shown = !this.shown; this.say(); }

  private river(id: string | null): River | undefined { return this.world.rivers.find((r) => r.id === id); }

  /** the river the handles are for: the selected one, in the scene and not locked (Clay's: a hidden or locked entity
   *  shows none) */
  private editable(): River | undefined { const r = this.river(this.sel.river); return r && isShown(r) && !isLocked(r) ? r : undefined; }

  /** a handle's height at (x, z): just over the water, or the ground */
  private readonly yAt = (x: number, z: number): number => { const w = this.rivers.waterAt(x, z), g = this.rivers.heightAt(x, z); return Number.isNaN(w) ? (Number.isNaN(g) ? 0 : g) + 0.15 : Math.max(w, g) + 0.08; };

  /** the place on an outline of the selected river's ends nearest a point on the screen (within the pick distance, and
   *  not behind what the picture has there): which end, and where across it */
  private outlineAt(x: number, y: number): { r: River; i: number; t: number } | null {
    const r = this.editable();
    if (!r || r.nodes.length < 2) return null;
    const sp = spine(r.nodes), ray = this.rayAt(x, y), hit = this.surfaceAt(ray), far = hit ? ray.origin.distanceTo(hit) + 1.5 : Infinity;
    let best: { r: River; i: number; t: number } | null = null, bd = PICK;
    for (const i of [0, r.nodes.length - 1]) {
      const nd = r.nodes[i], f = this.endFrame(r, sp, i);
      for (let k = 1; k < 80; k++) {
        const t = -1 + k / 40, p = this.capPoint(f, t, capOut(nd.cap, t), this.yAt), [sx, sy] = this.screen(p), d = Math.hypot(sx - x, sy - y);
        if (d < bd && this.camera.position.distanceTo(p) < far) { bd = d; best = { r, i, t }; }
      }
    }
    return best;
  }

  /** after nodes are taken out: an end's outline stays with the river's end (its new first or last node takes it) */
  private keepEnds(r: River, first: RiverNode, last: RiverNode): void {
    const a = r.nodes[0], b = r.nodes[r.nodes.length - 1];
    if (first.cap && a !== first && !a.cap) a.cap = first.cap;
    if (last.cap && b !== last && !b.cap) b.cap = last.cap;
  }

  /** an end of a river: node 0 (where it starts) or its last (where it ends) */
  private endFrame(r: River, sp: Spine, i: number): EndFrame {
    const start = i === 0, nd = r.nodes[i], p = pointAt(sp, start ? 0 : sp.length), sg = start ? -1 : 1, N = r.nodes.length;
    const gap = start ? sp.at[1] ?? 0 : sp.length - (sp.at[N - 2] ?? 0);
    return { x: nd.x, z: nd.z, tx: p.tx * sg, tz: p.tz * sg, lx: p.tz, lz: -p.tx, wl: nd.wl, wr: nd.wr, back: Math.max(0.5, gap * 0.8) };
  }

  /** a point of an end's outline (t across it, `out` m out past the node) in the world, over the water there */
  private capPoint(f: EndFrame, t: number, out: number, yAt: (x: number, z: number) => number): THREE.Vector3 {
    const c = t >= 0 ? t * f.wl : t * f.wr, x = f.x + f.tx * out + f.lx * c, z = f.z + f.tz * out + f.lz * c;
    return new THREE.Vector3(x, yAt(x, z), z);
  }

  /** (x, z) in an end's frame: how far out past its node, how far to the river's left */
  private inFrame(f: EndFrame, x: number, z: number): { out: number; across: number } {
    const px = x - f.x, pz = z - f.z;
    return { out: px * f.tx + pz * f.tz, across: px * f.lx + pz * f.lz };
  }

  private deselect(): void { this.sel.river = null; this.sel.rock = null; this.sel.nodes.clear(); this.sel.anchor = -1; }

  // ------------------------------------------------------------------------------------------------ the entities

  items(): { rivers: LayerItem[]; rocks: LayerItem[] } {
    return {
      rivers: this.world.rivers.map((r) => ({ id: r.id, kind: 'river' as const, name: r.name, visible: isShown(r), locked: isLocked(r) })),
      rocks: this.world.rocks.map((k, i) => ({ id: k.id, kind: 'rock' as const, name: `Rock ${i + 1}`, visible: isShown(k), locked: isLocked(k) })),
    };
  }

  selected(): string | null { return this.sel.river ?? this.sel.rock; }

  private entity(id: string): River | Rock | undefined { return this.river(id) ?? this.world.rocks.find((k) => k.id === id); }

  select(id: string | null): void {
    this.menu.close();
    if (id === null) this.deselect();
    else if (this.river(id)) { if (this.sel.river !== id) { this.deselect(); this.sel.river = id; } }
    else if (this.world.rocks.some((k) => k.id === id)) { this.deselect(); this.sel.rock = id; }
    this.touched(null);
  }

  /** shown or hidden: in the scene or not (rebuilt) */
  setVisible(ids: string[], v: boolean): void {
    const es = ids.map((id) => this.entity(id)).filter((e): e is River | Rock => !!e && isShown(e) !== v);
    if (!es.length) return;
    this.change(() => { for (const e of es) { if (v) delete e.visible; else e.visible = false; } }, 0);
    this.tell(`${es.length === 1 ? this.nameOf(es[0]) : `${es.length} layers`} ${v ? 'shown' : 'hidden: not in the scene (the eye in layers, or Ctrl/⌘ Z, brings it back)'}`);
  }

  /** locked or free: drawn as it is either way (nothing rebuilt) */
  setLocked(ids: string[], v: boolean): void {
    const es = ids.map((id) => this.entity(id)).filter((e): e is River | Rock => !!e && isLocked(e) !== v);
    if (!es.length) return;
    this.change(() => { for (const e of es) { if (v) e.locked = true; else delete e.locked; } }, null);
    if (v && this.sel.river && ids.includes(this.sel.river)) this.sel.nodes.clear();
  }

  rename(id: string, name: string): void {
    const r = this.river(id), n = name.trim();
    if (!r || !n || n === r.name) return;
    this.change(() => { r.name = n; this.panelKey = ''; }, null);
  }

  remove(id: string): void {
    const e = this.entity(id);
    if (!e) return;
    const name = this.nameOf(e);
    this.change(() => {
      this.world.rivers = this.world.rivers.filter((r) => r.id !== id);
      this.world.rocks = this.world.rocks.filter((k) => k.id !== id);
      if (this.selected() === id) this.deselect();
    }, 0);
    this.tell(`${name} deleted (Ctrl/⌘ Z brings it back)`);
  }

  /** the camera moved back along its own line until all of it is in view, looking at its middle */
  frameOn(id: string): void {
    const e = this.entity(id);
    if (!e) return;
    const ps = 'nodes' in e ? e.nodes.map((n) => [n.x, n.z, Math.max(n.wl, n.wr)]) : [[e.x, e.z, Math.max(e.r, e.h)]];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, pad = 0;
    for (const [x, z, w] of ps) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); pad = Math.max(pad, w); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, g = this.rivers.heightAt(cx, cz), w = this.rivers.waterAt(cx, cz);
    const cy = Number.isNaN(w) ? (Number.isNaN(g) ? 0 : g) : w;
    const rad = Math.max(3, Math.hypot(x1 - x0, z1 - z0) / 2 + pad);
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2), fit = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect));
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.set(cx, cy, cz);
    this.camera.position.copy(this.controls.target).addScaledVector(dir, (rad / Math.sin(fit)) * 1.05);
    this.controls.update();
  }

  private nameOf(e: River | Rock): string { return 'nodes' in e ? e.name : `Rock ${this.world.rocks.indexOf(e) + 1}`; }

  // ------------------------------------------------------------------------------------------------ the handles

  /** the selected river's handles (none for any other: only the river picked shows its path and nodes): each node's
   *  centre at the water (or the ground), its banks either side across the flow (or moved along it), its falls' lips;
   *  its path and banks as lines; the way it runs, chevrons along its centre path. Rocks' handles in the rocks tool, or
   *  the selected rock's */
  private redraw(): void {
    this.handles = [];
    const pts: number[] = [], col: number[] = [], size: number[] = [], lp: number[] = [], lc: number[] = [], tp: number[] = [], tc: number[] = [], ap: number[] = [], ac: number[] = [];
    const yAt = this.yAt;
    const seg = (a: THREE.Vector3, b: THREE.Vector3, c: RGB, ties = false) => { (ties ? tp : lp).push(a.x, a.y, a.z, b.x, b.y, b.z); (ties ? tc : lc).push(...c, ...c); };
    const point = (p: THREE.Vector3, c: RGB, sz: number) => { pts.push(p.x, p.y, p.z); col.push(...c); size.push(sz); return pts.length / 3 - 1; };
    const r = this.editable(), n = r?.nodes ?? [];
    if (r && n.length >= 2) {
      // the centre path and the banks, along the same curve and widths the build uses (every metre or so)
      const sp = spine(n);
      // (each bank runs from one end's corner to the other's: where a corner is cut back short of its node, from there)
      const f0 = this.endFrame(r, sp, 0), fN = this.endFrame(r, sp, n.length - 1), c0 = capOf(n[0]), cN = capOf(n[n.length - 1]);
      const sideL: THREE.Vector3[] = [this.capPoint(f0, 1, c0[c0.length - 1][1], yAt)], sideR: THREE.Vector3[] = [this.capPoint(f0, -1, c0[0][1], yAt)];
      const fromL = Math.max(0, -c0[c0.length - 1][1]), fromR = Math.max(0, -c0[0][1]), toL = sp.length - Math.max(0, -cN[cN.length - 1][1]), toR = sp.length - Math.max(0, -cN[0][1]);
      let prevC: THREE.Vector3 | null = null, lastS = -Infinity;
      sp.pts.forEach((s, j) => {
        if (s.s - lastS < 1 && j < sp.pts.length - 1) return;
        lastS = s.s;
        const c = new THREE.Vector3(s.x, yAt(s.x, s.z), s.z);
        const wl = widthAt(n, sp, 'l', s.s, s.k, s.u), wr = widthAt(n, sp, 'r', s.s, s.k, s.u);
        if (s.s > fromL && s.s < toL) sideL.push(new THREE.Vector3(s.x + s.tz * wl, c.y, s.z - s.tx * wl));
        if (s.s > fromR && s.s < toR) sideR.push(new THREE.Vector3(s.x - s.tz * wr, c.y, s.z + s.tx * wr));
        if (prevC) seg(prevC, c, PATH);
        prevC = c;
      });
      sideL.push(this.capPoint(fN, 1, cN[cN.length - 1][1], yAt)); sideR.push(this.capPoint(fN, -1, cN[0][1], yAt));
      for (const side of [sideL, sideR]) for (let k = 1; k < side.length; k++) seg(side[k - 1], side[k], BANK_LINE);
      // ACCRA: where each shore meets the ground as it was, along the river
      {
        const taper = r.settings.taper, sn = n.map((nd) => ({ ...nd, wl: nd.wl + (nd.sl ?? taper), wr: nd.wr + (nd.sr ?? taper) }));
        let pl: THREE.Vector3 | null = null, pr: THREE.Vector3 | null = null, last = -Infinity;
        sp.pts.forEach((q, j) => {
          if (q.s - last < 1.5 && j < sp.pts.length - 1) return;
          last = q.s;
          const y = yAt(q.x, q.z), ol = widthAt(sn, sp, 'l', q.s, q.k, q.u), or = widthAt(sn, sp, 'r', q.s, q.k, q.u);
          const L = new THREE.Vector3(q.x + q.tz * ol, y, q.z - q.tx * ol), R = new THREE.Vector3(q.x - q.tz * or, y, q.z + q.tx * or);
          if (pl && pr) { seg(pl, L, SHORE_LINE, true); seg(pr, R, SHORE_LINE, true); }
          pl = L; pr = R;
        });
      }
      this.chevrons(n, sp, yAt, PATH, ap, ac);
      n.forEach((nd, i) => {
        const c = new THREE.Vector3(nd.x, yAt(nd.x, nd.z), nd.z), on = this.sel.nodes.has(i);
        this.handles.push({ kind: 'node', river: r.id, i, p: c, pt: point(c, on ? NODE_ON : NODE, on ? 15 : 12) });
        // (each bank's handle where along the river its width applies, tied back to its node; at an end, the corners of
        // its outline)
        let L: THREE.Vector3, R: THREE.Vector3;
        if (i === 0 || i === n.length - 1) {
          const f = this.endFrame(r, sp, i), cap = capOf(nd), last = cap.length - 1;
          L = this.capPoint(f, 1, cap[last][1], yAt); R = this.capPoint(f, -1, cap[0][1], yAt);
          // the outline: the curve between its corners through its points (violet)
          let prev: THREE.Vector3 | null = null;
          for (let k = 0; k <= 40; k++) {
            const t = -1 + k / 20, p = this.capPoint(f, t, capOut(nd.cap, t), yAt);
            if (prev) seg(prev, p, CAP);
            prev = p;
          }
          for (let j = 1; j < last; j++) {
            const p = this.capPoint(f, cap[j][0], cap[j][1], yAt);
            this.handles.push({ kind: 'cap', river: r.id, i, j, p, pt: point(p, CAP, 10) });
          }
        } else {
          const pl = pointAt(sp, sp.keysL[i]), pr = pointAt(sp, sp.keysR[i]);
          L = new THREE.Vector3(pl.x + pl.tz * nd.wl, yAt(pl.x, pl.z), pl.z - pl.tx * nd.wl); R = new THREE.Vector3(pr.x - pr.tz * nd.wr, yAt(pr.x, pr.z), pr.z + pr.tx * nd.wr);
        }
        this.handles.push({ kind: 'left', river: r.id, i, p: L, pt: point(L, BANK, 10) }, { kind: 'right', river: r.id, i, p: R, pt: point(R, BANK, 10) });
        seg(c, L, BANK, true); seg(c, R, BANK, true);
        // ACCRA: each bank's shore handle, out across from its bank handle by the shore's length there
        for (const j of [0, 1]) {
          const B = j === 0 ? L : R, d = this.shoreDir(r, sp, i, j), len = (j === 0 ? nd.sl : nd.sr) ?? r.settings.taper, own = (j === 0 ? nd.sl : nd.sr) !== undefined;
          const S = new THREE.Vector3(B.x + d[0] * len, 0, B.z + d[1] * len);
          S.y = yAt(S.x, S.z);
          this.handles.push({ kind: 'shore', river: r.id, i, j, p: S, pt: point(S, own ? SHORE_ON : SHORE, 8) });
          seg(B, S, SHORE_LINE, true);
        }
        if (nd.fall === 'on') point(new THREE.Vector3(c.x, c.y + 0.6, c.z), [0.3, 0.75, 1], 8);
      });
      // its falls' lips: the curve the water goes over, and its three handles
      (this.rivers.last?.falls ?? []).forEach((f, fi) => {
        if (f.river !== r.id) return;
        const own = n[f.node]?.lip !== undefined, c: RGB = own ? [0.35, 0.95, 1] : [0.3, 0.7, 0.85];
        let prev: THREE.Vector3 | null = null;
        for (let k = 0; k <= 16; k++) {
          const p = lipPoint(f, -1 + k / 8);
          if (prev) seg(prev, p, c);
          prev = p;
        }
        for (let j = 0; j < 3; j++) {
          const p = lipPoint(f, j - 1);
          this.handles.push({ kind: 'lip', river: r.id, i: fi, j, p, pt: point(p, c, j === 1 ? 10 : 11) });
        }
      });
    }
    for (const k of this.world.rocks) {
      if (!isShown(k) || isLocked(k) || (this.mode !== 'rocks' && this.sel.rock !== k.id)) continue;
      const g = this.rivers.heightAt(k.x, k.z), p = new THREE.Vector3(k.x, (Number.isNaN(g) ? 0 : g) + k.h + 0.1, k.z), on = this.sel.rock === k.id;
      this.handles.push({ kind: 'rock', river: '', i: this.world.rocks.indexOf(k), p, pt: point(p, on ? NODE_ON : [0.7, 0.7, 0.66], on ? 14 : 11) });
    }
    if (this.drawing) {
      let prev: THREE.Vector3 | null = null;
      for (const d of this.drawing) {
        const p = new THREE.Vector3(d.x, yAt(d.x, d.z), d.z);
        point(p, DRAWING, 12);
        if (prev) seg(prev, p, DRAWING);
        prev = p;
      }
    }
    this.draw.setPoints(pts, col, size);
    this.draw.setLines(lp, lc, tp, tc);
    this.draw.setArrows(ap, ac);
    this.say();
  }

  /** ACCRA: the way out across the river from a node's bank handle (j: 0 its left, 1 its right), on the ground (x, z) */
  private shoreDir(r: River, sp: Spine, i: number, j: number): [number, number] {
    const n = r.nodes;
    if (i === 0 || i === n.length - 1) { const f = this.endFrame(r, sp, i); return j === 0 ? [f.lx, f.lz] : [-f.lx, -f.lz]; }
    const q = pointAt(sp, (j === 0 ? sp.keysL : sp.keysR)[i]);
    return j === 0 ? [q.tz, -q.tx] : [-q.tz, q.tx];
  }

  /** chevrons along a river's centre path, pointing downstream (as a road's arrows): a third as wide as the river,
   *  flat on its water, a few river-widths apart; none down a fall's face */
  private chevrons(n: RiverNode[], sp: Spine, yAt: (x: number, z: number) => number, c: [number, number, number], ap: number[], ac: number[]): void {
    const meanW = n.reduce((a, b) => a + b.wl + b.wr, 0) / (2 * n.length);
    const hw = Math.min(3, Math.max(0.55, 0.34 * meanW)), len = 1.1 * hw, th = 0.42 * len, gap = Math.max(7, 6 * hw);
    for (let s = Math.min(gap * 0.5, sp.length * 0.5); s < sp.length - len * 0.5; s += gap) {
      const p = pointAt(sp, s), tx = p.tx, tz = p.tz, lx = tz, lz = -tx;
      const y = yAt(p.x, p.z), yb = yAt(p.x - tx * len, p.z - tz * len), yf = yAt(p.x + tx * len, p.z + tz * len);
      if (Math.abs(yf - yb) > len) continue;
      // (the tip ahead, the arms back either side; each arm a band `th` deep along the flow)
      const tip = [p.x + tx * len * 0.5, p.z + tz * len * 0.5], back = [p.x - tx * len * 0.5, p.z - tz * len * 0.5];
      const L = [back[0] + lx * hw, back[1] + lz * hw], R = [back[0] - lx * hw, back[1] - lz * hw];
      const inn = (q: number[]) => [q[0] - tx * th, q[1] - tz * th];
      const T2 = inn(tip), L2 = inn(L), R2 = inn(R);
      for (const [a, b, d] of [[tip, L, L2], [tip, L2, T2], [tip, T2, R2], [tip, R2, R]]) {
        ap.push(a[0], y, a[1], b[0], y, b[1], d[0], y, d[1]);
        ac.push(...c, ...c, ...c);
      }
    }
  }

  private screen(p: THREE.Vector3): [number, number] {
    const v = p.clone().project(this.camera), r = this.canvas.getBoundingClientRect();
    return v.z > 1 ? [-1e5, -1e5] : [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height];
  }

  private handleAt(x: number, y: number): Handle | null {
    let best: Handle | null = null, bd = PICK;
    for (const h of this.handles) {
      if (this.mode === 'rocks' ? h.kind !== 'rock' : h.kind === 'rock' && !this.sel.rock) continue;
      // (one the picture hides was not drawn: not there to take hold of)
      if (!this.draw.seen(h.pt)) continue;
      const [sx, sy] = this.screen(h.p), d = Math.hypot(sx - x, sy - y);
      // (a width handle under a node: the node first)
      if (d < bd - (h.kind === 'node' ? 2 : 0)) { bd = d; best = h; }
    }
    return best;
  }

  private rayAt(x: number, y: number): THREE.Ray {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray.ray;
  }

  private groundAt(x: number, y: number): THREE.Vector3 | null { return this.rivers.raycast(this.rayAt(x, y)); }

  /** where a ray first meets the picture's surface: the ground, or the water over it */
  private surfaceAt(ray: THREE.Ray): THREE.Vector3 | null {
    let p = this.rivers.raycast(ray);
    // (water there over the ground: the ray met its surface first; twice, as the level under the new point may differ)
    for (let k = 0; p && k < 2; k++) {
      const w = this.rivers.waterAt(p.x, p.z);
      if (Number.isNaN(w) || w <= this.rivers.heightAt(p.x, p.z) + 1e-3 || w <= p.y) break;
      p = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -w), new THREE.Vector3()) ?? p;
    }
    return p;
  }

  /** the river in the scene whose water (between its banks, between its ends) is at (x, z): the one it is most inside */
  private riverUnder(x: number, z: number): River | null {
    let best: River | null = null, bk = Infinity;
    for (const r of this.world.rivers) {
      if (!isShown(r) || r.nodes.length < 2) continue;
      const sp = spine(r.nodes), q = nearestOn(sp, x, z, 0, sp.length), c = pointAt(sp, q.s);
      const w = widthAt(r.nodes, sp, q.across >= 0 ? 'l' : 'r', q.s, c.k, c.u) + 0.4;
      const along = (x - c.x) * c.tx + (z - c.z) * c.tz;
      let k = Math.abs(q.across) / w, inside = k <= 1 && Math.abs(along) < w;
      // (near an end, its outline says: out as far as it reaches, back short of the node where it is cut back)
      for (const i of [0, r.nodes.length - 1]) {
        const f = this.endFrame(r, sp, i), fr = this.inFrame(f, x, z), side = (fr.across >= 0 ? f.wl : f.wr) + 0.4;
        if (i === 0 ? q.s > f.back + 1 : q.s < sp.length - f.back - 1) continue;
        k = Math.abs(fr.across) / side;
        inside = k <= 1 && fr.out <= capOut(r.nodes[i].cap, capT(fr.across, f.wl, f.wr)) + 0.4 && fr.out > -f.back - 2;
      }
      if (inside && k < bk) { bk = k; best = r; }
    }
    return best;
  }

  /** what is under the pointer: a river (any part of its water) or a rock, whichever is nearer; null, nothing */
  private entityAt(x: number, y: number): River | Rock | null {
    const ray = this.rayAt(x, y), hit = new THREE.Vector3();
    let best: River | Rock | null = null, bt = Infinity;
    for (const k of this.world.rocks) {
      if (!isShown(k)) continue;
      const g = this.rivers.heightAt(k.x, k.z), c = new THREE.Vector3(k.x, (Number.isNaN(g) ? 0 : g) + k.h * 0.5, k.z);
      if (!ray.intersectSphere(new THREE.Sphere(c, Math.max(k.r, k.h * 0.5) * 1.1), hit)) continue;
      const t = ray.origin.distanceTo(hit);
      if (t < bt) { bt = t; best = k; }
    }
    const p = this.surfaceAt(ray), r = p ? this.riverUnder(p.x, p.z) : null;
    if (p && r && ray.origin.distanceTo(p) < bt) best = r;
    return best;
  }

  private planeAt(x: number, y: number, h: number): THREE.Vector3 | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3());
  }

  // ------------------------------------------------------------------------------------------------ input

  /** ACCRA: inside a host. Whether a change was made by the last call routed here */
  private took = false;
  /** the rivers as the host has them now (not during the tool's own drag): the handles follow */
  setWorld(w: RiverWorld): void {
    if (this.drag) return;
    this.world = structuredClone(w);
    for (const r of this.world.rivers) r.settings = { ...DEFAULT_SETTINGS, ...r.settings };
    const r = this.river(this.sel.river);
    if (!r) this.sel.nodes.clear(); else for (const i of [...this.sel.nodes]) if (i >= r.nodes.length) this.sel.nodes.delete(i);
    this.dirty = true;
  }
  /** a press on the canvas: whether the tool took it (a handle, or a Ctrl/⌘ box round the nodes) */
  down(e: PointerEvent): boolean { this.onDown(e); return !!(this.drag || this.box); }
  /** a double-click on the canvas: whether the tool did something with it */
  double(e: MouseEvent): boolean { this.took = false; this.onDouble(e); return this.took; }
  /** a key: whether the tool took it (Delete or Backspace on picked nodes, Esc letting them go) */
  key(e: KeyboardEvent): boolean {
    if (!this.sel.nodes.size || !this.editable()) return false;
    if (e.key === 'Delete' || e.key === 'Backspace') { this.deleteSelected(); return true; }
    if (e.key === 'Escape') { this.sel.nodes.clear(); this.touched(null); return true; }
    return false;
  }
  /** the picked nodes of the river shown (its Properties' "Nodes") */
  picked(): number[] { return [...this.sel.nodes].sort((a, b) => a - b); }

  private readonly onDown = (e: PointerEvent): void => {
    if (!(e.target as HTMLElement)?.closest?.('.rvl-menu')) this.menu.close();
    if (!this.shown || e.target !== this.canvas) return;
    // (the right button: a click of it opens the menu of what is under it; a drag is the camera's)
    if (e.button === 2) { if (!this.host) this.press = { x: e.clientX, y: e.clientY, b: 2 }; return; }
    if (e.button !== 0) return;
    const add = e.ctrlKey || e.metaKey, range = e.shiftKey;
    if (this.mode === 'draw') {
      const g = this.groundAt(e.clientX, e.clientY);
      if (g && this.drawing) {
        const last = this.drawing[this.drawing.length - 1];
        this.drawing.push({ x: g.x, z: g.z, wl: last?.wl ?? 2.5, wr: last?.wr ?? 2.5, depth: last?.depth ?? 0.8 });
        this.dirty = true;
      }
      this.stop(e);
      return;
    }
    const h = this.handleAt(e.clientX, e.clientY);
    if (h?.kind === 'rock') {
      const k = this.world.rocks[h.i];
      this.deselect(); this.sel.rock = k.id;
      this.drag = { h, start: new Map([[h.i, [k.x, k.z]]]), y: this.rivers.heightAt(k.x, k.z), from: new THREE.Vector3(k.x, 0, k.z), alt: false, moved: false };
      this.stop(e); this.touched(null);
      return;
    }
    if (!h) {
      if (this.mode === 'rocks') {
        const g = this.groundAt(e.clientX, e.clientY);
        if (g) this.change(() => { const k: Rock = { id: newId('k'), x: g.x, z: g.z, r: 0.7, h: 1.2 }; this.world.rocks.push(k); this.deselect(); this.sel.rock = k.id; });
        this.stop(e);
        return;
      }
      if (add && this.editable()) {
        // a box: the selected river's nodes inside it join the selection
        const el = document.createElement('div');
        Object.assign(el.style, { position: 'fixed', border: '1px solid #ffd860', background: 'rgba(255,216,96,0.08)', pointerEvents: 'none', left: `${e.clientX}px`, top: `${e.clientY}px`, width: '0px', height: '0px' });
        document.body.appendChild(el);
        this.box = { x0: e.clientX, y0: e.clientY, el };
        this.stop(e);
        return;
      }
      // (a click here picks what is under it, or nothing; a drag turns the camera) (ACCRA: the host's)
      if (!this.host) this.press = { x: e.clientX, y: e.clientY, b: 0 };
      return;
    }
    const r = this.river(h.river)!;
    if (h.kind === 'lip') {
      const f = this.rivers.last?.falls[h.i];
      if (!f) return;
      // (its point on the square line, the shape it has now: the drag moves the one point along the flow)
      const xn = (h.j ?? 1) - 1, base = lipPoint(f, xn, 0);
      this.drag = { h, start: new Map(), y: h.p.y, from: h.p.clone(), alt: false, moved: false, lip: { f, base, shape: [...f.shape] } };
      this.stop(e);
      this.dirty = true;
      return;
    }
    if (h.kind === 'node') {
      if (add) {
        // Ctrl / ⌘: in or out of the selection, no drag
        if (this.sel.river !== r.id) { this.sel.river = r.id; this.sel.nodes.clear(); }
        if (this.sel.nodes.has(h.i)) this.sel.nodes.delete(h.i); else this.sel.nodes.add(h.i);
        this.sel.anchor = h.i;
        this.stop(e); this.touched(null);
        return;
      }
      if (range && this.sel.river === r.id && this.sel.anchor >= 0) {
        // Shift: the run of nodes along the river from the one picked before
        const [a, b] = [Math.min(this.sel.anchor, h.i), Math.max(this.sel.anchor, h.i)];
        this.sel.nodes.clear();
        for (let k = a; k <= b; k++) this.sel.nodes.add(k);
        this.stop(e); this.touched(null);
        return;
      }
      if (!this.sel.nodes.has(h.i)) this.sel.nodes = new Set([h.i]);
      this.sel.anchor = h.i;
    } else if (this.sel.river !== r.id) return;
    const start = new Map<number, [number, number]>();
    for (const k of h.kind === 'node' ? this.sel.nodes : [h.i]) start.set(k, [r.nodes[k].x, r.nodes[k].z]);
    this.drag = { h, start, y: h.p.y, from: h.p.clone(), alt: e.altKey, moved: false };
    if (h.kind === 'left' || h.kind === 'right') {
      const nd = r.nodes[h.i], left = h.kind === 'left', sp = spine(r.nodes), cap = capOf(nd);
      const end = h.i === 0 || h.i === r.nodes.length - 1 ? this.endFrame(r, sp, h.i) : undefined;
      this.drag.bank = { sp, w0: left ? nd.wl : nd.wr, o0: end ? cap[left ? cap.length - 1 : 0][1] : (left ? nd.al : nd.ar) ?? 0, end };
    }
    if (h.kind === 'cap') this.drag.cap = this.endFrame(r, spine(r.nodes), h.i);
    if (h.kind === 'shore') {
      // ACCRA: from the bank handle's point, out across
      const sp = spine(r.nodes), d = this.shoreDir(r, sp, h.i, h.j ?? 0), nd = r.nodes[h.i], len = (h.j === 0 ? nd.sl : nd.sr) ?? r.settings.taper;
      this.drag.shore = { base: new THREE.Vector3(h.p.x - d[0] * len, h.p.y, h.p.z - d[1] * len), dx: d[0], dz: d[1] };
    }
    this.stop(e);
    this.dirty = true;
    this.panels();
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > CLICK) this.press = null;
    if (this.box) {
      const { x0, y0, el } = this.box;
      Object.assign(el.style, { left: `${Math.min(x0, e.clientX)}px`, top: `${Math.min(y0, e.clientY)}px`, width: `${Math.abs(e.clientX - x0)}px`, height: `${Math.abs(e.clientY - y0)}px` });
      return;
    }
    const d = this.drag;
    if (!d) return;
    const p = this.planeAt(e.clientX, e.clientY, d.y);
    if (!p) return;
    if (!d.moved) { if (this.host) this.host.begin('Reshape river'); else { this.undo.push(JSON.stringify(this.world)); this.redo.length = 0; } d.moved = true; }
    if (d.h.kind === 'rock') {
      const k = this.world.rocks[d.h.i];
      k.x = p.x; k.z = p.z;
    } else if (d.lip) {
      // a lip's handle: how far along the flow from its point on the square line
      const { f, base, shape } = d.lip, r = this.river(d.h.river), nd = r?.nodes[f.node];
      if (nd) {
        const v = Math.max(-8, Math.min(8, (p.x - base.x) * f.face[0] + (p.z - base.z) * f.face[1]));
        const next: [number, number, number] = [...shape];
        next[d.h.j ?? 1] = Math.round(v * 100) / 100;
        nd.lip = next;
        this.panels();
      }
    } else {
      const r = this.river(d.h.river)!;
      if (d.h.kind === 'node') {
        const dx = p.x - d.from.x, dz = p.z - d.from.z;
        for (const [k, [x0, z0]] of d.start) { r.nodes[k].x = x0 + dx; r.nodes[k].z = z0 + dz; }
      } else if (d.shore) {
        // ACCRA: a shore: how far out across from its bank (20 cm at the least); Alt both sides
        const nd = r.nodes[d.h.i], { base, dx, dz } = d.shore;
        const len = Math.max(0.2, Math.round(((p.x - base.x) * dx + (p.z - base.z) * dz) * 100) / 100);
        if (d.alt || e.altKey) { nd.sl = len; nd.sr = len; } else if (d.h.j === 0) nd.sl = len; else nd.sr = len;
        this.panels();
      } else if (d.cap) {
        // a point of an end's outline: anywhere between its neighbours across the end, out from it or back short of it
        const nd = r.nodes[d.h.i], cap = capOf(nd), j = d.h.j ?? 1, f = d.cap, q = this.inFrame(f, p.x, p.z);
        if (j > 0 && j < cap.length - 1) {
          const t = Math.max(cap[j - 1][0] + 0.02, Math.min(cap[j + 1][0] - 0.02, capT(q.across, f.wl, f.wr)));
          cap[j] = [Math.round(t * 1000) / 1000, Math.round(Math.max(-f.back, Math.min(40, q.out)) * 100) / 100];
          setCap(nd, cap);
        }
      } else if (d.bank?.end) {
        // an end's corner (its bank handle): across, that side's width; along, how far out past the node the end's
        // outline reaches at that bank (back short of it, less than 0). Shift: one of the two alone; Alt: both sides
        const { w0, o0, end: f } = d.bank, nd = r.nodes[d.h.i], both = d.alt || e.altKey, q = this.inFrame(f, p.x, p.z), left = d.h.kind === 'left';
        let w = Math.max(0.3, Math.round((left ? q.across : -q.across) * 100) / 100), o = Math.round(Math.max(-f.back, Math.min(40, q.out)) * 100) / 100;
        if (Math.abs(o) < 0.1) o = 0;
        if (e.shiftKey) { if (Math.abs(o - o0) > Math.abs(w - w0)) w = w0; else o = o0; }
        const cap = capOf(nd);
        const put = (side: 'l' | 'r') => { if (side === 'l') { nd.wl = w; cap[cap.length - 1][1] = o; } else { nd.wr = w; cap[0][1] = o; } };
        if (both) { put('l'); put('r'); } else put(left ? 'l' : 'r');
        setCap(nd, cap);
        this.panels();
      } else if (d.bank) {
        // a bank: the point of the path nearest the handle says where along the river its width applies (no further
        // than its neighbours on that side), and how far across from it the handle is, the width
        const { sp, w0, o0 } = d.bank, i = d.h.i, nd = r.nodes[i], last = r.nodes.length - 1, both = d.alt || e.altKey;
        const range = (keys: number[]): [number, number] => [i > 0 ? keys[i - 1] + KEY_GAP : 0, i < last ? keys[i + 1] - KEY_GAP : sp.length];
        let [lo, hi] = range(d.h.kind === 'left' ? sp.keysL : sp.keysR);
        if (both) { const [lo2, hi2] = range(d.h.kind === 'left' ? sp.keysR : sp.keysL); lo = Math.max(lo, lo2); hi = Math.min(hi, hi2); }
        const q = nearestOn(sp, p.x, p.z, Math.min(lo, hi), Math.max(lo, hi));
        let w = Math.max(0.3, Math.round((d.h.kind === 'left' ? q.across : -q.across) * 100) / 100), o = Math.round((q.s - sp.at[i]) * 100) / 100;
        // (back square across from the node within 10 cm of it; Shift: whichever of the two it has moved most, alone)
        if (Math.abs(o) < 0.1) o = 0;
        if (e.shiftKey) { if (Math.abs(o - o0) > Math.abs(w - w0)) w = w0; else o = o0; }
        const put = (side: 'l' | 'r') => {
          if (side === 'l') { nd.wl = w; if (o) nd.al = o; else delete nd.al; } else { nd.wr = w; if (o) nd.ar = o; else delete nd.ar; }
        };
        if (both) { put('l'); put('r'); } else put(d.h.kind === 'left' ? 'l' : 'r');
        this.panels();
      }
    }
    this.dirty = true;
    // ACCRA: inside a host, the change given to it as it goes
    if (this.host) this.host.changed(this.world, false);
    else this.rebuildAt = performance.now() + 60;
  };

  private readonly onUp = (e: PointerEvent): void => {
    const press = this.press;
    this.press = null;
    if (press && press.b === e.button && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= CLICK) {
      // a click: what is under it selected (any part of a river, a rock), or nothing; the right button, its menu
      const what = this.entityAt(e.clientX, e.clientY);
      this.select(what?.id ?? null);
      if (press.b === 2 && what) this.menu.open(e.clientX, e.clientY, this.items()[('nodes' in what) ? 'rivers' : 'rocks'].find((it) => it.id === what.id)!, this);
      return;
    }
    if (this.box) {
      const { x0, y0, el } = this.box, x1 = e.clientX, y1 = e.clientY;
      el.remove();
      this.box = null;
      for (const h of this.handles) {
        if (h.kind !== 'node' || h.river !== this.sel.river || !this.draw.seen(h.pt)) continue;
        const [sx, sy] = this.screen(h.p);
        if (sx < Math.min(x0, x1) || sx > Math.max(x0, x1) || sy < Math.min(y0, y1) || sy > Math.max(y0, y1)) continue;
        this.sel.nodes.add(h.i);
      }
      this.touched(null);
      return;
    }
    if (this.drag) {
      const moved = this.drag.moved;
      this.drag = null;
      this.controls.enabled = true;
      if (moved && this.host) this.host.changed(this.world, true);
      if (moved) this.touched(this.host ? null : 0);
    }
  };

  private readonly onDouble = (e: MouseEvent): void => {
    if (!this.shown || e.target !== this.canvas) return;
    if (this.mode === 'draw') { this.finishDrawing(); e.stopPropagation(); return; }
    const h = this.handleAt(e.clientX, e.clientY);
    if (h?.kind === 'rock') { this.change(() => { this.world.rocks.splice(h.i, 1); this.sel.rock = null; }); return; }
    if (h?.kind === 'node') {
      const r = this.river(h.river)!, first = r.nodes[0], last = r.nodes[r.nodes.length - 1];
      if (r.nodes.length > 2) this.change(() => { r.nodes.splice(h.i, 1); this.keepEnds(r, first, last); this.sel.nodes.clear(); });
      return;
    }
    if (h?.kind === 'cap') {
      // a point of an end's outline: taken out
      const nd = this.river(h.river)?.nodes[h.i], j = h.j ?? 0;
      if (nd) this.change(() => { const cap = capOf(nd); cap.splice(j, 1); setCap(nd, cap); });
      return;
    }
    if (h?.kind === 'shore') {
      // ACCRA: a shore: back to the river's
      const nd = this.river(h.river)?.nodes[h.i], key = h.j === 0 ? 'sl' : 'sr';
      if (nd && nd[key] !== undefined) this.change(() => { delete nd[key]; });
      return;
    }
    if (h?.kind === 'left' || h?.kind === 'right') {
      // a bank handle: back square across from its node (an end's corner: back to the node's line)
      const r = this.river(h.river), nd = r?.nodes[h.i], key = h.kind === 'left' ? 'al' : 'ar';
      if (!r || !nd) return;
      const end = h.i === 0 || h.i === r.nodes.length - 1, cap = capOf(nd), c = h.kind === 'left' ? cap.length - 1 : 0;
      if (nd[key] || (end && cap[c][1])) this.change(() => { delete nd[key]; if (end) { cap[c][1] = 0; setCap(nd, cap); } });
      return;
    }
    // on an end's outline: a new point there, on the curve as it runs now (so nothing moves until it is dragged)
    const at = this.outlineAt(e.clientX, e.clientY);
    if (at) {
      const nd = at.r.nodes[at.i], cap = capOf(nd);
      if (cap.some(([t]) => Math.abs(t - at.t) < 0.03)) return;
      this.change(() => {
        cap.push([Math.round(at.t * 1000) / 1000, Math.round(capOut(nd.cap, at.t) * 100) / 100]);
        cap.sort((a, b) => a[0] - b[0]);
        setCap(nd, cap);
      });
      return;
    }
    // on the selected river's water, between two nodes: a new node there, on its path across from where it was clicked
    // (its widths the river's there, its depth between theirs); none at an end (past its last node, its outline's)
    const r = this.editable(), p = r ? this.surfaceAt(this.rayAt(e.clientX, e.clientY)) : null;
    if (!r || !p || this.riverUnder(p.x, p.z) !== r) return;
    const sp = spine(r.nodes), s = pointAt(sp, nearestOn(sp, p.x, p.z, 0, sp.length).s);
    if (s.s < 0.5 || s.s > sp.length - 0.5) return;
    const k = s.k + 1, a = r.nodes[s.k], b = r.nodes[Math.min(r.nodes.length - 1, s.k + 1)];
    this.change(() => {
      r.nodes.splice(k, 0, { x: s.x, z: s.z, wl: widthAt(r.nodes, sp, 'l', s.s, s.k, s.u), wr: widthAt(r.nodes, sp, 'r', s.s, s.k, s.u), depth: a.depth + (b.depth - a.depth) * s.u });
      this.sel.nodes = new Set([k]); this.sel.anchor = k;
    });
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.restore(this.redo, this.undo); else this.restore(this.undo, this.redo); return; }
    if (mod) return;
    switch (e.key) {
      case 'e': case 'E': this.toggle(); break;
      case 'd': case 'D': this.setMode('draw'); break;
      case 'r': case 'R': this.setMode('rocks'); break;
      case 'v': case 'V': this.setMode('select'); break;
      case 'f': case 'F': this.switchFlow(); break;
      case 'Enter': if (this.drawing) this.finishDrawing(); break;
      // (the menu first; then a picked node's set, then the river: Clay's Esc deselects)
      case 'Escape': if (this.menu.isOpen) this.menu.close(); else if (this.drawing) this.setMode('select'); else if (this.sel.nodes.size) { this.sel.nodes.clear(); this.touched(null); } else this.select(null); break;
      case 'Delete': case 'Backspace': this.deleteSelected(); break;
      default: return;
    }
  };

  /** Delete: the picked nodes of the river being edited; with none picked, what is selected (Clay's Delete) */
  private deleteSelected(): void {
    // ACCRA: inside a host, the picked nodes only (the river itself is the host's to delete)
    if (this.host && (!this.sel.nodes.size || !this.editable())) return;
    if (this.sel.rock) { this.remove(this.sel.rock); return; }
    const r = this.river(this.sel.river);
    if (!r) return;
    if (!this.sel.nodes.size || r !== this.editable()) { this.remove(r.id); return; }
    this.change(() => {
      const keep = r.nodes.filter((_, i) => !this.sel.nodes.has(i)), first = r.nodes[0], last = r.nodes[r.nodes.length - 1];
      if (keep.length >= 2) { r.nodes = keep; this.keepEnds(r, first, last); } else this.world.rivers = this.world.rivers.filter((x) => x !== r);
      this.sel.nodes.clear();
    });
  }

  /** the selected river turned to run the other way; not one with falls (the build's last, or a node set to fall):
   *  water does not climb a fall, so it says so and leaves the river as it is */
  private switchFlow(): void {
    const r = this.river(this.sel.river);
    if (!r) { this.tell('Pick a river first (click it), then switch the way it runs.'); return; }
    if (r !== this.editable()) { this.tell(`${r.name} is ${isShown(r) ? 'locked' : 'hidden'}: ${isShown(r) ? 'unlock' : 'show'} it first (layers, or right-click it).`, true); return; }
    const at = new Set<number>((this.rivers.last?.falls ?? []).filter((f) => f.river === r.id).map((f) => f.node));
    r.nodes.forEach((nd, i) => { if (nd.fall === 'on') at.add(i); });
    if (at.size) {
      const where = [...at].sort((a, b) => a - b).map((i) => i + 1), one = where.length === 1;
      this.tell(`${r.name} can't be switched: it has ${one ? 'a fall' : `${where.length} falls`} (at node${one ? '' : 's'} ${where.join(', ')}), and water can't run back up a fall.\nTake ${one ? 'it' : 'them'} out first if it should run the other way.`, true);
      return;
    }
    const N = r.nodes.length;
    this.change(() => {
      r.nodes = reversed(r).nodes;
      this.sel.nodes = new Set([...this.sel.nodes].map((k) => N - 1 - k));
      if (this.sel.anchor >= 0) this.sel.anchor = N - 1 - this.sel.anchor;
    }, 0);
    // (it never runs uphill: from a source lower than its mouth, its water lies level and cuts down through the rise)
    const a = r.nodes[0], b = r.nodes[N - 1], rise = this.rivers.heightAt(b.x, b.z) - this.rivers.heightAt(a.x, a.z);
    this.tell(`${r.name} now runs the other way.${rise > 0.5 ? `\nIts mouth is ${rise.toFixed(1)} m above its source now: the water won't climb, so it lies level and cuts down through the rise.` : ''}`);
  }

  /** a message at the top of the screen for a few seconds (`warn`: in amber) */
  private tell(msg: string, warn = false): void {
    if (this.host) { this.host.say(msg.replace(/\n/g, ' '), warn); return; }   // ACCRA
    const t = this.toast;
    t.textContent = msg;
    Object.assign(t.style, { display: 'block', color: warn ? '#ffe2a8' : '#eaf3f7', borderColor: warn ? 'rgba(255,186,84,0.7)' : 'rgba(160,200,220,0.45)', background: warn ? 'rgba(38,24,8,0.9)' : 'rgba(10,14,18,0.86)' });
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { t.style.display = 'none'; }, warn ? 6000 : 3500);
  }

  private finishDrawing(): void {
    const d = this.drawing;
    if (d && d.length >= 2) {
      this.change(() => {
        const r: River = { id: newId('r'), name: `River ${this.world.rivers.length + 1}`, nodes: d, settings: { ...DEFAULT_SETTINGS } };
        this.world.rivers.push(r);
        this.deselect(); this.sel.river = r.id;
      });
    }
    this.drawing = null;
    this.mode = 'select';
    this.dirty = true;
  }

  private stop(e: Event): void {
    e.stopPropagation();
    this.controls.enabled = false;
    // (OrbitControls takes the press otherwise; it comes back on the release)
    queueMicrotask(() => { if (!this.drag) this.controls.enabled = true; });
  }

  private say(msg?: string): void {
    const r = this.river(this.sel.river);
    const where = this.mode === 'draw' ? `drawing a river: click along the ground, Enter or double-click to finish, Esc to drop it (${this.drawing?.length ?? 0} nodes)`
      : this.mode === 'rocks' ? 'rocks: click to put one down, drag to move, double-click to take it away'
      : r ? `${r.name}${!isShown(r) ? ' (hidden)' : isLocked(r) ? ' (locked: no handles)' : `: ${this.sel.nodes.size} of ${r.nodes.length} nodes selected`}`
      : this.sel.rock ? 'a rock: drag its handle to move it, Del to delete it'
      : 'click a river (anywhere on its water) or a rock to select it; click away or Esc to deselect';
    this.status.textContent = this.shown ? `${msg ? msg + '\n' : ''}${where}\nright-click a river or rock: hide, lock, rename, frame, delete · Del deletes the picked nodes, or the selection\nCtrl/⌘ adds or takes out · Shift a range along the river · drag a fall's lip (cyan) to shape its edge\ndrag a bank (orange) anywhere: across sets its width, along where it applies · Shift one axis · Alt both sides · double-click squares it\nan end's outline (violet): double-click it to add a point, drag points anywhere, double-click one to take it out · its bank handles are its corners\ndouble-click: take a node out, or put one in on the river · F switches the flow · Ctrl/⌘Z · E hides the tool` : '';
  }

  // ------------------------------------------------------------------------------------------------ the panel

  /** the selected river's settings and its selected nodes' (one value for all of them), rebuilt on a new pick */
  private panelKey = '';
  private panels(): void {
    const r = this.river(this.sel.river), rock = this.world.rocks.find((k) => k.id === this.sel.rock);
    const key = `${r?.id}|${[...this.sel.nodes].join(',')}|${rock?.id}`;
    if (key === this.panelKey) { this.riverFolder?.controllersRecursive().forEach((c) => c.updateDisplay()); this.nodeFolder?.controllersRecursive().forEach((c) => c.updateDisplay()); return; }
    this.panelKey = key;
    this.riverFolder?.destroy(); this.nodeFolder?.destroy();
    this.riverFolder = this.nodeFolder = null;
    const live = () => { this.dirty = true; this.rebuildAt = performance.now() + 120; };
    const before = () => { this.undo.push(JSON.stringify(this.world)); this.redo.length = 0; };
    if (rock) {
      const f = (this.nodeFolder = this.folder.addFolder('rock'));
      f.add(rock, 'r', 0.2, 6, 0.05).name('radius').onChange(live).onFinishChange(before);
      f.add(rock, 'h', 0.2, 8, 0.05).name('height').onChange(live).onFinishChange(before);
      return;
    }
    if (!r) return;
    const s = r.settings;
    const f = (this.riverFolder = this.folder.addFolder(r.name));
    f.add(r, 'name').onFinishChange(() => { this.panelKey = ''; this.panels(); });
    f.add(s, 'flow', MIN_SPEED, 15, 0.01).name('flow speed (m/s)').onChange(live).onFinishChange(before);
    f.add(s, 'rapids', 0, 6, 0.01).name('rapids on slopes').onChange(live).onFinishChange(before);
    f.add(s, 'taper', 0.2, 15, 0.1).name('bank taper (m)').onChange(live).onFinishChange(before);
    f.add(s, 'profile', 0, 1, 0.01).name('bed: V to flat').onChange(live).onFinishChange(before);
    // a dirty river: trash afloat, in layers each built on the one before (trash.ts; rebuilt: where each piece is put
    // and the way it drifts are the build's). Off keeps the layers it had, to come back to
    const tf = f.addFolder('dirty river (trash afloat)');
    let was = s.trash > 0 ? s.trash : 4;
    const dirty = { get on() { return s.trash > 0; }, set on(v: boolean) { if (!v && s.trash > 0) was = s.trash; s.trash = v ? was : 0; } };
    tf.add(dirty, 'on').name('dirty river').onChange((v: boolean) => { before(); live(); if (v) tf.open(); tf.controllersRecursive().forEach((c) => c.updateDisplay()); });
    tf.add(s, 'trash', 0, 4, 0.01).name('layers: 1 to 4, each on the last').onChange(() => { live(); tf.controllers[0].updateDisplay(); }).onFinishChange(before);
    tf.add(s, 'trashScatter', 0, 4, 0.01).name('1 scattered evenly (x)').onChange(live).onFinishChange(before);
    tf.add(s, 'trashPatches', 0, 4, 0.01).name('2 patches, more here (x)').onChange(live).onFinishChange(before);
    tf.add(s, 'trashHeaps', 0, 4, 0.01).name('3 heaps drifting (x)').onChange(live).onFinishChange(before);
    tf.add(s, 'trashCaught', 0, 4, 0.01).name('4 heaps caught, staying (x)').onChange(live).onFinishChange(before);
    tf.add(s, 'trashSize', 0.3, 3, 0.01).name('size (x)').onChange(live).onFinishChange(before);
    if (!(s.trash > 0)) tf.close();
    // its bed: what it is made of (a node may have its own), how its stones look; the ground's: rebuilt
    const bf = f.addFolder('bed');
    bf.add(s, 'bed', BED_LABELS).name('made of').onChange(() => { before(); live(); });
    bf.add(s, 'bedFade', 0.03, 1, 0.01).name('change between nodes').onChange(live).onFinishChange(before);
    bf.add(s, 'bedScale', 0.3, 3, 0.01).name('stone size (x)').onChange(live).onFinishChange(before);
    bf.add(s, 'bedRelief', 0, 3, 0.01).name('lumpiness (x)').onChange(live).onFinishChange(before);
    // its surface: the water's own uniforms, applied at once (no rebuild); the bed's light is the ground's (rebuilt)
    const now = () => { this.rivers.surface(r.id, s); };
    const sf = f.addFolder('surface');
    // (its falls, their froth and the fluid at their foot take it too: rebuilt)
    sf.add(s, 'tint', TINT_LABELS).name('colour').onChange(() => { before(); now(); live(); });
    // (the light its water lets down to the bed is the ground's: rebuilt when let go)
    sf.add(s, 'clarity', 0.1, 15, 0.05).name('clarity (m)').onChange(now).onFinishChange(() => { before(); live(); });
    sf.add(s, 'milk', 0, 4, 0.01).name('milkiness').onChange(now).onFinishChange(() => { before(); live(); });
    sf.add(s, 'smoothness', 0, 1, 0.01).name('smoothness').onChange(now).onFinishChange(before);
    sf.add(s, 'glitter', 0, 6, 0.01).name('glitter').onChange(now).onFinishChange(before);
    sf.add(s, 'sparkle', 0.3, 5, 0.01).name('spark size (x)').onChange(now).onFinishChange(before);
    sf.add(s, 'refraction', 0, 6, 0.01).name('refraction').onChange(now).onFinishChange(before);
    sf.add(s, 'reflection', 0, 2, 0.01).name('reflection').onChange(now).onFinishChange(before);
    sf.add(s, 'leaves', 0, 4, 0.01).name('leaves afloat').onChange(now).onFinishChange(before);
    sf.add(s, 'caustics', 0, 6, 0.01).name('light on the bed').onChange(live).onFinishChange(before);
    // its ripples, layer by layer: the water's uniforms, at once
    const rf = f.addFolder('ripples');
    rf.add(s, 'rippleSize', 0.2, 6, 0.01).name('ripple size (x)').onChange(now).onFinishChange(before);
    rf.add(s, 'ripples', 0, 6, 0.01).name('ripples: flat to choppy').onChange(now).onFinishChange(before);
    rf.add(s, 'rippleSwell', 0, 10, 0.01).name('undulations (x)').onChange(now).onFinishChange(before);
    rf.add(s, 'rippleFlow', 0, 10, 0.01).name('riding the flow (x)').onChange(now).onFinishChange(before);
    rf.add(s, 'rippleFine', 0, 10, 0.01).name('fine wavelets (x)').onChange(now).onFinishChange(before);
    rf.add(s, 'riffles', 0, 4, 0.01).name('riffles: even to patchy').onChange(now).onFinishChange(before);
    rf.add(s, 'rippleRings', 0, 10, 0.01).name("rings at a fall's foot (x)").onChange(now).onFinishChange(before);
    rf.add(s, 'roughWaves', 0, 10, 0.01).name('rough water: waves (x)').onChange(now).onFinishChange(before);
    // its foam: the bubbles' size and the froth are the water's uniforms; how long it lasts is the simulation's
    // (now) and the trails baked behind rocks and falls (rebuilt)
    const fo = f.addFolder('foam');
    fo.add(s, 'foam', 0, 5, 0.01).name('how much').onChange(live).onFinishChange(before);
    fo.add(s, 'foamSize', 0.3, 5, 0.01).name('bubble size (x)').onChange(now).onFinishChange(before);
    fo.add(s, 'foamFroth', 0, 4, 0.01).name('froth between bubbles').onChange(now).onFinishChange(before);
    fo.add(s, 'foamLife', 0.3, 6, 0.01).name('how long it lasts (x)').onChange(now).onFinishChange(() => { before(); live(); });
    // where falls land in this river: the simulation's settings, applied at once
    const pf = f.addFolder('plunge pools (falls landing here)');
    pf.add(s, 'plungeHeight', 0, 8, 0.01).name('water thrown: height (x)').onChange(now).onFinishChange(before);
    pf.add(s, 'plungeChop', 0, 8, 0.01).name('crests: round to folded').onChange(now).onFinishChange(before);
    pf.add(s, 'plungeSink', 0, 8, 0.01).name('sinks where it lands (x)').onChange(now).onFinishChange(before);
    pf.add(s, 'plungeTurbulence', 0, 8, 0.01).name('stirring (x)').onChange(now).onFinishChange(before);
    pf.add(s, 'plungeFoam', 0, 8, 0.01).name('foam and air made (x)').onChange(now).onFinishChange(before);
    const ff = f.addFolder('falls');
    ff.add(s, 'fallThickness', 0, 3, 0.01).name('sheet thickness (m)').onChange(live).onFinishChange(before);
    ff.add(s, 'fallSmoothness', 0, 1, 0.01).name('sheet smoothness').onChange(live).onFinishChange(before);
    ff.add(s, 'fallLip', 0, 1, 0.01).name('lip: cut to rock').onChange(live).onFinishChange(before);
    ff.add(s, 'fallMist', 0, 5, 0.01).name('mist').onChange(live).onFinishChange(before);
    ff.add(s, 'fallGlass', 0, 1, 0.01).name('glass-base').onChange(live).onFinishChange(before);
    ff.add(s, 'fallClear', 0, 1.5, 0.01).name('glass opacity').onChange(live).onFinishChange(before);
    ff.add(s, 'fallStreaks', 0, 2, 0.01).name('glass streaks').onChange(live).onFinishChange(before);
    ff.add(s, 'fallWhite', 0, 2, 0.01).name('white amount').onChange(live).onFinishChange(before);
    ff.add(s, 'fallWhiteOpacity', 0, 2, 0.01).name('white opacity').onChange(live).onFinishChange(before);
    ff.add(s, 'fallThrow', 0.1, 3, 0.01).name('throw out').onChange(live).onFinishChange(before);
    ff.add(s, 'fallThrowFlow', 0, 1, 0.01).name('throw vs flow').onChange(live).onFinishChange(before);
    f.open();
    if (!this.sel.nodes.size) return;
    // the selected nodes: one value for all, from the first
    const ids = [...this.sel.nodes].filter((i) => r.nodes[i]);
    if (!ids.length) return;
    const first = r.nodes[ids[0]];
    const RIVERS_BED = `the river's (${Object.keys(BED_LABELS).find((k) => BED_LABELS[k] === s.bed) ?? s.bed})`;
    const set = (k: keyof RiverNode, v: number | string | undefined) => { for (const i of ids) (r.nodes[i] as unknown as Record<string, unknown>)[k] = v; live(); };
    // (an offset of 0 is none: the handle square across from its node)
    const setAlong = (k: 'al' | 'ar', v: number) => { for (const i of ids) { if (v) r.nodes[i][k] = v; else delete r.nodes[i][k]; } live(); };
    const proxy = {
      // (the widths and the banks' offsets read the node itself: a bank's drag shows here as it goes)
      get wl() { return first.wl; }, set wl(v: number) { set('wl', v); },
      get wr() { return first.wr; }, set wr(v: number) { set('wr', v); },
      get al() { return first.al ?? 0; }, set al(v: number) { setAlong('al', v); },
      get ar() { return first.ar ?? 0; }, set ar(v: number) { setAlong('ar', v); },
      depth: first.depth, speed: first.speed ?? 1, fall: first.fall ?? 'auto', bed: first.bed ?? RIVERS_BED,
      pinned: first.y !== undefined, level: first.y ?? (this.rivers.waterAt(first.x, first.z) || this.rivers.heightAt(first.x, first.z)),
    };
    const nf = (this.nodeFolder = this.folder.addFolder(ids.length > 1 ? `${ids.length} nodes` : `node ${ids[0] + 1}`));
    nf.add(proxy, 'wl', 0.3, 60, 0.05).name('width left (m)').onFinishChange(before);
    nf.add(proxy, 'wr', 0.3, 60, 0.05).name('width right (m)').onFinishChange(before);
    // (where along the river each side's width applies: downstream of the node +, upstream -; kept short of the next
    // handle on that side)
    nf.add(proxy, 'al', -30, 30, 0.05).name('left bank along (m)').onFinishChange(before);
    nf.add(proxy, 'ar', -30, 30, 0.05).name('right bank along (m)').onFinishChange(before);
    nf.add(proxy, 'depth', 0.05, 15, 0.05).name('depth (m)').onChange((v: number) => set('depth', v)).onFinishChange(before);
    nf.add(proxy, 'speed', 0.1, 10, 0.05).name('flow here (x)').onChange((v: number) => set('speed', v)).onFinishChange(before);
    nf.add(proxy, 'fall', ['auto', 'on', 'off']).name('falls here').onChange((v: string) => { before(); set('fall', v); });
    // (what the bed is here: from it to the next node's, it gives way)
    nf.add(proxy, 'bed', { [RIVERS_BED]: RIVERS_BED, ...BED_LABELS }).name('bed here').onChange((v: string) => { before(); set('bed', v === RIVERS_BED ? undefined : v); });
    nf.add(proxy, 'pinned').name('level pinned').onChange((v: boolean) => { before(); set('y', v ? proxy.level : undefined); });
    nf.add(proxy, 'level', -5, 40, 0.05).name('level (m)').onChange((v: number) => { if (proxy.pinned) set('y', v); }).onFinishChange(before);
    // the lip of the fall this node has (its shape; the handles on the lip do the same): left bank, middle, right bank,
    // metres downstream of the line square across the river where the fall is found
    const nd = first, at = ids[0], fallNow = () => (this.rivers.last?.falls ?? []).find((f) => f.river === r.id && f.node === at);
    if (fallNow()) {
      const shape = (): [number, number, number] => nd.lip ?? fallNow()?.shape ?? [0, 0, 0];
      const setLip = (j: number, v: number) => { const s2: [number, number, number] = [...shape()]; s2[j] = v; nd.lip = s2; live(); };
      const lp = {
        get follows() { return nd.lip === undefined; },
        set follows(v: boolean) { if (v) delete nd.lip; else nd.lip = [...shape()]; live(); },
        get left() { return shape()[0]; }, set left(v: number) { setLip(0, v); },
        get middle() { return shape()[1]; }, set middle(v: number) { setLip(1, v); },
        get right() { return shape()[2]; }, set right(v: number) { setLip(2, v); },
      };
      const lf = nf.addFolder('its fall\'s lip');
      lf.add(lp, 'follows').name('follows the cliff').onChange(() => { before(); this.panels(); });
      lf.add(lp, 'left', -8, 8, 0.01).name('left bank (m out)').onFinishChange(before);
      lf.add(lp, 'middle', -8, 8, 0.01).name('middle (m out)').onFinishChange(before);
      lf.add(lp, 'right', -8, 8, 0.01).name('right bank (m out)').onFinishChange(before);
      lf.open();
    }
    // an end node: its end's outline (its corners its bank handles; its points the violet ones)
    if (ids.length === 1 && (at === 0 || at === r.nodes.length - 1)) {
      const ef = nf.addFolder(at === 0 ? 'its end (where the river starts)' : 'its end (where the river ends)'), pts = Math.max(0, (nd.cap?.length ?? 2) - 2);
      ef.add({ square: () => { before(); delete nd.cap; live(); this.panelKey = ''; this.panels(); } }, 'square').name(`square it across (${pts} point${pts === 1 ? '' : 's'} out)`);
      ef.open();
    }
    nf.open();
  }
}

// ---------------------------------------------------------------------------------------------- the lip

/** a point of a fall's lip (xn: -1 the left bank, 0 the middle, 1 the right bank), a little over the water; `out` how
 *  far along the flow from the square line (its own line's, if not given) */
function lipPoint(f: FallOut, xn: number, out = lipCurve(f.shape)(xn)): THREE.Vector3 {
  const lx = f.face[1], lz = -f.face[0];
  return new THREE.Vector3(f.lip[0] - lx * xn * f.half + f.face[0] * out, f.lip[1] + 0.12, f.lip[2] - lz * xn * f.half + f.face[1] * out);
}
