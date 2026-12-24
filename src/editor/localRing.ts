// An outline kept about its row's own place (data.local, three.js place, turn and scale), so Move, Turn, Scale and
// Duplicate carry it whole: points in local metres in, points in local metres out, to the centimetre. The grass patches
// keep theirs the same way (src/editor/modules/grass.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { worldOf } from './accra';
import type { Pt } from './draw';

/** the outline with the row's place, turn and scale given (the gizmo's, while it drags) */
export function ringWith(local: readonly Pt[], x: number, y: number, turn: number, sx: number, sy: number): Pt[] {
  const c = Math.cos(turn), s = Math.sin(turn);
  return local.map(([u0, v0]) => { const u = u0 * sx, v = v0 * sy; return [+(x + u * c - v * s).toFixed(2), +(y + u * s + v * c).toFixed(2)] as Pt; });
}
/** a row's outline now */
export function ringOf(e: EntityBase): Pt[] {
  const w = worldOf(e);
  return ringWith((e.data.local as Pt[] | undefined) ?? [], w.x, -w.z, w.rotationY, e.scale[0], e.scale[2]);
}
/** points as the row keeps them */
export function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY), sx = e.scale[0] || 1, sy = e.scale[2] || 1;
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+((dx * c + dy * s) / sx).toFixed(3), +((-dx * s + dy * c) / sy).toFixed(3)] as Pt; });
}
/** an outline's middle, and its points about it: a new row's place and data.local */
export function centred(q: readonly Pt[]): { cx: number; cy: number; local: Pt[] } {
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  return { cx, cy, local: q.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)] as Pt) };
}
