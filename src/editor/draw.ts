// Outlines drawn on the ground, for the editor's tools that lay an area or a line (a lake, a river, a wall, a power
// line, a named area, a stand of trees, a settlement, a fishing ground): a tool registers here what it makes of the
// points; a click adds a point (a second click on the same spot, a double-click's, adds none), Enter or a double-click
// ends it (an area closes on its first point), Esc drops it, Backspace takes the last point back. While it is drawn a
// line follows the ground with a node on each point. An outline made is then edited by its nodes: a press on one drags
// it along the ground (with the other selected ones), Ctrl or Cmd picks more, Shift a run of them, a double-click on one
// removes it, a double-click on the outline adds one there; nodes are selected, deleted and added from the context
// menu too (below).
// The look is every path's in the editor (Kobina, 16 Oct 2026: "align the paths and nodes"): the path yellow, a node a
// blue disc with a white rim and a dark edge, a picked one larger and green, drawn over the path, all at `NODE.lift`
// over the ground (none: they are drawn over everything, so a node lifted only showed away from the point under the
// pointer); the line being drawn is cyan. The city's roads and Clay's drawn roads use `makeHandles`,
// `setHandles` and `nearNode` from here for theirs.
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
  /** where a clicked point goes (a wall's corner snaps to a wall's within 1.5 m) */
  snap?(x: number, y: number): Pt;
  /** whether the tool draws now (none: always). A tool that places some things and draws others (Water Feature: a
   *  wall is drawn, a fountain placed) draws only while what it makes is drawn; otherwise its clicks are a place tool's */
  on?(): boolean;
}

// ------------------------------------------------------------------ the look every path's nodes share
/** a path's nodes: how far over the ground they are drawn (m), their size (px) and a picked one's, the hit tolerance (a
 *  share of the distance, plus metres). On the ground (17 Oct 2026; it was 0.8 m): nodes and paths are drawn over
 *  everything (no depth test), so a lift only moved a node up the screen from the point it stands for, at a slant ten
 *  pixels and more from where it was clicked */
export const NODE = { lift: 0, size: 14, pickedSize: 18, hit: [0.012, 0.3] } as const;
/** the picked nodes' green (a picked stretch of a road is drawn in it) */
export const PICKED_GREEN = 0x33d454;

/** a set of path nodes, made once: `setHandles` gives it its points */
export function makeHandles(name: string): THREE.Points {
  const p = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */ `attribute float sel; attribute float big; varying float vSel;
      void main() { vSel = sel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (sel > 0.5 ? ${NODE.pickedSize.toFixed(1)} : ${NODE.size.toFixed(1)}) + big; }`,
    fragmentShader: /* glsl */ `varying float vSel;
      void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard;
        vec3 fill = vSel > 0.5 ? vec3(0.2, 0.83, 0.33) : vec3(0.25, 0.71, 1.0);
        gl_FragColor = vec4(d > 0.88 ? vec3(0.06) : d > 0.64 ? vec3(1.0) : fill, 1.0); }`,
  }));
  p.name = name;
  p.frustumCulled = false;
  p.renderOrder = 1001;
  return p;
}

/** a node set's points: their places (three.js x y z), which are picked (1), and pixels added to a node's size */
export function setHandles(p: THREE.Points, pos: Float32Array, sel: Float32Array, big?: Float32Array): void {
  p.geometry.dispose();
  p.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3))
    .setAttribute('sel', new THREE.BufferAttribute(sel, 1)).setAttribute('big', new THREE.BufferAttribute(big ?? new Float32Array(sel.length), 1));
  p.visible = sel.length > 0;
}

/** how near a ray passes a node at `v` (three.js), within the tolerance every path's nodes share (Infinity: not near) */
export function nearNode(ray: THREE.Ray, v: THREE.Vector3): number {
  const d = ray.distanceToPoint(v);
  return d < NODE.hit[0] * ray.origin.distanceTo(v) + NODE.hit[1] ? d : Infinity;
}

