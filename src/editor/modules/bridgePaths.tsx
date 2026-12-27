// Bridges as paths of nodes (Kobina, 12 Nov 2026: "let's fix it such that we can [make] it a path and nodes system too
// like roads. it should work with roads, i.e roads should sit on its surface ... piers settings, retaining walls. make
// it possible to place piers by nodes and customise each pier. guard rails"). The city's bridges, flyovers and the
// footways' decks were made into these from the roads stage's decks (tools/roads/bridgeseed.py); the Bridge tool (the
// toolbox's Bridges group) lays new ones. A bridge is an entity under "Bridges" in Entities, picked by a click on its
// deck; Ctrl/⌘-click picks more, and bridges that meet end to end merge into one (Merge).
//
// Selected, its line and nodes are drawn on its deck, at each node's height (src/editor/draw.ts `heightAt`): a node
// dragged moves along its level, never up or down; Ctrl/⌘ and a drag raises or lowers it (the picked nodes with it;
// Kobina, 12 Nov 2026: "by default a node can only be moved horizontally and only vertically when moving it while
// holding down ctrl/command"); a double-click on the line puts a node in (at the deck's height there), on a node takes
// it out; Ctrl/⌘-click adds a node to the picked ones, Shift-click the run from the last (CLAUDE.md "Editor input"). A
// pier stands at each node high enough for one. Two or more nodes picked: a retaining wall between them (its two sides
// walls or slopes), its settings when a node of it is picked. Its Properties (src/editor/panels/bridgePath.tsx): the
// road on it (its width the road's), its line, deck and rails, its piers and their caps, its walls, and the picked
// nodes' own.
//
// A change goes to the generation workers as that bridge alone, and the bridge, from its first change, is built apart
// from the road chunks by the bridges layer (src/stream/layers.ts bridgeLayer): a step of a drag rebuilds it in a few
// milliseconds, not the road chunks under it (Kobina, 12 Nov 2026: "the machine gets hot when editing it"). Deleted, it
// is gone: none of the old decks comes back (src/gen/roads.ts deckOut). Saved in world.json `bridges`; the game builds
// them with the roads (src/bridges/build.ts, Quality.bridgePaths).
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import type { MergePlan } from '@sculptor/state/mergeEntities';
import { entity, shown, teardown, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { definePath } from '../pathKind';
import { centred, rowLocal, rowPts } from '../lines';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { bridgesOwed, loadBaked, startBake } from '../bake';
import { BridgeSet, boxOf, stationsOf, steepest, type Stations } from '../../bridges/path';
import { apart } from '../../bridges/editing';
import { NO_SIDE, ROAD_KEYS, roadRecOf, withCarried, type BridgeRoadRec } from '../../bridges/road';
import {
  BRIDGE_DEFAULTS, WALL_DEFAULTS, extentsOf, settingsOf, wallOf,
  RAIL_DEFAULTS, type BridgeDef, type BridgeNode, type BridgeSettings, type BridgeSettingsRec, type RailDef, type RailSpec, type WallDef, type WallSpec,
} from '../../bridges/types';

const GROUP = 'g:bridgepaths';
export const isBridgePath = (e: EntityBase) => e.kind === 'bridgepath' && e.id !== GROUP;
const pidOf = (e: EntityBase): string => (e.id.startsWith('brp:') ? e.id.slice(4) : e.id);
/** a node's own settings (its place is the entity's path) */
export type NodeProps = Omit<BridgeNode, 'x' | 'y'>;

const recs = new Map<string, BridgeDef>();
/** each record's JSON with its keys in order (src/editor/modules/bridgePaths.tsx stable), to tell a change */
const recKey = new Map<string, string>();
/** what the workers have, by bridge: its record as written and its box (m) */
let sent = new Map<string, { json: string; box: [number, number, number, number]; carried?: boolean }>();

/** the walls a bridge's nodes hold up stretches with (none kept that no stretch has: nothing stored that is not used) */
function wallsUsed(nodes: readonly NodeProps[], walls: readonly WallDef[] | undefined): WallDef[] {
  if (!walls?.length) return [];
  const used = new Set(nodes.slice(0, -1).map((n) => n.wall).filter(Boolean));
  return walls.filter((w) => used.has(w.id));
}

/** the guard rails a bridge's nodes give stretches (none kept that no stretch has) */
function railsUsed(nodes: readonly NodeProps[], rails: readonly RailDef[] | undefined): RailDef[] {
  if (!rails?.length) return [];
  const used = new Set(nodes.slice(0, -1).flatMap((n) => [n.rl, n.rr]).filter(Boolean));
  return rails.filter((r) => used.has(r.id));
}
/** a record with only what is not its default (and its id) */
const lean = <T extends object>(o: T, d: object): T =>
  Object.fromEntries(Object.entries(o).filter(([k, v]) => k === 'id' || JSON.stringify((d as Record<string, unknown>)[k]) !== JSON.stringify(v))) as T;

/** the road on a bridge's entity: the drawn road's keys at the top of its data, where the Road tool's bands read and
 *  write them (src/bridges/road.ts) */
export function roadDataOf(e: EntityBase): BridgeRoadRec {
  const r: Record<string, unknown> = {};
  for (const k of ROAD_KEYS) if (e.data[k] !== undefined) r[k] = e.data[k];
  return r as BridgeRoadRec;
}

/** a bridge as world.json keeps it, from its entity (its keys in the order tools/roads/bridgeseed.py writes them, so a
 *  Save changes the file where the bridge changed and nowhere else) */
export function recOf(e: EntityBase): BridgeDef {
  const q = rowPts(e), props = (e.data.nodes as NodeProps[] | undefined) ?? [];
  const r = { id: pidOf(e) } as BridgeDef;
  // (its name always: the city's are named in the file, plain "Bridge" too, and a record differing from the file's in
  // that alone would be taken for a change)
  if (e.name) r.name = e.name;
  r.nodes = q.map(([x, y], i) => ({ x, y, ...(props[i] ?? { z: host().terrain.heightAt(x, y) }) }));
  const st = e.data.settings as BridgeSettingsRec | undefined;
  if (st && Object.keys(st).length) r.settings = { ...st };
  const road = roadDataOf(e);
  if (Object.keys(road).length) r.road = road;
  const ways = e.data.ways as number[] | undefined;
  if (ways?.length) r.ways = ways;
  // (each wall and rail with only what is not its default: as the seed writes them)
  const walls = wallsUsed(props, e.data.walls as WallDef[] | undefined).map((w) => lean(w, WALL_DEFAULTS));
  if (walls.length) r.walls = walls;
  const rails = railsUsed(props, e.data.rails as RailDef[] | undefined).map((w) => lean(w, RAIL_DEFAULTS));
  if (rails.length) r.rails = rails;
  if (!shown(e)) r.hidden = true;
  return r;
}

function bridgeEntity(d: BridgeDef, id = `brp:${d.id}`): EntityBase {
  const { cx, cy, local } = centred(d.nodes.map((n) => [n.x, n.y] as Pt));
  const nodes = d.nodes.map(({ x: _x, y: _y, ...p }) => p);
  const zm = d.nodes.reduce((a, n) => a + n.z, 0) / d.nodes.length;
  // (an older record's road, in its settings, made the drawn road's data)
  const road = roadRecOf(d), settings = { ...(d.settings ?? {}) } as Record<string, unknown>;
  if (!d.road) for (const k of ['width', 'lanes', 'oneway', 'surface', 'sides', 'markings']) delete settings[k];
  return entity({
    id, name: d.name ?? 'Bridge', kind: 'bridgepath', parentId: GROUP, position: [cx, zm, -cy], visible: !d.hidden,
    data: {
      local, nodes, settings, ...road, sides: { l: road.sides?.l ?? NO_SIDE, r: road.sides?.r ?? NO_SIDE },
      ...(d.walls?.length ? { walls: d.walls } : {}), ...(d.rails?.length ? { rails: d.rails } : {}), ...(d.ways ? { ways: d.ways } : {}),
    },
  });
}

// ------------------------------------------------------------------ stations (kept per entity as it is)
const stCache = new WeakMap<EntityBase, Stations | null>();
export function stationsOfRow(e: EntityBase): Stations | null {
  if (!stCache.has(e)) stCache.set(e, stationsOf(recOf(e)));
  return stCache.get(e) ?? null;
}
/** the deck's height at the station nearest (x, y) */
export function zNear(t: Stations, x: number, y: number, which: 'z' | 'z0' = 'z'): number {
  let best = Infinity, z = t[which][0];
  for (let i = 0; i < t.n; i++) { const d = (t.x[i] - x) ** 2 + (t.y[i] - y) ** 2; if (d < best) { best = d; z = t[which][i]; } }
  return z;
}

// ------------------------------------------------------------------ given to the game
/** every bridge as it now is, joined to what it meets (for picking, and for a new bridge's ends to take a deck's
 *  height): kept as they change, one at a time */
let set = new BridgeSet();

const boxFor = (d: BridgeDef): [number, number, number, number] | null => {
  const t = stationsOf(d);
  if (!t) return null;
  const { eL, eR } = extentsOf(d);
  return boxOf(t, Math.max(eL, eR) + 14);
};

const pendingPut = new Map<string, BridgeDef>(), pendingDrop = new Set<string>();
let timer = 0;
/** a bridge changed (null: taken out): told to the workers within a tenth of a second, with every other change since */
function changed(id: string, d: BridgeDef | null): void {
  if (d) { pendingPut.set(id, d); pendingDrop.delete(id); } else { pendingPut.delete(id); pendingDrop.add(id); }
  set.update(d ? [d] : [], d ? [] : [id]);
  if (!timer) timer = window.setTimeout(send, 90);
}

/** a bridge with the look set on the city road it carries, as the edits have it now (src/bridges/road.ts withCarried) */
export const carriedRec = (d: BridgeDef): BridgeDef => withCarried(d, host().cityEdits.data.roads);
let following = false;
/** the city's road edits changed: the bridges whose road looks otherwise now, made again */
function roadsChanged(): void {
  const edited = new Set(host().cityEdits.data.roads.filter((r) => r.look || r.surface).map((r) => r.way));
  for (const d of recs.values()) {
    const was = sent.get(d.id);
    if (!was || (!was.carried && !d.ways?.some((w) => edited.has(w)))) continue;
    if (stable(carriedRec(d)) !== was.json) changed(d.id, d);
  }
}

/**
 * The bridges into world.json and the changes to the workers: those changed, and those whose ends were joined to
 * them, go apart from the road chunks (the first time, the road chunks under them are made again without them), and
 * the bridges layer's chunks under them, where they were and are, are made again. Nothing else.
 */
function send(): void {
  timer = 0;
  const h = host(), list = [...recs.values()], d = h.worldEdits.data;
  if (list.length) d.bridges = list; else delete d.bridges;
  const put = [...pendingPut.values()].map(carriedRec), drop = [...pendingDrop];
  pendingPut.clear(); pendingDrop.clear();
  if (!h.q.bridgePaths || (!put.length && !drop.length)) return;
  const roads: [number, number, number, number][] = [], apartAreas: [number, number, number, number][] = [];
  const toPut: BridgeDef[] = [];
  for (const b of put) {
    const json = stable(b), was = sent.get(b.id);
    if (was?.json === json) continue;
    const box = boxFor(b) ?? was?.box ?? [0, 0, 0, 0];
    sent.set(b.id, { json, box, carried: !!b.carried });
    toPut.push(b);
    if (!apart.has(b.id)) { apart.add(b.id); if (was) roads.push(was.box); }
    apartAreas.push(box);
    if (was) apartAreas.push(was.box);
  }
  for (const id of drop) {
    const was = sent.get(id);
    if (!was) continue;
    sent.delete(id);
    (apart.has(id) ? apartAreas : roads).push(was.box);
    apart.delete(id);
  }
  // (a bridge whose end is joined to one that moved is made again too, apart from the roads as well)
  for (const b of toPut) {
    const box = sent.get(b.id)!.box;
    for (const [id, o] of sent) {
      if (apart.has(id) || o.box[0] > box[2] || o.box[2] < box[0] || o.box[1] > box[3] || o.box[3] < box[1]) continue;
      const r = recs.get(id);
      if (!r || r.nodes.length < 2) continue;
      const ends = [r.nodes[0], r.nodes[r.nodes.length - 1]];
      if (!ends.some((n) => n.x >= box[0] && n.x <= box[2] && n.y >= box[1] && n.y <= box[3])) continue;
      apart.add(id);
      roads.push(o.box);
      apartAreas.push(o.box);
    }
  }
  if (!toPut.length && !drop.length) return;
  h.pool.setBridges({ type: 'bridges', put: toPut, drop, apart: [...apart] });
  for (const a of roads) h.streaming.refresh(['roads'], a[0], a[1], a[2], a[3]);
  for (const a of apartAreas) h.streaming.refresh(['bridges'], a[0], a[1], a[2], a[3]);
}

/** a bridge's nodes moved, put in or taken out: each node keeps its own height and settings by where it was; one put in
 *  takes the deck's height where it stands, and the stretch it is put in keeps what it was (its wall, its rails) */
export const setBridgePts = (id: string) => (q: Pt[]): void => {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  const was = rowPts(cur), props = (cur.data.nodes as NodeProps[] | undefined) ?? [], t = stationsOfRow(cur);
  const nodes = q.map(([x, y], i): NodeProps => {
    if (q.length === was.length) return props[i] ?? { z: t ? zNear(t, x, y) : host().terrain.heightAt(x, y) };
    const k = was.findIndex(([a, b]) => Math.hypot(a - x, b - y) < 0.02);
    if (k >= 0 && props[k]) return props[k];
    if (!t) return { z: host().terrain.heightAt(x, y) };
    const z = +zNear(t, x, y).toFixed(3), z0 = +zNear(t, x, y, 'z0').toFixed(3);
    const before = props[Math.max(0, was.findIndex(([a, b]) => Math.hypot(a - q[Math.max(0, i - 1)][0], b - q[Math.max(0, i - 1)][1]) < 0.02))] ?? {};
    const n: NodeProps = { z, ...(props.some((p) => p.z0 !== undefined) ? { z0 } : {}) };
    if (before.wall) n.wall = before.wall;
    if (before.fill !== undefined) n.fill = before.fill;
    if (before.rl) n.rl = before.rl;
    if (before.rr) n.rr = before.rr;
    if (before.noL) n.noL = true;
    if (before.noR) n.noR = true;
    return n;
  });
  // (the bus stops stay at their nodes: numbered again where nodes were put in or taken out, gone with theirs)
  const data: Record<string, unknown> = { ...cur.data, local: rowLocal(cur, q), nodes };
  const f = cur.data.furniture as { busStops?: { node: number; side: number }[] } | undefined;
  if (f?.busStops?.length && q.length !== was.length) {
    const at = (k: number) => q.findIndex(([x, y]) => Math.hypot(was[k][0] - x, was[k][1] - y) < 0.02);
    const busStops = f.busStops.map((b) => ({ ...b, node: b.node < was.length ? at(b.node) : -1 })).filter((b) => b.node >= 0);
    data.furniture = { ...f, busStops };
  }
  s.updateEntity(id, { data });
};

/** several nodes' own settings changed (`f` gives each picked node's new record) */
export function setNodes(e: EntityBase, which: readonly number[], f: (n: NodeProps, i: number) => NodeProps, label?: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  if (label) s.pushHistory(label);
  const props = [...((cur.data.nodes as NodeProps[] | undefined) ?? [])];
  for (const i of which) if (props[i]) props[i] = f({ ...props[i] }, i);
  s.updateEntity(e.id, { data: { ...cur.data, nodes: props, walls: wallsUsed(props, cur.data.walls as WallDef[] | undefined) } });
}

/** a value's JSON with its keys in order (to tell a setting at its default) */
const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

/** the bridge's settings changed (an object merged over what it has; a setting back at its default not kept) */
export function setSettings(e: EntityBase, patch: Partial<BridgeSettings>, label?: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  if (label) s.pushHistory(label);
  const now = settingsOf({ id: '', nodes: [], settings: cur.data.settings as BridgeSettingsRec | undefined });
  const st = { ...((cur.data.settings as Record<string, unknown>) ?? {}) };
  delete st.markings; delete st.wallBelow;
  for (const [k, v] of Object.entries(patch)) {
    const def = (BRIDGE_DEFAULTS as unknown as Record<string, unknown>)[k];
    const val = v && typeof v === 'object' && !Array.isArray(v) ? { ...((now as unknown as Record<string, object>)[k] ?? {}), ...(v as object) } : v;
    if (stable(val) === stable(def)) delete st[k];
    else st[k] = val;
  }
  s.updateEntity(e.id, { data: { ...cur.data, settings: st } });
}

// ------------------------------------------------------------------ retaining walls
/** the walls of a bridge's entity */
export const wallsOf = (e: EntityBase): WallDef[] => ((e.data.walls as Partial<WallDef>[] | undefined) ?? []).map((w) => ({ ...WALL_DEFAULTS, ...w }) as WallDef);

/** the stretches (by the node each starts at) that the picked nodes span: from the first picked to the last; one node
 *  picked, the stretch after it (the last node's: the one before it) */
export function stretchesOf(which: readonly number[], count: number): number[] {
  if (!which.length || count < 2) return [];
  let a = Math.min(...which), b = Math.max(...which);
  if (a === b) { if (a >= count - 1) a = count - 2; b = a + 1; }
  return Array.from({ length: b - a }, (_, k) => a + k);
}

/** a retaining wall put under the stretches the picked nodes span (Kobina, 12 Nov 2026: "I should be able to select 2
 *  or more nodes and add a retaining wall to that area"): in the look of the wall it meets, else of the bridge's new
 *  walls; a stretch another wall held is this one's now */
export function addWall(e: EntityBase, which: readonly number[]): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const props = [...((cur.data.nodes as NodeProps[] | undefined) ?? [])], runs = stretchesOf(which, props.length);
  if (!runs.length) return;
  const walls = wallsOf(cur), st = settingsOf(recOf(cur));
  const near = walls.find((w) => w.id === props[runs[0] - 1]?.wall || w.id === props[runs[runs.length - 1] + 1]?.wall);
  let n = walls.length + 1;
  while (walls.some((w) => w.id === `w${n}`)) n++;
  const { id: _i, name: _n, ...look } = near ?? { id: '', ...st.wall };
  const w: WallDef = { id: `w${n}`, ...WALL_DEFAULTS, ...look };
  s.pushHistory('Add retaining wall');
  for (const k of runs) { const o = { ...props[k], wall: w.id }; delete o.fill; props[k] = o; }
  s.updateEntity(e.id, { data: { ...cur.data, nodes: props, walls: wallsUsed(props, [...walls, w]) } });
  s.setStatus(`Retaining wall ${w.id.slice(1)} under ${runs.length} stretch${runs.length === 1 ? '' : 'es'} (nodes ${runs[0] + 1} to ${runs[runs.length - 1] + 2}): its sides in Properties`);
}

