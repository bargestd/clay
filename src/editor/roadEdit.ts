// The city's roads as the editor changes them (Kobina, 16 Oct 2026: "I see a faint orange path but no nodes to use to
// edit. also I expect full roads edit support like in flight sim (lane count, width, furniture and their
// customisations)"). The roads are the pipeline's, so every change is written for its roads stage
// (public/edits/city-edits.json, roads.py) and shows as a ghost until the bake (src/editor/bake.ts). Three kinds of row
// keep the changes in the scene graph, so undo and redo hold them like anything else:
//   redit:<id>    an edit of a road, or of a stretch of it (from node n0 to node n1): carriageway, sides, markings,
//                 lights, palms, roadside trade, bus stops, bumps (city-edits `roads`); listed under "Road edits"
//   rnode:<node>  a node moved, added or taken out (city-edits `nodes`); a junction's node moves every road through it
//   rnode:<node>@<way>  a junction's node taken out of that road alone (the other roads there keep it)
//   rsig:<node>   a junction given signals, or its signals taken away (city-edits `signals`)
// The node rows and the signal rows stay out of Layers (there can be many); the road's Properties lists them. This file
// is the state and what changes it; src/editor/modules/cityRoads.tsx picks, draws and drags, and
// src/editor/panels/cityRoad.tsx is the Properties.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown } from './accra';
import { host } from './host';
import { ROAD_CLASS, RoadIndex, lineLength, type WayNode } from '../roads/roadIndex';
import { editedNodes, isAddedEdit, isJoin, isWayDel, nodeEditKey } from '../roads/nodeEdits';
import { bakedGone, isBaked, isNodeBaked, isSignalBaked } from './bake';
import { NEW_NODE, SYN_NODE, type NodeEdit, type RoadEdit } from '../roads/types';
import { liveLookOf } from '../roads/cityLook';

export const roadIndex = new RoadIndex();
export const GROUP_EDITS = 'g:roadedits';

export const isEdit = (e: EntityBase) => e.kind === 'roadedit' && e.data.edit === true;
export const isNodeRow = (e: EntityBase) => e.kind === 'roadedit' && e.data.node === true;
export const isSignalRow = (e: EntityBase) => e.kind === 'roadedit' && e.data.signal === true;
export const isPicked = (e: EntityBase) => e.kind === 'roadedit' && e.data.picked === true;
export const pidOf = (e: EntityBase) => e.id.slice('redit:'.length);

/** what an edit row keeps of its edit (its id is the row's, `hidden` the row's eye, `note` the row's name) */
export type EditBody = Omit<RoadEdit, 'id' | 'hidden' | 'note'>;

/** a record without its unset parts (undefined, null, empty objects): what the file keeps */
export function prune<T>(o: T): T {
  if (Array.isArray(o)) return o.map(prune) as T;
  if (!o || typeof o !== 'object') return o;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const p = prune(v);
    if (p && typeof p === 'object' && !Array.isArray(p) && !Object.keys(p).length) continue;
    out[k] = p;
  }
  return out as T;
}

// ------------------------------------------------------------------ the nodes
/** the node edits as they stand */
export const nodeEdits = (): NodeEdit[] => host().cityEdits.data.nodes ?? [];
const indexAt = (nid: number) => roadIndex.nodeAt(nid);
/** a way's nodes as the next bake will lay them */
export const nowNodes = (way: number): WayNode[] => editedNodes(roadIndex.wayNodes(way), way, nodeEdits(), indexAt);
/** the roads that go through a node as the next bake will lay them: the city's (less those it was taken out of or
 *  joined away from) and those joined to it */
