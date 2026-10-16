// Outlines drawn on the ground, for the editor's tools that lay an area or a line (a lake, a river, a stand of trees, a
// settlement, a fishing ground): a tool registers here what it makes of the points; a click adds a point, Enter or a
// double-click ends it (an area closes on its first point), Esc drops it, Backspace takes the last point back. While it
// is drawn a line follows the ground. An outline made is then edited by its handles: a press on one drags it along the
// ground (with the other selected ones), a double-click on one removes it, a double-click on the outline adds one there;
// nodes are selected, deleted and added from the context menu too (below).
import * as THREE from 'three';
import type { MenuItem, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT, MENU_ITEM, registerMenuProvider } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import type { PressDrag } from './accra';
import { host } from './host';
import { EDITOR_LINE, FatLine } from './fatLine';
import { addHandleHover } from './handleHover';

export type { Pt } from '../gen/place/geom';
import type { Pt } from '../gen/place/geom';

export interface DrawTool {
  id: string;
  /** an area (closed) or a line */
  closed: boolean;
  /** what it is called in the status line ("lake", "river") */
  noun: string;
  /** the outline drawn: what the tool makes of it */
  done(pts: Pt[]): void;
}

const tools = new Map<string, DrawTool>();
export const addDrawTool = (t: DrawTool): void => { tools.set(t.id, t); };
export const drawToolFor = (id: string): DrawTool | undefined => tools.get(id);

let pts: Pt[] = [];
/** the outline being drawn: thick and bright over anything (src/editor/fatLine.ts) */
let draft: FatLine | null = null;

function drawDraft(closed: boolean): void {
  const h = host();
  if (!draft) {
    draft = new FatLine(8192, EDITOR_LINE.draw, 3, 'editor_outline_draft');
    h.scene.add(draft.group);
  }
  const q = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
  const p: number[] = [];
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[Math.min(i + 1, q.length - 1)], n = i + 1 < q.length ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)) : 1;
    for (let k = 0; k < n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n;
      p.push(x, h.terrain.heightAt(x, y) + 0.8, -y);
    }
  }
  draft.through(p, p.length / 3, false);
  draft.visible = pts.length > 1;
}

export function drawClick(tool: string, x: number, y: number): void {
  const t = tools.get(tool);
  if (!t) return;
  pts.push([+x.toFixed(2), +y.toFixed(2)]);
  drawDraft(t.closed);
  useEditor.getState().setStatus(`${t.noun}: ${pts.length} point${pts.length > 1 ? 's' : ''} · Enter or a double-click ends it, Esc drops it, Backspace takes a point back`);
}
/** how many points the outline being drawn has so far */
export const drawCount = (): number => pts.length;
export function drawUndo(tool: string): void { pts.pop(); drawDraft(!!tools.get(tool)?.closed); }
export function drawCancel(): void { pts = []; if (draft) draft.visible = false; }
export function drawFinish(tool: string): void {
  const t = tools.get(tool);
  if (!t) return;
  const need = t.closed ? 3 : 2;
  if (pts.length < need) { useEditor.getState().setStatus(`A ${t.noun} needs ${need} points at least.`); return; }
  const q = pts;
  drawCancel();
  t.done(q);
}

// ------------------------------------------------------------------ handles of an outline being edited
// The selected row's outline is drawn (a line along the ground) with its nodes. A press on a node selects it and drags
// it (a press on one of several selected drags them all); Ctrl or Cmd with a press adds a node to the selection or takes
// it out, and Ctrl or Cmd with a drag off the nodes draws a box whose nodes are added. Delete (or Backspace) removes the
// selected nodes, Esc lets go of them; a double-click on the outline adds a node there, on a node removes it; the
// context menu does the same. Owners that give a `set` have all of it; the rest have the drag and the double-click.
let handles: THREE.Points | null = null;
let path: FatLine | null = null;