/** the wall taken from under the stretches that have it: open there, on piers */
export function removeWall(e: EntityBase, id: string): void {
  setNodes(e, ((e.data.nodes as NodeProps[]) ?? []).map((_, k) => k), (n) => { if (n.wall !== id) return n; const o = { ...n }; delete o.wall; delete o.fill; return o; }, 'Remove retaining wall');
}

/** a wall's settings changed (`label`: its own undo step; none: a slider's drag, whose step is open) */
export function setWall(e: EntityBase, ids: readonly string[], patch: Partial<WallSpec>, label?: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  if (label) s.pushHistory(label);
  const walls = wallsOf(cur).map((w) => (ids.includes(w.id) ? { ...w, ...patch } : w));
  s.updateEntity(e.id, { data: { ...cur.data, walls } });
}

/** walls put under the stretches lower than `h` over the ground that have none, a wall each run of them (the look of
 *  the bridge's new walls) */
export function wallsWhereLow(e: EntityBase, h: number): number {
  const s = useEditor.getState(), cur = s.entities[e.id];
  const t = cur && stationsOfRow(cur);
  if (!cur || !t) return 0;
  const props = [...((cur.data.nodes as NodeProps[] | undefined) ?? [])], g = host().terrain, walls = [...wallsOf(cur)];
  const st = settingsOf(recOf(cur)), low: boolean[] = [];
  for (let k = 0; k + 1 < props.length; k++) {
    let m = Infinity;
    for (let i = t.nodeSt[k]; i <= t.nodeSt[k + 1]; i++) m = Math.min(m, t.z[i] - g.heightAt(t.x[i], t.y[i]));
    low.push(m < h && !props[k].wall && !props[k].fill);
  }
  let made = 0;
  s.pushHistory('Walls where low');
  for (let k = 0; k < low.length; k++) {
    if (!low[k] || (k > 0 && low[k - 1])) continue;
    let n = walls.length + 1;
    while (walls.some((w) => w.id === `w${n}`)) n++;
    const w: WallDef = { id: `w${n}`, ...st.wall };
    walls.push(w);
    for (let j = k; j < low.length && low[j]; j++) props[j] = { ...props[j], wall: w.id };
    made++;
  }
  s.updateEntity(e.id, { data: { ...cur.data, nodes: props, walls: wallsUsed(props, walls) } });
  return made;
}

