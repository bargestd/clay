// Outlines drawn on the ground, for the editor's tools that lay an area or a line (a lake, a river, a wall, a power
// line, a named area, a stand of trees, a settlement, a fishing ground): a tool registers here what it makes of the
// points; a click adds a point (a second click on the same spot, a double-click's, adds none), Enter or a double-click
// ends it (an area closes on its first point), Esc drops it, Backspace takes the last point back. While it is drawn a
// line follows the ground with a node on each point. An outline made is then edited by its nodes: a press on one drags
// it along the ground (with the other selected ones), Ctrl or Cmd picks more, Shift a run of them, a double-click on one
// removes it, a double-click on the outline adds one there; nodes are selected, deleted and added from the context
// menu too (below). A kerb, wall or drain may be one line in parts (src/editor/paths.ts): broken apart at a node,
// joined across a gap, a part broken away as an entity of its own, from the node menu.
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
import { viewRect } from '../ui/viewport';
import { EDITOR_LINE, FatLine } from './fatLine';
import { addHandleHover } from './handleHover';
import { MOD } from './toolKeys';
import { topLevelOrder } from '@sculptor/state/sceneGraph';
import { breakable, breakAt, breakAway, closesOn, cutAt, filletCorner, filletPath, gapsBetween, insertNode, joinAt, joinEnds, loopPartner, partOf, partsPicked, removeNodes as removeNodesFrom, type Path } from './paths';
export { filletCorner };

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
/** a path's nodes: how far over the ground they are drawn (m), their size (the canvas's pixels) and a picked one's, and
 *  how near a node the pointer must be to be on it: within its disc as drawn and `hitPx` CSS pixels more, `minHitPx`
 *  at the least, and a path's line within `lineHitPx` (5 Nov 2026: in pixels on the screen; it was 0.3 m and 1.2% of
 *  the distance, which close up made a node 25 to 70 px round a disc of 7, so a double-click between two close nodes
 *  took one out, and the line 8 m wide). On the ground (17 Oct 2026; it was 0.8 m): nodes and paths are drawn over
 *  everything (no depth test), so a lift only moved a node up the screen from the point it stands for, at a slant ten
 *  pixels and more from where it was clicked */
export const NODE = { lift: 0, size: 14, pickedSize: 18, hitPx: 2, minHitPx: 6, lineHitPx: 8 } as const;
/** the picked nodes' green (a picked stretch of a road is drawn in it) */
export const PICKED_GREEN = 0x33d454;

