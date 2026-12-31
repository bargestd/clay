// A selection on the ground for the brushes (Kobina, 16 Oct 2026: "the sculpting usually affects unwanted places.
// let's implement selection and masking so that use a sculpt tool it only applies within the selection. selection tool
// group should have constrainable with modifier rectangular and elliptical select, and polygonal select (which closes
// path on double click). tool options should have add, subtract, replace. like in photoshop"; "tool options should have
// a deselect tool (ctrl/cmd+D) always if a selection is active").
//
// Three tools in one toolbar group: Rectangular and Elliptical Select drag a shape on the ground, its sides along the
// view's heading (Ctrl or Cmd held from the start adds to the selection, Alt takes away; Shift makes it a square or a
// circle, Alt pressed during the drag draws it out from its middle); Polygonal Select clicks its corners and closes on a
// double-click or Enter (Ctrl or Cmd, or Alt, at its first click adds or takes away). Never Shift to add (Kobina, 6 Nov
// 2026: CLAUDE.md "Editor input"). Their tool options: Replace,
// Add, Subtract, and Invert. While anything is selected every tool's options end with Deselect, and Ctrl/⌘+D deselects
// (before Clay's Duplicate). The sculpt brushes and Paint Ground then change only what is selected: the selection is
// drawn into a mask in the place worker, where their stamps are made (src/gen/place/selection.ts), and the mask's
// outline comes back to be drawn here as marching ants on the ground.
//
// The selection is the editor's working state, not an edit: it is not saved, and undo does not step through it.
import * as THREE from 'three';
import { useSyncExternalStore, type JSX } from 'react';
import { CircleDashed, LassoSelect, Plus, SquareDashed } from 'lucide-react';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { MenuProbe } from '@sculptor/core/contextMenu';
import type { ToolId } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { registerIcon } from '@sculptor/ui/icons';
import { Hint } from '@sculptor/ui/Hint';
import { MiniSlider } from '@sculptor/ui/ToolOptions';
import type { AccraModule, PressDrag } from './accra';
import { drawCount, type Pt } from './draw';
import { addDrawTool } from './drawKinds';
import { EDITOR_LINE, FatLine } from './fatLine';
import { addToolBar } from './extensions';
import { host } from './host';
import { place } from '../render/placeWorker';
import { viewRect } from '../ui/viewport';
import type { Selection, SelShape } from '../gen/place/selection';

export const SELECT_TOOLS = ['mask.rect', 'mask.ellipse', 'mask.poly'] as const;
export type SelectTool = (typeof SELECT_TOOLS)[number];
const isSelectTool = (t: string): t is SelectTool => (SELECT_TOOLS as readonly string[]).includes(t);
export type SelMode = 'replace' | 'add' | 'subtract';

// the toolbar's glyphs (the buttons'), and the tools' own: their cursor, a thin cross on the point (ui/cursors.ts
// draws a tool's cursor from the icon of its id)
registerIcon('marquee.rect', SquareDashed);
registerIcon('marquee.ellipse', CircleDashed);
registerIcon('marquee.poly', LassoSelect);
for (const t of SELECT_TOOLS) registerIcon(t, Plus);

// ------------------------------------------------------------------ the state
let sel: Selection = { ops: [], inverted: false, feather: 0 };
let mode: SelMode = 'replace';
let version = 0;
const subs = new Set<() => void>();
const tell = () => { version++; for (const f of subs) f(); };
/** for React: re-renders on any change of the selection or the mode */
export const useGroundSelection = () => {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);
  return { sel, mode, active: isActive() };
};
/** whether something is selected (and so the brushes keep to it) */
export const isActive = () => sel.ops.length > 0 || sel.inverted;
export const groundSelection = (): Selection => sel;
export function setMode(m: SelMode): void { mode = m; tell(); }

/** a shape into the selection: in place of it, added to it, or taken out of it (an inverted selection is everything but
 *  its shapes: adding a shape to it takes the shape out of them, and the other way round) */
export function commit(shape: SelShape, how: SelMode): void {
  if (how === 'replace' || (!isActive() && how === 'add')) sel = { ops: [{ op: 'add', shape }], inverted: false, feather: sel.feather };
  else if (how === 'add') sel = { ...sel, ops: [...sel.ops, { op: sel.inverted ? 'subtract' : 'add', shape }] };
  else if (isActive()) sel = { ...sel, ops: [...sel.ops, { op: sel.inverted ? 'add' : 'subtract', shape }] };
  else return;
  sync();
  const n = sel.ops.length;
  useEditor.getState().setStatus(`Selected (${n} shape${n === 1 ? '' : 's'}${sel.inverted ? ', inverted' : ''}): the sculpt brushes and Paint Ground keep to it · Ctrl/⌘+D deselects`);
}
export function deselect(): void {
  if (!isActive()) return;
  sel = { ops: [], inverted: false, feather: sel.feather };
  sync();
  useEditor.getState().setStatus('Deselected: the brushes reach everywhere');
}
export function invert(): void {
  sel = { ...sel, inverted: !sel.inverted };
  sync();
}
/** how many metres the selection's edge fades over (the mask made again; the outline stays the hard edge's) */
export function setFeather(m: number): void {
  sel = { ...sel, feather: Math.max(0, m) };
  sync();
}