/** what owns outlines: given the selected row, its outline (null: not one of its); with `set`, how a reshaped one is
 *  written (its history step is pushed before), whether it is closed, and what the step is called */
export interface OutlineOwner {
  pts(e: EntityBase): readonly Pt[] | null;
  set?(e: EntityBase, q: Pt[]): void;
  closed?(e: EntityBase): boolean;
  label?(e: EntityBase): string;
}
const owners: OutlineOwner[] = [];
export const addOutlineOwner = (f: ((e: EntityBase) => readonly Pt[] | null) | OutlineOwner): void => { owners.push(typeof f === 'function' ? { pts: f } : f); };

/** the outline shown now, and its selected nodes (they belong to that row) */
let cur: { id: string; q: readonly Pt[]; owner: OutlineOwner; e: EntityBase } | null = null;
let picked = new Set<number>();
/** the selected nodes (scripted checks) */
export const pickedNodes = (): number[] => [...picked].sort((a, b) => a - b);

/** the selected row's handles, if it has an outline (the selection, the editor opening and the row changing call it) */
export function refreshHandles(): void {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  let q: readonly Pt[] | null = null, owner: OutlineOwner | null = null;
  if (s.editing && e && s.selectedIds.length === 1) for (const o of owners) { q = o.pts(e); if (q) { owner = o; break; } }
  if (!q || !owner || !e) { cur = null; picked.clear(); showHandles(null); return; }
  if (cur?.id !== e.id) picked.clear();
  for (const i of picked) if (i >= q.length) picked.delete(i);
  cur = { id: e.id, q, owner, e };
  showHandles(q, owner.closed?.(e));
}
let last: { e: unknown; sel: unknown; on: boolean } = { e: null, sel: null, on: false };
useEditor.subscribe((s) => {
  const e = s.entities[s.selectedIds[0] ?? ''] ?? null;
  if (e === last.e && s.selectedIds === last.sel && s.editing === last.on) return;
  last = { e, sel: s.selectedIds, on: s.editing };
  if (owners.length) refreshHandles();
});

/** the handles shown (null: none): blue, the selected ones larger and green, drawn over the outline through them (in
 *  the editor's yellow) when it is known whether it closes (Kobina, 16 Oct 2026: the paths yellow, their nodes blue, the
 *  selected nodes green, the nodes above the path) */
export function showHandles(q: readonly Pt[] | null, closed?: boolean): void {
  const h = host();
  if (!q) { if (handles) handles.visible = false; if (path) path.visible = false; return; }
  if (!handles) {
    handles = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */ `attribute float sel; varying float vSel;
        void main() { vSel = sel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = sel > 0.5 ? 18.0 : 14.0; }`,
      fragmentShader: /* glsl */ `varying float vSel;
        void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard;
        gl_FragColor = vec4(d > 0.68 ? vec3(1.0) : vSel > 0.5 ? vec3(0.2, 0.83, 0.33) : vec3(0.25, 0.71, 1.0), 1.0); }`,
    }));
    handles.name = 'editor_outline_handles';
    handles.frustumCulled = false;
    handles.renderOrder = 1001;
    h.scene.add(handles);
  }
  const pos = new Float32Array(q.length * 3), sel = new Float32Array(q.length);
  q.forEach(([x, y], i) => { pos.set([x, h.terrain.heightAt(x, y) + 0.8, -y], i * 3); sel[i] = picked.has(i) ? 1 : 0; });
  handles.geometry.dispose();
  handles.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('sel', new THREE.BufferAttribute(sel, 1));
  handles.visible = true;
  // (the line between them follows the ground, a point every few metres, at most a few thousand)
  if (closed === undefined) { if (path) path.visible = false; return; }
  if (!path) {
    // (no order on its group: three sorts by a group's order before an object's own, which put the path over the nodes;
    // its lines draw at 999 and 1000, the nodes at 1001, over them)
    path = new FatLine(8192, EDITOR_LINE.select, 2, 'editor_outline_path');
    h.scene.add(path.group);
  }
  const ring = closed && q.length > 2 ? [...q, q[0]] : q;
  let len = 0;
  for (let i = 1; i < ring.length; i++) len += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
  const step = Math.max(6, len / 8000), p: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[Math.min(i + 1, ring.length - 1)], n = i + 1 < ring.length ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)) : 1;
    for (let k = 0; k < n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n;
      p.push(x, h.terrain.heightAt(x, y) + 0.8, -y);
    }
  }
  path.through(p, p.length / 3, false);
  path.visible = q.length > 1;
}
const redraw = () => { if (cur) showHandles(cur.q, cur.owner.closed?.(cur.e)); };
// the pointer over a node is the node cursor (src/editor/handleHover.ts)
addHandleHover((ray) => !!cur && handleAt(ray, cur.q) >= 0);