/** a set of path nodes, made once: `setHandles` gives it its points */
export function makeHandles(name: string): THREE.Points {
  const p = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    // (sel: 0 a node, 1 picked, 2 an end of a line's part beside a gap: white with a blue rim, the blue node turned
    // inside out)
    vertexShader: /* glsl */ `attribute float sel; attribute float big; varying float vSel;
      void main() { vSel = sel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (sel > 0.5 && sel < 1.5 ? ${NODE.pickedSize.toFixed(1)} : ${NODE.size.toFixed(1)}) + big; }`,
    fragmentShader: /* glsl */ `varying float vSel;
      void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard;
        vec3 blue = vec3(0.25, 0.71, 1.0), fill = vSel > 1.5 ? vec3(1.0) : vSel > 0.5 ? vec3(0.2, 0.83, 0.33) : blue;
        vec3 rim = vSel > 1.5 ? blue : vec3(1.0);
        gl_FragColor = vec4(d > 0.88 ? vec3(0.06) : d > 0.64 ? rim : fill, 1.0); }`,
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

/** how far on the screen (CSS pixels) the pointer whose ray this is is from a node at `v` (three.js) drawn `size`
 *  canvas pixels across, when it is on it (Infinity: not on it). Every point of the ray is drawn at the pointer, so the
 *  pointer is the ray's point as far off as the node */
const NA = new THREE.Vector3(), NB = new THREE.Vector3();
export function nearNode(ray: THREE.Ray, v: THREE.Vector3, size: number = NODE.size): number {
  const px = nodePx(ray, v);
  return px < nodeReach(size) ? px : Infinity;
}
/** how far on the screen (CSS pixels) the pointer is from a node at `v` (Infinity: behind the camera) */
function nodePx(ray: THREE.Ray, v: THREE.Vector3): number {
  const cam = host().camera;
  NA.copy(v).project(cam);
  if (NA.z > 1 || NA.z < -1) return Infinity;
  ray.at(ray.origin.distanceTo(v), NB).project(cam);
  return Math.hypot(((NA.x - NB.x) / 2) * viewRect.w, ((NA.y - NB.y) / 2) * viewRect.h);
}
/** how near the pointer must be to a node drawn `size` canvas pixels across to be on it (CSS pixels) */
const nodeReach = (size: number): number => Math.max(NODE.minHitPx, nodeRadius(size) + NODE.hitPx);
/** a node's disc as drawn `size` canvas pixels across: its radius in CSS pixels */
const nodeRadius = (size: number): number => size / 2 / host().renderer.getPixelRatio();

/** how far on the screen (CSS pixels) the pointer is from a path on the ground through `q` (a point every few metres:
 *  the line as drawn), and its nearest stretch (k: from q[k] to q[k + 1]; none over a gap) */
function lineOnScreen(ray: THREE.Ray, q: readonly Pt[], closed: boolean, gaps: readonly number[] = [], up = lift): { k: number; px: number } {
  const h = host(), cam = h.camera;
  // (the pointer on the screen, in normalised device units; sx, sy take them to CSS pixels)
  const o = ray.at(10, NB).project(cam), ox = o.x, oy = o.y, sx = viewRect.w / 2, sy = viewRect.h / 2;
  let best = { k: -1, px: Infinity }, px0 = 0, py0 = 0, ok0 = false;
  const n = closed && q.length > 2 ? q.length : q.length - 1;
  for (let k = 0; k < n; k++) {
    if (gaps.includes(k)) continue;
    const a = q[k], b = q[(k + 1) % q.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    for (let i = 0; i <= m; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / m, y = a[1] + ((b[1] - a[1]) * i) / m;
      NA.set(x, yOf(x, y, up), -y).project(cam);
      const ok = NA.z > -1 && NA.z < 1, px1 = (NA.x - ox) * sx, py1 = (NA.y - oy) * sy;
      if (i > 0 && ok && ok0) {
        const ex = px1 - px0, ey = py1 - py0, l2 = ex * ex + ey * ey || 1e-9;
        const t = Math.max(0, Math.min(1, -(px0 * ex + py0 * ey) / l2)), d = Math.hypot(px0 + ex * t, py0 + ey * t);
        if (d < best.px) best = { k, px: d };
      }
      px0 = px1; py0 = py1; ok0 = ok;
    }
  }
  return best;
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
// Ctrl or Cmd with a drag off the nodes draws a box whose nodes are added (never Shift to add: CLAUDE.md "Editor
// input"). Delete (or Backspace) removes the selected nodes, Esc lets go of them; a double-click on the outline adds a
// node there (on the line), on a node removes it; the context menu does the same. Owners that give a `set` have all of
// it; the rest have the drag and the double-click.
// A line may be in parts (Kobina, 6 Nov 2026: kerbs, walls and drains, owners with `gaps`; src/editor/paths.ts): its
// gaps are drawn as gaps, a node either side of one white with a blue rim, and the node menu breaks it apart at a node
// (the node made two, the line parted between them), joins two nodes either side of a gap, breaks away a part whose
// two end nodes are picked (an entity of its own), and deletes a stretch (a gap there).
let handles: THREE.Points | null = null;
let path: FatLine | null = null;
/** a line in parts: a faint line across each gap, where Join would close it (and a right-click there offers it) */
let gapPath: FatLine | null = null;

/** what owns outlines: given the selected row, its outline (null: not one of its); with `set`, how a reshaped one is
 *  written (its history step is pushed before), whether it is closed, and what the step is called */
export interface OutlineOwner {
  pts(e: EntityBase): readonly Pt[] | null;
  /** the reshaped line written; with `gaps` (an owner that has `gaps`), where it is broken as well */
  set?(e: EntityBase, q: Pt[], gaps?: number[]): void;
  closed?(e: EntityBase): boolean;
  label?(e: EntityBase): string;
  /** how high over the ground its path and nodes are drawn, picked and dragged (m; none: on the ground): a power line's at
   *  its poles' tops, along its wires (Kobina, 7 Nov 2026: on the ground they were a hairline under the poles' feet) */
  lift?(e: EntityBase): number;
  /** the height of its path at a point (absolute, m): its nodes and line drawn, picked and dragged there, not on the
   *  ground (a bridge's deck: src/editor/modules/bridgePaths.tsx) */
  heightAt?(e: EntityBase): ((x: number, y: number) => number) | null;
  /** a line that may be in parts (Kobina, 6 Nov 2026): where it is broken now (src/gen/clip.ts Gaps) */
  gaps?(e: EntityBase): readonly number[];
  /** a line whose way matters (a kerb: its road on its left): Join never turns a part of it round */
  directed?(e: EntityBase): boolean;
  /** a new row of the editor's own along `q`, broken at `gaps`, in the look of row `e`: a part broken away, or a city
   *  row given a gap (the city's lines are one run each) */
  own?(e: EntityBase, q: Pt[], gaps: number[]): EntityBase;
  /** whether a row is the city's (made by the pipeline): given a gap, a row of the editor's own (`own`) takes its place
   *  and it is deleted as a merge deletes it (its edit `hidden` alone: src/editor/merge.ts) */
  city?(e: EntityBase): boolean;
  /** after corner `corner` (a node where it stood, local metres) was rounded to radius `r` (`turn`: the way the
   *  outline turned there, +1 left, -1 right, as it runs): what goes round with it (a kerb's pavement, a pavement's
   *  kerb). In the same history step */
  rounded?(e: EntityBase, corner: Pt, r: number, turn: number, arc: Pt[]): void;
  /** false: its corners are not rounded from the node menu (a path kind that opted out: src/editor/pathKind.ts) */
  round?: boolean;
}
const owners: OutlineOwner[] = [];
export const addOutlineOwner = (f: ((e: EntityBase) => readonly Pt[] | null) | OutlineOwner): void => { owners.push(typeof f === 'function' ? { pts: f } : f); };

/** a row's outline, if an owner has one: its points, where it is broken, whether it closes (undefined: not known) */
export function outlineOf(e: EntityBase): { q: readonly Pt[]; gaps: readonly number[]; closed: boolean | undefined; owner: OutlineOwner; lift: number;
  heightAt: ((x: number, y: number) => number) | null } | null {
  for (const o of owners) {
    const q = o.pts(e);
    if (q) return { q, gaps: o.gaps?.(e) ?? [], closed: o.closed?.(e), owner: o, lift: o.lift?.(e) ?? 0, heightAt: o.heightAt?.(e) ?? null };
  }
  return null;
}

/** the outline shown now, where it is broken, and its selected nodes (they belong to that row) */
let cur: { id: string; q: readonly Pt[]; gaps: readonly number[]; owner: OutlineOwner; e: EntityBase } | null = null;
/** how high over the ground the outline shown is drawn and picked (its owner's `lift`) */
let lift = 0;
/** or the height of its path at a point (its owner's `heightAt`: a bridge's deck) */
let nodeHeight: ((x: number, y: number) => number) | null = null;
/** where the outline shown is drawn at (x, y): on its path's own height, or over the ground by `up` */
const yOf = (x: number, y: number, up: number): number => (nodeHeight ? nodeHeight(x, y) : host().terrain.heightAt(x, y) + up) + NODE.lift;
let picked = new Set<number>();
/** the selected nodes (scripted checks) */
export const pickedNodes = (): number[] => [...picked].sort((a, b) => a - b);

/** true while the node tools here write the line (their own picks go with what they did); a line whose nodes come and
 *  go by anything else (an undo, a redo) lets go of its picked nodes, which would be other nodes now */
let writing = false;
const ownWrite = (f: () => void): void => { writing = true; try { f(); } finally { writing = false; } };

/** the selected row's handles, if it has an outline (the selection, the editor opening and the row changing call it) */
export function refreshHandles(): void {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  const o = s.editing && e && s.selectedIds.length === 1 ? outlineOf(e) : null;
  lift = o?.lift ?? 0;
  nodeHeight = o?.heightAt ?? null;
  if (!o || !e) { cur = null; picked.clear(); showHandles(null); return; }
  if (cur?.id !== e.id || (!writing && o.q.length !== cur.q.length)) picked.clear();
  for (const i of picked) if (i >= o.q.length) picked.delete(i);
  cur = { id: e.id, q: o.q, gaps: o.gaps, owner: o.owner, e };
  showHandles(o.q, o.closed, o.gaps);
}
let last: { e: unknown; sel: unknown; on: boolean } = { e: null, sel: null, on: false };
useEditor.subscribe((s) => {
  const e = s.entities[s.selectedIds[0] ?? ''] ?? null;
  if (e === last.e && s.selectedIds === last.sel && s.editing === last.on) return;
  last = { e, sel: s.selectedIds, on: s.editing };
  if (owners.length) refreshHandles();
});

/**
 * A path on the ground through `q` as segments (x y z, twice a segment) added to `out`: a point every `step` metres or
 * so, round back to the first when `closed`, none over its gaps. What every path's line is drawn from (the one being
 * edited, and each of several selected rows': src/editor/interaction.ts).
 */
export function groundSegments(q: readonly Pt[], closed: boolean, gaps: readonly number[], step: number, out: number[], up = 0,
  heightAt: ((x: number, y: number) => number) | null = null): void {
  const t = host().terrain, n = closed && q.length > 2 ? q.length : q.length - 1;
  for (let k = 0; k < n; k++) {
    if (gaps.includes(k)) continue;
    const a = q[k], b = q[(k + 1) % q.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    const at = (x: number, y: number) => (heightAt ? heightAt(x, y) + NODE.lift : t.heightAt(x, y) + NODE.lift + up);
    let px = a[0], py = a[1], pz = at(px, py);
    for (let i = 1; i <= m; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / m, y = a[1] + ((b[1] - a[1]) * i) / m, z = at(x, y);
      out.push(px, pz, -py, x, z, -y);
      px = x; py = y; pz = z;
    }
  }
}
/** a path's length on the ground (m), its gaps left out */
export function pathLength(q: readonly Pt[], closed: boolean, gaps: readonly number[] = []): number {
  const n = closed && q.length > 2 ? q.length : q.length - 1;
  let len = 0;
  for (let k = 0; k < n; k++) if (!gaps.includes(k)) len += Math.hypot(q[(k + 1) % q.length][0] - q[k][0], q[(k + 1) % q.length][1] - q[k][1]);
  return len;
}

/** the handles shown (null: none): blue, the selected ones larger and green, a node either side of a gap white with a
 *  blue rim, drawn over the outline through them (in the editor's yellow, none over a gap) when it is known whether it
 *  closes (Kobina, 16 Oct 2026: the paths yellow, their nodes blue, the selected nodes green, the nodes above the path) */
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

export function showHandles(q: readonly Pt[] | null, closed?: boolean, gaps: readonly number[] = []): void {
  pickTold();
  const h = host();
  if (!q) { if (handles) handles.visible = false; if (path) path.visible = false; if (gapPath) gapPath.visible = false; return; }
  if (!handles) {
    handles = makeHandles('editor_outline_handles');
    h.overlay.add(handles);
  }
  const pos = new Float32Array(q.length * 3), sel = new Float32Array(q.length);
  q.forEach(([x, y], i) => {
    pos.set([x, yOf(x, y, lift), -y], i * 3);
    sel[i] = picked.has(i) ? 1 : gaps.includes(i) || gaps.includes(i - 1) ? 2 : 0;
  });
  setHandles(handles, pos, sel);
  // (the line between them follows the ground, a point every few metres, at most a few thousand)
  if (closed === undefined) { if (path) path.visible = false; return; }
  if (!path) {
    // (no order on its group: three sorts by a group's order before an object's own, which put the path over the nodes;
    // its lines draw at 999 and 1000, the nodes at 1001, over them)
    path = new FatLine(8192, EDITOR_LINE.select, 2, 'editor_outline_path');
    h.overlay.add(path.group);
  }
  const p: number[] = [];
  groundSegments(q, !!closed, gaps, Math.max(nodeHeight ? 2 : 6, pathLength(q, !!closed, gaps) / 8000), p, lift, nodeHeight);
  path.segments(p, p.length / 6);
  path.visible = q.length > 1;
  // (each gap: a thin grey line from one end to the other)
  if (gaps.length && !gapPath) {
    gapPath = new FatLine(1024, 0x9a9a9a, 1, 'editor_outline_gaps');
    h.overlay.add(gapPath.group);
  }
  if (gapPath) {
    const g: number[] = [];
    for (const k of gaps) {
      if (k + 1 >= q.length) continue;
      const a = q[k], b = q[k + 1];
      g.push(a[0], yOf(a[0], a[1], lift), -a[1], b[0], yOf(b[0], b[1], lift), -b[1]);
    }
    gapPath.segments(g, g.length / 6);
    gapPath.visible = g.length > 0;
  }
}
const redraw = () => { if (cur) showHandles(cur.q, cur.owner.closed?.(cur.e), cur.gaps); };
// the pointer over a node is the node cursor (src/editor/handleHover.ts)
addHandleHover((ray) => !!cur && handleAt(ray, cur.q) >= 0);

/** the handle under a ray (-1: none): the nearest on the screen of those the pointer is on (`sel`: which are picked, and
 *  so drawn larger; the outline shown's by default) */
export function handleAt(ray: THREE.Ray, q: readonly Pt[], sel: ReadonlySet<number> = picked, up = lift): number {
  const h = host(), v = new THREE.Vector3();
  let best = -1, bd = Infinity, br = 0, crowd = 0;
  q.forEach(([x, y], i) => {
    const size = sel.has(i) ? NODE.pickedSize : NODE.size, d = nodePx(ray, v.set(x, yOf(x, y, up), -y));
    // (the nodes within twice the reach: more than one, and the pointer is among close nodes)
    if (d < 2 * nodeReach(size)) crowd++;
    if (d < nodeReach(size) && d < bd) { bd = d; best = i; br = nodeRadius(size); }
  });
  // (off the nearest disc as drawn, among close nodes: between two of them, which is their line's)
  return crowd > 1 && bd > br ? -1 : best;
}

const SA = new THREE.Vector3(), SB = new THREE.Vector3(), SP = new THREE.Vector3();
/** the segment of the outline under a ray, and the point on it nearest the ground under the ray (null: none near it):
 *  near is the line as drawn within `NODE.lineHitPx` on the screen (a gap is no segment) */
function segmentAt(ray: THREE.Ray, q: readonly Pt[], closed: boolean, gaps: readonly number[] = [], up = lift): { k: number; x: number; y: number } | null {
  if (q.length < 2) return null;
  const on = lineOnScreen(ray, q, closed, gaps, up);
  if (on.k < 0 || on.px > NODE.lineHitPx) return null;
  const best = on.k, a = q[best], b = q[(best + 1) % q.length], ex = b[0] - a[0], ey = b[1] - a[1];
  let x: number, y: number;
  if (up > 0 || nodeHeight) {
    // (a path drawn up in the air: the point of it nearest the pointer's ray)
    ray.distanceSqToSegment(SA.set(a[0], yOf(a[0], a[1], up), -a[1]), SB.set(b[0], yOf(b[0], b[1], up), -b[1]), undefined, SP);
    x = SP.x; y = -SP.z;
  } else {
    const g = groundPointUnder(ray);
    if (!g) return null;
    x = g.x; y = -g.z;
  }
  // (on the line itself, so a node added does not bend it)
  const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1e-9)));
  return { k: best, x: +(a[0] + ex * t).toFixed(2), y: +(a[1] + ey * t).toFixed(2) };
}

/** whether a ray is on a row's outline, a node or the line (as a double-click there would find it), whether or not it
 *  is the one shown now: a double-click's first click may have picked what lies under the outline of the row picked
 *  before it (src/editor/interaction.ts gives it back to that row) */
export function outlineUnder(ray: THREE.Ray, e: EntityBase): boolean {
  const o = outlineOf(e);
  if (!o) return false;
  return handleAt(ray, o.q, cur?.id === e.id ? picked : new Set(), o.lift) >= 0 || !!segmentAt(ray, o.q, o.closed !== false, o.gaps, o.lift);
}

/** the context menu's contribution for the outline shown (below): a click picks what is under the pointer without it */
export const OUTLINE_MENU = 'outline-nodes';

/** Ctrl or Cmd, and Shift, held at the last press, and where it was (the press reaches a module's pressAt without its
 *  modifiers) */
const press = { add: false, range: false, x: 0, y: 0 };
addEventListener('pointerdown', (e) => { press.add = e.ctrlKey || e.metaKey; press.range = e.shiftKey && !press.add; press.x = e.clientX; press.y = e.clientY; }, { capture: true, passive: true });
/** the node a Shift-press runs from: the last picked alone or with Ctrl or Cmd */
let anchor = -1;
/** the tools under which a path's nodes are picked and dragged */
const NODE_TOOLS = new Set<string>(['select', 'move', 'rotate', 'scale', 'road.edit']);
const level = new THREE.Plane(), UP = new THREE.Vector3(0, 1, 0), DRAG = new THREE.Vector3();
/** a drag that has not gone 4 px is a click */
const DRAG_PX = 4;

/** a press on a handle of the outline: it is selected (Ctrl or Cmd: added or taken out; Shift: the run of nodes from the
 *  one picked before) and the selected ones dragged along the ground (`set` writes the moved points; one history step,
 *  at the first move); Ctrl or Cmd off the handles: a box drawn over the view, its nodes added to the selection */
export function handlePress(probe: MenuProbe, q: readonly Pt[], set: (q: Pt[]) => void, label: string,
  vertical?: (moving: readonly number[]) => (dz: number) => void): PressDrag | null {
  // (the nodes are the selection tools': under any other a press is that tool's (Blocks picks blocks, a brush paints,
  // a line being drawn takes its next point))
  if (!NODE_TOOLS.has(useEditor.getState().activeTool)) return null;
  const i = handleAt(probe.ray, q);
  if (i < 0) return press.add ? boxSelect(q) : null;
  const pickOnly = { move() { /* a pick, not a drag */ }, end() { /* picked at the press */ } };
  if (press.add && vertical) return verticalDrag(probe.ray, q, i, vertical, label);
  if (press.add) {
    if (picked.has(i)) picked.delete(i); else picked.add(i);
    anchor = i;
    redraw();
    nodeStatus();
    return pickOnly;
  }
  if (press.range && anchor >= 0 && anchor < q.length) {
    picked = new Set();
    for (let k = Math.min(anchor, i); k <= Math.max(anchor, i); k++) picked.add(k);
    redraw();
    nodeStatus();
    return pickOnly;
  }
  const wasPicked = picked.has(i);
  if (!wasPicked) { picked = new Set([i]); redraw(); }
  anchor = i;
  const from = q.map((p) => [...p] as Pt), moving = [...picked], liftY0 = yOf(q[i][0], q[i][1], lift);
  // (a loop's shared corner is two nodes in one place: they move together)
  const lg = cur && cur.q.length === q.length ? cur.gaps : [];
  for (const k of [...moving]) { const o = loopPartner({ q: from, gaps: [...lg] }, k); if (o >= 0 && !moving.includes(o)) moving.push(o); }
  let pushed = false, going = false;
  return {
    move(ray, e) {
      if (!going) { if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) return; going = true; }
      // (a node up in the air goes along the level it is drawn at, so it stays under the pointer)
      const g = lift > 0 || nodeHeight ? ray.intersectPlane(level.set(UP, -liftY0), DRAG) : groundPointUnder(ray);
      if (!g) return;
      if (!pushed) { useEditor.getState().pushHistory(label); pushed = true; }
      // (the node pressed goes to the pointer; the others keep their places round it)
      const dx = g.x - from[i][0], dy = -g.z - from[i][1], next = from.map((p) => [...p] as Pt);
      for (const k of moving) next[k] = [+(from[k][0] + dx).toFixed(2), +(from[k][1] + dy).toFixed(2)];
      ownWrite(() => set(next));
    },
    // (a click, not a drag, on one of several picked nodes picks it alone)
    end() { if (!going && wasPicked && picked.size > 1) { picked = new Set([i]); redraw(); } },
  };
}