// ------------------------------------------------------------------ the mask, in the place worker, and its outline
let asked = 0, segs: Float32Array = new Float32Array(0), queued = false;
/** the worker given the selection as it now is: once a frame at most (a slider's drag asks every move) */
function sync(): void {
  tell();
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const mine = ++asked;
    void place<Float32Array>({ type: 'selection', sel: isActive() ? sel : null }).then((s) => {
      if (mine !== asked) return;
      segs = s;
      drawAnts();
    }).catch((e: unknown) => console.warn('ground selection', e));
  });
}

// marching ants: the outline draped on the ground, dark under light dashes that crawl along it; drawn over everything,
// while editing. Two draws, a few thousand segments at most; each frame only the dashes' offset and length change
let ants: { group: THREE.Group; geo: LineSegmentsGeometry; dash: LineMaterial; line: LineSegments2 } | null = null;
const centre = new THREE.Vector3();
function drawAnts(): void {
  const h = host();
  if (!ants) {
    const geo = new LineSegmentsGeometry();
    const under = new LineMaterial({ color: 0x0b0d12, linewidth: 3, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
    const dash = new LineMaterial({ color: 0xffffff, linewidth: 1.6, dashed: true, dashSize: 2, gapSize: 2, transparent: true, depthTest: false, depthWrite: false });
    const group = new THREE.Group();
    group.name = 'editor_selection_ants';
    const lines = [under, dash].map((m, i) => {
      const l = new LineSegments2(geo, m);
      l.frustumCulled = false;
      l.renderOrder = 997 + i;
      l.raycast = () => {};
      l.onBeforeRender = () => {
        m.resolution.set(viewRect.w || 1, viewRect.h || 1);
        if (m === dash) {
          // (dashes a fixed size on screen: their length in metres from the view's distance to the selection)
          const d = Math.max(5, h.camera.position.distanceTo(centre)) * 0.012;
          dash.dashSize = d; dash.gapSize = d;
          dash.dashOffset = -((performance.now() / 1000) * d * 2.5);
        }
      };
      group.add(l);
      return l;
    });
    h.overlay.add(group);
    ants = { group, geo, dash, line: lines[1] };
  }
  if (!segs.length) { ants.group.visible = false; return; }
  const n = segs.length / 4, pos = new Float32Array(n * 6);
  let cx = 0, cy = 0;
  for (let k = 0; k < n; k++) {
    const x0 = segs[4 * k], y0 = segs[4 * k + 1], x1 = segs[4 * k + 2], y1 = segs[4 * k + 3];
    pos.set([x0, h.terrain.heightAt(x0, y0) + 0.35, -y0, x1, h.terrain.heightAt(x1, y1) + 0.35, -y1], k * 6);
    cx += x0; cy += y0;
  }
  centre.set(cx / n, h.terrain.heightAt(cx / n, cy / n), -cy / n);
  ants.geo.dispose();
  ants.geo = new LineSegmentsGeometry();
  ants.geo.setPositions(pos);
  for (const l of ants.group.children as LineSegments2[]) l.geometry = ants.geo;
  ants.line.computeLineDistances();
  ants.group.visible = useEditor.getState().editing;
}

// ------------------------------------------------------------------ the shape being dragged
let draft: FatLine | null = null;
function drawDraft(s: SelShape | null): void {
  const h = host();
  if (!draft) { draft = new FatLine(2048, EDITOR_LINE.draw, 2, 'editor_marquee_draft'); h.overlay.add(draft.group); }
  if (!s || s.kind === 'poly') { draft.visible = false; return; }
  const ring = outlineOf(s), p: number[] = [];
  for (let i = 0; i <= ring.length; i++) {
    const a = ring[i % ring.length], b = ring[(i + 1) % ring.length];
    const n = i < ring.length ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5)) : 1;
    for (let k = 0; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; p.push(x, h.terrain.heightAt(x, y) + 0.4, -y); }
  }
  draft.through(p, Math.min(2048, p.length / 3), false);
  draft.visible = true;
}