const tools = new Map<string, DrawTool>();
export const addDrawTool = (t: DrawTool): void => { tools.set(t.id, t); };
export const drawToolFor = (id: string): DrawTool | undefined => { const t = tools.get(id); return t && (!t.on || t.on()) ? t : undefined; };

let pts: Pt[] = [];
/** the outline being drawn: thick and bright over anything (src/editor/fatLine.ts), and its points' nodes */
let draft: FatLine | null = null;
let draftNodes: THREE.Points | null = null;

function drawDraft(closed: boolean): void {
  const h = host();
  if (!draft) {
    draft = new FatLine(8192, EDITOR_LINE.draw, 3, 'editor_outline_draft');
    draftNodes = makeHandles('editor_outline_draft_nodes');
    h.overlay.add(draft.group, draftNodes);
  }
  // (a node on each point, the last one green: the line goes on from it)
  const np = new Float32Array(pts.length * 3), ns = new Float32Array(pts.length);
  pts.forEach(([x, y], i) => { np.set([x, h.terrain.heightAt(x, y) + NODE.lift, -y], i * 3); ns[i] = i === pts.length - 1 ? 1 : 0; });
  setHandles(draftNodes!, np, ns);
  const q = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
  const p: number[] = [];
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[Math.min(i + 1, q.length - 1)], n = i + 1 < q.length ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)) : 1;
    for (let k = 0; k < n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n;
      p.push(x, h.terrain.heightAt(x, y) + NODE.lift, -y);
    }
  }
  draft.through(p, p.length / 3, false);
  draft.visible = pts.length > 1;
}

export function drawClick(tool: string, x: number, y: number): void {
  const t = tools.get(tool);
  if (!t) return;
  const [sx, sy] = t.snap ? t.snap(x, y) : [x, y];
  // (a double-click's two clicks land on one spot: the point is there once)
  const lastPt = pts[pts.length - 1];
  if (lastPt && Math.hypot(sx - lastPt[0], sy - lastPt[1]) < 0.5) return;
  pts.push([+sx.toFixed(2), +sy.toFixed(2)]);
  drawDraft(t.closed);
  useEditor.getState().setStatus(`${t.noun}: ${pts.length} point${pts.length > 1 ? 's' : ''} · Enter or a double-click ends it, Esc drops it, Backspace takes a point back`);
}
/** how many points the outline being drawn has so far */
export const drawCount = (): number => pts.length;
export function drawUndo(tool: string): void { pts.pop(); drawDraft(!!tools.get(tool)?.closed); }
export function drawCancel(): void { pts = []; if (draft) draft.visible = false; if (draftNodes) draftNodes.visible = false; }
// the line being drawn goes when its tool does
let armed = '';
useEditor.subscribe((s) => {
  if (!s.editing && pts.length) drawCancel();
  if (s.activeTool === armed) return;
  if (pts.length && tools.has(armed)) drawCancel();
  armed = s.activeTool;
});
export function drawFinish(tool: string): void {
  const t = drawToolFor(tool);
  if (!t) return;
  const need = t.closed ? 3 : 2;
  if (pts.length < need) { useEditor.getState().setStatus(`A ${t.noun} needs ${need} points at least.`); return; }
  const q = pts;
  drawCancel();
  t.done(q);
}