/**
 * Ctrl or Cmd and a drag on a node of a path with heights of its own (a bridge's: Kobina, 12 Nov 2026, "by default a
 * node can only be moved horizontally and only vertically when moving it while holding down ctrl/command"): it and the
 * picked nodes (it is added to them) go up or down with the pointer, on an upright plane through it square to the
 * view; `vertical` is told which move and returns what writes each step. A click that never moved is Ctrl's as ever:
 * the node added to the picked ones, or taken out.
 */
const VN = new THREE.Vector3(), VH = new THREE.Vector3();
function verticalDrag(ray0: THREE.Ray, q: readonly Pt[], i: number, vertical: (moving: readonly number[]) => (dz: number) => void, label: string): PressDrag {
  const p0 = new THREE.Vector3(q[i][0], yOf(q[i][0], q[i][1], lift), -q[i][1]);
  host().camera.getWorldDirection(VN).setY(0);
  if (VN.lengthSq() < 1e-6) VN.set(0, 0, 1);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(VN.normalize(), p0);
  const y0 = ray0.intersectPlane(plane, VH)?.y ?? p0.y;
  let going = false, pushed = false, step: ((dz: number) => void) | null = null;
  return {
    move(ray, e) {
      if (!going) {
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) return;
        going = true;
        if (!picked.has(i)) { picked.add(i); anchor = i; redraw(); }
        step = vertical([...picked].sort((a, b) => a - b));
      }
      const hit = ray.intersectPlane(plane, VH);
      if (!hit || !step) return;
      if (!pushed) { useEditor.getState().pushHistory(label); pushed = true; }
      const f = step, dz = hit.y - y0;
      ownWrite(() => f(dz));
    },
    end() {
      if (going) return;
      if (picked.has(i)) picked.delete(i); else picked.add(i);
      anchor = i;
      redraw();
      nodeStatus();
    },
  };
}