// ------------------------------------------------------------------ guard rails
/** the rails of a bridge's entity */
export const railsOf = (e: EntityBase): RailDef[] => ((e.data.rails as Partial<RailDef>[] | undefined) ?? []).map((r) => ({ ...RAIL_DEFAULTS, ...r }) as RailDef);

/**
 * The guard rail on one side of the stretches the picked nodes span (Kobina, 13 Nov 2026: "I should be able to manage
 * rails like retaining walls"): `spec` a rail of their own (the one they share, changed; or a new one, in the look of
 * the bridge's), null the bridge's again. Rails no stretch has are dropped.
 */
export function setRail(e: EntityBase, runs: readonly number[], side: 1 | -1, spec: Partial<RailSpec> | null, label: string | null): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || !runs.length) return;
  const props = [...((cur.data.nodes as NodeProps[] | undefined) ?? [])], key = side === 1 ? 'rl' : 'rr', noKey = side === 1 ? 'noL' : 'noR';
  let rails = railsOf(cur);
  if (label) s.pushHistory(label);
  if (!spec) {
    for (const k of runs) { const o = { ...props[k] }; delete o[key]; delete o[noKey]; props[k] = o; }
  } else {
    const ids = [...new Set(runs.map((k) => props[k]?.[key]))];
    const shared = ids.length === 1 && ids[0] ? rails.find((r) => r.id === ids[0]) : undefined;
    // (a rail only these stretches have: changed; else one of their own)
    const alone = shared && props.every((p, k) => runs.includes(k) || p[key] !== shared.id);
    if (shared && alone) rails = rails.map((r) => (r.id === shared.id ? { ...r, ...spec } : r));
    else {
      const st = settingsOf(recOf(cur)), base = shared ?? { ...RAIL_DEFAULTS, kind: side === 1 ? st.railL : st.railR, height: st.railScale, posts: st.railPosts };
      let n = rails.length + 1;
      while (rails.some((r) => r.id === `r${n}`)) n++;
      const { id: _id, ...look } = base as RailDef;
      rails = [...rails, { ...RAIL_DEFAULTS, ...look, ...spec, id: `r${n}` }];
      for (const k of runs) { const o = { ...props[k], [key]: `r${n}` }; delete o[noKey]; props[k] = o; }
    }
  }
  s.updateEntity(e.id, { data: { ...cur.data, nodes: props, rails: railsUsed(props, rails) } });
}