// ------------------------------------------------------------------ handles of an outline being edited
// The selected row's outline is drawn (a line along the ground) with its nodes. A press on a node selects it and drags
// it once the pointer has moved 4 px (a press on one of several selected drags them all); Ctrl or Cmd with a press adds
// a node to the selection or takes it out, Shift picks the run of nodes from the one picked before to this one, and
// Ctrl or Cmd with a drag off the nodes draws a box whose nodes are added. Delete (or Backspace) removes the selected
// nodes, Esc lets go of them; a double-click on the outline adds a node there (on the line), on a node removes it; the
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
  /** an open line's stretch from node k to node k + 1 taken out, the line parting there (a kerb's: its history step
   *  is pushed before) */
  cut?(e: EntityBase, k: number): void;
  /** after corner `corner` (a node where it stood, local metres) was rounded to radius `r` (`turn`: the way the
   *  outline turned there, +1 left, -1 right, as it runs): what goes round with it (a kerb's pavement, a pavement's
   *  kerb). In the same history step */
  rounded?(e: EntityBase, corner: Pt, r: number, turn: number, arc: Pt[]): void;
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
/** the picked nodes as they change (a pane that shows the picked nodes' own settings: a river's), told after each
 *  redraw of the handles that picked other nodes than before */
const pickSubs = new Set<() => void>();
let pickKey = '', pickVersion = 0;
export const subscribePicks = (f: () => void): (() => void) => { pickSubs.add(f); return () => { pickSubs.delete(f); }; };
export const picksVersion = (): number => pickVersion;
function pickTold(): void {
  const k = `${cur?.id ?? ''}:${[...picked].sort((a, b) => a - b).join(',')}`;
  if (k === pickKey) return;
  pickKey = k; pickVersion++;
  for (const f of pickSubs) f();
}

export function showHandles(q: readonly Pt[] | null, closed?: boolean): void {
  pickTold();
  const h = host();
  if (!q) { if (handles) handles.visible = false; if (path) path.visible = false; return; }
  if (!handles) {
    handles = makeHandles('editor_outline_handles');
    h.overlay.add(handles);
  }
  const pos = new Float32Array(q.length * 3), sel = new Float32Array(q.length);
  q.forEach(([x, y], i) => { pos.set([x, h.terrain.heightAt(x, y) + NODE.lift, -y], i * 3); sel[i] = picked.has(i) ? 1 : 0; });
  setHandles(handles, pos, sel);
  // (the line between them follows the ground, a point every few metres, at most a few thousand)
  if (closed === undefined) { if (path) path.visible = false; return; }
  if (!path) {
    // (no order on its group: three sorts by a group's order before an object's own, which put the path over the nodes;
    // its lines draw at 999 and 1000, the nodes at 1001, over them)
    path = new FatLine(8192, EDITOR_LINE.select, 2, 'editor_outline_path');
    h.overlay.add(path.group);
  }
  const ring = closed && q.length > 2 ? [...q, q[0]] : q;
  let len = 0;
  for (let i = 1; i < ring.length; i++) len += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
  const step = Math.max(6, len / 8000), p: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[Math.min(i + 1, ring.length - 1)], n = i + 1 < ring.length ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)) : 1;
    for (let k = 0; k < n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n;
      p.push(x, h.terrain.heightAt(x, y) + NODE.lift, -y);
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
    const d = nearNode(ray, v.set(x, h.terrain.heightAt(x, y) + NODE.lift, -y));
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

/** the segment of the outline under a ray, and the point on it nearest the ground under the ray (null: none near it):
 *  near is a few pixels' worth of ground, 8 m at the least */
function segmentAt(ray: THREE.Ray, q: readonly Pt[], closed: boolean): { k: number; x: number; y: number } | null {
  const g = groundPointUnder(ray);
  if (!g) return null;
  const x = g.x, y = -g.z;
  let best = -1, bd = Math.max(8, 0.015 * ray.origin.distanceTo(g));
  const n = closed ? q.length : q.length - 1;
  for (let k = 0; k < n; k++) { const d = segDist(x, y, q[k], q[(k + 1) % q.length]); if (d < bd) { bd = d; best = k; } }
  if (best < 0) return null;
  // (on the line itself, so a node added does not bend it)
  const a = q[best], b = q[(best + 1) % q.length], ex = b[0] - a[0], ey = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1e-9)));
  return { k: best, x: +(a[0] + ex * t).toFixed(2), y: +(a[1] + ey * t).toFixed(2) };
}