/** the picked nodes of the outline shown set to these (a pane's "pick its nodes") */
export function pickNodes(ids: readonly number[]): void {
  if (!cur) return;
  picked = new Set(ids.filter((k) => k >= 0 && k < cur!.q.length));
  anchor = ids.length ? ids[ids.length - 1] : -1;
  redraw();
  nodeStatus();
}

/** the status line for the picked nodes: how many, and what the menu can do with them */
function nodeStatus(): void {
  const c = cur, n = picked.size;
  if (!c) return;
  const p = { q: [...c.q], gaps: [...c.gaps] }, also: string[] = [];
  if (c.owner.gaps && c.owner.closed?.(c.e) === false) {
    if (joinPlan(c)?.run) also.push('J or right-click: Join');
    if (c.gaps.length && partsPicked(p, picked).length) also.push('right-click: Break away');
  }
  useEditor.getState().setStatus(`${n} node${n === 1 ? '' : 's'} selected · Delete removes them, Esc lets go${also.length ? ` · ${also.join(' · ')}` : ''}`);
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
    // (a Ctrl or Cmd click that never drew a box is the view's: another thing added to the selection, or taken out)
    clickThrough: true,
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
  return boxSelectOver(q.map(([x, y]) => new THREE.Vector3(x, yOf(x, y, lift), -y)), (inside) => {
    for (const k of inside) picked.add(k);
    redraw();
    nodeStatus();
  });
}