export function waysThrough(nid: number): number[] {
  if (!Number.isFinite(nid)) return [];
  const edits = nodeEdits(), out = new Set<number>();
  if (!edits.some((e) => e.id === nid && e.del && !isWayDel(e))) {
    for (const w of roadIndex.waysOf(nid)) if (!edits.some((e) => e.id === nid && e.way === w && (isWayDel(e) || isJoin(e)))) out.add(w);
  }
  for (const e of edits) if ((isJoin(e) && e.to === nid) || (isAddedEdit(e) && e.id === nid)) out.add(e.way!);
  // (an end the bake placed on another road's node meets every road there)
  const at = roadIndex.attachOf(nid);
  if (at?.node !== undefined) for (const w of roadIndex.waysOf(at.node)) out.add(w);
  return [...out];
}
/** a node more than one road goes through */
export const isJunction = (nid: number) => waysThrough(nid).length >= 2;

/** a node edit's row: by the node's id (its move, its taking out of every road, or the node added), or by the node
 *  and the road it was taken out of alone */
const nodeRowId = (key: string) => `rnode:${key}`;
export const nodeOf = (e: EntityBase) => e.data.n as NodeEdit;

export function nodeEntity(n: NodeEdit): EntityBase {
  const what = isAddedEdit(n) ? 'added' : isJoin(n) ? 'joined to another road' : isWayDel(n) ? 'taken out of a road' : n.del ? 'taken out' : 'moved';
  return entity({ id: nodeRowId(nodeEditKey(n)), name: `Road node ${what}`, kind: 'roadedit', data: { node: true, offLayers: true, n } });
}

/** a node's edit row set (made if it has none); no history step: the caller's */
function putNode(n: NodeEdit): void {
  const id = nodeRowId(nodeEditKey(n));
  useEditor.setState((s) => {
    const cur = s.entities[id];
    const e = cur ? { ...cur, data: { ...cur.data, n } } : nodeEntity(n);
    return { entities: { ...s.entities, [id]: e }, order: cur ? s.order : [...s.order, id] };
  });
}

/** a node's edit row taken away (the node as the city has it again); with `way`, its taking out of that road alone */
export function dropNode(nid: number, way?: number): void {
  const id = nodeRowId(way === undefined ? String(nid) : `${nid}@${way}`);
  useEditor.setState((s) => {
    if (!s.entities[id]) return {};
    const entities = { ...s.entities };
    delete entities[id];
    return { entities, order: s.order.filter((k) => k !== id) };
  });
}

/** a node moved (every road through it follows); back within 5 cm of where the city has it, no edit is left */
export function moveNode(n: WayNode, x: number, y: number): void {
  x = +x.toFixed(2); y = +y.toFixed(2);
  const cur = nodeEdits().find((e) => e.id === n.id && !isWayDel(e));
  if (cur && isAddedEdit(cur)) { putNode({ ...cur, x, y }); return; }
  const at = roadIndex.nodeAt(n.id);
  if (at && Math.hypot(at[0] - x, at[1] - y) < 0.05) { dropNode(n.id); return; }
  putNode({ id: n.id, x, y });
}

/** a new node on a way, after node `after` along it: its id */
export function addNode(way: number, after: number, x: number, y: number): number {
  let id = NEW_NODE;
  for (const e of nodeEdits()) if (e.id >= id && e.id < SYN_NODE) id = e.id + 1;
  putNode({ id, way, after, x: +x.toFixed(2), y: +y.toFixed(2) });
  return id;
}

/** why a node cannot be taken out of its road (null: it can). An end node and a junction's node can (Kobina, 14 Nov
 *  2026: "i can't delete ... the ending and starting (terminal) nodes of roads"): a junction's goes from this road
 *  alone, the other roads there keep it */
export function cannotDelete(way: number, n: WayNode): string | null {
  const ns = nowNodes(way);
  if (!ns.some((m) => m.id === n.id)) return 'That node is not on this road.';
  if (n.id >= SYN_NODE) return 'That node is where an edited stretch of this road starts or ends (the bake makes it): it goes with that edit.';
  // (as the stage counts them: a ring's closing node once)
  if (new Set(ns.map((m) => m.id)).size <= 2) return 'A road keeps two nodes at least.';
  return null;
}