/** a rectangle's corners or an ellipse's outline (64 points), on the ground */
function outlineOf(s: Exclude<SelShape, { kind: 'poly' }>): Pt[] {
  const c = Math.cos(s.rot), sn = Math.sin(s.rot), at = (u: number, v: number): Pt => [s.cx + u * c - v * sn, s.cy + u * sn + v * c];
  if (s.kind === 'rect') return [at(-s.hx, -s.hy), at(s.hx, -s.hy), at(s.hx, s.hy), at(-s.hx, s.hy)];
  return Array.from({ length: 64 }, (_, k) => at(s.hx * Math.cos((k / 64) * Math.PI * 2), s.hy * Math.sin((k / 64) * Math.PI * 2)));
}

/** the view's heading on the ground (radians from east): the marquee's sides lie along and across it */
function viewHeading(): number {
  const d = host().camera.getWorldDirection(new THREE.Vector3());
  // (the view's right, in local x east / y north: three's right is d x up = (-d.z, 0, d.x), north is -z)
  return Math.atan2(-d.x, -d.z);
}

/** the mode a press asks for: Ctrl or Cmd held at the start adds, Alt takes away, else the tool options' */
const modeOf = (e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean }): SelMode => {
  const add = e.ctrlKey || e.metaKey;
  return e.altKey && !add ? 'subtract' : add && !e.altKey ? 'add' : mode;
};

/** a press with the rectangular or elliptical marquee: the shape dragged out from it */
function pressAt(probe: MenuProbe, e: PointerEvent): PressDrag | null {
  const s = useEditor.getState(), tool = s.activeTool;
  if (!s.editing || (tool !== 'mask.rect' && tool !== 'mask.ellipse')) return null;
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const ax = g.x, ay = -g.z, rot = viewHeading(), c = Math.cos(rot), sn = Math.sin(rot);
  const how = modeOf(e), x0 = e.clientX, y0 = e.clientY;
  // (Alt held from the press set the mode: it draws from the middle only once let go and pressed again, as in
  // Photoshop; Shift sets no mode, so it squares the shape whenever it is down)
  let altLatched = e.altKey, moved = false, shape: SelShape | null = null;
  const up = (k: KeyboardEvent) => { if (k.key === 'Alt') altLatched = false; };
  addEventListener('keyup', up);
  return {
    move(ray, ev) {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true;
      const q = groundPointUnder(ray);
      if (!q) return;
      // the drag in the frame of the view's heading
      const dx = q.x - ax, dy = -q.z - ay, u = dx * c + dy * sn, v = -dx * sn + dy * c;
      const square = ev.shiftKey, fromMiddle = ev.altKey && !altLatched;
      let du = u, dv = v;
      if (square) { const m = Math.max(Math.abs(u), Math.abs(v)); du = Math.sign(u || 1) * m; dv = Math.sign(v || 1) * m; }
      const mu = fromMiddle ? 0 : du / 2, mv = fromMiddle ? 0 : dv / 2;
      const hx = fromMiddle ? Math.abs(du) : Math.abs(du) / 2, hy = fromMiddle ? Math.abs(dv) : Math.abs(dv) / 2;
      shape = { kind: tool === 'mask.rect' ? 'rect' : 'ellipse', cx: ax + mu * c - mv * sn, cy: ay + mu * sn + mv * c, hx, hy, rot };
      drawDraft(shape);
    },
    end() {
      removeEventListener('keyup', up);
      drawDraft(null);
      // (a click with no drag lets go of the selection, as in Photoshop; with Ctrl, Cmd or Alt it does nothing)
      if (!moved || !shape) { if (how === 'replace') deselect(); return; }
      if (shape.kind !== 'poly' && (shape.hx < 0.5 || shape.hy < 0.5)) return;
      commit(shape, how);
    },
  };
}

// the polygonal marquee: draw.ts's outline drawing (a click a corner, a double-click or Enter closes it, Backspace takes
// one back, Esc drops it), its mode read at its first click
let polyMode: SelMode = 'replace';
addEventListener('pointerdown', (e) => {
  const s = useEditor.getState();
  if (s.editing && s.activeTool === 'mask.poly' && drawCount() === 0) polyMode = modeOf(e);
}, { capture: true, passive: true });
addDrawTool({
  id: 'mask.poly', closed: true, noun: 'selection',
  done(pts) {
    // (the double-click that closes it put its last corner down twice)
    const q = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.3);
    if (q.length >= 3) commit({ kind: 'poly', pts: q }, polyMode);
  },
});

// Ctrl/⌘+D deselects while something is selected (before Clay's Duplicate, which takes it otherwise); Ctrl/⌘+Shift+I
// inverts
addEventListener('keydown', (e) => {
  const s = useEditor.getState(), t = e.target as HTMLElement | null;
  if (!s.editing || !(e.ctrlKey || e.metaKey) || e.altKey) return;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  const k = e.key.toLowerCase();
  if (k === 'd' && !e.shiftKey && isActive()) { e.preventDefault(); e.stopImmediatePropagation(); deselect(); }
  else if (k === 'i' && e.shiftKey && (isActive() || isSelectTool(s.activeTool))) { e.preventDefault(); e.stopImmediatePropagation(); invert(); }
}, { capture: true });