/** the outline shown, when it is a line that may be in parts (its owner keeps gaps) and can be written */
const lineInParts = () => { const c = editable(); return c && c.owner.gaps && c.owner.closed?.(c.e) === false ? c : null; };

/** a double-click on a handle removes it (an area keeps 3, a line 2); on the outline, adds one there */
export function handleDouble(probe: MenuProbe, q: readonly Pt[], closed: boolean, set: (q: Pt[]) => void, label: string): boolean {
  if (!NODE_TOOLS.has(useEditor.getState().activeTool)) return false;
  // (a line in parts: its gaps go with its nodes)
  const c = lineInParts(), lined = c && c.q.length === q.length ? c : null;
  const i = handleAt(probe.ray, q);
  if (i >= 0) {
    if (lined) { removeNodes(new Set([i])); return true; }
    if (q.length <= (closed ? 3 : 2)) return true;
    useEditor.getState().pushHistory(label);
    picked.clear();
    ownWrite(() => set(q.filter((_, k) => k !== i).map((p) => [...p] as Pt)));
    return true;
  }
  const s = segmentAt(probe.ray, q, closed, lined?.gaps);
  if (!s) return false;
  useEditor.getState().pushHistory(label);
  picked = new Set([s.k + 1]);
  if (lined) writeLine(lined, insertNode({ q: [...q], gaps: [...lined.gaps] }, s.k, [s.x, s.y]));
  else ownWrite(() => set(insertAt(q, s.k, s.x, s.y)));
  return true;
}
const insertAt = (q: readonly Pt[], k: number, x: number, y: number): Pt[] => [...q.slice(0, k + 1), [x, y] as Pt, ...q.slice(k + 1)].map((p) => [...p] as Pt);

/** a node put in on run k of the line shown, at (x, y) (a module's own double-click on the kerb or wall itself): false
 *  when there is no such run (a gap). Its history step pushed here */
export function addNodeOnRun(k: number, x: number, y: number, label: string): boolean {
  const c = editable();
  if (!c || c.gaps.includes(k) || k < 0 || k >= c.q.length - 1) return false;
  useEditor.getState().pushHistory(label);
  picked = new Set([k + 1]);
  writeLine(c, insertNode({ q: [...c.q], gaps: [...c.gaps] }, k, [x, y]));
  return true;
}

/**
 * The line shown written (in the caller's history step): its owner's `set`, with its gaps when it keeps them. A city
 * row given a gap cannot keep it (the pipeline's lines are one run each): a row of the editor's own (`own`, in its look)
 * takes its place, selected in its stead, and the city's is deleted as a merge deletes it.
 */
function writeLine(c: NonNullable<typeof cur>, p: Path): void {
  const o = c.owner, e = useEditor.getState().entities[c.id] ?? c.e;
  ownWrite(() => {
    if (p.gaps.length && o.own && o.city?.(e)) replaceRow(e, o.own(e, p.q, p.gaps), true);
    else o.set!(e, p.q, o.gaps ? p.gaps : undefined);
  });
}

/** row `old` replaced by `next` (a new row of the editor's own), selected where it was; `city`: `old` is the city's,
 *  deleted as a merge deletes it (its edit `hidden` alone: src/editor/merge.ts absorbedInto). In the caller's history
 *  step; the nodes picked on it stay picked */