/** the handle under a ray (-1: none) */
export function handleAt(ray: THREE.Ray, q: readonly Pt[]): number {
  const h = host(), v = new THREE.Vector3();
  let best = -1, bd = Infinity;
  q.forEach(([x, y], i) => {
    v.set(x, h.terrain.heightAt(x, y) + 0.8, -y);
    const d = ray.distanceToPoint(v), tol = 0.012 * ray.origin.distanceTo(v) + 0.3;
    if (d < tol && d < bd) { bd = d; best = i; }
  });
  return best;
}

/** the segment of the outline under a ray, and the ground point there (null: none near it): near is a few pixels' worth
 *  of ground, 8 m at the least */
function segmentAt(ray: THREE.Ray, q: readonly Pt[], closed: boolean): { k: number; x: number; y: number } | null {
  const g = groundPointUnder(ray);
  if (!g) return null;
  const x = g.x, y = -g.z;
  let best = -1, bd = Math.max(8, 0.015 * ray.origin.distanceTo(g));
  const n = closed ? q.length : q.length - 1;
  for (let k = 0; k < n; k++) { const d = segDist(x, y, q[k], q[(k + 1) % q.length]); if (d < bd) { bd = d; best = k; } }
  return best < 0 ? null : { k: best, x: +x.toFixed(2), y: +y.toFixed(2) };
}

/** Ctrl or Cmd held at the last press, and where it was (the press reaches a module's pressAt without its modifiers) */
const press = { add: false, x: 0, y: 0 };
addEventListener('pointerdown', (e) => { press.add = e.ctrlKey || e.metaKey; press.x = e.clientX; press.y = e.clientY; }, { capture: true, passive: true });

/** a press on a handle of the outline: it is selected (Ctrl or Cmd: added or taken out) and the selected ones dragged
 *  along the ground (`set` writes the moved points; one history step, at the first move); Ctrl or Cmd off the handles:
 *  a box drawn over the view, its nodes added to the selection */
export function handlePress(probe: MenuProbe, q: readonly Pt[], set: (q: Pt[]) => void, label: string): PressDrag | null {
  const i = handleAt(probe.ray, q);
  if (i < 0) return press.add ? boxSelect(q) : null;
  if (press.add) {
    if (picked.has(i)) picked.delete(i); else picked.add(i);
    redraw();
    return { move() { /* a pick, not a drag */ }, end() { /* picked at the press */ } };
  }
  if (!picked.has(i)) { picked = new Set([i]); redraw(); }
  const from = q.map((p) => [...p] as Pt), moving = [...picked];
  let pushed = false;
  return {
    move(ray) {
      const g = groundPointUnder(ray);
      if (!g) return;
      if (!pushed) { useEditor.getState().pushHistory(label); pushed = true; }
      // (the node pressed goes to the pointer; the others keep their places round it)
      const dx = g.x - from[i][0], dy = -g.z - from[i][1], next = from.map((p) => [...p] as Pt);
      for (const k of moving) next[k] = [+(from[k][0] + dx).toFixed(2), +(from[k][1] + dy).toFixed(2)];
      set(next);
    },
    end() { /* pushed at the first move */ },
  };
}