/** Ctrl or Cmd, and Shift, held at the last press, and where it was (the press reaches a module's pressAt without its
 *  modifiers) */
const press = { add: false, range: false, x: 0, y: 0 };
addEventListener('pointerdown', (e) => { press.add = e.ctrlKey || e.metaKey; press.range = e.shiftKey && !press.add; press.x = e.clientX; press.y = e.clientY; }, { capture: true, passive: true });
/** the node a Shift-press runs from: the last picked alone or with Ctrl or Cmd */
let anchor = -1;
/** a drag that has not gone 4 px is a click */
const DRAG_PX = 4;

/** a press on a handle of the outline: it is selected (Ctrl or Cmd: added or taken out) and the selected ones dragged
 *  along the ground (`set` writes the moved points; one history step, at the first move); Ctrl or Cmd off the handles:
 *  a box drawn over the view, its nodes added to the selection */
export function handlePress(probe: MenuProbe, q: readonly Pt[], set: (q: Pt[]) => void, label: string): PressDrag | null {
  // (while a line is being drawn, a click is its next point)
  if (tools.has(useEditor.getState().activeTool)) return null;
  const i = handleAt(probe.ray, q);
  if (i < 0) return press.add ? boxSelect(q) : null;
  const pickOnly = { move() { /* a pick, not a drag */ }, end() { /* picked at the press */ } };
  if (press.add) {
    if (picked.has(i)) picked.delete(i); else picked.add(i);
    anchor = i;
    redraw();
    return pickOnly;
  }
  if (press.range && anchor >= 0 && anchor < q.length) {
    picked = new Set();
    for (let k = Math.min(anchor, i); k <= Math.max(anchor, i); k++) picked.add(k);
    redraw();
    useEditor.getState().setStatus(`${picked.size} nodes selected · Delete removes them, Esc lets go`);
    return pickOnly;
  }
  const wasPicked = picked.has(i);
  if (!wasPicked) { picked = new Set([i]); redraw(); }
  anchor = i;
  const from = q.map((p) => [...p] as Pt), moving = [...picked];
  let pushed = false, going = false;
  return {
    move(ray, e) {
      if (!going) { if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) return; going = true; }
      const g = groundPointUnder(ray);
      if (!g) return;
      if (!pushed) { useEditor.getState().pushHistory(label); pushed = true; }
      // (the node pressed goes to the pointer; the others keep their places round it)
      const dx = g.x - from[i][0], dy = -g.z - from[i][1], next = from.map((p) => [...p] as Pt);
      for (const k of moving) next[k] = [+(from[k][0] + dx).toFixed(2), +(from[k][1] + dy).toFixed(2)];
      set(next);
    },
    // (a click, not a drag, on one of several picked nodes picks it alone)
    end() { if (!going && wasPicked && picked.size > 1) { picked = new Set([i]); redraw(); } },
  };
}

/** the box a Ctrl or Cmd drag draws over the view (from where it was pressed): the indices of the points (three.js)
 *  inside it handed to `add` as it ends. Every path's nodes are boxed with it (a drawn road's too) */
let boxEl: HTMLDivElement | null = null;
export function boxSelectOver(points: readonly THREE.Vector3[], add: (inside: number[]) => void): PressDrag {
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
      el.hidden = Math.hypot(x1 - x0, y1 - y0) < DRAG_PX;
    },
    end() {
      el.hidden = true;
      if (Math.hypot(x1 - x0, y1 - y0) < DRAG_PX) return;
      const h = host(), r = h.canvas.getBoundingClientRect(), v = new THREE.Vector3(), out: number[] = [];
      const [l, t, rr, b] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
      points.forEach((p, k) => {
        v.copy(p).project(h.camera);
        if (v.z > 1) return;
        const cx = r.left + ((v.x + 1) / 2) * r.width, cy = r.top + ((1 - v.y) / 2) * r.height;
        if (cx >= l && cx <= rr && cy >= t && cy <= b) out.push(k);
      });
      add(out);
    },
  };
}