export function replaceRow(old: EntityBase, next: EntityBase, city: boolean): void {
  if (city) next.data = { ...next.data, absorbed: [old.id] };
  if (cur?.id === old.id) cur = { ...cur, id: next.id };
  useEditor.setState((st) => {
    const entities = { ...st.entities, [next.id]: next };
    delete entities[old.id];
    return { entities, order: topLevelOrder(entities), selectedIds: st.selectedIds.map((id) => (id === old.id ? next.id : id)) };
  });
}

/** the selected corners (or corner k) of the outline being edited rounded to radius r, last first (so the indices of
 *  the others hold), with what goes round with each (a line in parts: each within its own part) */
function roundCorners(c: NonNullable<typeof cur>, which: number[], r: number): void {
  const closed = c.owner.closed?.(c.e) !== false, parts = !!c.owner.gaps && !closed;
  let p: Path = { q: c.q.map((v) => [...v] as Pt), gaps: [...c.gaps] };
  const done: { corner: Pt; turn: number; arc: Pt[] }[] = [];
  for (const k of [...which].sort((a, b) => b - a)) {
    if (parts) {
      const f = filletPath(p, k, r);
      if (!f) continue;
      done.push({ corner: [...p.q[k]] as Pt, turn: f.turn, arc: f.arc });
      p = f.path;
    } else {
      const f = filletCorner(p.q, k, r, closed);
      if (!f) continue;
      done.push({ corner: [...p.q[k]] as Pt, turn: f.turn, arc: f.arc });
      p = { q: f.q, gaps: [] };
    }
  }
  if (!done.length) { useEditor.getState().setStatus('That corner cannot be rounded (a line\'s end, or a straight run)'); return; }
  useEditor.getState().pushHistory(`Round ${done.length > 1 ? `${done.length} corners` : 'corner'}`);
  picked.clear();
  writeLine(c, p);
  const e = useEditor.getState().entities[cur?.id ?? c.id] ?? c.e;
  for (const d of done) c.owner.rounded?.(e, d.corner, r, d.turn, d.arc);
}
const ROUND_RADII = [0.5, 1, 2, 3, 5, 8];

/** the outline being edited, if its owner can write it */
const editable = () => (cur?.owner.set && useEditor.getState().entities[cur.id] === cur.e ? cur : null);
const minOf = (c: NonNullable<typeof cur>) => (c.owner.closed?.(c.e) === false ? 2 : 3);
/** what a line is called in a history step and the status line ("kerb") */
const nounOf = (c: NonNullable<typeof cur>) => c.owner.label?.(c.e).replace(/^Reshape /, '') ?? 'line';
const Cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;

/** the selected nodes removed (or these), the outline closing up over the gap (a line in parts: each part over its
 *  own; a part left with one node goes) */
function removeNodes(which: ReadonlySet<number>): void {
  const c = editable();
  if (!c || !which.size) return;
  const s = useEditor.getState();
  if (c.owner.gaps && c.owner.closed?.(c.e) === false) {
    const p = removeNodesFrom({ q: [...c.q], gaps: [...c.gaps] }, which);
    if (p.q.length < 2) { s.setStatus(`A ${nounOf(c)} keeps 2 nodes at least`); return; }
    s.pushHistory(c.owner.label?.(c.e) ?? 'Reshape outline');
    picked.clear();
    writeLine(c, p);
    return;
  }
  const keep = c.q.filter((_, k) => !which.has(k));
  if (keep.length < minOf(c)) { s.setStatus(`An outline keeps ${minOf(c)} nodes at least: ${c.q.length - minOf(c)} can go of its ${c.q.length}.`); return; }
  s.pushHistory(c.owner.label?.(c.e) ?? 'Reshape outline');
  picked.clear();
  ownWrite(() => c.owner.set!(c.e, keep.map((p) => [...p] as Pt)));
}

// ------------------------------------------------------------------ a line in parts: break apart, join, break away
/** the line broken apart at nodes `at` (each between the ends of its part): each node two, the line parted there */
function breakApart(c: NonNullable<typeof cur>, at: number[]): void {
  const what = nounOf(c), r = breakAt({ q: [...c.q], gaps: [...c.gaps] }, at);
  useEditor.getState().pushHistory(`Break ${what} apart`);
  picked.clear();
  writeLine(c, r);
  useEditor.getState().setStatus(`${Cap(what)} broken apart at ${at.length > 1 ? `${at.length} nodes` : 'the node'}: still one ${what}, in ${r.gaps.length + 1} parts · the white nodes are the parts' ends: drag one away, pick two either side of a gap and Join, or pick a part's two ends and Break away`);
}

/**
 * What Join does with the picked nodes, and node `at` (right-clicked, or the one picked): two picked ends joined (the
 * two sides of a gap, a part's start and end into a loop, the ends of two parts into one: src/editor/paths.ts
 * joinEnds); the gaps several picked pairs are either side of, closed; else, at `at`, its gap closed, or, at an end of a
 * part, that part closed into a loop. `why`: what to pick when there is nothing to join.
 */
function joinPlan(c: NonNullable<typeof cur>, at?: number): { label: string; run?: () => void; why?: string } | null {
  if (!c.owner.gaps || c.owner.closed?.(c.e) !== false) return null;
  const p: Path = { q: [...c.q], gaps: [...c.gaps] }, dir = !!c.owner.directed?.(c.e), what = nounOf(c);
  const ends = (r: Path, how: string) => () => joinPath(c, r, how);
  if (picked.size === 2 && (at === undefined || picked.has(at))) {
    const [a, b] = [...picked];
    const r = joinEnds(p, a, b, dir);
    if ('error' in r) return { label: 'Join', why: r.error };
    const loop = partOf(p.q.length, p.gaps, a)[0] === partOf(p.q.length, p.gaps, b)[0] && !c.gaps.includes(Math.min(a, b));
    return { label: 'Join', run: ends(r, loop ? `${Cap(what)} closed into a loop` : `${Cap(what)} joined`) };
  }
  const ks = gapsBetween(p, picked);
  if (ks.length && (at === undefined || picked.has(at))) return { label: ks.length > 1 ? `Join across ${ks.length} gaps` : 'Join', run: () => join(c, ks) };
  if (at !== undefined) {
    if (c.gaps.includes(at) || c.gaps.includes(at - 1)) { const k = c.gaps.includes(at) ? at : at - 1; return { label: 'Join across this gap', run: () => join(c, [k]) }; }
    const [s0, e0] = partOf(p.q.length, p.gaps, at), other = at === s0 ? e0 : at === e0 ? s0 : -1;
    if (other >= 0 && e0 - s0 >= 2 && !closesOn(p.q.slice(s0, e0 + 1))) {
      const r = joinEnds(p, at, other, dir);
      if (!('error' in r)) return { label: c.gaps.length ? 'Join this part\'s two ends (a loop)' : `Join the ${what}'s two ends (a loop)`, run: ends(r, `${Cap(what)} closed into a loop`) };
    }
  }
  return { label: 'Join', why: 'Pick two ends to join (a click on one, Ctrl/⌘-click the other): either side of a gap, a line\'s start and end, or the ends of two parts' };
}

