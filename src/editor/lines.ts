// The drains and hedges as the editor keeps them (src/editor/modules/drains.tsx, hedges.tsx, and the drains of the roads
// drawn in the editor), written into world.json `drains` and `hedges` when they change and sent to the generation
// workers with the rectangles of the lines that changed, their old places and their new, so only the chunks under
// them are built again (src/render/lines.ts shows them). Also the line helpers both rows share: a line row keeps its
// points about its middle (`data.local`), so the gizmo moves and turns it whole.
import type { EntityBase } from '@sculptor/core/types';
import type { DrainLine, HedgeLine } from '../data/worldEdits';
import { worldOf } from './accra';
import { host } from './host';
import { regenLines } from './regen';
import { linesFor } from '../render/lines';
import type { Pt } from './draw';

/** the drains drawn as rows, the drains of the drawn roads (by road id and side), the hedges: by their ids */
export const drawnDrains = new Map<string, DrainLine>();
export const roadDrains = new Map<string, DrainLine>();
export const hedgeLines = new Map<string, HedgeLine>();

/** what the workers have, by line: its record as written, and its box with its section's reach */
let sent = new Map<string, { json: string; box: [number, number, number, number] }>();
let primed = false;

function boxOf(q: readonly Pt[], pad: number): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of q) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}

function snapshot(drains: readonly DrainLine[], hedges: readonly HedgeLine[]): Map<string, { json: string; box: [number, number, number, number] }> {
  const out = new Map<string, { json: string; box: [number, number, number, number] }>();
  for (const l of drains) out.set(`d:${l.id}`, { json: JSON.stringify(l), box: boxOf(l.pts, l.w / 2 + 2) });
  for (const l of hedges) out.set(`h:${l.id}`, { json: JSON.stringify(l), box: boxOf(l.pts, l.w / 2 + 2) });
  return out;
}

let queued = false;
/** a drain or a hedge changed: written and sent once this frame's changes are all in */
export function linesChanged(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(writeLines);
}

/** the lines into world.json now, and to the workers if they changed */
export function writeLines(): void {
  queued = false;
  const d = host().worldEdits.data;
  // (the first time: what the page started with is what the workers have)
  if (!primed) { primed = true; sent = snapshot(d.drains ?? [], d.hedges ?? []); }
  const drains = [...drawnDrains.values(), ...roadDrains.values()], hedges = [...hedgeLines.values()];
  if (drains.length) d.drains = drains; else delete d.drains;
  if (hedges.length) d.hedges = hedges; else delete d.hedges;
  const now = snapshot(drains, hedges), areas: [number, number, number, number][] = [];
  for (const [k, v] of now) { const was = sent.get(k); if (!was || was.json !== v.json) { areas.push(v.box); if (was) areas.push(was.box); } }
  for (const [k, v] of sent) if (!now.has(k)) areas.push(v.box);
  sent = now;
  if (areas.length) regenLines(linesFor(d, host().q), areas);
  // (the storm drains' water, the rivers' where Quality.stormRiver has it: built again with them; src/data/drainRivers.ts)
  const q = host().q;
  if (areas.length && q.fountains > 0 && q.stormRiver > 0) void host().rivers().then((rv) => rv?.setDrains(drains));
}

// ------------------------------------------------------------------ a line row's points
/** a line row's points now (local m): its own points about its middle, turned and moved with its row */
export function rowPts(e: EntityBase): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return ((e.data.local as Pt[] | undefined) ?? []).map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)]);
}

/** points on the ground (local m) as a row's own, about its place and turn */
export function rowLocal(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

/** a line's middle, and its points about it */
export function centred(q: readonly Pt[]): { cx: number; cy: number; local: Pt[] } {
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  return { cx, cy, local: q.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]) };
}

/** the distance from (x, y) to a line (m) */
export function distToLine(x: number, y: number, q: readonly Pt[]): number {
  let d = Infinity;
  for (let i = 0; i + 1 < q.length; i++) {
    const [ax, ay] = q[i], ex = q[i + 1][0] - ax, ey = q[i + 1][1] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}
