// Outlines drawn on the ground, for the editor's tools that lay an area or a line (a lake, a river, a stand of trees, a
// settlement, a fishing ground): a tool registers here what it makes of the points; a click adds a point, Enter or a
// double-click ends it (an area closes on its first point), Esc drops it, Backspace takes the last point back. While it
// is drawn a line follows the ground. An outline made is then edited by its handles: a press on one drags it along the
// ground, a double-click on one removes it, a double-click on the outline adds one there (outlineHandles).
import * as THREE from 'three';
import type { MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import type { PressDrag } from './accra';
import { host } from './host';

export type Pt = [number, number];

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
let draft: THREE.Line | null = null;

function drawDraft(closed: boolean): void {
  const h = host();
  if (!draft) {
    draft = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x3fb5ff, depthTest: false, transparent: true }));
    draft.renderOrder = 999;
    draft.frustumCulled = false;
    draft.name = 'editor_outline_draft';
    h.scene.add(draft);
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
  draft.geometry.dispose();
  draft.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  draft.visible = pts.length > 1;
}

export function drawClick(tool: string, x: number, y: number): void {
  const t = tools.get(tool);
  if (!t) return;
  pts.push([+x.toFixed(2), +y.toFixed(2)]);
  drawDraft(t.closed);
  useEditor.getState().setStatus(`${t.noun}: ${pts.length} point${pts.length > 1 ? 's' : ''} · Enter or a double-click ends it, Esc drops it, Backspace takes a point back`);
}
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
let handles: THREE.Points | null = null;

/** what owns outlines: given the selected row, its outline (null: not one of its) */
const owners: ((e: EntityBase) => readonly Pt[] | null)[] = [];
export const addOutlineOwner = (f: (e: EntityBase) => readonly Pt[] | null): void => { owners.push(f); };

/** the selected row's handles, if it has an outline (the selection, the editor opening and the row changing call it) */
export function refreshHandles(): void {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  let q: readonly Pt[] | null = null;
  if (s.editing && e && s.selectedIds.length === 1) for (const f of owners) { q = f(e); if (q) break; }
  showHandles(q);
}
let last: { e: unknown; sel: unknown; on: boolean } = { e: null, sel: null, on: false };
useEditor.subscribe((s) => {
  const e = s.entities[s.selectedIds[0] ?? ''] ?? null;
  if (e === last.e && s.selectedIds === last.sel && s.editing === last.on) return;
  last = { e, sel: s.selectedIds, on: s.editing };
  if (owners.length) refreshHandles();
});

/** the handles shown (null: none) */
export function showHandles(q: readonly Pt[] | null): void {
  const h = host();
  if (!q) { if (handles) handles.visible = false; return; }
  if (!handles) {
    handles = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */ `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = 14.0; }`,
      fragmentShader: /* glsl */ `void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard;
        gl_FragColor = vec4(d > 0.68 ? vec3(1.0) : vec3(0.25, 0.71, 1.0), 1.0); }`,
    }));
    handles.name = 'editor_outline_handles';
    handles.frustumCulled = false;
    handles.renderOrder = 1000;
    h.scene.add(handles);
  }
  const pos = new Float32Array(q.length * 3);
  q.forEach(([x, y], i) => pos.set([x, h.terrain.heightAt(x, y) + 0.8, -y], i * 3));
  handles.geometry.dispose();
  handles.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  handles.visible = true;
}

/** the handle under a ray */
function handleAt(ray: THREE.Ray, q: readonly Pt[]): number {
  const h = host(), v = new THREE.Vector3();
  let best = -1, bd = Infinity;
  q.forEach(([x, y], i) => {
    v.set(x, h.terrain.heightAt(x, y) + 0.8, -y);
    const d = ray.distanceToPoint(v), tol = 0.012 * ray.origin.distanceTo(v) + 0.3;
    if (d < tol && d < bd) { bd = d; best = i; }
  });
  return best;
}

/** a press on a handle of the outline: dragged along the ground (`set` writes the moved points; one history step) */
export function handlePress(probe: MenuProbe, q: readonly Pt[], set: (q: Pt[]) => void, label: string): PressDrag | null {
  const i = handleAt(probe.ray, q);
  if (i < 0) return null;
  useEditor.getState().pushHistory(label);
  let cur = q.map((p) => [...p] as Pt);
  return {
    move(ray) {
      const g = groundPointUnder(ray);
      if (!g) return;
      cur = cur.map((p) => [...p] as Pt);
      cur[i] = [+g.x.toFixed(2), +(-g.z).toFixed(2)];
      set(cur);
    },
    end() { /* pushed at the press */ },
  };
}

/** a double-click on a handle removes it (an area keeps 3, a line 2); on the outline, adds one there */
export function handleDouble(probe: MenuProbe, q: readonly Pt[], closed: boolean, set: (q: Pt[]) => void, label: string): boolean {
  const i = handleAt(probe.ray, q);
  if (i >= 0) {
    if (q.length <= (closed ? 3 : 2)) return true;
    useEditor.getState().pushHistory(label);
    set(q.filter((_, k) => k !== i).map((p) => [...p] as Pt));
    return true;
  }
  const g = groundPointUnder(probe.ray);
  if (!g) return false;
  const x = g.x, y = -g.z;
  let best = -1, bd = 8;
  const n = closed ? q.length : q.length - 1;
  for (let k = 0; k < n; k++) { const d = segDist(x, y, q[k], q[(k + 1) % q.length]); if (d < bd) { bd = d; best = k; } }
  if (best < 0) return false;
  useEditor.getState().pushHistory(label);
  set([...q.slice(0, best + 1), [+x.toFixed(2), +y.toFixed(2)] as Pt, ...q.slice(best + 1)].map((p) => [...p] as Pt));
  return true;
}

// ------------------------------------------------------------------ geometry
export function segDist(x: number, y: number, a: readonly number[], b: readonly number[]): number {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / l2));
  return Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y);
}

/** whether a point is inside a ring */
export function inside(x: number, y: number, ring: readonly Pt[]): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** distance from a point to a ring's edge, negative inside */
export function ringDist(x: number, y: number, ring: readonly Pt[]): number {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) d = Math.min(d, segDist(x, y, ring[i], ring[(i + 1) % ring.length]));
  return inside(x, y, ring) ? -d : d;
}

/** distance from a point to a line, and the distance along the line to the nearest point */
export function lineDist(x: number, y: number, q: readonly Pt[]): { d: number; s: number } {
  let best = { d: Infinity, s: 0 }, acc = 0;
  for (let i = 0; i + 1 < q.length; i++) {
    const a = q[i], b = q[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (l * l)));
    const d = Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y);
    if (d < best.d) best = { d, s: acc + t * l };
    acc += l;
  }
  return best;
}

export function bboxOf(q: readonly Pt[], pad: number): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of q) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}

export function lengthOf(q: readonly Pt[]): number {
  let l = 0;
  for (let i = 1; i < q.length; i++) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  return l;
}

export function areaOf(ring: readonly Pt[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
}