/** the box a Ctrl or Cmd drag draws over the view: the nodes inside it are added to the selection as it ends */
let boxEl: HTMLDivElement | null = null;
function boxSelect(q: readonly Pt[]): PressDrag {
  if (!boxEl) {
    boxEl = document.createElement('div');
    boxEl.className = 'block-rect';
    document.body.appendChild(boxEl);
  }
  const el = boxEl, x0 = press.x, y0 = press.y;
  let x1 = x0, y1 = y0;
  el.hidden = true;
  return {
    move(_ray, e) {
      x1 = e.clientX; y1 = e.clientY;
      Object.assign(el.style, { left: `${Math.min(x0, x1)}px`, top: `${Math.min(y0, y1)}px`, width: `${Math.abs(x1 - x0)}px`, height: `${Math.abs(y1 - y0)}px` });
      el.hidden = Math.hypot(x1 - x0, y1 - y0) < 4;
    },
    end() {
      el.hidden = true;
      if (Math.hypot(x1 - x0, y1 - y0) < 4) return;
      const h = host(), r = h.canvas.getBoundingClientRect(), v = new THREE.Vector3();
      const [l, t, rr, b] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
      q.forEach(([x, y], k) => {
        v.set(x, h.terrain.heightAt(x, y) + 0.8, -y).project(h.camera);
        if (v.z > 1) return;
        const cx = r.left + ((v.x + 1) / 2) * r.width, cy = r.top + ((1 - v.y) / 2) * r.height;
        if (cx >= l && cx <= rr && cy >= t && cy <= b) picked.add(k);
      });
      redraw();
      useEditor.getState().setStatus(`${picked.size} node${picked.size === 1 ? '' : 's'} selected · Delete removes them, Esc lets go`);
    },
  };
}

/** a double-click on a handle removes it (an area keeps 3, a line 2); on the outline, adds one there */
export function handleDouble(probe: MenuProbe, q: readonly Pt[], closed: boolean, set: (q: Pt[]) => void, label: string): boolean {
  const i = handleAt(probe.ray, q);
  if (i >= 0) {
    if (q.length <= (closed ? 3 : 2)) return true;
    useEditor.getState().pushHistory(label);
    picked.clear();
    set(q.filter((_, k) => k !== i).map((p) => [...p] as Pt));
    return true;
  }
  const s = segmentAt(probe.ray, q, closed);
  if (!s) return false;
  useEditor.getState().pushHistory(label);
  picked = new Set([s.k + 1]);
  set(insertAt(q, s.k, s.x, s.y));
  return true;
}
const insertAt = (q: readonly Pt[], k: number, x: number, y: number): Pt[] => [...q.slice(0, k + 1), [x, y] as Pt, ...q.slice(k + 1)].map((p) => [...p] as Pt);

/** the outline being edited, if its owner can write it */
const editable = () => (cur?.owner.set && useEditor.getState().entities[cur.id] === cur.e ? cur : null);
const minOf = (c: NonNullable<typeof cur>) => (c.owner.closed?.(c.e) === false ? 2 : 3);

/** the selected nodes removed (or these), the outline closing up over the gap */
function removeNodes(which: ReadonlySet<number>): void {
  const c = editable();
  if (!c || !which.size) return;
  const keep = c.q.filter((_, k) => !which.has(k));
  if (keep.length < minOf(c)) { useEditor.getState().setStatus(`An outline keeps ${minOf(c)} nodes at least: ${c.q.length - minOf(c)} can go of its ${c.q.length}.`); return; }
  useEditor.getState().pushHistory(c.owner.label?.(c.e) ?? 'Reshape outline');
  picked.clear();
  c.owner.set!(c.e, keep.map((p) => [...p] as Pt));
}