/** a rail taken away: its stretches have the bridge's again */
export function removeRail(e: EntityBase, id: string): void {
  const props = (e.data.nodes as NodeProps[]) ?? [];
  for (const side of [1, -1] as const) {
    const key = side === 1 ? 'rl' : 'rr', runs = props.map((p, k) => (p[key] === id ? k : -1)).filter((k) => k >= 0);
    if (runs.length) setRail(useEditor.getState().entities[e.id] ?? e, runs, side, null, side === 1 ? 'Remove guard rail' : null);
  }
}

// ------------------------------------------------------------------ bus stops
/** a bus stop at a node on a side (Clay's furniture, as a drawn road keeps it: +1 the right) */
export function addStop(e: EntityBase, node: number, side: 1 | -1): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const f = { ...((cur.data.furniture as Record<string, unknown>) ?? {}) }, stops = ((f.busStops as { node: number; side: number }[]) ?? []).filter((b) => b.node !== node || b.side !== side);
  s.pushHistory('Add bus stop');
  s.updateEntity(e.id, { data: { ...cur.data, furniture: { ...f, busStops: [...stops, { node, side }] } } });
}
export function removeStop(e: EntityBase, index: number): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const f = { ...((cur.data.furniture as Record<string, unknown>) ?? {}) }, stops = (f.busStops as unknown[]) ?? [];
  s.pushHistory('Remove bus stop');
  s.updateEntity(e.id, { data: { ...cur.data, furniture: { ...f, busStops: stops.filter((_, k) => k !== index) } } });
}
/** the bays' and shelters' settings (`label`: an undo step; null: a slider's drag) */
export function setStopLook(e: EntityBase, patch: Record<string, unknown>, label: string | null): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const f = { ...((cur.data.furniture as Record<string, unknown>) ?? {}) };
  if (label) s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, furniture: { ...f, busStop: { ...((f.busStop as object) ?? {}), ...patch } } } });
}