/** a node taken out of a road (cannotDelete said it can be; the caller pushes the history step): where other roads
 *  have it too (a junction, or the next road starting at this one's end) out of this road alone, else out of the city's
 *  roads; a node added in the editor is simply gone. What was done, in words */
export function deleteNode(way: number, n: WayNode): string {
  const ns = nowNodes(way), k = ns.findIndex((m) => m.id === n.id);
  if (k < 0) return 'That node is not on this road.';
  const end = k === 0 ? ' (it now starts at its next node)' : k === ns.length - 1 ? ' (it now ends at the node before)' : '';
  if (n.added) {
    // (a node added after this one now follows the one before it, or what this one followed)
    const own = nodeEdits().find((e) => e.id === n.id && isAddedEdit(e));
    const prev = k > 0 ? ns[k - 1].id : own?.after;
    if (prev !== undefined) for (const e of nodeEdits()) if (isAddedEdit(e) && e.after === n.id) putNode({ ...e, after: prev });
    // (the roads joined to it end where they did before they were joined: no join is left to a node that is gone)
    const joined = nodeEdits().filter((e) => isJoin(e) && e.to === n.id);
    for (const e of joined) dropNode(e.id, e.way);
    dropNode(n.id);
    return `The node added here taken out again${joined.length ? `; the road${joined.length === 1 ? '' : 's'} joined to it end where ${joined.length === 1 ? 'it' : 'they'} did before` : ''}.`;
  }
  const others = new Set(waysThrough(n.id).filter((w) => w !== way)).size;
  if (others > 0) {
    putNode({ id: n.id, del: true, way });
    const them = others === 1 ? 'the other road there keeps it' : `the other ${others} roads at the junction keep it`;
    return `The node taken out of this road${end}; ${them}.`;
  }
  putNode({ id: n.id, del: true });
  return end ? `The road's end node taken out${end}.` : 'The node taken out of the road.';
}

// ------------------------------------------------------------------ joining roads, and parting them
// (Kobina, 14 Nov 2026: "junctions and joins should all behave like the procedurally drawn roads ... joining roads to make
// T, Y (or λ sometimes), V, + style junction is easy with that approach. moving where road A joins road B doesn't reshape
// road B". As drawn roads meet: a road's end let go on another road is only placed there, its own node moved; the bake
// finds the meeting from where it lies (roads.py attach_ends): within that road's half width and MEET_SLACK of its line,
// a T on its line, or at its node there (a V, a λ, a +). Road B is never changed or stored: moving A's end along B, or
// off it, moves A's end alone.)

/** metres beyond a road's half width within which an end placed by it meets it (roads.py attach_ends) */
export const MEET_SLACK = 3;

/** the road an end let go would meet, and where: at its node (`node`), or on its line */
export interface JoinTarget { way: number; node: number | null; x: number; y: number; name: string }

/** the line's nearest point to (x, y): the distance, the segment and where along it */
function nearestOn(ns: readonly WayNode[], x: number, y: number): { d: number; k: number; t: number } {
  let best = { d: Infinity, k: -1, t: 0 };
  for (let k = 0; k + 1 < ns.length; k++) {
    const a = ns[k], b = ns[k + 1], ex = b.x - a.x, ey = b.y - a.y, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / l2)), d = Math.hypot(a.x + ex * t - x, a.y + ey * t - y);
    if (d < best.d) best = { d, k, t };
  }
  return best;
}

/** the road (not `way`, nor one through the end's node) an end let go at (x, y) would meet: within its half width and
 *  MEET_SLACK of its line; at its node there when one is within 3 m, else where (x, y) falls on its line */