// Delete or Backspace with nodes selected removes them (before the editor's Delete, which would remove the row); Esc
// lets go of them
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement | null;
  if (!picked.size || !cur || !useEditor.getState().editing) return;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && editable()) { e.preventDefault(); e.stopImmediatePropagation(); removeNodes(picked); }
  // (an open menu takes Esc first)
  else if (e.key === 'Escape' && !document.querySelector('[role="menu"]')) { e.stopImmediatePropagation(); picked.clear(); redraw(); }
}, { capture: true });

// the context menu on a node or on the outline
registerMenuProvider({
  id: 'outline-nodes',
  hitTest(probe) {
    const c = editable();
    if (!c) return null;
    const i = handleAt(probe.ray, c.q);
    if (i >= 0) return { entityId: c.id, kind: c.e.kind, subject: { node: i }, specificity: MENU_HIT.HANDLE };
    const s = segmentAt(probe.ray, c.q, c.owner.closed?.(c.e) !== false);
    return s ? { entityId: c.id, kind: c.e.kind, subject: { seg: s }, specificity: MENU_HIT.HANDLE - 1 } : null;
  },
  provider(ctx) {
    const c = editable();
    if (!c || ctx.hit?.source !== 'outline-nodes' || ctx.hit.entityId !== c.id) return null;
    const sub = ctx.hit.subject as { node?: number; seg?: { k: number; x: number; y: number } };
    const items: MenuItem[] = [];
    const tooFew = (n: number) => (c.q.length - n < minOf(c) ? `An outline keeps ${minOf(c)} nodes at least` : undefined);
    if (sub.node !== undefined) {
      const i = sub.node, many = picked.has(i) && picked.size > 1;
      items.push({ id: 'node-delete', kind: MENU_ITEM.ACTION, label: many ? `Delete ${picked.size} selected nodes` : 'Delete node', icon: 'delete', shortcut: 'Del',
        disabled: tooFew(many ? picked.size : 1), run: () => removeNodes(many ? new Set(picked) : new Set([i])) });
      items.push(picked.has(i)
        ? { id: 'node-unpick', kind: MENU_ITEM.ACTION, label: 'Take node out of the selection', run: () => { picked.delete(i); redraw(); } }
        : { id: 'node-pick', kind: MENU_ITEM.ACTION, label: 'Add node to the selection', shortcut: '⌘ click', run: () => { picked.add(i); redraw(); } });
    } else if (sub.seg) {
      const s = sub.seg;
      items.push({ id: 'node-add', kind: MENU_ITEM.ACTION, label: 'Add a node here', icon: 'plus', shortcut: 'double-click',
        run: () => { useEditor.getState().pushHistory(c.owner.label?.(c.e) ?? 'Reshape outline'); picked = new Set([s.k + 1]); c.owner.set!(c.e, insertAt(c.q, s.k, s.x, s.y)); } });
      if (picked.size) items.push({ id: 'node-delete-picked', kind: MENU_ITEM.ACTION, label: `Delete ${picked.size} selected node${picked.size === 1 ? '' : 's'}`, icon: 'delete', shortcut: 'Del', disabled: tooFew(picked.size), run: () => removeNodes(new Set(picked)) });
    }
    items.push({ id: 'node-all', kind: MENU_ITEM.ACTION, label: `Select all ${c.q.length} nodes`, run: () => { picked = new Set(c.q.map((_, k) => k)); redraw(); } });
    if (picked.size) items.push({ id: 'node-none', kind: MENU_ITEM.ACTION, label: 'Clear node selection', shortcut: 'Esc', run: () => { picked.clear(); redraw(); } });
    return [{ id: 'outline-nodes', label: 'Outline', items }];
  },
});

// ------------------------------------------------------------------ geometry (worker-safe: src/gen/place/geom.ts)
export { areaOf, bboxOf, inside, lengthOf, lineDist, ringDist, segDist } from '../gen/place/geom';
import { segDist } from '../gen/place/geom';