// ------------------------------------------------------------------ the Bridge tool
/** how steeply a new bridge climbs at most */
const NEW_GRADE = 0.06;
/** a new bridge's nodes no further apart than this (a pier on each) */
const NEW_SPAN = 28;
/** a new bridge's stretches lower than this over the ground are on fill between retaining walls */
const NEW_FILL = 2.5;

/** an end's height: a bridge's deck under it, else the ground (a road on the ground lies on it) */
function endZ(x: number, y: number): number {
  const g = host().terrain.heightAt(x, y);
  const hits = set.index.at(x, y, 0.5);
  let best = NaN;
  for (const hh of hits) if (best !== best || Math.abs(hh.z - g) < Math.abs(best - g)) best = hh.z;
  return best === best ? best : g;
}

/** Draw Bridge's line made a bridge: nodes in between so none is further from the next than a span, its middle clearing
 *  the ground, its ends on fill between retaining walls where they are low */
function drawBridge(q: Pt[]): void {
  {
    if (q.length < 2) return;
    // nodes in between, so none is further from the next than a span
    const pts: Pt[] = [];
    for (let k = 0; k + 1 < q.length; k++) {
      const a = q[k], b = q[k + 1], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / NEW_SPAN));
      for (let j = 0; j < m; j++) pts.push([+(a[0] + ((b[0] - a[0]) * j) / m).toFixed(2), +(a[1] + ((b[1] - a[1]) * j) / m).toFixed(2)]);
    }
    pts.push(q[q.length - 1]);
    const along = [0];
    for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = along[along.length - 1], t = useTools.getState(), g = host().terrain;
    const z0 = endZ(pts[0][0], pts[0][1]), z1 = endZ(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    // the middle clears the ground by the clearance, climbing from each end no steeper than NEW_GRADE
    const nodes: BridgeNode[] = pts.map(([x, y], i) => {
      if (i === 0) return { x, y, z: +z0.toFixed(3) };
      if (i === pts.length - 1) return { x, y, z: +z1.toFixed(3) };
      const want = g.heightAt(x, y) + t.bridgeClear + 1.6;
      const cap = Math.min(z0 + NEW_GRADE * along[i], z1 + NEW_GRADE * (L - along[i]));
      return { x, y, z: +Math.max(Math.min(want, cap), Math.min(z0, z1)).toFixed(3) };
    });
    // (its ends where they are low: on fill between retaining walls, a wall at each end)
    const walls: WallDef[] = [];
    const over = (k: number) => nodes[k].z - g.heightAt(nodes[k].x, nodes[k].y);
    for (const [from, step] of [[0, 1], [nodes.length - 2, -1]] as const) {
      const id = `w${walls.length + 1}`;
      let k = from, any = false;
      while (k >= 0 && k < nodes.length - 1 && !nodes[k].wall && Math.min(over(k), over(k + 1)) < NEW_FILL) { nodes[k].wall = id; any = true; k += step; }
      if (any) walls.push({ id, ...WALL_DEFAULTS });
    }
    const lanes = Math.max(1, t.bridgeLanes), cls = lanes >= 4 ? 'arterial' : lanes <= 1 ? 'lane' : 'residential';
    const road: BridgeRoadRec = { class: cls, lanes, laneWidth: +(t.bridgeW / lanes).toFixed(2), shoulderWidth: 0, oneWay: t.bridgeOneway, sides: { l: NO_SIDE, r: NO_SIDE } };
    const d: BridgeDef = { id: nextId('bridge'), nodes, road, ...(walls.length ? { walls } : {}), ...(t.bridgeDeck === 'box' ? {} : { settings: { deck: { kind: t.bridgeDeck, depth: 0 } } }) };
    useEditor.getState().addEntities([bridgeEntity(d)], [`brp:${d.id}`], 'Draw bridge');
    useEditor.getState().setStatus(`Bridge laid: ${nodes.length} nodes over ${Math.round(L)} m · drag a node to move it, Ctrl/⌘-drag to raise or lower it · double-click the line to add a node · pick 2 or more nodes for a retaining wall · its road, piers, walls and rails in Properties`);
  }
}