export function joinTarget(way: number, nid: number, x: number, y: number): JoinTarget | null {
  const skip = new Set(waysThrough(nid));
  skip.add(way);
  // (the city's roads near the point, and those node edits moved: where they will be)
  const cands = new Set(roadIndex.waysNear(x, y, MEET_SLACK));
  for (const e of nodeEdits()) { if (e.way !== undefined) cands.add(e.way); else for (const w of roadIndex.waysOf(e.id)) cands.add(w); }
  let best: { way: number; over: number; ns: WayNode[]; at: { d: number; k: number; t: number } } | null = null;
  for (const c of cands) {
    if (skip.has(c)) continue;
    const ns = nowNodes(c), hw = (roadIndex.byId.get(c)?.[0]?.width ?? 6) / 2;
    if (ns.length < 2) continue;
    const at = nearestOn(ns, x, y), over = at.d - hw;
    if (over <= MEET_SLACK && (!best || over < best.over)) best = { way: c, over, ns, at };
  }
  if (!best) return null;
  const row = roadIndex.byId.get(best.way)?.[0], name = row?.name ?? `the ${(ROAD_CLASS[row?.cls ?? 11] ?? 'road').toLowerCase()}`;
  // its node near, if any (not the stage's own cut nodes; not one this road, or another road through the end, has: it
  // would go through it twice)
  const taken = new Set(nowNodes(way).map((m) => m.id));
  for (const w of skip) if (w !== way) for (const m of nowNodes(w)) taken.add(m.id);
  let node: WayNode | null = null, nd = 3;
  for (const n of best.ns) {
    if (!Number.isFinite(n.id) || n.id >= SYN_NODE || taken.has(n.id)) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < nd) { nd = d; node = n; }
  }
  if (node) return { way: best.way, node: node.id, x: node.x, y: node.y, name };
  const { k, t } = best.at, a = best.ns[k], b = best.ns[k + 1];
  return { way: best.way, node: null, x: +(a.x + (b.x - a.x) * t).toFixed(2), y: +(a.y + (b.y - a.y) * t).toFixed(2), name };
}

/** the other roads that have this node in their line as they now are (not the end of a road the bake placed on them) */
function othersWith(way: number, nid: number): number[] {
  return waysThrough(nid).filter((w) => w !== way && nowNodes(w).some((m) => m.id === nid));
}

/** whether a node of a road is a T's stem end: this road's end, on a node another road runs through */
export function isStemEnd(way: number, n: WayNode): boolean {
  const ns = nowNodes(way);
  if (ns.length < 2 || ns[0].id === ns[ns.length - 1].id || (ns[0].id !== n.id && ns[ns.length - 1].id !== n.id)) return false;
  return othersWith(way, n.id).some((w) => { const os = nowNodes(w), k = os.findIndex((m) => m.id === n.id); return k > 0 && k < os.length - 1; });
}

/** an end placed back on the node it was broken away from: the break's two edits go (the road as it was there) */
export function backOnItsNode(way: number, n: WayNode, t: JoinTarget): boolean {
  if (t.node === null) return false;
  const back = nodeEdits().find((e) => isWayDel(e) && e.id === t.node && e.way === way);
  const own = nodeEdits().find((e) => isAddedEdit(e) && e.id === n.id && e.way === way);
  if (!back || !own) return false;
  for (const e of nodeEdits()) if (isAddedEdit(e) && e.after === n.id) putNode({ ...e, after: own.after });
  dropNode(t.node, way);
  dropNode(n.id);
  return true;
}

/** why a node of a road cannot break away from its junction (null: it can): only a road's end, at a junction */
export function cannotBreak(way: number, n: WayNode): string | null {
  const ns = nowNodes(way), k = ns.findIndex((m) => m.id === n.id);
  if (k < 0) return 'That node is not on this road.';
  if (ns.length > 2 && ns[0].id === ns[ns.length - 1].id) return 'A road in a ring has no end to break away.';
  if (k !== 0 && k !== ns.length - 1) return "Only a road's end breaks away from a junction (this road goes on through it).";
  if (waysThrough(n.id).length < 2) return 'This end meets no other road.';
  if (n.id >= SYN_NODE) return 'That node is where an edited stretch of this road starts or ends (the bake makes it).';
  return null;
}

/** a road's end broken away from its junction (cannotBreak said it can; the caller pushes the history step), pulled
 *  back off the other roads there (their half width and MEET_SLACK, at most most of the way to its next node): an end
 *  of its own (one the bake placed on another road) only moved; one the map shares with other roads given a node of its
 *  own there, the shared node taken out of this road alone. Its new end */
