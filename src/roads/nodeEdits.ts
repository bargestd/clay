// The editor's node edits (city-edits.json `nodes`: src/roads/types.ts NodeEdit) laid over a way's nodes as the
// roads stage reads them (roads.py apply_node_edits: the new nodes in file order, then the joins, then the moves, then
// the ones taken out, of every road or of one road alone), so the editor and its ghosts show a way as the next bake will
// build it.
// Worker-safe: no three.js, no DOM.
import { NEW_NODE, type NodeEdit } from './types';
import type { WayNode } from '../editor/roadIndex';

/** a node added in the editor: on `way`, after node `after` */
export const isAddedEdit = (e: NodeEdit) => e.id >= NEW_NODE && e.way !== undefined && e.after !== undefined && e.x !== undefined && e.y !== undefined && !e.del;
/** a node taken out of one road alone (`way`); the other roads at the junction keep it (roads.py way_del) */
export const isWayDel = (e: NodeEdit) => !!e.del && e.way !== undefined && e.after === undefined;
/** a road joined to another at a node: on road `way`, node `id` is node `to` instead (roads.py way_join) */
export const isJoin = (e: NodeEdit) => e.to !== undefined && e.way !== undefined && !e.del;
/** what an edit is kept by (its row, its place in the file): the node's id, and the road for a taking out of one road
 *  or a join of it (a node of a road is one or the other) */
export const nodeEditKey = (e: NodeEdit): string => (isWayDel(e) || isJoin(e) ? `${e.id}@${e.way}` : String(e.id));

/** where a node is now: its own edit (added or moved), else where `at` (the road index) has it */
export function nodePlace(nid: number, edits: readonly NodeEdit[], at?: (nid: number) => [number, number] | null): [number, number] | null {
  for (const e of edits) if (e.id === nid && !e.del && !isJoin(e) && e.x !== undefined && e.y !== undefined) return [e.x, e.y];
  return at?.(nid) ?? null;
}

/** a way's nodes with the edits laid over them (added after their node, joined, moved, taken out; a way keeps two at
 *  least, and a ring closed on a node taken out is closed again on its next one). `at`: where a node the way is joined
 *  to stands (the road index); without it a joined node keeps this way's place until its own edit says */
export function editedNodes(base: readonly WayNode[], way: number, edits: readonly NodeEdit[], at?: (nid: number) => [number, number] | null): WayNode[] {
  if (!edits.length) return base as WayNode[];
  const moves = new Map<number, NodeEdit>(), gone = new Set<number>(), wayGone = new Set<number>(), joins = new Map<number, number>();
  let out: WayNode[] = base as WayNode[];
  for (const e of edits) {
    if (isAddedEdit(e)) {
      if (e.way !== way) continue;
      const k = out.findIndex((n) => n.id === e.after);
      if (k >= 0) { if (out === base) out = base.slice(); out.splice(k + 1, 0, { id: e.id, x: e.x!, y: e.y!, added: true }); }
    } else if (isJoin(e)) {
      if (e.way === way) joins.set(e.id, e.to!);
    } else if (e.del) {
      if (!isWayDel(e)) { gone.add(e.id); wayGone.add(e.id); } else if (e.way === way) gone.add(e.id);
    } else if (e.x !== undefined && e.y !== undefined) moves.set(e.id, e);
  }
  if (joins.size && out.some((n) => joins.has(n.id))) {
    out = out.map((n) => {
      const to = joins.get(n.id);
      if (to === undefined) return n;
      const p = nodePlace(to, edits, at) ?? [n.x, n.y];
      return { id: to, x: p[0], y: p[1], joined: true };
    });
  }
  if (moves.size && out.some((n) => moves.has(n.id))) out = out.map((n) => { const e = moves.get(n.id); return e && !n.added ? { ...n, x: e.x!, y: e.y!, moved: true } : n; });
  if (gone.size) {
    // (a node joined to stays where a taking out of this road names the same node: the road was broken away from it
    // and joined to it again; the stage does the same)
    const closed = out.length > 2 && out[0].id === out[out.length - 1].id;
    const kept = out.filter((n) => !gone.has(n.id) || (n.joined && !wayGone.has(n.id)));
    if (kept.length - (closed && !gone.has(out[0].id) ? 1 : 0) >= 2) {
      out = kept;
      if (closed && out[0].id !== out[out.length - 1].id) out.push(out[0]);
    }
  }
  return out;
}

/** whether any of these edits touches the way (a node of it moved or taken out, or one added to it, taken out of it or
 *  joined on it; or a node it is joined to moved) */
export function touches(base: readonly WayNode[], way: number, edits: readonly NodeEdit[]): boolean {
  if (!edits.length) return false;
  const ids = new Set(base.map((n) => n.id));
  return edits.some((e) => e.way === way || (e.way === undefined && ids.has(e.id)));
}

/** a node edit as the stage reads it: what decides whether the packs hold it (a join's `to` at the end, so the edits
 *  made before joins keep their keys) */
export const nodeKey = (e: NodeEdit) => JSON.stringify(e.to === undefined
  ? [e.id, e.x ?? null, e.y ?? null, e.del ?? null, e.way ?? null, e.after ?? null]
  : [e.id, e.x ?? null, e.y ?? null, e.del ?? null, e.way ?? null, e.after ?? null, e.to]);