/** the line written as Join made it */
function joinPath(c: NonNullable<typeof cur>, r: Path, how: string): void {
  useEditor.getState().pushHistory(`Join ${nounOf(c)}`);
  picked.clear();
  writeLine(c, r);
  useEditor.getState().setStatus(`${how}${r.gaps.length ? `: in ${r.gaps.length + 1} parts` : ''}`);
}

/** gaps `ks` closed (the nodes either side of each joined) */
function join(c: NonNullable<typeof cur>, ks: number[]): void {
  const what = nounOf(c);
  useEditor.getState().pushHistory(`Join ${what}`);
  picked.clear();
  writeLine(c, joinAt({ q: [...c.q], gaps: [...c.gaps] }, ks));
  useEditor.getState().setStatus(`${Cap(what)} joined across ${ks.length > 1 ? `${ks.length} gaps` : 'the gap'}`);
}

/** parts `which` broken away, each a row of its own in the line's look, selected; the row keeps the rest */
function breakAwayParts(c: NonNullable<typeof cur>, which: number[]): void {
  const o = c.owner, what = nounOf(c), r = breakAway({ q: [...c.q], gaps: [...c.gaps] }, which);
  if (!o.own || !r.away.length) return;
  const s = useEditor.getState();
  s.pushHistory(`Break ${what} part${r.away.length > 1 ? 's' : ''} away`);
  picked.clear();
  // (in the look the line has, before a city row is replaced by one of the editor's own)
  const look = s.entities[c.id] ?? c.e, made = r.away.map((q) => o.own!(look, q, []));
  writeLine(c, r.keep);
  useEditor.setState((st) => {
    const entities = { ...st.entities };
    for (const n of made) entities[n.id] = n;
    return { entities, order: topLevelOrder(entities), selectedIds: made.map((n) => n.id) };
  });
  useEditor.getState().setStatus(`${r.away.length > 1 ? `${r.away.length} parts` : 'The part'} broken away: ${r.away.length > 1 ? `${what}s` : `a ${what}`} of ${r.away.length > 1 ? 'their' : 'its'} own now (selected) · the rest stays the ${what} it was`);
}

/**
 * Ctrl/⌘ K on the picked nodes (Kobina, 6 Nov 2026: "break apart and break away, depending on the nodes selected"): the
 * parts whose two end nodes are picked break away, each a row of its own; with none, the picked nodes between their
 * part's ends break apart; with neither, the status says what to pick.
 */
function breakKey(c: NonNullable<typeof cur>): void {
  const p: Path = { q: [...c.q], gaps: [...c.gaps] }, what = nounOf(c);
  const away = c.gaps.length && c.owner.own ? partsPicked(p, picked) : [];
  if (away.length) { breakAwayParts(c, away); return; }
  const at = breakable(p, [...picked]);
  if (at.length) { breakApart(c, at); return; }
  useEditor.getState().setStatus(`Nothing to break: pick a node between the ends of its part to break the ${what} apart there, or a part's two end nodes to break it away`);
}

// Delete or Backspace with nodes selected removes them (before the editor's Delete, which would remove the row); J joins
// them, Ctrl/⌘ K breaks them apart or away; Esc lets go of them
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement | null;
  // (while a line is being drawn the keys are its: Backspace a point back, Esc drops it)
  if (!picked.size || !cur || !useEditor.getState().editing || tools.has(useEditor.getState().activeTool)) return;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && editable()) { e.preventDefault(); e.stopImmediatePropagation(); removeNodes(picked); }
  // J joins the picked ends (joinPlan; no modifier: Ctrl or Cmd with J is the browser's)
  else if (e.key.toLowerCase() === 'j' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const c = lineInParts();
    if (!c) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const jp = joinPlan(c, picked.size === 1 ? [...picked][0] : undefined);
    if (jp?.run) jp.run(); else useEditor.getState().setStatus(jp?.why ?? 'Nothing to join here');
  }
  else if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
    const c = lineInParts();
    if (!c) return;
    e.preventDefault(); e.stopImmediatePropagation();
    breakKey(c);
  }
  // (an open menu takes Esc first)
  else if (e.key === 'Escape' && !document.querySelector('[role="menu"]')) { e.stopImmediatePropagation(); picked.clear(); redraw(); }
}, { capture: true });