export function breakAway(way: number, n: WayNode): WayNode | null {
  const ns = nowNodes(way), k = ns.findIndex((m) => m.id === n.id);
  if (k < 0) return null;
  const next = ns[k === 0 ? 1 : ns.length - 2], len = Math.hypot(next.x - n.x, next.y - n.y);
  let gap = 2;
  for (const w of waysThrough(n.id)) if (w !== way) gap = Math.max(gap, (roadIndex.byId.get(w)?.[0]?.width ?? 6) / 2 + MEET_SLACK + 0.5);
  const f = len < 1 ? 0.5 : Math.min(0.7, gap / len), x = +(n.x + (next.x - n.x) * f).toFixed(2), y = +(n.y + (next.y - n.y) * f).toFixed(2);
  if (!othersWith(way, n.id).length) moveNode(n, x, y);
  else {
    addNode(way, n.id, x, y);
    putNode({ id: n.id, del: true, way });
  }
  return nowNodes(way)[k] ?? null;
}

/** nodes of a road taken out, each that can go (one undo step), the picks let go; the status says what was done */
export function takeOutNodes(way: number, ids: readonly number[]): void {
  const st = useEditor.getState();
  let said = '', why = '', done = 0;
  for (const id of ids) {
    const n = nowNodes(way).find((m) => m.id === id);
    if (!n) continue;
    const no = cannotDelete(way, n);
    if (no) { why = no; continue; }
    if (!done) st.pushHistory(ids.length > 1 ? 'Take road nodes out' : 'Take road node out');
    said = deleteNode(way, n);
    done++;
  }
  if (done) setNodeSel({ way, ids: [], anchor: null });
  st.setStatus(!done ? why || 'Nothing to take out.' : done === 1 && !why ? said
    : `${done} node${done === 1 ? '' : 's'} taken out of this road${why ? `; ${ids.length - done} stayed: ${why}` : '.'}`);
}

// ------------------------------------------------------------------ the junctions' signals
const sigRowId = (nid: number) => `rsig:${nid}`;
export const signalEdit = (nid: number) => host().cityEdits.data.signals?.find((g) => g.node === nid);

export function signalEntity(g: { node: number; off?: boolean }): EntityBase {
  return entity({ id: sigRowId(g.node), name: g.off ? 'No signals' : 'Signals', kind: 'roadedit', data: { signal: true, offLayers: true, g } });
}

/** a junction's signals: on, off (taken away), or `null` as the city has them (the caller pushes the history step) */
export function setSignalRow(nid: number, on: boolean | null): void {
  const id = sigRowId(nid);
  useEditor.setState((s) => {
    const entities = { ...s.entities };
    if (on === null) {
      if (!entities[id]) return {};
      delete entities[id];
      return { entities, order: s.order.filter((k) => k !== id) };
    }
    const had = !!entities[id];
    entities[id] = signalEntity(on ? { node: nid } : { node: nid, off: true });
    return { entities, order: had ? s.order : [...s.order, id] };
  });
}

// ------------------------------------------------------------------ the node selection
/** the nodes picked on the selected road: one for a node's own work (a bus stop, a bump, a junction's signals), two
 *  or more for a stretch (from the first to the last along the road) */
export interface NodeSel { way: number; ids: number[]; anchor: number | null }
let nodeSel: NodeSel = { way: -1, ids: [], anchor: null };
const selSubs = new Set<() => void>();
export const nodeSelection = (): NodeSel => nodeSel;
export function setNodeSel(s: NodeSel): void { nodeSel = s; for (const f of selSubs) f(); }
export function onNodeSel(f: () => void): () => void { selSubs.add(f); return () => selSubs.delete(f); }
export const useNodeSel = (): NodeSel => useSyncExternalStore((f) => onNodeSel(f), () => nodeSel);