/** the outline's nodes inside the box added to its selection */
function boxSelect(q: readonly Pt[]): PressDrag {
  const h = host();
  return boxSelectOver(q.map(([x, y]) => new THREE.Vector3(x, h.terrain.heightAt(x, y) + NODE.lift, -y)), (inside) => {
    for (const k of inside) picked.add(k);
    redraw();
    useEditor.getState().setStatus(`${picked.size} node${picked.size === 1 ? '' : 's'} selected · Delete removes them, Esc lets go`);
  });
}

/** a double-click on a handle removes it (an area keeps 3, a line 2); on the outline, adds one there */
export function handleDouble(probe: MenuProbe, q: readonly Pt[], closed: boolean, set: (q: Pt[]) => void, label: string): boolean {
  if (tools.has(useEditor.getState().activeTool)) return false;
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

/**
 * Corner k of an outline rounded (Kobina, 25 Oct 2026: "I started rounding the corners of raised pavement"): the node
 * replaced by an arc of radius `r` (m) tangent to its two sides, a point every 15 degrees or so, the tangent points
 * kept within 45% of each side (the radius made smaller when a side is too short for it). Null where it cannot be (a
 * line's end, a straight run). `turn`: +1 where the outline turns left there, -1 right.
 */
export function filletCorner(q: readonly Pt[], k: number, r: number, closed: boolean): { q: Pt[]; turn: number; arc: Pt[] } | null {
  const n = q.length;
  if (n < 3 || (!closed && (k === 0 || k === n - 1))) return null;
  const A = q[(k - 1 + n) % n], B = q[k], C = q[(k + 1) % n];
  const ax = A[0] - B[0], ay = A[1] - B[1], cx = C[0] - B[0], cy = C[1] - B[1];
  const la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
  if (la < 0.05 || lc < 0.05) return null;
  const ux = ax / la, uy = ay / la, vx = cx / lc, vy = cy / lc;
  const cos = Math.max(-1, Math.min(1, ux * vx + uy * vy)), th = Math.acos(cos);     // the angle between the sides at B
  if (th > Math.PI - 0.03 || th < 0.02) return null;
  const tanH = Math.tan(th / 2);
  let t = r / tanH;
  t = Math.min(t, 0.45 * la, 0.45 * lc);
  const rr = t * tanH;
  // the arc's centre: along the bisector, rr / sin(th / 2) from B
  let bx = ux + vx, by = uy + vy;
  const bl = Math.hypot(bx, by) || 1;
  bx /= bl; by /= bl;
  const d = rr / Math.sin(th / 2), ox = B[0] + bx * d, oy = B[1] + by * d;
  const t1: Pt = [B[0] + ux * t, B[1] + uy * t], t2: Pt = [B[0] + vx * t, B[1] + vy * t];
  const a1 = Math.atan2(t1[1] - oy, t1[0] - ox), a2 = Math.atan2(t2[1] - oy, t2[0] - ox);
  let da = a2 - a1;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const steps = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 12)));
  const arc: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a1 + (da * i) / steps;
    arc.push([+(ox + rr * Math.cos(a)).toFixed(3), +(oy + rr * Math.sin(a)).toFixed(3)]);
  }
  // (as it runs A -> B -> C: the cross product of the two directions, positive turning left)
  const turn = Math.sign((B[0] - A[0]) * (C[1] - B[1]) - (B[1] - A[1]) * (C[0] - B[0])) || 1;
  return { q: [...q.slice(0, k), ...arc, ...q.slice(k + 1)].map((p) => [...p] as Pt), turn, arc };
}

/** the selected corners (or corner k) of the outline being edited rounded to radius r, last first (so the indices of
 *  the others hold), with what goes round with each */
