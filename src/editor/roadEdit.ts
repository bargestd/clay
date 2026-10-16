// The city's roads as the editor changes them (Kobina, 16 Oct 2026: "I see a faint orange path but no nodes to use to
// edit. also I expect full roads edit support like in flight sim (lane count, width, furniture and their
// customisations)"). The roads are the pipeline's, so every change is written for its roads stage
// (public/edits/city-edits.json, roads.py) and shows as a ghost until the bake (src/editor/bake.ts). Three kinds of row
// keep the changes in the scene graph, so undo and redo hold them like anything else:
//   redit:<id>    an edit of a road, or of a stretch of it (from node n0 to node n1): carriageway, sides, markings,
//                 lights, palms, roadside trade, bus stops, bumps (city-edits `roads`); listed under "Road edits"
//   rnode:<node>  a node moved, added or taken out (city-edits `nodes`); a junction's node moves every road through it
//   rsig:<node>   a junction given signals, or its signals taken away (city-edits `signals`)
// The node rows and the signal rows stay out of Layers (there can be many); the road's Properties lists them. This file
// is the state and what changes it; src/editor/modules/cityRoads.tsx picks, draws and drags, and
// src/editor/modules/roadPanel.tsx is the Properties.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown } from './accra';
import { host } from './host';
import { ROAD_CLASS, RoadIndex, lineLength, type WayNode } from './roadIndex';
import { editedNodes } from '../roads/nodeEdits';
import { isBaked, isNodeBaked, isSignalBaked } from './bake';
import { NEW_NODE, type NodeEdit, type RoadEdit } from '../roads/types';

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
/** a way's nodes as the next bake will lay them */
export const nowNodes = (way: number): WayNode[] => editedNodes(roadIndex.wayNodes(way), way, nodeEdits());
/** a node more than one road goes through */
export const isJunction = (nid: number) => Number.isFinite(nid) && roadIndex.waysOf(nid).length >= 2;

const nodeRowId = (id: number) => `rnode:${id}`;
export const nodeOf = (e: EntityBase) => e.data.n as NodeEdit;

export function nodeEntity(n: NodeEdit): EntityBase {
  const what = n.way !== undefined ? 'added' : n.del ? 'taken out' : 'moved';
  return entity({ id: nodeRowId(n.id), name: `Road node ${what}`, kind: 'roadedit', data: { node: true, offLayers: true, n } });
}

/** a node's edit row set (made if it has none); no history step: the caller's */
function putNode(n: NodeEdit): void {
  const id = nodeRowId(n.id);
  useEditor.setState((s) => {
    const cur = s.entities[id];
    const e = cur ? { ...cur, data: { ...cur.data, n } } : nodeEntity(n);
    return { entities: { ...s.entities, [id]: e }, order: cur ? s.order : [...s.order, id] };
  });
}

/** a node's edit row taken away (the node as the city has it again) */
export function dropNode(nid: number): void {
  const id = nodeRowId(nid);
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
  const cur = nodeEdits().find((e) => e.id === n.id);
  if (cur?.way !== undefined) { putNode({ ...cur, x, y }); return; }
  const at = roadIndex.nodeAt(n.id);
  if (at && Math.hypot(at[0] - x, at[1] - y) < 0.05) { dropNode(n.id); return; }
  putNode({ id: n.id, x, y });
}

/** a new node on a way, after node `after` along it: its id */
export function addNode(way: number, after: number, x: number, y: number): number {
  let id = NEW_NODE;
  for (const e of nodeEdits()) if (e.id >= id) id = e.id + 1;
  putNode({ id, way, after, x: +x.toFixed(2), y: +y.toFixed(2) });
  return id;
}

/** why a node cannot be taken out of its road (null: it can) */
export function cannotDelete(way: number, n: WayNode): string | null {
  const ns = nowNodes(way), k = ns.findIndex((m) => m.id === n.id);
  if (k < 0) return 'That node is not on this road.';
  if (isJunction(n.id)) return 'A junction\'s node stays: drag it to move the junction, or take a road out.';
  if (k === 0 || k === ns.length - 1) return 'A road\'s end node stays (the next road starts there): drag it to move it.';
  if (ns.length <= 2) return 'A road keeps two nodes at least.';
  return null;
}

/** a node taken out of its road (cannotDelete said it can be; the caller pushes the history step) */
export function deleteNode(way: number, n: WayNode): void {
  const ns = nowNodes(way), k = ns.findIndex((m) => m.id === n.id);
  if (k <= 0) return;
  // (a node added after this one now follows the one before it)
  for (const e of nodeEdits()) if (e.after === n.id) putNode({ ...e, after: ns[k - 1].id });
  if (n.added) dropNode(n.id); else putNode({ id: n.id, del: true });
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

/** an edit as the file keeps it, from its row */
export function editOf(e: EntityBase): RoadEdit {
  const r: RoadEdit = { ...(e.data.r as EditBody), id: pidOf(e) };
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

/** what waits for the bake: road edits, node edits and junctions' signals the packs do not hold yet */
export function pendingCount(): number {
  const d = host().cityEdits.data;
  return d.roads.filter((r) => !isBaked(r)).length + (d.nodes ?? []).filter((n) => !isNodeBaked(n)).length + (d.signals ?? []).filter((g) => !isSignalBaked(g)).length;
}
