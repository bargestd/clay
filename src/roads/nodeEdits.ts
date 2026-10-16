// The editor's node edits (city-edits.json `nodes`: src/roads/types.ts NodeEdit) laid over a way's nodes as the
// roads stage reads them (roads.py: moves, then the new nodes in file order, then the ones taken out), so the editor
// and its ghosts show a way as the next bake will build it. Worker-safe: no three.js, no DOM.
import type { NodeEdit } from './types';
import type { WayNode } from '../editor/roadIndex';

/** a way's nodes with the edits laid over them (moved, added after their node, taken out; a way keeps two at least) */
export function editedNodes(base: readonly WayNode[], way: number, edits: readonly NodeEdit[]): WayNode[] {
  if (!edits.length) return base as WayNode[];
  const by = new Map<number, NodeEdit>();
  for (const e of edits) by.set(e.id, e);
  let out: WayNode[] = base.map((n) => {
    const e = by.get(n.id);
    return e && e.x !== undefined && e.y !== undefined && e.way === undefined ? { ...n, x: e.x, y: e.y, moved: true } : n;
  });
  for (const e of edits) {
    if (e.way !== way || e.after === undefined || e.x === undefined || e.y === undefined || e.del) continue;
    const k = out.findIndex((n) => n.id === e.after);
    if (k >= 0) out.splice(k + 1, 0, { id: e.id, x: e.x, y: e.y, added: true });
  }
  const kept = out.filter((n) => !by.get(n.id)?.del);
  if (kept.length >= 2) out = kept;
  return out;
}

/** whether any of these edits touches the way (a node of it moved or taken out, or one added to it) */
export function touches(base: readonly WayNode[], way: number, edits: readonly NodeEdit[]): boolean {
  if (!edits.length) return false;
  const ids = new Set(base.map((n) => n.id));
  return edits.some((e) => e.way === way || ids.has(e.id));
}

/** a node edit as the stage reads it: what decides whether the packs hold it */
export const nodeKey = (e: NodeEdit) => JSON.stringify([e.id, e.x ?? null, e.y ?? null, e.del ?? null, e.way ?? null, e.after ?? null]);