/** Ctrl/⌘ and a drag on a node: the nodes moving go up or down by the pointer's rise (draw.ts verticalDrag) */
function raise(e: EntityBase) {
  return (moving: readonly number[]) => {
    const props = (e.data.nodes as NodeProps[] | undefined) ?? [], from = moving.map((k) => props[k]?.z ?? 0);
    return (dz: number) => {
      setNodes(useEditor.getState().entities[e.id] ?? e, moving, (n, k) => ({ ...n, z: +(from[moving.indexOf(k)] + dz).toFixed(3) }));
      useEditor.getState().setStatus(`${moving.length === 1 ? 'Node' : `${moving.length} nodes`} ${dz >= 0 ? 'up' : 'down'} ${Math.abs(dz).toFixed(2)} m`);
    };
  };
}

// ------------------------------------------------------------------ picking: a click on its deck
const HITS: ReturnType<BridgeSet['index']['at']> = [];
function bridgeHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const idx = set.index, x = p.x, y = -p.z;
  let best: MenuHitCandidate | null = null, bd = Infinity;
  for (const h of idx.at(x, y, 1.2, HITS)) {
    // (the deck, its rails and its girder: within its depth of the deck's top)
    const dz = h.z - p.y;
    if (dz < -1.5 || dz > 3) continue;
    if (Math.abs(dz) >= bd) continue;
    bd = Math.abs(dz);
    best = { entityId: `brp:${idx.lines[h.b]!.id}`, kind: 'bridgepath', subject: null, specificity: MENU_HIT.BODY + 2, distance: probe.ray.origin.distanceTo(p) };
  }
  return best;
}

// ------------------------------------------------------------------ merged: end to end into one
/** a bridge's nodes as world.json keeps them, its walls renamed for the bridge they go into, turned to run the other way
 *  when `back` (its left its right: the stretches' own settings go with them) */
function nodesFor(d: BridgeDef, back: boolean, tag: string): { nodes: BridgeNode[]; walls: WallDef[]; rails: RailDef[] } {
  const walls = (d.walls ?? []).map((w) => ({ ...WALL_DEFAULTS, ...w, id: `${tag}${w.id}`, ...(back ? { left: w.right ?? WALL_DEFAULTS.right, right: w.left ?? WALL_DEFAULTS.left } : {}) }));
  const rails = (d.rails ?? []).map((r) => ({ ...RAIL_DEFAULTS, ...r, id: `${tag}${r.id}` }));
  const st = settingsOf(d);
  const own = (n: BridgeNode): BridgeNode => {
    const o: BridgeNode = { ...n };
    if (o.rl) o.rl = `${tag}${o.rl}`;
    if (o.rr) o.rr = `${tag}${o.rr}`;
    if (o.wall) o.wall = `${tag}${o.wall}`;
    // (an older record's fill: a wall of the bridge's look)
    else if (o.fill) { const id = `${tag}f`; if (!walls.some((w) => w.id === id)) walls.push({ id, ...(wallOf(d, st, n) ?? WALL_DEFAULTS) }); o.wall = id; }
    delete o.fill;
    return o;
  };
  if (!back) return { nodes: d.nodes.map(own), walls, rails };
  const N = d.nodes.map(own), n = N.length;
  const nodes = N.map((_, i) => {
    const src = N[n - 1 - i], run = N[n - 2 - i];
    const o: BridgeNode = { x: src.x, y: src.y, z: src.z };
    if (src.z0 !== undefined) o.z0 = src.z0;
    if (src.pier) o.pier = src.pier;
    if (run) { if (run.wall) o.wall = run.wall; if (run.rr) o.rl = run.rr; if (run.rl) o.rr = run.rl; if (run.noR) o.noL = true; if (run.noL) o.noR = true; }
    return o;
  });
  return { nodes, walls, rails };
}

/** bridges that meet end to end (or nearly) merged into one, as the first picked is, its nodes theirs (Kobina, 12 Nov
 *  2026: "can't select multiple paths for merging"): ends within a metre one node, farther ones joined straight */