function roundCorners(c: NonNullable<typeof cur>, which: number[], r: number): void {
  const closed = c.owner.closed?.(c.e) !== false;
  let q: Pt[] = c.q.map((p) => [...p] as Pt);
  const done: { corner: Pt; turn: number; arc: Pt[] }[] = [];
  for (const k of [...which].sort((a, b) => b - a)) {
    const f = filletCorner(q, k, r, closed);
    if (!f) continue;
    done.push({ corner: [...q[k]] as Pt, turn: f.turn, arc: f.arc });
    q = f.q;
  }
  if (!done.length) { useEditor.getState().setStatus('That corner cannot be rounded (a line\'s end, or a straight run)'); return; }
  useEditor.getState().pushHistory(`Round ${done.length > 1 ? `${done.length} corners` : 'corner'}`);
  picked.clear();
  c.owner.set!(c.e, q);
  const e = useEditor.getState().entities[c.id] ?? c.e;
  for (const d of done) c.owner.rounded?.(e, d.corner, r, d.turn, d.arc);
}
const ROUND_RADII = [0.5, 1, 2, 3, 5, 8];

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
  // (while a line is being drawn the keys are its: Backspace a point back, Esc drops it)
  if (!picked.size || !cur || !useEditor.getState().editing || tools.has(useEditor.getState().activeTool)) return;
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
      // (a corner rounded: an arc in its place, and with a kerb or a pavement, what goes round with it)
      const corners = many ? [...picked] : [i];
      items.push({ id: 'node-round', kind: MENU_ITEM.SUBMENU, label: many ? `Round ${picked.size} selected corners` : 'Round this corner', icon: 'round-corner',
        items: ROUND_RADII.map((r) => ({ id: `node-round-${r}`, kind: MENU_ITEM.ACTION, label: `${r} m radius`, run: () => roundCorners(c, corners, r) })) });
    } else if (sub.seg) {
      const s = sub.seg;
      items.push({ id: 'node-add', kind: MENU_ITEM.ACTION, label: 'Add a node here', icon: 'plus', shortcut: 'double-click',
        run: () => { useEditor.getState().pushHistory(c.owner.label?.(c.e) ?? 'Reshape outline'); picked = new Set([s.k + 1]); c.owner.set!(c.e, insertAt(c.q, s.k, s.x, s.y)); } });
      if (picked.size) items.push({ id: 'node-delete-picked', kind: MENU_ITEM.ACTION, label: `Delete ${picked.size} selected node${picked.size === 1 ? '' : 's'}`, icon: 'delete', shortcut: 'Del', disabled: tooFew(picked.size), run: () => removeNodes(new Set(picked)) });
      // (a line that may part: the stretch between the two nodes either side taken out)
      if (c.owner.cut && c.owner.closed?.(c.e) === false) items.push({ id: 'seg-cut', kind: MENU_ITEM.ACTION, label: 'Delete this stretch', icon: 'delete',
        run: () => { useEditor.getState().pushHistory(`Delete ${c.owner.label?.(c.e).replace(/^Reshape /, '') ?? 'line'} stretch`); picked.clear(); c.owner.cut!(c.e, s.k); } });
    }
    items.push({ id: 'node-all', kind: MENU_ITEM.ACTION, label: `Select all ${c.q.length} nodes`, run: () => { picked = new Set(c.q.map((_, k) => k)); redraw(); } });
    if (picked.size) items.push({ id: 'node-none', kind: MENU_ITEM.ACTION, label: 'Clear node selection', shortcut: 'Esc', run: () => { picked.clear(); redraw(); } });
    return [{ id: 'outline-nodes', label: 'Outline', items }];
  },
});

// ------------------------------------------------------------------ geometry (worker-safe: src/gen/place/geom.ts)
export { areaOf, bboxOf, inside, lengthOf, lineDist, ringDist, segDist } from '../gen/place/geom';
import { segDist } from '../gen/place/geom';