/** a click on a node: picks it; Shift picks the nodes from the last one picked to it; Ctrl/⌘ adds or takes it away */
export function clickNode(way: number, id: number, shift: boolean, meta: boolean): void {
  const ns = nowNodes(way), cur = nodeSel.way === way ? nodeSel : { way, ids: [], anchor: null };
  if (shift && cur.anchor !== null) {
    const a = ns.findIndex((n) => n.id === cur.anchor), b = ns.findIndex((n) => n.id === id);
    if (a >= 0 && b >= 0) { setNodeSel({ way, ids: ns.slice(Math.min(a, b), Math.max(a, b) + 1).map((n) => n.id), anchor: cur.anchor }); return; }
  }
  if (meta) {
    const ids = cur.ids.includes(id) ? cur.ids.filter((k) => k !== id) : [...cur.ids, id];
    setNodeSel({ way, ids, anchor: id });
    return;
  }
  setNodeSel({ way, ids: cur.ids.length === 1 && cur.ids[0] === id ? [] : [id], anchor: id });
}

// ------------------------------------------------------------------ edits and what they apply to
/** what the Properties change: an edit row's own stretch, the picked nodes' stretch, or the whole road */
export interface Scope { way: number; n0?: number; n1?: number; t0: number; t1: number; editId?: string }

/** the picked nodes' stretch on a way, or the whole road (the first to the last node is the whole road) */
export function scopeOf(way: number): Scope {
  if (nodeSel.way === way && nodeSel.ids.length >= 2) {
    const ns = nowNodes(way), ks = nodeSel.ids.map((id) => ns.findIndex((n) => n.id === id)).filter((k) => k >= 0).sort((a, b) => a - b);
    if (ks.length >= 2 && (ks[0] > 0 || ks[ks.length - 1] < ns.length - 1)) {
      const a = ks[0], b = ks[ks.length - 1], q = ns.map((n) => [n.x, n.y] as [number, number]), L = lineLength(q) || 1;
      return { way, n0: ns[a].id, n1: ns[b].id, t0: lineLength(q.slice(0, a + 1)) / L, t1: lineLength(q.slice(0, b + 1)) / L };
    }
  }
  return { way, t0: 0, t1: 1 };
}

/** the scope a selected row stands for: an edit row its own stretch; the road picked, its picked nodes' stretch */
export function scopeFor(e: EntityBase): Scope {
  if (isEdit(e)) { const r = e.data.r as EditBody; return { way: r.way, n0: r.n0, n1: r.n1, t0: r.t0, t1: r.t1, editId: e.id }; }
  return scopeOf(Number(e.data.way));
}

const whole = (r: EditBody) => r.n0 === undefined && r.t0 <= 1e-6 && r.t1 >= 1 - 1e-6;

/** the edit row of a scope, if it has one */
export function scopeEdit(sc: Scope): EntityBase | undefined {
  const all = useEditor.getState().entities;
  if (sc.editId) return all[sc.editId];
  for (const id in all) {
    const e = all[id];
    if (!isEdit(e) || Number(e.data.way) !== sc.way) continue;
    const r = e.data.r as EditBody;
    if (sc.n0 === undefined ? whole(r) : r.n0 === sc.n0 && r.n1 === sc.n1) return e;
  }
  return undefined;
}

/** every edit row of a way */
export function editsOf(way: number): EntityBase[] {
  return Object.values(useEditor.getState().entities).filter((e) => isEdit(e) && Number(e.data.way) === way);
}

export function groupEntity(): EntityBase {
  return entity({ id: GROUP_EDITS, name: 'Road edits', kind: 'group', data: { undeletable: true } });
}