function planMerge(sources: readonly EntityBase[]): MergePlan {
  const bs = sources.filter(isBridgePath);
  if (bs.length < 2) return { ok: false, reason: 'Pick two or more bridges (Ctrl/⌘-click) to merge them.' };
  const defs = bs.map(recOf);
  // (each node of each bridge, as it goes into the line: its bridge and number there, for the bus stops at it)
  const origin = new Map<BridgeNode, [number, number]>();
  const tagged = (k: number, part: ReturnType<typeof nodesFor>, back: boolean) => {
    part.nodes.forEach((nd, i) => origin.set(nd, [k, back ? part.nodes.length - 1 - i : i]));
    return part;
  };
  let chain: { nodes: BridgeNode[]; walls: WallDef[] } = tagged(0, nodesFor(defs[0], false, ''), false);
  const walls = [...chain.walls], rails = [...nodesFor(defs[0], false, '').rails], ways = [...(defs[0].ways ?? [])];
  const left = defs.slice(1).map((d, i) => ({ d, tag: `m${i + 1}` }));
  let joinedM = 0;
  const nodesForBack = new Map<number, boolean>();
  while (left.length) {
    const head = chain.nodes[0], tail = chain.nodes[chain.nodes.length - 1];
    // (a line runs on from the chain's end: the way it leaves the end, across the gap, and the way it goes on from its
    // own end all within 50 degrees of each other; two decks side by side are not one bridge)
    const dirOf = (p: BridgeNode, q: BridgeNode) => { const l = Math.hypot(q.x - p.x, q.y - p.y) || 1; return [(q.x - p.x) / l, (q.y - p.y) / l]; };
    const runsOn = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] > Math.cos((50 * Math.PI) / 180);
    const cn = chain.nodes, outT = dirOf(cn[cn.length - 2], tail), outH = dirOf(cn[1], head);
    let pick = -1, at: 'tail' | 'head' = 'tail', back = false, dist = Infinity;
    left.forEach(({ d }, k) => {
      const N = d.nodes, a = N[0], b = N[N.length - 1], inA = dirOf(a, N[1]), inB = dirOf(b, N[N.length - 2]);
      for (const [p, w, r, into] of [[a, 'tail', false, inA], [b, 'tail', true, inB], [b, 'head', false, inB], [a, 'head', true, inA]] as const) {
        const o = w === 'tail' ? tail : head, out = w === 'tail' ? outT : outH, dd = Math.hypot(p.x - o.x, p.y - o.y);
        if (dd >= dist || !runsOn(out, into)) continue;
        if (dd > 1 && !runsOn(out, dirOf(o, p))) continue;
        dist = dd; pick = k; at = w; back = r;
      }
    });
    if (pick < 0 || dist > 60) return { ok: false, reason: pick < 0 ? 'These bridges do not run on from each other end to end (side by side, or meeting at an angle): they cannot be one bridge.' : `These bridges do not meet end to end (the nearest ends are ${Math.round(dist)} m apart).` };
    const { d, tag } = left.splice(pick, 1)[0];
    nodesForBack.set(defs.indexOf(d), back);
    const part = tagged(defs.indexOf(d), nodesFor(d, back, tag), back);
    walls.push(...part.walls);
    rails.push(...part.rails);
    for (const w of d.ways ?? []) if (!ways.includes(w)) ways.push(w);
    if (at === 'tail') {
      const end = chain.nodes[chain.nodes.length - 1], first = part.nodes[0];
      if (dist < 1) { end.z = +((end.z + first.z) / 2).toFixed(3); chain = { nodes: [...chain.nodes, ...part.nodes.slice(1)], walls }; }
      else { joinedM += dist; chain = { nodes: [...chain.nodes, ...part.nodes], walls }; }
    } else {
      const start = chain.nodes[0], last = part.nodes[part.nodes.length - 1];
      if (dist < 1) { start.z = +((start.z + last.z) / 2).toFixed(3); chain = { nodes: [...part.nodes.slice(0, -1), ...chain.nodes], walls }; }
      else { joinedM += dist; chain = { nodes: [...part.nodes, ...chain.nodes], walls }; }
    }
  }
  // (its walls numbered again in order along it: Wall 1, Wall 2, ...)
  const used = wallsUsed(chain.nodes, walls), order: string[] = [];
  for (const n of chain.nodes.slice(0, -1)) if (n.wall && !order.includes(n.wall)) order.push(n.wall);
  const rename = new Map(order.map((id, k) => [id, `w${k + 1}`]));
  // (and its rails: Rail 1, Rail 2, ...)
  const rUsed = railsUsed(chain.nodes, rails), rOrder: string[] = [];
  for (const n of chain.nodes.slice(0, -1)) for (const id of [n.rl, n.rr]) if (id && !rOrder.includes(id)) rOrder.push(id);
  const rRename = new Map(rOrder.map((id, k) => [id, `r${k + 1}`]));
  const nodes = chain.nodes.map((n) => {
    const o = { ...n };
    if (o.wall) o.wall = rename.get(o.wall) ?? o.wall;
    if (o.rl) o.rl = rRename.get(o.rl) ?? o.rl;
    if (o.rr) o.rr = rRename.get(o.rr) ?? o.rr;
    return o;
  });
  // (every bridge's bus stops, at their nodes in the line, on their sides as it runs)
  const busStops: { node: number; side: number }[] = [];
  chain.nodes.forEach((nd, i) => {
    const [k, at] = origin.get(nd) ?? [-1, -1];
    if (k < 0) return;
    const turned = nodesForBack.get(k) ?? false;
    for (const b of ((defs[k].road?.furniture?.busStops as { node: number; side: number }[] | undefined) ?? [])) {
      if (b.node === at && !busStops.some((x) => x.node === i && x.side === (turned ? -b.side : b.side))) busStops.push({ node: i, side: turned ? -b.side : b.side });
    }
  });
  const home = defs[0], road = home.road ? { ...home.road, furniture: { ...(home.road.furniture ?? {}), busStops } } : home.road;
  const merged = bridgeEntity({ ...home, nodes, road, walls: used.map((w) => ({ ...w, id: rename.get(w.id) ?? w.id })),
    rails: rUsed.map((r) => ({ ...r, id: rRename.get(r.id) ?? r.id })), ...(ways.length ? { ways } : {}) }, bs[0].id);
  return {
    ok: true, merged, adopted: [], consumedIds: bs.slice(1).map((e) => e.id),
    summary: `Merge ${bs.length} bridges into one${joinedM > 0 ? ` (${joinedM.toFixed(1)} m joined)` : ''}`,
  };
}