// the context menu on a node or on the outline
registerMenuProvider({
  id: OUTLINE_MENU,
  hitTest(probe) {
    const c = editable();
    if (!c) return null;
    const i = handleAt(probe.ray, c.q);
    if (i >= 0) return { entityId: c.id, kind: c.e.kind, subject: { node: i }, specificity: MENU_HIT.HANDLE };
    const s = segmentAt(probe.ray, c.q, c.owner.closed?.(c.e) !== false, c.gaps);
    if (s) return { entityId: c.id, kind: c.e.kind, subject: { seg: s }, specificity: MENU_HIT.HANDLE - 1 };
    // (in a gap: the straight line between its two ends, as drawn)
    for (const k of c.gaps) {
      if (k + 1 >= c.q.length) continue;
      const on = lineOnScreen(probe.ray, [c.q[k], c.q[k + 1]], false);
      if (on.k >= 0 && on.px <= NODE.lineHitPx) return { entityId: c.id, kind: c.e.kind, subject: { gap: k }, specificity: MENU_HIT.HANDLE - 1 };
    }
    return null;
  },
  provider(ctx) {
    const c = editable();
    if (!c || ctx.hit?.source !== OUTLINE_MENU || ctx.hit.entityId !== c.id) return null;
    const sub = ctx.hit.subject as { node?: number; seg?: { k: number; x: number; y: number }; gap?: number };
    const items: MenuItem[] = [];
    const tooFew = (n: number) => (c.q.length - n < minOf(c) ? `An outline keeps ${minOf(c)} nodes at least` : undefined);
    // (a line that may be in parts: kerbs, walls, drains)
    const parts = !!c.owner.gaps && c.owner.closed?.(c.e) === false, p: Path = { q: [...c.q], gaps: [...c.gaps] }, what = nounOf(c);
    if (sub.node !== undefined) {
      const i = sub.node, many = picked.has(i) && picked.size > 1;
      items.push({ id: 'node-delete', kind: MENU_ITEM.ACTION, label: many ? `Delete ${picked.size} selected nodes` : 'Delete node', icon: 'delete', shortcut: 'Del',
        disabled: parts ? undefined : tooFew(many ? picked.size : 1), run: () => removeNodes(many ? new Set(picked) : new Set([i])) });
      items.push(picked.has(i)
        ? { id: 'node-unpick', kind: MENU_ITEM.ACTION, label: 'Take node out of the selection', shortcut: '⌘ click', run: () => { picked.delete(i); redraw(); } }
        : { id: 'node-pick', kind: MENU_ITEM.ACTION, label: 'Add node to the selection', shortcut: '⌘ click', run: () => { picked.add(i); redraw(); } });
      // (a corner rounded: an arc in its place, and with a kerb or a pavement, what goes round with it)
      const corners = many ? [...picked] : [i];
      if (c.owner.round !== false) items.push({ id: 'node-round', kind: MENU_ITEM.SUBMENU, label: many ? `Round ${picked.size} selected corners` : 'Round this corner', icon: 'round-corner',
        items: ROUND_RADII.map((r) => ({ id: `node-round-${r}`, kind: MENU_ITEM.ACTION, label: `${r} m radius`, run: () => roundCorners(c, corners, r) })) });
      if (parts) {
        // Break apart: this node (or the selected ones) made two, the line parted between them; still one row
        const at = breakable(p, corners);
        items.push({ id: 'node-break', kind: MENU_ITEM.ACTION, icon: 'break-apart', shortcut: `${MOD}K`,
          label: at.length > 1 ? `Break apart at ${at.length} selected nodes` : 'Break apart here',
          disabled: at.length ? undefined : 'A node between the ends of its part breaks apart, not an end',
          run: () => breakApart(c, at) });
        // Join: two picked ends (either side of a gap, a line's start and end, two parts' ends), or at this node its gap
        // or its part's two ends (joinPlan)
        const jp = joinPlan(c, i);
        if (jp) items.push({ id: 'node-join', kind: MENU_ITEM.ACTION, icon: 'join', shortcut: 'J', label: jp.label, disabled: jp.run ? undefined : jp.why, run: () => jp.run?.() });
        // Break away: the parts whose two end nodes are picked, each an entity of its own
        const away = c.gaps.length ? partsPicked(p, picked) : [];
        if (c.gaps.length && c.owner.own) items.push({ id: 'node-break-away', kind: MENU_ITEM.ACTION, icon: 'break-away', shortcut: `${MOD}K`,
          label: away.length > 1 ? `Break away ${away.length} parts` : 'Break away this part',
          disabled: away.length ? undefined : `Pick the two end nodes of a part (Ctrl/⌘-click the second) to break it away as a ${what} of its own`,
          run: () => breakAwayParts(c, away) });
      }
    } else if (sub.gap !== undefined) {
      // (in a gap: Join it, or every gap the picked nodes are either side of)
      const across = gapsBetween(p, picked), ks = across.includes(sub.gap) ? across : [sub.gap];
      items.push({ id: 'gap-join', kind: MENU_ITEM.ACTION, icon: 'join', label: ks.length > 1 ? `Join across ${ks.length} gaps` : 'Join across this gap', shortcut: 'J', run: () => join(c, ks) });
    } else if (sub.seg) {
      const s = sub.seg;
      // (the picked nodes can be joined: Join is here too, wherever on the line the menu was opened)
      const jp = parts && picked.size ? joinPlan(c) : null;
      if (jp?.run) items.push({ id: 'seg-join', kind: MENU_ITEM.ACTION, icon: 'join', label: jp.label === 'Join' ? 'Join the picked nodes' : jp.label, shortcut: 'J', run: () => jp.run?.() });
      items.push({ id: 'node-add', kind: MENU_ITEM.ACTION, label: 'Add a node here', icon: 'plus', shortcut: 'double-click',
        run: () => { useEditor.getState().pushHistory(c.owner.label?.(c.e) ?? 'Reshape outline'); picked = new Set([s.k + 1]); writeLine(c, insertNode(p, s.k, [s.x, s.y])); } });
      if (picked.size) items.push({ id: 'node-delete-picked', kind: MENU_ITEM.ACTION, label: `Delete ${picked.size} selected node${picked.size === 1 ? '' : 's'}`, icon: 'delete', shortcut: 'Del', disabled: parts ? undefined : tooFew(picked.size), run: () => removeNodes(new Set(picked)) });
      // (a line that may part: the stretch between the two nodes either side taken out, a gap there; still one row)
      if (parts) items.push({ id: 'seg-cut', kind: MENU_ITEM.ACTION, label: 'Delete this stretch', icon: 'delete',
        run: () => {
          const next = cutAt(p, s.k);
          if (next.q.length < 2) { useEditor.getState().setStatus(`A ${what} keeps 2 nodes at least`); return; }
          useEditor.getState().pushHistory(`Delete ${what} stretch`);
          picked.clear();
          writeLine(c, next);
        } });
    }
    items.push({ id: 'node-all', kind: MENU_ITEM.ACTION, label: `Select all ${c.q.length} nodes`, run: () => { picked = new Set(c.q.map((_, k) => k)); redraw(); } });
    if (picked.size) items.push({ id: 'node-none', kind: MENU_ITEM.ACTION, label: 'Clear node selection', shortcut: 'Esc', run: () => { picked.clear(); redraw(); } });
    return [{ id: 'outline-nodes', label: 'Outline', items }];
  },
});

// ------------------------------------------------------------------ geometry (worker-safe: src/gen/place/geom.ts)
export { areaOf, bboxOf, inside, lengthOf, lineDist, ringDist, segDist } from '../gen/place/geom';