/** where an edit's stretch runs now (its nodes as they stand), and how wide it is */
function laidOf(r: EditBody): Pick<RoadEdit, 'lookLine' | 'lookW'> {
  const rows = roadIndex.byId.get(r.way);
  if (!rows?.length) return { lookLine: r.lookLine, lookW: r.lookW };      // (the index on its way: as it was)
  const ns = nowNodes(r.way);
  let q: [number, number][] = ns.map((n) => [n.x, n.y]);
  if (r.n0 !== undefined && r.n1 !== undefined) {
    const a = ns.findIndex((n) => n.id === r.n0), b = ns.findIndex((n) => n.id === r.n1);
    if (a >= 0 && b >= 0) q = q.slice(Math.min(a, b), Math.max(a, b) + 1);
  } else if (r.t0 > 1e-6 || r.t1 < 1 - 1e-6 || q.length < 2) q = roadIndex.stretch(r.way, r.t0, r.t1);
  const w = rows.find((x) => x.t0 <= r.t0 + 1e-6 && x.t1 >= r.t1 - 1e-6) ?? rows[0];
  return { lookLine: q.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]), lookW: +(r.width ?? w.width).toFixed(2) };
}

/** an edit as the file keeps it, from its row (one with a look read at run time, with the line it lies along) */
export function editOf(e: EntityBase): RoadEdit {
  const { lookLine, lookW, ...body } = e.data.r as EditBody, r: RoadEdit = { ...body, id: pidOf(e) };
  if (liveLookOf(r)) Object.assign(r, laidOf({ ...body, lookLine, lookW }));
  if (!shown(e)) r.hidden = true;
  if (e.name !== e.data.base) r.note = e.name;
  return prune(r);
}

export function editEntity(r: RoadEdit): EntityBase {
  const { id, hidden, note, ...body } = r;
  const w = roadIndex.byId.get(r.way)?.[0];
  const base = `${w?.name ?? ROAD_CLASS[w?.cls ?? 11] ?? 'Road'}${whole(body) ? '' : ' (stretch)'}`;
  const [x, y] = roadIndex.stretch(r.way, r.t0, r.t1)[0] ?? [0, 0];
  return entity({
    id: `redit:${id}`, name: note ?? base, kind: 'roadedit', parentId: GROUP_EDITS, visible: !hidden,
    position: [x, host().terrain.heightAt(x, y), -y], data: { edit: true, way: r.way, base, r: body },
  });
}

/**
 * Change a scope's edit with `f` (the row is made now when it has none). `history`: the undo step's name, pushed
 * first; null when the caller has pushed it (a slider, at the start of its drag).
 */
export function patchScope(sc: Scope, f: (r: EditBody) => EditBody, history: string | null): void {
  const st = useEditor.getState();
  if (history) st.pushHistory(history);
  const cur = scopeEdit(sc);
  if (cur) { st.updateEntity(cur.id, { data: { ...cur.data, r: prune(f(cur.data.r as EditBody)) } }); return; }
  const r: RoadEdit = { id: nextId('road'), way: sc.way, t0: +sc.t0.toFixed(5), t1: +sc.t1.toFixed(5), ...(sc.n0 !== undefined ? { n0: sc.n0, n1: sc.n1 } : {}) };
  const { id: _i, ...body } = r;
  const e = editEntity({ ...prune(f(body)), id: r.id });
  useEditor.setState((s) => {
    const add: Record<string, EntityBase> = { [e.id]: e };
    if (!s.entities[GROUP_EDITS]) add[GROUP_EDITS] = groupEntity();
    return { entities: { ...s.entities, ...add }, order: s.entities[GROUP_EDITS] ? s.order : [...s.order, GROUP_EDITS] };
  });
}

/** the whole road's scope (bus stops and bumps are kept in the whole road's edit) */
export const wholeOf = (way: number): Scope => ({ way, t0: 0, t1: 1 });

/** what waits for the bake: road edits, node edits and junctions' signals the packs do not hold yet, and those they
 *  hold that were taken out */
export function pendingCount(): number {
  const d = host().cityEdits.data, nodes = d.nodes ?? [], signals = d.signals ?? [];
  return d.roads.filter((r) => !isBaked(r)).length + nodes.filter((n) => !isNodeBaked(n)).length + signals.filter((g) => !isSignalBaked(g)).length
    + bakedGone(d.roads, nodes, signals);
}