// ------------------------------------------------------------------ the tool options
// Replace, Add and Subtract as a segmented control of three glyphs (Kobina, 16 Oct 2026, after Photoshop's: one square;
// two squares overlapping as one; a square with the second's corner cut out of it, that square outlined), the
// highlight sliding to the one picked
const GLYPH: Record<SelMode, JSX.Element> = {
  replace: <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="1" fill="currentColor" /></svg>,
  add: <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2.5h7.5v4h4v7.5h-7.5v-4h-4z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" /></svg>,
  subtract: <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h9v4H6v5H2z" fill="currentColor" /><rect x="6.75" y="6.75" width="7.5" height="7.5" rx="0.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>,
};
const MODES: { m: SelMode; label: string; title: string }[] = [
  { m: 'replace', label: 'Replace', title: 'Replace: a new selection in place of the one there' },
  { m: 'add', label: 'Add', title: 'Add to the selection (or hold Ctrl/⌘ as you start)' },
  { m: 'subtract', label: 'Subtract', title: 'Subtract from the selection (or hold Alt as you start)' },
];

function ModeSwitch({ value }: { value: SelMode }) {
  const at = MODES.findIndex((x) => x.m === value);
  return (
    <div className="seg" role="radiogroup" aria-label="Selection mode">
      <span className="seg-thumb" style={{ transform: `translateX(${at * 100}%)` }} />
      {MODES.map((x) => (
        <button key={x.m} role="radio" aria-checked={value === x.m} aria-label={x.label} title={x.title}
          className={`seg-btn ${value === x.m ? 'seg-btn-on' : ''}`} onClick={() => setMode(x.m)}>{GLYPH[x.m]}</button>
      ))}
    </div>
  );
}
const NAMES: Record<SelectTool, string> = { 'mask.rect': 'rectangular select', 'mask.ellipse': 'elliptical select', 'mask.poly': 'polygonal select' };

function SelectBar() {
  const { mode: m, active, sel: cur } = useGroundSelection();
  const tool = useEditor((s) => s.activeTool) as SelectTool;
  return (
    <>
      <span className="to-name">{NAMES[tool] ?? 'select'}</span>
      <ModeSwitch value={m} />
      <MiniSlider label="Feather (m)" value={cur.feather ?? 0} min={0} max={40} step={0.5} onChange={setFeather} />
      <button className={`to-btn ${cur.inverted ? 'to-btn-on' : ''}`} title="everything but what is selected (Ctrl/⌘+Shift+I)" disabled={!active} onClick={invert}>Invert</button>
      <Hint>{tool === 'mask.poly'
        ? 'click the corners on the ground · a double-click or Enter closes it · Backspace takes a corner back, Esc drops it · Ctrl/⌘ or Alt at the first click adds or takes away'
        : 'drag on the ground (its sides along the view) · Ctrl/⌘ as you start adds, Alt takes away · Shift: a square or a circle, Alt during the drag: from the middle · a click lets go'}
        {' '}· the sculpt brushes and Paint Ground then change only what is selected · Feather fades a stroke out over that many metres across the edge (0: it stops at the edge)</Hint>
    </>
  );
}

/** what every tool's options end with while something is selected: Deselect */
export function SelectionTail() {
  const { active } = useGroundSelection();
  if (!active) return null;
  return <button className="to-btn" style={{ marginLeft: 'auto' }} title="let go of the selection: the brushes reach everywhere again (Ctrl/⌘+D)" onClick={deselect}>Deselect ⌘D</button>;
}

// ------------------------------------------------------------------ the module
export function selectionModule(): AccraModule {
  return {
    id: 'groundselection',
    title: 'Selection',
    seed() {
      for (const t of SELECT_TOOLS) addToolBar(t as ToolId, SelectBar);
      return [];
    },
    pressAt,
    editing(on) {
      if (ants) ants.group.visible = on && segs.length > 0;
      if (!on) drawDraft(null);
    },
  };
}

// the ants follow the ground: drawn again a moment after the sculpted ground changes under them (a stroke makes a layer
// row, or gives one new tiles)
let lastLayers: unknown[] = [], lastEntities: unknown = null, redrape = 0;
useEditor.subscribe((s) => {
  if (!segs.length || s.entities === lastEntities) return;
  lastEntities = s.entities;
  const layers: unknown[] = [];
  for (const id in s.entities) { const e = s.entities[id]; if (e.kind === 'terrain' && e.data.sculpt === true) layers.push(e.data.tiles); }
  if (layers.length === lastLayers.length && layers.every((t, i) => t === lastLayers[i])) return;
  lastLayers = layers;
  clearTimeout(redrape);
  redrape = window.setTimeout(drawAnts, 300);
});