// a bridge is a path (src/editor/pathKind.ts): its nodes on its deck, dragged along their level (Ctrl/⌘ and a drag raises
// or lowers them: Kobina, 12 Nov 2026), added and taken out, each keeping its own height and settings; bridges merged end
// to end their own way (planMerge: their nodes' heights, walls and rails carried); drawn with Draw Bridge; turned round
// (its left its right, rails and walls with it)
export const bridgePath = definePath({
  kind: 'bridgepath', noun: ['bridge', 'bridges'],
  is: isBridgePath,
  pts: rowPts,
  set: (e, q) => setBridgePts(e.id)(q),
  closed: false,
  merge: { plan: (sources) => planMerge(sources) },
  flip: { label: () => 'Turn round', run: (e) => { void import('../panels/bridgePath').then((m) => m.turnRound(e)); } },
  draw: { tool: 'bridge.draw', done: drawBridge },
  heightAt(e) {
    const t = stationsOfRow(e);
    return t ? (x, y) => zNear(t, x, y) + 0.3 : null;
  },
  raise: (e) => raise(e),
  // (a click on its deck: within its half width of its line)
  bodyReach: (e) => { const { eL, eR } = extentsOf(recOf(e)); return Math.max(eL, eR) + 0.5; },
  duplicable: () => true,
  off: {
    parts: 'a deck is one run of road: two bridges are two rows, and Merge joins them',
  },
});

export function bridgePathsModule(): AccraModule {
  return {
    id: 'bridgepaths',
    title: 'Bridges',
    kind: 'bridgepath',
    seed() {
      void loadBaked();
      recs.clear();
      recKey.clear();
      apart.clear();
      const saved = host().worldEdits.data.bridges ?? [];
      set = new BridgeSet();
      set.update(saved);
      // (what the workers were given at load)
      sent = new Map();
      if (!following) { following = true; host().cityEdits.onChange(roadsChanged); }
      for (const r of saved) {
        const key = stable(r), box = boxFor(r), c = carriedRec(r);
        recs.set(r.id, r);
        recKey.set(r.id, key);
        if (box) sent.set(r.id, { json: c === r ? key : stable(c), box, carried: c !== r });
      }
      return [entity({ id: GROUP, name: 'Bridges', kind: 'group', data: { undeletable: true } }), ...saved.map((d) => bridgeEntity(d))];
    },
    apply(e) {
      if (!isBridgePath(e)) return;
      // (compared with its keys in order: the file's records are written in another order than recOf's, and a bridge
      // that only looks different would be built apart from the roads for nothing; every bridge did at load)
      const r = recOf(e), key = stable(r);
      if (recKey.get(r.id) !== key) { recs.set(r.id, r); recKey.set(r.id, key); changed(r.id, r); }
    },
    removed(e) {
      if (!isBridgePath(e) || teardown.on) return;
      recs.delete(pidOf(e));
      recKey.delete(pidOf(e));
      changed(pidOf(e), null);
    },
    ...bridgePath.hooks,
    bounds(e, out) {
      if (!isBridgePath(e)) return false;
      const t = stationsOfRow(e);
      if (!t) return false;
      const { eL, eR } = extentsOf(recOf(e)), b = boxOf(t, Math.max(eL, eR) + 1);
      let z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < t.n; i++) { z0 = Math.min(z0, t.z[i] - 2.5); z1 = Math.max(z1, t.z[i] + 1.5); }
      out.min.set(b[0], z0, -b[3]);
      out.max.set(b[2], z1, -b[1]);
      return true;
    },
    save() {
      const list = [...recs.values()], d = host().worldEdits.data;
      if (list.length) d.bridges = list; else delete d.bridges;
    },
    saved(to) {
      // a bridge drawn (or changed) in the editor lifts the city road along it in the roads stage (pipeline
      // bridgepaths.py): the dev server bakes it in the background, as the road edits are
      if (to !== 'file' || !bridgesOwed([...recs.values()])) return '';
      void startBake();
      return '; the roads the drawn bridges carry are being lifted onto them (the roads stage, a few minutes): cars use them when it is done';
    },
    contextMenu: { hitTest: bridgeHit, provider: () => null },
  };
}

/** a bridge's numbers for its Properties: length, nodes, steepest climb, how high it gets over the ground */
export function bridgeFacts(e: EntityBase): { length: number; nodes: number; steepest: number; high: number } {
  const t = stationsOfRow(e);
  if (!t) return { length: 0, nodes: 0, steepest: 0, high: 0 };
  let high = 0;
  const g = host().terrain;
  for (let i = 0; i < t.n; i += 4) high = Math.max(high, t.z[i] - g.heightAt(t.x[i], t.y[i]));
  return { length: t.s[t.n - 1], nodes: (e.data.local as Pt[]).length, steepest: steepest(t), high };
}
