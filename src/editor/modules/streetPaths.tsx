// The street paths vehicles and people follow (Kobina, 9 Dec 2026: "the paths cars and people follow to drive and walk
// in traffic and signals are invisible to me hence I can't also edit them manually when I want to"). The street life's
// lane graph (pipeline traffic.py -> traffic.bin, run by wasm/accra-sim) drawn over the city near the camera while the
// editor is open, each layer switched on in Debug ▸ Street paths (all off until then: they are tools to find and correct
// what the street life does wrong, not something to look at all the time):
//   - Lanes vehicles drive: each lane's own line, where its vehicles' middles run (as the simulation places them: Sim
//     pose, lane_at), chevrons in its way (cyan; edited: orange);
//   - Turns through junctions: the curve a vehicle takes from each way in to each way out (pale blue; not allowed: red,
//     dotted), a ring at each junction of three roads or more;
//   - Where people walk: each side's band, the nearest and farthest walkers keep from the road's middle (green);
//   - Where people cross: across each road at a junction's corners (dashed), the marked crossings (two lines), and where
//     a few cross anywhere (dotted), each white, red where nobody may;
//   - stop lines (as their lights are now) and walking spots with their links (magenta).
// Lines are on the road, hidden by what stands in front of them, with a faint copy seen through (Kobina: "drawing lines
// behind buildings ... is not bad but make them feinter"). The simulation answers what is near (src/traffic/simPaths.ts
// near, wasm/accra-sim pathgeom.rs) about once a second, only the layers switched on.
//
// A click picks what it is on, a row under Street paths (an edit is kept only for what differs from the city):
//   - a lane: its nodes move its line (vehicles in it follow the new line; their turns at its ends follow too); Properties
//     reaches its section, whose middle line, lanes, width, sidewalks and lights are set there;
//   - a turn: allowed or not; a junction's ring: every turn through it, each allowed or not;
//   - a walking band's edge: dragged across, the band is wider or narrower (walkers off the road where they walked in
//     it); Properties sets it in metres;
//   - a crossing: whether people cross there (a marked one moved or taken out).
// Draw Street Path and Draw Walking Path lay new sections (an end on a junction joins it, on a road joins it there);
// Draw Walking Spots lays spots people go to, linked one to the next. Each change is laid over the city's lane graph in
// the simulation's worker (wasm/accra-sim edits.rs), the street emptied and filled again: no bake, no reload. Saved in
// world.json `paths` (src/traffic/pathEdits.ts).
//
// Cost: the editor only (nothing of it exists in play, and with every layer off nothing is asked or drawn). A look round
// is one message a second and its lines written into buffers made once (measured in docs/worklog/street-paths-session.md).
import * as THREE from 'three';
import { useEffect, useState } from 'react';
import { Toggle } from '@sculptor/ui/controls';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, teardown, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { addDrawTool } from '../drawKinds';
import { definePath } from '../pathKind';
import { host } from '../host';
import { pickPoint } from '../pick';
import { FatLine } from '../fatLine';
import { keepShown } from '../shown';
import { addDebugSection } from '../extensions';
import { simPaths } from '../../traffic/simPaths';
import {
  G, isEmptyPaths, type NearCross, type NearLane, type NearNode, type NearPaths, type NearSection, type NearTurn, type NearWalk,
  type PathAdded, type PathEdgeEdit, type PathEdits, type PathKey, type PathLaneEdit, type PathLink, type PathNodeEdit,
  type PathSpot, type PathTurnEdit,
} from '../../traffic/pathEdits';
import { button, buttons, check, group, note, row, section, select, slider, type Items } from '../ui/panel/items';

const GROUP = 'g:streetpaths';
const isPath = (e: EntityBase) => e.kind === 'streetpath';
const isNode = (e: EntityBase) => e.kind === 'streetnode';
const isSpot = (e: EntityBase) => e.kind === 'streetspot';
const isLane = (e: EntityBase) => e.kind === 'streetlane';
const isTurn = (e: EntityBase) => e.kind === 'streetturn';
const isWalk = (e: EntityBase) => e.kind === 'streetwalk';
const isCross = (e: EntityBase) => e.kind === 'streetcross';
const KINDS: EntityBase['kind'][] = ['streetpath', 'streetnode', 'streetspot', 'streetlane', 'streetturn', 'streetwalk', 'streetcross'];
const isOurs = (e: EntityBase) => KINDS.includes(e.kind);

/** the classes a section may have (pipeline roads.py CLS), as Properties names them */
export const PATH_CLASSES = ['Motorway', 'Trunk', 'Primary', 'Secondary', 'Tertiary', 'Motorway link', 'Trunk link', 'Primary link',
  'Secondary link', 'Tertiary link', 'Unclassified', 'Residential', 'Living street', 'Service'] as const;
export const SPOT_KINDS = ['Grass', 'Beach', 'Market or bus station', 'School, church or car park yard', 'Home compound yard'] as const;

/** how far round the camera the paths are drawn (m), and at most how many sections */
const RADIUS = 320, MAX_SECTIONS = 1800;
/** the ground as the terrain draws it, laid flat under the roads (TerrainSampler.drawnAt: what the simulation's
 *  vehicles and walkers stand on, sim.worker.ts MeshGround); the bare sampler's heightAt is off it under a road's bed */
const groundAt = (x: number, y: number): number => host().terrain.drawnAt(x, y);

/** the drawn lines' lift over the road (m): on it, as a picked line's nodes are (Kobina: the lines "hanging in the sky") */
const LIFT = 0.05;
const keyId = (k: PathKey) => `spath:${keyStr(k)}`;
const sameKey = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.06);
const near2 = (a: readonly number[], b: readonly number[], d = 0.02) => Math.abs(a[0] - b[0]) < d && Math.abs(a[1] - b[1]) < d;

// ------------------------------------------------------------------ what the simulation says is near
let near: NearPaths | null = null;
let nearAt = { x: NaN, y: NaN, t: 0 };
let asking = false;
/** the drawn sections in the order last sent (a section's `origin` is its place here) */
let addedOrder: string[] = [];

// ------------------------------------------------------------------ rows
/** the edit fields a section's row keeps (everything but its key) */
type EdgeFields = Omit<PathEdgeEdit, 'k' | 'mid'> & { mid?: [number, number][] };

interface PathData {
  /** a section of the city's (or a piece of one a drawn section split): its key */
  key?: PathKey;
  /** a drawn one: its id in `paths.added` */
  drawn?: string;
  /** its line now (m, east and north), its first end to its last, and its heights (NaN: on the ground) */
  pts: Pt[];
  z?: number[];
  /** the junctions at its ends: where they were (their keys), its first end's then its last's */
  nk?: [Pt, Pt] | null;
  /** what the simulation has for it now */
  cur?: { lf: number; lb: number; cls: number; hw: number; swl: number; swr: number; nowalk: number; sig: [number, number]; stop: [number, number]; len: number; cross: number[]; light: [number, number]; e: number };
  /** the edit (a city section's: only what differs) */
  ed: EdgeFields;
  /** a drawn one's own settings */
  add?: Omit<PathAdded, 'id' | 'pts'>;
}
const dataOf = (e: EntityBase) => e.data as unknown as PathData;
const ptsOf = (e: EntityBase): Pt[] => (dataOf(e).pts ?? []).map(([x, y]) => [x, y] as Pt);

function curOf(s: NearSection): NonNullable<PathData['cur']> {
  return { lf: s.lf, lb: s.lb, cls: s.cls, hw: s.hw, swl: s.swl, swr: s.swr, nowalk: s.nowalk, sig: s.sig, stop: s.stop, len: s.len, cross: s.cross, light: s.light, e: s.e };
}
const linePts = (s: NearSection): Pt[] => { const out: Pt[] = []; for (let i = 0; i < s.pts.length; i += 3) out.push([+s.pts[i].toFixed(2), +s.pts[i + 1].toFixed(2)]); return out; };
const lineZ = (s: NearSection): number[] => { const out: number[] = []; for (let i = 2; i < s.pts.length; i += 3) out.push(s.pts[i]); return out; };
function nodeKeys(s: NearSection): [Pt, Pt] | null {
  const a = near?.nodes.find((n) => n.n === s.a), b = near?.nodes.find((n) => n.n === s.b);
  return a && b ? [[a.kx, a.ky], [b.kx, b.ky]] : null;
}

function placeOf(q: readonly Pt[]): [number, number, number] {
  if (!q.length) return [0, 0, 0];
  const [x, y] = q[Math.floor(q.length / 2)];
  return [x, groundAt(x, y), -y];
}

/** a row for a section of the city's (or a piece), as the simulation has it now */
function sectionRow(s: NearSection, ed: EdgeFields = {}): EntityBase {
  const pts = linePts(s);
  return entity({
    id: keyId(s.key), name: `${PATH_CLASSES[s.cls] ?? 'Path'} section`, kind: 'streetpath', parentId: GROUP, position: placeOf(pts),
    data: { key: s.key, pts, z: lineZ(s), nk: nodeKeys(s), cur: curOf(s), ed } as unknown as Record<string, unknown>,
  });
}

const ADD_DEFAULT: Omit<PathAdded, 'id' | 'pts'> = { lf: 1, lb: 1, cls: 11, hw: 3, swl: 0, swr: 0 };
const WALK_DEFAULT: Omit<PathAdded, 'id' | 'pts'> = { lf: 0, lb: 0, cls: 12, hw: 1.2, swl: 0, swr: 0 };

function drawnRow(id: string, pts: Pt[], add: Omit<PathAdded, 'id' | 'pts'>, name?: string): EntityBase {
  return entity({
    id: `dpath:${id}`, name: name ?? (add.lf + add.lb > 0 ? 'Drawn street path' : 'Drawn walking path'), kind: 'streetpath', parentId: GROUP,
    position: placeOf(pts), data: { drawn: id, pts, add, ed: {} } as unknown as Record<string, unknown>,
  });
}

function nodeRow(k: Pt, at: Pt): EntityBase {
  return entity({
    id: `snode:${k[0].toFixed(1)},${k[1].toFixed(1)}`, name: 'Junction', kind: 'streetnode', parentId: GROUP,
    position: [at[0], groundAt(at[0], at[1]), -at[1]], data: { k },
  });
}

/** a walking spot's row: where it was (none: placed in the editor), its kind (-1: as it is) and the kind it had when
 *  picked (none: not known, so it is written), taken out, the links added from it and taken away */
interface SpotData { k?: Pt; kind: number; kind0?: number; gone?: boolean; links?: Pt[]; unlinks?: Pt[] }
const spotOf = (e: EntityBase) => e.data as unknown as SpotData;
const spotAt = (e: EntityBase): Pt => [+e.position[0].toFixed(2), +(-e.position[2]).toFixed(2)];
function spotRow(id: string, at: Pt, d: SpotData): EntityBase {
  return entity({
    id, name: d.k ? `${SPOT_KINDS[d.kind] ?? 'Walking'} spot` : 'Walking spot', kind: 'streetspot', parentId: GROUP,
    position: [at[0], groundAt(at[0], at[1]), -at[1]], data: d as unknown as Record<string, unknown>,
  });
}

// ---- the lanes, turns, walking bands and crossings picked
const r2 = (v: number) => +v.toFixed(2);
const xyOf = (p: Float32Array): Pt[] => { const out: Pt[] = []; for (let i = 0; i + 2 < p.length; i += 3) out.push([r2(p[i]), r2(p[i + 1])]); return out; };
const zOf = (p: Float32Array): number[] => { const out: number[] = []; for (let i = 2; i < p.length; i += 3) out.push(+p[i].toFixed(3)); return out; };
const COMPASS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];
const compass = (dx: number, dy: number) => COMPASS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
/** a line's heights at (x, y): the nearest point of `p`'s nearest segment (x y z: the simulation's own line, its
 *  profile, a deck's, a raised sidewalk's), lifted onto it; the ground as drawn where it has none. Kobina, 9 Dec 2026, a
 *  picked walking band's edge "hanging" over the dirt beside its pavement: it took each point's height from its
 *  nearest node, so on a slope it stepped up halfway between two nodes and floated (4 m over an 80 m section) */
const zAlong = (p: ArrayLike<number> | null | undefined, lift: number) => (x: number, y: number): number => {
  if (!p || p.length < 3) return groundAt(x, y) + lift;
  let bd = Infinity, bz = p[2];
  for (let i = 0; i + 5 < p.length; i += 3) {
    const ax = p[i], ay = p[i + 1], ex = p[i + 3] - ax, ey = p[i + 4] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), dx = ax + ex * t - x, dy = ay + ey * t - y, dd = dx * dx + dy * dy;
    if (dd < bd) { bd = dd; bz = p[i + 2] + (p[i + 5] - p[i + 2]) * t; }
  }
  return (bz === bz ? bz : groundAt(x, y)) + lift;
};
/** a row's nodes and their heights as one line (x y z; NaN: on the ground) */
const withZ = (pts: readonly Pt[], z: readonly number[] | undefined): Float32Array => {
  const out = new Float32Array(pts.length * 3);
  pts.forEach(([x, y], i) => { out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z?.[i] ?? NaN; });
  return out;
};

/** a lane: its section (its key), its way (0 along the section as it runs now, 1 back) and lane (0 the innermost), its
 *  nodes (the simulation's, or the edited ones when `ed`) and their heights */
interface LaneData { key: PathKey; d: number; lane: number; pts: Pt[]; z?: number[]; ed?: boolean }
/** one edge of a side's walking band (0 left, 1 right; edge 0 the nearer the road's middle): the band [nearest,
 *  farthest] now, its nodes as the simulation drew them at `band0`, and each node's way out from the road's middle (its
 *  nodes now are those moved across by the change in its edge) */
interface WalkData { key: PathKey; side: number; edge: number; pts: Pt[]; z?: number[]; band: [number, number]; band0: [number, number]; pts0: Pt[]; nrm: Pt[] }
/** a turn from section a's way into section b's, not allowed when `off`; where it is and how it turns */
interface TurnData { a: PathKey; ad: number; b: PathKey; bd: number; off?: boolean; at?: Pt; how?: string }
/** a crossing of a section: at a junction corner (which: its end there), marked (which: its index) or anywhere */
interface CrossData { key: PathKey; kind: number; which: number; at: Pt }
const dataOf2 = <T,>(e: EntityBase) => e.data as unknown as T;

/** a turn's words: left, right, straight on or back, from the way it comes in to the way it goes out */
function turnHow(p: Float32Array): string {
  const n = p.length / 3;
  if (n < 2) return 'through';
  const ix = p[3] - p[0], iy = p[4] - p[1], ox = p[(n - 1) * 3] - p[(n - 2) * 3], oy = p[(n - 1) * 3 + 1] - p[(n - 2) * 3 + 1];
  const deg = (Math.atan2(ix * oy - iy * ox, ix * ox + iy * oy) * 180) / Math.PI;
  const how = Math.abs(deg) < 25 ? 'straight on' : Math.abs(deg) > 155 ? 'back (U-turn)' : deg > 0 ? 'left' : 'right';
  const a = compass(ix, iy), b = compass(ox, oy);
  return a === b ? `${how}, heading ${a}` : `${how}, heading ${a} then ${b}`;
}
/** each node's way out from the road's middle on that side (left: left of the section's way) */
function normalsOf(p: Float32Array, side: number): Pt[] {
  const q = xyOf(p), sg = side === 0 ? 1 : -1;
  return q.map((_, i) => {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [+((-dy / l) * sg).toFixed(4), +((dx / l) * sg).toFixed(4)] as Pt;
  });
}

function laneRow(l: NearLane, s: NearSection): EntityBase {
  const pts = xyOf(l.nodes), n = l.d === 0 ? s.lf : s.lb, line = l.line, k = line.length / 3 - 1;
  const head = k > 0 ? compass(line[k * 3] - line[0], line[k * 3 + 1] - line[1]) : '';
  return entity({
    id: laneId(s.key, l.d, l.lane), name: `Lane ${l.lane + 1} of ${n}, heading ${head}`, kind: 'streetlane', parentId: GROUP, position: placeOf(pts),
    data: { key: s.key, d: l.d, lane: l.lane, pts, z: zOf(l.nodes), ...(l.edited ? { ed: true } : {}) } satisfies LaneData as unknown as Record<string, unknown>,
  });
}

function walkRow(w: NearWalk, s: NearSection, edge: number): EntityBase {
  const pts = xyOf(w.nodes[edge]), band: [number, number] = [r2(w.lo), r2(w.hi)];
  return entity({
    id: walkId(s.key, w.side, edge), name: `Walking band ${w.side ? 'right' : 'left'} of the road, its ${edge ? 'outer' : 'inner'} edge`, kind: 'streetwalk', parentId: GROUP,
    position: placeOf(pts),
    data: { key: s.key, side: w.side, edge, pts, z: zOf(w.nodes[edge]), band, band0: band, pts0: pts, nrm: normalsOf(w.nodes[0], w.side) } satisfies WalkData as unknown as Record<string, unknown>,
  });
}

function turnRow(t: NearTurn, a: NearSection, b: NearSection): EntityBase {
  const m = Math.floor(t.line.length / 6) * 3, at: Pt = [r2(t.line[m]), r2(t.line[m + 1])], how = turnHow(t.line);
  return entity({
    id: turnId(a.key, t.d, b.key, t.d2), name: `Turn ${how}`, kind: 'streetturn', parentId: GROUP, position: [at[0], t.line[m + 2], -at[1]],
    data: { a: a.key, ad: t.d, b: b.key, bd: t.d2, at, how, ...(t.off ? { off: true } : {}) } satisfies TurnData as unknown as Record<string, unknown>,
  });
}

function crossRow(c: NearCross, s: NearSection): EntityBase {
  const at: Pt = [r2((c.a[0] + c.b[0]) / 2), r2((c.a[1] + c.b[1]) / 2)];
  return entity({
    id: crossId(s.key, c.kind, c.which),
    name: c.kind === 0 ? 'Crossing at a junction\'s corner' : c.kind === 1 ? 'Marked crossing' : 'Crossing anywhere along a road',
    kind: 'streetcross', parentId: GROUP, position: [at[0], groundAt(at[0], at[1]), -at[1]],
    data: { key: s.key, kind: c.kind, which: c.which, at } satisfies CrossData as unknown as Record<string, unknown>,
  });
}

/** a section's row id (a drawn one's by its place in what was sent) */
const secRowId = (s: NearSection): string => (s.origin >= 0 ? addedOrder[s.origin] ?? keyId(s.key) : keyId(s.key));
/** a section row's edit (a drawn one's settings) */
const edOf = (e: EntityBase): EdgeFields => { const d = dataOf(e); return ((d.drawn ? d.add : d.ed) ?? {}) as EdgeFields; };
/** the section a key names as the simulation has it now */
const nearSection = (key: readonly number[]): NearSection | undefined => near?.sections.find((q) => sameKey(q.key, key));
/** a row's own line in the answer in hand (x y z, every 2 m: where the simulation has it), found by its section's key */
const lineOf = (key: readonly number[], f: (s: NearSection) => Float32Array | undefined): Float32Array | null => {
  const sec = nearSection(key);
  return (sec && f(sec)) || null;
};
/** a section's row, made from what the simulation has when it has none yet (put in the store) */
function sectionRowOf(key: PathKey): EntityBase | null {
  const st = useEditor.getState(), s = nearSection(key), id = s ? secRowId(s) : keyId(key);
  if (st.entities[id]) return st.entities[id];
  if (!s) return null;
  const row = sectionRow(s);
  useEditor.setState((x) => ({ entities: { ...x.entities, [row.id]: row } }));
  keepShown([row]);
  return row;
}
/** a change to a section from one of its lanes, bands or crossings: one history step, its row made if need be */
function withSection(key: PathKey, label: string | undefined, f: (row: EntityBase) => void): void {
  if (label) useEditor.getState().pushHistory(label);
  const row = sectionRowOf(key);
  if (row) f(row);
}
/** pick a section by its key (from a lane's, band's or crossing's Properties) */
function pickSection(key: PathKey): void {
  const row = sectionRowOf(key);
  if (row) useEditor.setState({ selectedIds: [row.id] });
}

// ------------------------------------------------------------------ rows into the saved edits and the simulation
/** sections taken out with Delete (their rows gone): by row id */
const takenOut = new Map<string, PathEdgeEdit>();

function edgeEdit(e: EntityBase): PathEdgeEdit | null {
  const d = dataOf(e);
  if (!d.key) return null;
  const out: PathEdgeEdit = { k: d.key.map((v) => +v.toFixed(2)) as PathKey };
  for (const [k, v] of Object.entries(d.ed ?? {})) if (v !== undefined) (out as unknown as Record<string, unknown>)[k] = v;
  if (!e.visible) out.off = true;
  return Object.keys(out).length > 1 ? out : null;
}

/** every row of ours into world.json `paths`, and to the simulation (it waits a moment for the next change) */
function compose(now = false): void {
  const all = Object.values(useEditor.getState().entities);
  const edges: PathEdgeEdit[] = [], nodes: PathNodeEdit[] = [], added: PathAdded[] = [], spots: PathSpot[] = [], links: PathLink[] = [];
  const lanes: PathLaneEdit[] = [], turns: PathTurnEdit[] = [];
  const order: string[] = [];
  for (const e of all.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (isPath(e)) {
      const d = dataOf(e);
      if (d.drawn) {
        if (!e.visible || d.pts.length < 2) continue;
        const a = d.add ?? ADD_DEFAULT;
        added.push({ id: d.drawn, ...a, pts: d.pts.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)] as [number, number]), ...(e.name.startsWith('Drawn ') ? {} : { name: e.name }) } as PathAdded);
        order.push(e.id);
      } else { const r = edgeEdit(e); if (r) edges.push(r); }
    } else if (isNode(e)) {
      // (a junction picked and not moved is no edit)
      const k = e.data.k as Pt, x = +e.position[0].toFixed(2), y = +(-e.position[2]).toFixed(2);
      if (!near2(k, [x, y], 0.05)) nodes.push({ k: [k[0], k[1]], x, y });
    } else if (isLane(e)) {
      const d = dataOf2<LaneData>(e);
      if (d.ed && d.pts.length && e.visible) lanes.push({ k: d.key.map(r2) as PathKey, d: d.d, lane: d.lane, pts: d.pts.map(([x, y]) => [r2(x), r2(y)] as [number, number]) });
    } else if (isTurn(e)) {
      const d = dataOf2<TurnData>(e);
      if (d.off) turns.push({ a: d.a.map(r2) as PathKey, ad: d.ad, b: d.b.map(r2) as PathKey, bd: d.bd });
    } else if (isSpot(e)) {
      const d = spotOf(e), at = spotAt(e);
      const moved = !d.k || !near2(d.k, at), kindSet = d.kind >= 0 && d.kind !== d.kind0;
      if (!d.k || moved || d.gone || !e.visible || kindSet) {
        spots.push({ ...(d.k ? { k: [d.k[0], d.k[1]] as [number, number] } : {}), x: at[0], y: at[1], ...(d.kind >= 0 ? { kind: d.kind } : {}), ...(d.gone || !e.visible ? { gone: true } : {}) });
      }
      for (const b of d.links ?? []) links.push({ a: [at[0], at[1]], b: [b[0], b[1]] });
      for (const b of d.unlinks ?? []) links.push({ a: [at[0], at[1]], b: [b[0], b[1]], gone: true });
    }
  }
  for (const r of takenOut.values()) edges.push(r);
  const p: PathEdits = {};
  if (edges.length) p.edges = edges;
  if (nodes.length) p.nodes = nodes;
  if (added.length) p.added = added;
  if (spots.length) p.spots = spots;
  if (links.length) p.links = links;
  if (lanes.length) p.lanes = lanes;
  if (turns.length) p.turns = turns;
  const w = host().worldEdits;
  w.set('paths', isEmptyPaths(p) ? undefined : p);
  addedOrder = order;
  simPaths.set(w.data.paths, now);
}

// ------------------------------------------------------------------ the layers (Debug ▸ Street paths)
// Kobina, 9 Dec 2026: "it does not make sense to see those line always as they're, to a large extent, debug + correction
// tools. add a toogle for each in the debug menu". Each layer is its own switch, all off until switched on (kept per
// browser); the Street paths eye in Entities still hides them all. A layer off is not asked of the simulation.
export const PATH_LAYERS = [
  { id: 'lanes', label: 'Lanes vehicles drive', mask: G.lanes },
  { id: 'turns', label: 'Turns through junctions', mask: G.turns },
  { id: 'walks', label: 'Where people walk', mask: G.walks },
  { id: 'cross', label: 'Where people cross', mask: G.cross },
  { id: 'any', label: 'Where a few cross anywhere', mask: G.any },
  { id: 'stops', label: 'Stop lines (as their lights are)', mask: G.lanes },
  { id: 'spots', label: 'Walking spots and their links', mask: 0 },
] as const;
type LayerId = (typeof PATH_LAYERS)[number]['id'];
const LAYER_KEY = 'accra.streetPaths.layers';
const layers: Record<LayerId, boolean> = (() => {
  const out = Object.fromEntries(PATH_LAYERS.map((l) => [l.id, false])) as Record<LayerId, boolean>;
  try { Object.assign(out, JSON.parse(localStorage.getItem(LAYER_KEY) ?? '{}')); } catch { /* none kept */ }
  return out;
})();
const layerListeners = new Set<() => void>();
export const pathLayer = (id: LayerId): boolean => layers[id];
export function setPathLayer(id: LayerId, on: boolean): void {
  layers[id] = on;
  try { localStorage.setItem(LAYER_KEY, JSON.stringify(layers)); } catch { /* private mode */ }
  for (const f of layerListeners) f();
  look(true);
}
const maskNow = (): number => PATH_LAYERS.reduce((m, l) => (layers[l.id] ? m | l.mask : m), 0);
const anyLayer = (): boolean => PATH_LAYERS.some((l) => layers[l.id]);

/** the switches, in the Debug drop-up */
export function StreetPathsSwitches() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); layerListeners.add(f); return () => { layerListeners.delete(f); }; }, []);
  return (
    <div className="debug-switches">
      {PATH_LAYERS.map((l) => <Toggle key={l.id} label={l.label} value={layers[l.id]} onChange={(v) => setPathLayer(l.id, v)} />)}
    </div>
  );
}

// ------------------------------------------------------------------ the overlay
const COL = {
  lane: 0x3fd0ff, turn: 0x9cc4ff, walk: 0x7dff6a, cross: 0xffffff, any: 0xd8d8d8, edited: 0xff9a2e, off: 0xff3b3b,
  red: 0xff2a2a, amber: 0xffb000, green: 0x2bff5a, spot: 0xff5cf0,
} as const;
type Col = keyof typeof COL;
/** each kind's lines twice: in the scene, hidden by what stands in front of them (buildings, decks, the ground), and
 *  faint over everything (Kobina: "drawing lines behind buildings ... is not bad but make them feinter") */
class Lines {
  constructor(readonly front: FatLine, readonly behind: FatLine) {}
  segments(p: Float32Array, n: number): void { this.front.segments(p, n); this.behind.segments(p, n); }
  set visible(v: boolean) { this.front.visible = v; this.behind.visible = v; }
}
let lines: Record<Col, Lines> | null = null;
/** what is picked (a turn, a crossing, a junction): drawn over everything in the editor's selection colour, in place of
 *  its own line. A lane or a walking band's edge picked is drawn by its nodes (src/editor/draw.ts), on the same line */
let selLine: FatLine | null = null;
const SEL = 0xffe14d;
const bufs: Partial<Record<Col | 'sel', { a: Float32Array; n: number }>> = {};
const CAP: Record<Col | 'sel', number> = { lane: 80000, turn: 40000, walk: 60000, cross: 6000, any: 6000, edited: 12000, off: 12000, red: 1500, amber: 1500, green: 1500, spot: 12000, sel: 4000 };
const WIDTH: Record<Col, number> = { lane: 2, turn: 1.5, walk: 1.5, cross: 2.5, any: 1.2, edited: 2.5, off: 2.5, red: 3.5, amber: 3.5, green: 3.5, spot: 2 };

function overlayOn(): boolean {
  const s = useEditor.getState();
  return s.editing && s.entities[GROUP]?.visible !== false && simPaths.ready && anyLayer();
}

function makeLines(): Record<Col, Lines> {
  const h = host(), out = {} as Record<Col, Lines>;
  for (const k of Object.keys(COL) as Col[]) {
    const front = new FatLine(CAP[k], COL[k], WIDTH[k], `editor_streetpaths_${k}`, { depthTest: true });
    const behind = new FatLine(CAP[k], COL[k], Math.max(1, WIDTH[k] - 0.5), `editor_streetpaths_${k}_behind`, { opacity: 0.12, halo: false, share: front, once: true });
    out[k] = new Lines(front, behind);
    h.scene.add(front.group);
    h.overlay.add(behind.group);
    // (written straight into the line's own buffer)
    bufs[k] = { a: front.points, n: 0 };
  }
  selLine = new FatLine(CAP.sel, SEL, 4, 'editor_streetpaths_sel');
  h.overlay.add(selLine.group);
  bufs.sel = { a: selLine.points, n: 0 };
  return out;
}

function hideLines(): void {
  if (lines) for (const l of Object.values(lines)) l.visible = false;
  if (selLine) selLine.visible = false;
}

/** the worker's colours, in its order (wasm/accra-sim pathlines.rs) */
const ORDER: readonly (Col | 'sel')[] = ['lane', 'turn', 'walk', 'cross', 'any', 'edited', 'off', 'red', 'amber', 'green', 'spot', 'sel'];
/** the layers shown, as the worker reads them (pathlines.rs L_*: the lanes drawn only when their own layer is on, not
 *  for the stop lines') */
const layerBits = (): number => (layers.lanes ? 1 : 0) | (layers.turns ? 2 : 0) | (layers.walks ? 4 : 0) | (layers.cross ? 8 : 0) | (layers.any ? 16 : 0) | (layers.stops ? 32 : 0) | (layers.spots ? 64 : 0);

/** what can be picked of what is drawn, as the worker gave it with the last answer: per record its kind, its place in
 *  its list in the answer, which edge, its reach (m), its points' count, its points (east, north) */
let picks: Float32Array = new Float32Array(0), nPicks = 0;

/** The worker's lines handed to the GPU as they come: one copy per colour into the line's own buffer, no loop over them
 *  here (Kobina, 9 Dec 2026: "move it to the worker"). Mode 0 brings what can be picked too; 2 the stop lines alone. */
function upload(out: Float32Array): void {
  if (!overlayOn() || out.length < 2) { hideLines(); return; }
  lines ??= makeLines();
  const nb = out[0], mode = out[1];
  let o = 2 + nb;
  for (let k = 0; k < nb; k++) {
    const col = ORDER[k], n = out[2 + k];
    if (col && (mode !== 2 || col === 'red' || col === 'amber' || col === 'green')) {
      const b = bufs[col]!, m = Math.min(n, CAP[col]);
      b.a.set(out.subarray(o, o + m * 6));
      if (col === 'sel') { selLine!.segments(b.a, m); selLine!.visible = m > 0; } else { lines[col].segments(b.a, m); lines[col].visible = m > 0; }
    }
    o += n * 6;
  }
  if (mode === 0) { nPicks = out[o] ?? 0; picks = out.subarray(o + 1); }
}

/** the rows picked, as the worker finds them among what it draws (pathlines.rs S_*: 16 numbers each, by their sections'
 *  keys) */
function selRecords(): Float32Array {
  const st = useEditor.getState(), out = new Float32Array(st.selectedIds.length * 16);
  let n = 0;
  const key = (k: readonly number[], at: number) => { for (let i = 0; i < 6; i++) out[at + i] = k[i] ?? 0; };
  for (const id of st.selectedIds) {
    const e = st.entities[id], o = n * 16;
    if (!e) continue;
    if (isLane(e)) { const d = dataOf2<LaneData>(e); out[o] = 1; key(d.key, o + 1); out[o + 7] = d.d; out[o + 8] = d.lane; }
    else if (isWalk(e)) { const d = dataOf2<WalkData>(e); out[o] = 2; key(d.key, o + 1); out[o + 7] = d.side; out[o + 8] = d.edge; }
    else if (isTurn(e)) { const d = dataOf2<TurnData>(e); out[o] = 3; key(d.a, o + 1); out[o + 7] = d.ad; key(d.b, o + 8); out[o + 14] = d.bd; }
    else if (isNode(e)) { const k = (e.data as { k: Pt }).k; out[o] = 4; out[o + 1] = k[0]; out[o + 2] = k[1]; }
    else if (isCross(e)) { const d = dataOf2<CrossData>(e); out[o] = 5; key(d.key, o + 1); out[o + 7] = d.kind; out[o + 8] = d.which; }
    else continue;
    n++;
  }
  return out.slice(0, n * 16);
}

/** a key as ids spell it (made once per key array: an answer's sections keep theirs) */
const keyMemo = new WeakMap<readonly number[], string>();
const keyStr = (k: readonly number[]): string => {
  let v = keyMemo.get(k);
  if (v === undefined) { v = k.map((x) => x.toFixed(1)).join(','); keyMemo.set(k, v); }
  return v;
};
const laneId = (k: PathKey, d: number, lane: number) => `slane:${keyStr(k)}:${d}:${lane}`;
const walkId = (k: PathKey, side: number, edge: number) => `swalk:${keyStr(k)}:${side}:${edge}`;
const turnId = (a: PathKey, ad: number, b: PathKey, bd: number) => `sturn:${keyStr(a)}:${ad}>${keyStr(b)}:${bd}`;
const crossId = (k: PathKey, kind: number, which: number) => `scross:${keyStr(k)}:${kind === 0 ? `c${which}` : kind === 1 ? `m${which}` : 'any'}`;
const nodeId = (k: Pt) => `snode:${k[0].toFixed(1)},${k[1].toFixed(1)}`;

/** rows brought into line with what the simulation now has: their lines' ends (a junction moved), heights and values.
 *  Not while a press is down (a node being dragged keeps the line the drag gives it) */
let pressed = false;
/** which kinds of our rows there are (1 sections, 2 lanes, 4 walking bands' edges), worked out again only when the rows
 *  change: with none, an answer is not read here at all */
const rowsMemo = new WeakMap<object, number>();
function ourRows(): number {
  const ents = useEditor.getState().entities;
  let m = rowsMemo.get(ents);
  if (m === undefined) {
    m = 0;
    for (const id in ents) { const k = ents[id].kind; m |= k === 'streetpath' ? 1 : k === 'streetlane' ? 2 : k === 'streetwalk' ? 4 : 0; }
    rowsMemo.set(ents, m);
  }
  return m;
}
function syncRows(): void {
  const m = ourRows();
  if (!near || pressed || !m) return;
  const s = useEditor.getState(), patch: Record<string, EntityBase> = {};
  const secs = new Map<number, NearSection>();
  if (m & 6) for (const sec of near.sections) secs.set(sec.e, sec);
  if (m & 1) for (const sec of near.sections) {
    const id = sec.origin >= 0 ? addedOrder[sec.origin] : keyId(sec.key), e = id ? s.entities[id] : undefined;
    if (!e || !isPath(e)) continue;
    const d = dataOf(e), cur = curOf(sec);
    if (d.drawn) {
      if (JSON.stringify(d.cur) !== JSON.stringify(cur)) patch[id] = { ...e, data: { ...e.data, cur } };
      continue;
    }
    const pts = linePts(sec), z = lineZ(sec), nk = nodeKeys(sec) ?? d.nk ?? null;
    if (JSON.stringify(d.cur) === JSON.stringify(cur) && JSON.stringify(d.pts) === JSON.stringify(pts) && JSON.stringify(d.nk) === JSON.stringify(nk)) continue;
    patch[id] = { ...e, position: placeOf(pts), data: { ...e.data, pts, z, cur, nk } };
  }
  // (a lane's nodes and a walking band's edges where the simulation now has them: an edited lane keeps its own)
  if (m & 2) for (const l of near.lanes) {
    const sec = secs.get(l.e), e = sec ? s.entities[laneId(sec.key, l.d, l.lane)] : undefined;
    if (!e || dataOf2<LaneData>(e).ed) continue;
    const pts = xyOf(l.nodes), z = zOf(l.nodes);
    if (JSON.stringify(dataOf2<LaneData>(e).pts) !== JSON.stringify(pts)) patch[e.id] = { ...e, position: placeOf(pts), data: { ...e.data, pts, z } };
  }
  if (m & 4) for (const w of near.walks) {
    const sec = secs.get(w.e);
    if (!sec) continue;
    const band: [number, number] = [r2(w.lo), r2(w.hi)];
    // (an answer from before the band's edit came in is not taken)
    const srow = s.entities[secRowId(sec)], want = srow ? edOf(srow).wb?.[w.side] : null;
    if (want && (Math.abs(want[0] - band[0]) > 0.011 || Math.abs(want[1] - band[1]) > 0.011)) continue;
    for (const edge of [0, 1]) {
      const e = s.entities[walkId(sec.key, w.side, edge)];
      if (!e) continue;
      const pts = xyOf(w.nodes[edge]), d = dataOf2<WalkData>(e);
      if (JSON.stringify(d.pts) !== JSON.stringify(pts) || d.band[0] !== band[0] || d.band[1] !== band[1]) {
        patch[e.id] = { ...e, position: placeOf(pts), data: { ...e.data, pts, pts0: pts, z: zOf(w.nodes[edge]), band, band0: band, nrm: normalsOf(w.nodes[0], w.side) } };
      }
    }
  }
  if (Object.keys(patch).length) useEditor.setState((st) => ({ entities: { ...st.entities, ...patch } }));
}

/** ask the simulation what is near the camera (when it moved 40 m, after an edit, and every second while the stop
 *  lines are shown, for their lights' colours) */
let shownLines = false, stopping = false, relining = false, relineAgain = false, lookAgain = false;
function look(force = false): void {
  if (!overlayOn()) { if (shownLines) { shownLines = false; hideLines(); nPicks = 0; } return; }
  shownLines = true;
  const c = host().camera.position, x = c.x, y = -c.z, t = performance.now();
  // (a layer switched or an edit applied while an answer is coming: asked again when it is in)
  if (asking) { if (force) lookAgain = true; return; }
  if (!force && Math.hypot(x - nearAt.x, y - nearAt.y) < 40) {
    if (!layers.stops || t - nearAt.t < 1000 || !near || stopping) return;
    // (the lights only, once a second: the stop lines made again in the worker from the answer it keeps)
    nearAt.t = t;
    stopping = true;
    void simPaths.lines(selRecords(), layerBits(), 2).then((r) => {
      stopping = false;
      if (!r) return;
      const t0 = performance.now();
      upload(r.lines);
      stopsMs = performance.now() - t0;
      stopsWorkerMs = r.ms;
    });
    return;
  }
  asking = true;
  void simPaths.look(x, y, RADIUS, MAX_SECTIONS, maskNow(), selRecords(), layerBits()).then((r) => {
    asking = false;
    if (lookAgain) { lookAgain = false; look(true); }
    if (!r) return;
    const t0 = performance.now();
    near = r.near;
    nearAt = { x, y, t: performance.now() };
    upload(r.lines);
    const t1 = performance.now();
    syncRows();
    const t2 = performance.now();
    drawMs = t2 - t0;
    drawParts = [t1 - t0, t2 - t1];
    workerMs = r.ms;
  });
}
/** what is picked drawn as picked: the worker's lines made again from the answer it keeps (nothing asked of the
 *  simulation); one at a time, the last pick taken */
function reline(): void {
  if (!near || !lines || !overlayOn()) return;
  if (relining) { relineAgain = true; return; }
  relining = true;
  void simPaths.lines(selRecords(), layerBits(), 1).then((r) => {
    relining = false;
    if (r) { const t0 = performance.now(); upload(r.lines); relineMs = performance.now() - t0; relineWorkerMs = r.ms; }
    if (relineAgain) { relineAgain = false; reline(); }
  });
}
/** the main thread's time with the last answer (ms: the lines handed over, the rows), the worker's for the answer and
 *  its lines, and the same for a pick and the lights (the worklog's numbers) */
let drawMs = 0, drawParts = [0, 0], stopsMs = 0, workerMs = 0, stopsWorkerMs = 0, relineMs = 0, relineWorkerMs = 0;

// ------------------------------------------------------------------ picking
const P = new THREE.Vector3();
/** how far (m, on the ground) (x, y) is from `n` points (east, north) in `p` from `at` */
function distTo(p: Float32Array, at: number, n: number, x: number, y: number): number {
  if (n === 1) return Math.hypot(p[at] - x, p[at + 1] - y);
  let d = Infinity;
  for (let i = 0; i + 1 < n; i++) {
    const j = at + 2 * i, ax = p[j], ay = p[j + 1], ex = p[j + 2] - ax, ey = p[j + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}

/** a pick's row: its id and how to make it (the answer read here, only now: pathlines.rs P_*) */
function pickOf(kind: number, i: number, sub: number): { id: string; kind: EntityBase['kind']; make: () => EntityBase } | null {
  const n = near;
  if (!n) return null;
  const secOf = (e: number) => n.sections.find((q) => q.e === e);
  if (kind === 1) { const s = n.sections[i]; return s ? { id: secRowId(s), kind: 'streetpath', make: () => sectionRow(s) } : null; }
  if (kind === 2) { const l = n.lanes[i], s = l && secOf(l.e); return l && s ? { id: laneId(s.key, l.d, l.lane), kind: 'streetlane', make: () => laneRow(l, s) } : null; }
  if (kind === 3) { const t = n.turns[i], a = t && secOf(t.e), b = t && secOf(t.e2); return t && a && b ? { id: turnId(a.key, t.d, b.key, t.d2), kind: 'streetturn', make: () => turnRow(t, a, b) } : null; }
  if (kind === 4) { const q = n.nodes[i]; return q ? { id: nodeId([q.kx, q.ky]), kind: 'streetnode', make: () => nodeRow([q.kx, q.ky], [q.x, q.y]) } : null; }
  if (kind === 5) { const w = n.walks[i], s = w && secOf(w.e); return w && s ? { id: walkId(s.key, w.side, sub), kind: 'streetwalk', make: () => walkRow(w, s, sub) } : null; }
  if (kind === 6) { const c = n.crossings[i], s = c && secOf(c.e); return c && s ? { id: crossId(s.key, c.kind, c.which), kind: 'streetcross', make: () => crossRow(c, s) } : null; }
  if (kind === 7) {
    const sp = n.spots[i];
    if (!sp) return null;
    const have = Object.values(useEditor.getState().entities).find((e) => isSpot(e) && near2(spotAt(e), [sp.x, sp.y], 0.3));
    const id = have?.id ?? `sspot:${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
    return { id, kind: 'streetspot', make: () => spotRow(id, [sp.x, sp.y], { k: [sp.x, sp.y], kind: sp.kind, kind0: sp.kind }) };
  }
  return null;
}

/** a click near something drawn: the nearest within its reach (a little more from further off) */
function pathHit(probe: MenuProbe): MenuHitCandidate | null {
  if (!near || !overlayOn() || !nPicks) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, dist = probe.ray.origin.distanceTo(P.copy(p)), grow = Math.max(1, dist * 0.01);
  let best = -1, bd = Infinity;
  for (let i = 0, o = 0; i < nPicks && o + 5 <= picks.length; i++) {
    const n = picks[o + 4], d = distTo(picks, o + 5, n, x, y) / (picks[o + 3] * grow);
    if (d < 1 && d < bd) { bd = d; best = o; }
    o += 5 + 2 * n;
  }
  const hit = best < 0 ? null : pickOf(picks[best], picks[best + 1], picks[best + 2]);
  if (!hit) return null;
  const have = useEditor.getState().entities[hit.id];
  return { entityId: hit.id, kind: have?.kind ?? hit.kind, subject: have ? null : { make: hit.make }, specificity: MENU_HIT.BODY + 4, distance: dist };
}

// ------------------------------------------------------------------ a section as a path
/** a section's line set from its nodes: its middle as its line, an end moved as its junction moved */
function setPts(e: EntityBase, q: Pt[]): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || q.length < 2) return;
  const d = dataOf(cur), was = d.pts;
  if (d.drawn) { s.updateEntity(e.id, { position: placeOf(q), data: { ...cur.data, pts: q } }); return; }
  // (an end dragged: its junction, by a row of its own)
  const add: Record<string, EntityBase> = {};
  if (d.nk) for (const end of [0, 1] as const) {
    const now = end ? q[q.length - 1] : q[0], then = end ? was[was.length - 1] : was[0];
    if (then && near2(now, then)) continue;
    const k = d.nk[end], n = nodeRow(k, now), have = s.entities[n.id];
    add[n.id] = have ? { ...have, position: n.position } : n;
  }
  if (Object.keys(add).length) useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  const mid = q.slice(1, -1).map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)] as [number, number]);
  const wasMid = was.slice(1, -1);
  const ed = { ...d.ed };
  if (mid.length !== wasMid.length || mid.some((p, i) => !near2(p, wasMid[i]))) ed.mid = mid;
  s.updateEntity(e.id, { position: placeOf(q), data: { ...cur.data, pts: q, ed } });
}

/** Turn round: it runs the other way (traffic too: its lanes kept as they are on the new way) */
function flip(e: EntityBase): void {
  const s = useEditor.getState(), d = dataOf(e);
  s.pushHistory('Turn street path round');
  const pts = [...d.pts].reverse(), z = d.z ? [...d.z].reverse() : undefined;
  const nk = d.nk ? [d.nk[1], d.nk[0]] as [Pt, Pt] : d.nk;
  const len = d.cur?.len ?? 0;
  if (d.drawn) {
    const a = { ...(d.add ?? ADD_DEFAULT) };
    [a.swl, a.swr] = [a.swr, a.swl];
    [a.noWalkL, a.noWalkR] = [a.noWalkR, a.noWalkL];
    if (a.cross) a.cross = a.cross.map((c) => +(len - c).toFixed(2));
    s.updateEntity(e.id, { data: { ...e.data, pts, z, add: a } });
    return;
  }
  const ed: EdgeFields = { ...d.ed, rev: !d.ed.rev };
  // (lanes written as they are now, so the turn reverses the traffic; the sides and stop lines stay where they are)
  ed.lf = d.ed.lf ?? d.cur?.lf; ed.lb = d.ed.lb ?? d.cur?.lb;
  [ed.swl, ed.swr] = [d.ed.swr, d.ed.swl];
  [ed.noWalkL, ed.noWalkR] = [d.ed.noWalkR, d.ed.noWalkL];
  [ed.stop0, ed.stop1] = [d.ed.stop1, d.ed.stop0];
  if (d.ed.cross) ed.cross = d.ed.cross.map((c) => +(len - c).toFixed(2));
  if (ed.mid) ed.mid = [...ed.mid].reverse();
  for (const k of Object.keys(ed) as (keyof EdgeFields)[]) if (ed[k] === undefined) delete ed[k];
  if (!ed.rev) delete ed.rev;
  s.updateEntity(e.id, { data: { ...e.data, pts, z, nk, ed } });
}

const hasEdit = (e: EntityBase) => !dataOf(e).drawn && edgeEdit(e) !== null;
function back(e: EntityBase): void {
  const s = useEditor.getState();
  s.pushHistory('Street path as the city has it');
  s.updateEntity(e.id, { visible: true, data: { ...e.data, ed: {} } });
}

/** a point drawn snaps to a junction within 3 m (an end there joins it) */
function snap(x: number, y: number): Pt {
  let best: Pt = [x, y], bd = 3;
  for (const n of near?.nodes ?? []) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = [n.x, n.y]; } }
  return [+best[0].toFixed(2), +best[1].toFixed(2)];
}

export const streetPath = definePath({
  kind: 'streetpath', noun: ['street path', 'street paths'],
  is: isPath,
  pts: ptsOf,
  set: (e, q) => setPts(e, q),
  closed: false,
  directed: true,
  turned: 'its traffic the other way',
  flip: { label: () => 'Turn round (its traffic runs the other way)', run: flip },
  label: () => 'Reshape street path',
  make: (q, _gaps, look) => {
    const a = look ? (dataOf(look).add ?? ADD_DEFAULT) : ADD_DEFAULT;
    const id = nextId('spath');
    return drawnRow(id, q, { ...a });
  },
  back: { moved: hasEdit, run: back },
  draw: [
    { tool: 'streetpath.draw', noun: 'street path', snap, done: (q) => drawDone(q, ADD_DEFAULT) },
    { tool: 'walkpath.draw', noun: 'walking path', snap, done: (q) => drawDone(q, WALK_DEFAULT) },
  ],
  snapReach: 3,
  // (its line on the ground as drawn, a deck's at the deck: where the simulation's vehicles run)
  heightAt: (e) => {
    const d = dataOf(e);
    if (!d.z?.some((z) => z === z)) return groundAt;
    return zAlong(withZ(d.pts, d.z), 0);
  },
  bodyReach: (e) => Math.max(0.8, (dataOf(e).cur?.hw ?? dataOf(e).add?.hw ?? 2) * 0.6),
  duplicable: () => false,
  off: {
    merge: 'a section runs between two junctions: draw a path across instead',
    move: 'its ends are junctions other sections share: drag an end node to move the junction',
    round: 'a junction is where sections meet: reshape the section\'s middle nodes instead',
    copy: 'a copy would lie on top of it (Draw Street Path lays another)',
  },
});

function drawDone(q: Pt[], a: Omit<PathAdded, 'id' | 'pts'>): void {
  if (q.length < 2) return;
  useEditor.getState().addEntity(drawnRow(nextId('spath'), q, { ...a }), true, a.lf + a.lb > 0 ? 'Draw street path' : 'Draw walking path');
}

// Draw Walking Spots: a chain of spots, each linked to the one before; a click on a spot that is there links to it
addDrawTool({
  id: 'walkspot.draw', closed: false, noun: 'walking spots',
  snap(x, y) {
    let best: Pt = [x, y], bd = 1.5;
    for (const sp of near?.spots ?? []) { const d = Math.hypot(sp.x - x, sp.y - y); if (d < bd) { bd = d; best = [sp.x, sp.y]; } }
    return [+best[0].toFixed(2), +best[1].toFixed(2)];
  },
  done(q) {
    const s = useEditor.getState(), rows: EntityBase[] = [];
    const all = { ...s.entities };
    s.pushHistory('Draw walking spots');
    for (const p of q) {
      const have = Object.values(all).find((e) => isSpot(e) && near2(spotAt(e), p, 0.3));
      if (have) { rows.push(have); continue; }
      const sp = near?.spots.find((o) => near2([o.x, o.y], p, 0.05));
      const r = sp ? spotRow(`sspot:${sp.x.toFixed(1)},${sp.y.toFixed(1)}`, p, { k: [sp.x, sp.y], kind: sp.kind, kind0: sp.kind })
        : spotRow(`sspot:${nextId('spot')}`, p, { kind: 2 });
      all[r.id] = r;
      rows.push(r);
    }
    const out: Record<string, EntityBase> = {};
    rows.forEach((r, i) => {
      const cur = out[r.id] ?? r;
      if (i + 1 < rows.length) {
        const b = spotAt(rows[i + 1]), d = spotOf(cur);
        if (!near2(spotAt(cur), b)) out[r.id] = { ...cur, data: { ...cur.data, links: [...(d.links ?? []), b] } };
        else out[r.id] = cur;
      } else out[r.id] = cur;
    });
    useEditor.setState((st) => ({ entities: { ...st.entities, ...out }, selectedIds: [rows[rows.length - 1].id] }));
    keepShown(Object.values(out));
  },
});

// ------------------------------------------------------------------ a lane as a path
/** a lane's line set from its nodes (vehicles in it follow it from the next apply) */
function setLane(e: EntityBase, q: Pt[]): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || !q.length) return;
  s.updateEntity(e.id, { position: placeOf(q), data: { ...cur.data, pts: q.map(([x, y]) => [r2(x), r2(y)] as Pt), ed: true } });
}
function laneBack(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  s.pushHistory('Lane as the simulation lays it');
  const d = { ...cur.data } as Record<string, unknown>;
  delete d.ed;
  s.updateEntity(e.id, { data: d });
}

export const streetLane = definePath({
  kind: 'streetlane', noun: ['lane', 'lanes'],
  is: isLane,
  pts: (e) => dataOf2<LaneData>(e).pts.map(([x, y]) => [x, y] as Pt),
  set: (e, q) => setLane(e, q),
  closed: false,
  directed: true,
  turned: 'its traffic the other way',
  label: () => 'Reshape lane',
  back: { moved: (e) => !!dataOf2<LaneData>(e).ed, run: laneBack },
  heightAt: (e) => { const d = dataOf2<LaneData>(e); return zAlong(lineOf(d.key, (q) => near!.lanes.find((l) => l.e === q.e && l.d === d.d && l.lane === d.lane)?.line) ?? withZ(d.pts, d.z), LIFT); },
  bodyReach: () => 1,
  duplicable: () => false,
  off: {
    merge: 'a lane runs along its section: its section has its lanes',
    move: 'pick all its nodes (Ctrl or ⌘ and a box round them) and drag one: the whole lane moves',
    round: 'its turns at the junctions are the simulation\'s own curves (Turns through junctions)',
    copy: 'a section has as many lanes as its Properties say',
    flip: 'a lane runs the way its section\'s traffic does: turn the section round instead',
    draw: 'each lane is its section\'s: Draw Street Path lays a new section with its lanes',
  },
});

// ------------------------------------------------------------------ a walking band's edge as a path
let pressSeq = 0;
/** the band when the drag began (each write of a drag is from where its nodes were at the press) */
let walkPress: { id: string; seq: number; band: [number, number] } | null = null;
/** a side's walking band set (null: as the simulation finds it), its edges' rows moved across to it */
function setBand(key: PathKey, side: number, band: [number, number] | null, label?: string): void {
  withSection(key, label, (row) => {
    const wb = [...(edOf(row).wb ?? [null, null])] as NonNullable<EdgeFields['wb']>;
    wb[side] = band ? [r2(Math.max(0, band[0])), r2(Math.max(band[0], band[1]))] : null;
    edSet(row, { wb: wb[0] || wb[1] ? wb : undefined });
  });
  if (!band) return;
  const st = useEditor.getState(), patch: Record<string, EntityBase> = {};
  for (const edge of [0, 1]) {
    const e = st.entities[walkId(key, side, edge)];
    if (!e) continue;
    const d = dataOf2<WalkData>(e), m = band[edge] - d.band0[edge];
    const pts = d.pts0.map((p, i) => [r2(p[0] + (d.nrm[i]?.[0] ?? 0) * m), r2(p[1] + (d.nrm[i]?.[1] ?? 0) * m)] as Pt);
    patch[e.id] = { ...e, position: placeOf(pts), data: { ...e.data, pts, band: [r2(band[0]), r2(band[1])] } };
  }
  if (Object.keys(patch).length) useEditor.setState((x) => ({ entities: { ...x.entities, ...patch } }));
}
/** an edge's nodes dragged: the edge moves across as far as the node dragged moved across (its nodes keep their places
 *  along the road: a node added or taken out is not kept) */
function setWalk(e: EntityBase, q: Pt[]): void {
  const cur = useEditor.getState().entities[e.id];
  if (!cur) return;
  const d = dataOf2<WalkData>(cur);
  if (q.length !== d.pts0.length) return;
  if (!walkPress || walkPress.id !== e.id || walkPress.seq !== pressSeq) walkPress = { id: e.id, seq: pressSeq, band: [...d.band] as [number, number] };
  const was = walkPress.band[d.edge] - d.band0[d.edge];
  let across = 0;
  q.forEach((p, i) => {
    const n = d.nrm[i] ?? [0, 0], v = (p[0] - d.pts0[i][0]) * n[0] + (p[1] - d.pts0[i][1]) * n[1] - was;
    if (Math.abs(v) > Math.abs(across)) across = v;
  });
  const band: [number, number] = [...walkPress.band];
  band[d.edge] = Math.max(0, walkPress.band[d.edge] + across);
  if (band[0] > band[1]) band[1 - d.edge] = band[d.edge];
  setBand(d.key, d.side, band);
}

export const streetWalk = definePath({
  kind: 'streetwalk', noun: ['walking band edge', 'walking band edges'],
  is: isWalk,
  pts: (e) => dataOf2<WalkData>(e).pts.map(([x, y]) => [x, y] as Pt),
  set: (e, q) => setWalk(e, q),
  closed: false,
  label: () => 'Walking band',
  back: {
    moved: (e) => { const d = dataOf2<WalkData>(e), row = useEditor.getState().entities[nearSection(d.key) ? secRowId(nearSection(d.key)!) : keyId(d.key)]; return !!(row && edOf(row).wb?.[d.side]); },
    run: (e) => { const d = dataOf2<WalkData>(e); setBand(d.key, d.side, null, 'Walking band as the simulation finds it'); },
  },
  heightAt: (e) => { const d = dataOf2<WalkData>(e); return zAlong(lineOf(d.key, (q) => near!.walks.find((w) => w.e === q.e && w.side === d.side)?.lines[d.edge]) ?? withZ(d.pts, d.z), LIFT); },
  duplicable: () => false,
  off: {
    bodyAdd: 'its nodes are the road\'s: an edge moves across the road whole',
    merge: 'a band is one side of one section',
    move: 'drag any of its nodes: the edge moves across the road with it',
    round: 'it follows its road\'s line',
    copy: 'a side has one band',
    flip: 'it is the same either way',
    parts: 'a band runs the length of its section',
  },
});

// ------------------------------------------------------------------ turns, crossings
/** a turn allowed or not (its row made when it has none) */
function setTurnOff(t: NearTurn, off: boolean): void {
  const a = near?.sections.find((q) => q.e === t.e), b = near?.sections.find((q) => q.e === t.e2);
  if (!a || !b) return;
  const st = useEditor.getState(), id = turnId(a.key, t.d, b.key, t.d2), row = st.entities[id] ?? turnRow(t, a, b);
  st.pushHistory(off ? 'Turn not allowed' : 'Turn allowed');
  const data = { ...row.data } as Record<string, unknown>;
  if (off) data.off = true; else delete data.off;
  useEditor.setState((x) => ({ entities: { ...x.entities, [id]: { ...row, data } } }));
  keepShown([row]);
}
/** where nobody crosses a section: its first end (1), its last (2), anywhere along it (4) */
function setNoCross(key: PathKey, bit: number, off: boolean): void {
  withSection(key, off ? 'Nobody crosses here' : 'People cross here', (row) => {
    const nc = edOf(row).nocross ?? 0, v = off ? nc | bit : nc & ~bit;
    edSet(row, { nocross: v || undefined });
  });
}

// ------------------------------------------------------------------ Properties
const n1 = (v: number | undefined) => (v === undefined || v !== v ? '–' : v.toFixed(1));
function edSet(e: EntityBase, patch: Partial<EdgeFields>, label?: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  if (label) s.pushHistory(label);
  const d = dataOf(cur);
  if (d.drawn) { s.updateEntity(e.id, { data: { ...cur.data, add: { ...(d.add ?? ADD_DEFAULT), ...patch } } }); return; }
  const ed: EdgeFields = { ...d.ed, ...patch };
  for (const k of Object.keys(ed) as (keyof EdgeFields)[]) if (ed[k] === undefined) delete ed[k];
  s.updateEntity(e.id, { data: { ...cur.data, ed } });
}

function pathPanel(e: EntityBase): Items {
  const d = dataOf(e), c = d.cur, a = d.add, ed = d.ed ?? {};
  const v = <K extends keyof EdgeFields>(k: K, fallback: number): number => Number((a as Record<string, unknown> | undefined)?.[k] ?? ed[k] ?? fallback);
  const lf = v('lf', c?.lf ?? 1), lb = v('lb', c?.lb ?? 1), cls = v('cls', c?.cls ?? 11), hw = v('hw', c?.hw ?? 3);
  const swl = v('swl', c?.swl ?? 0), swr = v('swr', c?.swr ?? 0);
  const walkL = a ? !a.noWalkL : ed.noWalkL !== undefined ? !ed.noWalkL : !((c?.nowalk ?? 0) & 1);
  const walkR = a ? !a.noWalkR : ed.noWalkR !== undefined ? !ed.noWalkR : !((c?.nowalk ?? 0) & 2);
  const len = c?.len ?? 0;
  const cross = (a ? a.cross : ed.cross) ?? c?.cross ?? [];
  const light = (k: number) => (k === 2 ? 'green' : k === 1 ? 'amber' : k === 0 ? 'red' : '');
  const where = d.drawn ? 'drawn in the editor' : hasEdit(e) ? 'the city\'s, edited' : 'the city\'s';
  return [group(e.name, [
    section('Section', [
      row('Length', `${len ? len.toFixed(1) : '–'} m · ${where}${!e.visible || ed.off ? ' · taken out' : ''}`),
      check('Taken out (nobody drives or walks it)', !e.visible || !!ed.off, (on) => {
        const s = useEditor.getState();
        s.pushHistory(on ? 'Take street path out' : 'Put street path back');
        s.updateEntity(e.id, { visible: true, data: { ...e.data, ed: { ...ed, off: on || undefined } } });
      }),
    ]),
    section('Vehicles', [
      slider('Lanes along its way', lf, [0, 4, 1], (x) => edSet(e, { lf: x }), { history: 'Street path lanes' }),
      slider('Lanes back', lb, [0, 4, 1], (x) => edSet(e, { lb: x }), { history: 'Street path lanes' }),
      note(lf + lb === 0 ? 'No lanes: no vehicle drives it (people still walk it).' : lb === 0 ? 'One way, along the way it is drawn (its arrows).' : 'Two ways.', { tone: 'tip' }),
      select('Standing where roads meet', String(cls), PATH_CLASSES.map((l, i) => ({ value: String(i), label: l })), (x) => edSet(e, { cls: Number(x) }, 'Street path standing')),
      slider('Carriageway width (m)', +(hw * 2).toFixed(1), [1, 30, 0.1], (x) => edSet(e, { hw: +(x / 2).toFixed(2) }), { history: 'Street path width' }),
    ]),
    section('People', [
      check('People walk its left side', walkL, (on) => edSet(e, { noWalkL: !on }, 'Street path walking')),
      check('People walk its right side', walkR, (on) => edSet(e, { noWalkR: !on }, 'Street path walking')),
      slider('Sidewalk left (m)', swl, [0, 8, 0.1], (x) => edSet(e, { swl: x }), { history: 'Street path sidewalk' }),
      slider('Sidewalk right (m)', swr, [0, 8, 0.1], (x) => edSet(e, { swr: x }), { history: 'Street path sidewalk' }),
      ...cross.map((at, i) => slider(`Crossing ${i + 1} (m along)`, +at.toFixed(1), [0, Math.max(1, len), 0.1], (x) => {
        const list = [...cross]; list[i] = x; edSet(e, { cross: list });
      }, { history: 'Move crossing' })),
      buttons(
        button('Add a crossing', () => edSet(e, { cross: [...cross, +(len / 2).toFixed(1)] }, 'Add crossing')),
        cross.length > 0 && button('Take the last crossing out', () => edSet(e, { cross: cross.slice(0, -1) }, 'Take crossing out')),
      ),
    ]),
    section('Where people walk and cross', bandItems(e)),
    !d.drawn && (c?.sig[0] ?? -1) + (c?.sig[1] ?? -1) > -2 && section('Lights', [
      ...[0, 1].filter((dd) => (c?.sig[dd] ?? -1) >= 0).map((dd) => slider(`Stop line ${dd ? 'back' : 'along'} (m along that way, ${light(c!.light[dd])} now)`,
        +Number((dd ? ed.stop1 : ed.stop0) ?? c!.stop[dd]).toFixed(1), [0.5, Math.max(1, len), 0.1],
        (x) => edSet(e, dd ? { stop1: x } : { stop0: x }), { history: 'Move stop line' })),
      note('Its lights and their timing are the traffic lights\' (Traffic Light in the toolbox, or the junction\'s lights in Roads).', { tone: 'tip' }),
    ]),
    note(`Ends at junctions: ${n1(d.pts[0]?.[0])}, ${n1(d.pts[0]?.[1])} and ${n1(d.pts[d.pts.length - 1]?.[0])}, ${n1(d.pts[d.pts.length - 1]?.[1])}. Drag an end node to move its junction (every section there follows).`, { tone: 'tip' }),
    ...streetPath.panel(e),
  ], { tone: 'selection', key: 'streetpath' })];
}

/** a section's walking bands (sliders) and where people cross it (switches) */
function bandItems(e: EntityBase): Items {
  const d = dataOf(e), s = d.key ? nearSection(d.key) : near?.sections.find((q) => q.e === d.cur?.e), ed = edOf(e);
  if (!s) return [note('Its bands and crossings show once the simulation has it near the camera.', { tone: 'tip' })];
  const key = s.key, nc = ed.nocross ?? 0, out: Items = [];
  for (const side of [0, 1]) {
    const w = near?.walks.find((q) => q.e === s.e && q.side === side), b = ed.wb?.[side] ?? (w ? [w.lo, w.hi] : null);
    if (!b) continue;
    const name = side ? 'Right' : 'Left';
    out.push(
      slider(`${name}: nearest to its middle (m)`, +b[0].toFixed(2), [0, 20, 0.05], (x) => setBand(key, side, [x, Math.max(x, b[1])]), { history: 'Walking band' }),
      slider(`${name}: farthest from its middle (m)`, +b[1].toFixed(2), [0, 20, 0.05], (x) => setBand(key, side, [Math.min(x, b[0]), x]), { history: 'Walking band' }),
    );
    if (ed.wb?.[side]) out.push(buttons(button(`${name} as the simulation finds it`, () => setBand(key, side, null, 'Walking band as the simulation finds it'))));
  }
  if (!out.length) out.push(note('Switch on Debug ▸ Street paths ▸ Where people walk to set its walking bands here.', { tone: 'tip' }));
  out.push(
    note(`Its carriageway's edge is ${s.hw.toFixed(2)} m from its middle${s.swl > 0 || s.swr > 0 ? `, its sidewalks reach ${(s.hw + s.swl).toFixed(2)} m on its left and ${(s.hw + s.swr).toFixed(2)} m on its right` : ''}: a band nearer than the carriageway's edge has people walking in the road.`, { tone: 'tip' }),
    check('People cross at its first end\'s junction', !(nc & 1), (on) => setNoCross(key, 1, !on)),
    check('People cross at its last end\'s junction', !(nc & 2), (on) => setNoCross(key, 2, !on)),
    check('A few people cross anywhere along it', !(nc & 4), (on) => setNoCross(key, 4, !on)),
  );
  return out;
}

function lanePanel(e: EntityBase): Items {
  const d = dataOf2<LaneData>(e), s = nearSection(d.key), n = s ? (d.d === 0 ? s.lf : s.lb) : 0;
  return [group(e.name, [
    section('Lane', [
      row('Lane', `${d.lane + 1} of ${n || '–'} ${d.d ? 'back along' : 'along'} its section (1: nearest the road's middle)`),
      row('Its line', d.ed ? 'edited' : 'as the simulation lays it'),
      note('Vehicles in this lane drive along this line; near each end they curve from it into the lane they turn into (Turns through junctions). Drag its nodes to move it: a double-click on it adds a node.', { tone: 'tip' }),
      d.ed && buttons(button('Back to the line the simulation lays', () => laneBack(e))),
      buttons(button('Pick its section (lanes, width, sidewalks, lights)', () => pickSection(d.key))),
    ]),
    ...streetLane.panel(e),
  ], { tone: 'selection', key: 'streetlane' })];
}

function walkPanel(e: EntityBase): Items {
  const d = dataOf2<WalkData>(e), s = nearSection(d.key);
  const name = d.side ? 'right' : 'left', b = d.band;
  return [group(e.name, [
    section('Walking band', [
      row('Side', `${name} of its road's way`),
      slider('Nearest to its middle (m)', b[0], [0, 20, 0.05], (x) => setBand(d.key, d.side, [x, Math.max(x, b[1])]), { history: 'Walking band' }),
      slider('Farthest from its middle (m)', b[1], [0, 20, 0.05], (x) => setBand(d.key, d.side, [Math.min(x, b[0]), x]), { history: 'Walking band' }),
      s && note(`Walkers keep between these two lines. The carriageway's edge is ${s.hw.toFixed(2)} m from its middle${(d.side ? s.swr : s.swl) > 0 ? `, the sidewalk reaches ${(s.hw + (d.side ? s.swr : s.swl)).toFixed(2)} m` : ' and it has no sidewalk this side'}${b[0] < s.hw - 0.05 ? ': part of this band is in the road' : ''}.`, { tone: b[0] < (s?.hw ?? 0) - 0.05 ? 'warn' : 'tip' }),
      note('Drag a node of either edge across the road to move that edge.', { tone: 'tip' }),
      buttons(button('Pick its section', () => pickSection(d.key))),
    ]),
    ...streetWalk.panel(e),
  ], { tone: 'selection', key: 'streetwalk' })];
}

function turnPanel(e: EntityBase): Items {
  const d = dataOf2<TurnData>(e);
  const t = near?.turns.find((q) => { const a = near!.sections.find((x) => x.e === q.e), b = near!.sections.find((x) => x.e === q.e2); return a && b && turnId(a.key, q.d, b.key, q.d2) === e.id; });
  const node = t ? near?.nodes.find((n) => n.n === t.n) : undefined;
  return [group(e.name, [
    section('Turn', [
      row('Turns', d.how ?? '–'),
      check('Vehicles may take this turn', !d.off, (on) => {
        const s = useEditor.getState();
        s.pushHistory(on ? 'Turn allowed' : 'Turn not allowed');
        const data = { ...e.data } as Record<string, unknown>;
        if (on) delete data.off; else data.off = true;
        s.updateEntity(e.id, { data });
      }),
      note('Not allowed: vehicles coming in on that way choose another way out of the junction (back the way they came only when no other is left).', { tone: 'tip' }),
      node && buttons(button('Pick the junction (every turn through it)', () => {
        const row = useEditor.getState().entities[nodeId([node.kx, node.ky])] ?? nodeRow([node.kx, node.ky], [node.x, node.y]);
        useEditor.setState((x) => ({ entities: { ...x.entities, [row.id]: row }, selectedIds: [row.id] }));
      })),
    ]),
  ], { tone: 'selection', key: 'streetturn' })];
}

function crossPanel(e: EntityBase): Items {
  const d = dataOf2<CrossData>(e), s = nearSection(d.key);
  const srow = s ? useEditor.getState().entities[secRowId(s)] : undefined, ed = srow ? edOf(srow) : {}, nc = ed.nocross ?? 0;
  const items: Items = [];
  if (d.kind === 0) {
    items.push(
      check('People cross here', !(nc & (1 << d.which)), (on) => setNoCross(d.key, 1 << d.which, !on)),
      note('Walkers cross each road where it meets a junction of three roads or more, at the corner. Not here: they walk on round the junction to the next place they may cross.', { tone: 'tip' }),
    );
  } else if (d.kind === 2) {
    items.push(
      check('A few people cross anywhere along this road', !(nc & 4), (on) => setNoCross(d.key, 4, !on)),
      note('Some walkers cross roads of this standing anywhere at least 6 m from their ends (the dots show where they may), and anyone with no way round. Not here: nobody does on this section.', { tone: 'tip' }),
    );
  } else if (s) {
    const cross = ed.cross ?? s.cross, at = cross[d.which];
    if (at !== undefined) items.push(
      slider('Where (m along its section)', +at.toFixed(1), [0, Math.max(1, s.len), 0.1], (x) => withSection(d.key, undefined, (r) => { const l = [...cross]; l[d.which] = x; edSet(r, { cross: l }); }), { history: 'Move crossing' }),
      buttons(button('Take this crossing out', () => withSection(d.key, 'Take crossing out', (r) => edSet(r, { cross: cross.filter((_, i) => i !== d.which) })))),
    );
    items.push(note('A marked crossing: walkers cross here and drivers give way to them.', { tone: 'tip' }));
  }
  items.push(buttons(button('Pick its section', () => pickSection(d.key))));
  return [group(e.name, [section('Crossing', items)], { tone: 'selection', key: 'streetcross' })];
}

function spotPanel(e: EntityBase): Items {
  const d = spotOf(e), at = spotAt(e);
  const sp = near?.spots.find((o) => near2([o.x, o.y], at, 0.3));
  const pos = new Map((near?.spots ?? []).map((o) => [o.k, [o.x, o.y] as Pt]));
  const linked = (sp?.links ?? []).map((k) => pos.get(k)).filter((p): p is Pt => !!p);
  const setSpot = (patch: Partial<SpotData>, label: string) => {
    const s = useEditor.getState(), cur = s.entities[e.id];
    if (!cur) return;
    s.pushHistory(label);
    s.updateEntity(e.id, { data: { ...cur.data, ...patch } });
  };
  return [group(e.name, [
    section('Walking spot', [
      row('Where', `${at[0].toFixed(1)}, ${at[1].toFixed(1)}${d.k ? (near2(d.k, at) ? ' · the city\'s' : ' · moved') : ' · placed in the editor'}`),
      select('Kind', String(d.kind >= 0 ? d.kind : sp?.kind ?? 2), SPOT_KINDS.map((l, i) => ({ value: String(i), label: l })), (x) => setSpot({ kind: Number(x) }, 'Walking spot kind')),
      check('Taken out (nobody goes there)', !!d.gone, (on) => setSpot({ gone: on || undefined }, on ? 'Take walking spot out' : 'Put walking spot back')),
      ...linked.map((p, i) => buttons(button(`Unlink from ${p[0].toFixed(0)}, ${p[1].toFixed(0)}`, () => {
        const was = d.links?.find((q) => near2(q, p, 0.3));
        setSpot(was ? { links: d.links!.filter((q) => q !== was) } : { unlinks: [...(d.unlinks ?? []), p] }, 'Unlink walking spots');
      }, { key: `u${i}` }))),
      note('Move it with the gizmo (M). Draw Walking Spots links spots: click this one, then the next.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'streetspot' })];
}

function nodePanel(e: EntityBase): Items {
  const k = e.data.k as Pt, at: Pt = [e.position[0], -e.position[2]], moved = !near2(k, at, 0.05);
  const n: NearNode | undefined = near?.nodes.find((q) => near2([q.kx, q.ky], k, 0.06));
  const rows = useEditor.getState().entities, sec = (i: number) => near?.sections.find((q) => q.e === i);
  // (one a movement: a way in to a way out, whichever of its lanes)
  const seen = new Set<string>();
  const turns = n ? (near?.turns ?? []).filter((t) => {
    if (t.n !== n.n || !sec(t.e) || !sec(t.e2)) return false;
    const m = `${t.e}:${t.d}>${t.e2}:${t.d2}`;
    if (seen.has(m)) return false;
    seen.add(m);
    return true;
  }) : [];
  return [group(e.name, [
    section('Junction', [
      row(moved ? 'Moved' : 'Where', moved ? `from ${k[0].toFixed(1)}, ${k[1].toFixed(1)} to ${at[0].toFixed(1)}, ${at[1].toFixed(1)}` : `${at[0].toFixed(1)}, ${at[1].toFixed(1)}`),
      n && row('Roads', `${n.degree} meet here`),
      moved && button('Back where it was', () => useEditor.getState().removeEntities([e.id])),
      note('Move it with the gizmo (M), or drag the end node of a section there.', { tone: 'tip' }),
    ]),
    turns.length > 0 && section('Turns through it', [
      ...turns.map((t) => {
        const a = sec(t.e)!, b = sec(t.e2)!, id = turnId(a.key, t.d, b.key, t.d2), off = rows[id] ? !!dataOf2<TurnData>(rows[id]).off : t.off;
        return check(`${turnHow(t.line)}`, !off, (on) => setTurnOff(t, !on), { key: id });
      }),
      note('Each way in to each way out: off, vehicles may not take it. Switch on Debug ▸ Street paths ▸ Turns through junctions to see them.', { tone: 'tip' }),
    ]),
    !turns.length && note('Its turns are listed here with Debug ▸ Street paths ▸ Turns through junctions on.', { tone: 'tip' }),
  ], { tone: 'selection', key: 'streetnode' })];
}

function groupPanel(): Items {
  const w = host().worldEdits.data.paths;
  return [group('Street paths', [
    section('Shown', [
      note('Each layer is switched on in Debug ▸ Street paths: the lanes vehicles drive (cyan, chevrons in their way), the turns through the junctions (pale blue), where people walk (green bands), where they cross (white; dotted where a few cross anywhere), stop lines (as their lights are now), walking spots and their links (magenta); edited in orange, not allowed in red. The eye here hides them all. Click a line to pick it.', { tone: 'tip' }),
      row('Edits', w ? `${w.edges?.length ?? 0} sections, ${w.lanes?.length ?? 0} lanes, ${w.turns?.length ?? 0} turns not allowed, ${w.nodes?.length ?? 0} junctions, ${w.added?.length ?? 0} drawn, ${w.spots?.length ?? 0} spots, ${w.links?.length ?? 0} links` : 'none'),
      row('Last apply', applyMs ? `${applyMs.toFixed(0)} ms in the simulation's worker (${applyRust.toFixed(0)} in the simulation)` : '–'),
      row('Drawing', `${drawMs.toFixed(2)} ms on the page each answer, ${workerMs.toFixed(1)} in the simulation's worker${near ? ` · ${near.sections.length} sections, ${near.lanes.length} lanes, ${near.turns.length} turns, ${near.walks.length} bands, ${near.crossings.length} crossings` : ''}`),
    ]),
  ], { tone: 'selection', key: 'streetpaths' })];
}
let applyMs = 0, applyRust = 0;

// ------------------------------------------------------------------ the module
let watch = 0;
const onDown = () => { pressed = true; pressSeq++; };
const onUp = () => { pressed = false; };
simPaths.onApplied((ms, _found, rust) => { applyMs = ms; applyRust = rust; look(true); });

export function streetPathsModule(): AccraModule {
  // (twice a second it looks whether the camera has moved on: nothing while the editor is closed or the eye shut; the
  // editor may open before this module hears of it, a page reloaded while editing)
  if (!watch) {
    watch = window.setInterval(() => look(), 500);
    addDebugSection({ order: 10, title: 'Street paths', Component: StreetPathsSwitches });
    // (what is picked drawn as picked: the answer in hand drawn again, nothing asked)
    useEditor.subscribe((st, old) => { if (st.selectedIds !== old.selectedIds && near && lines) reline(); });
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
  }
  return {
    id: 'streetpaths',
    title: 'Street paths',
    kind: 'streetpath',
    kinds: KINDS,
    seed() {
      takenOut.clear();
      const out: EntityBase[] = [entity({ id: GROUP, name: 'Street paths', kind: 'group', parentId: 'life', data: { undeletable: true, view: 'streetpaths', icon: 'streetpath' } })];
      const p = host().worldEdits.data.paths;
      for (const r of p?.edges ?? []) {
        const { k, ...ed } = r;
        // (a line from what is kept until the simulation says where it is: its ends and middle)
        const pts: Pt[] = [[k[0], k[1]], ...((ed.mid ?? []) as Pt[]), [k[2], k[3]]];
        if (ed.rev) pts.reverse();
        out.push(entity({ id: keyId(k), name: 'Street path', kind: 'streetpath', parentId: GROUP, position: placeOf(pts), data: { key: k, pts, nk: null, ed } as unknown as Record<string, unknown> }));
      }
      for (const r of p?.added ?? []) {
        const { id, pts, ...a } = r as PathAdded & { name?: string };
        const name = (a as { name?: string }).name;
        delete (a as { name?: string }).name;
        out.push(drawnRow(id, pts as Pt[], a, name));
      }
      for (const n of p?.nodes ?? []) out.push(nodeRow(n.k, [n.x, n.y]));
      for (const l of p?.lanes ?? []) {
        const pts = l.pts.map(([x, y]) => [x, y] as Pt);
        out.push(entity({ id: laneId(l.k, l.d, l.lane), name: `Lane ${l.lane + 1}, ${l.d ? 'back' : 'along'}`, kind: 'streetlane', parentId: GROUP, position: placeOf(pts), data: { key: l.k, d: l.d, lane: l.lane, pts, ed: true } satisfies LaneData as unknown as Record<string, unknown> }));
      }
      for (const t of p?.turns ?? []) {
        const at: Pt = [t.a[4], t.a[5]];
        out.push(entity({ id: turnId(t.a, t.ad, t.b, t.bd), name: 'Turn not allowed', kind: 'streetturn', parentId: GROUP, position: [at[0], groundAt(at[0], at[1]), -at[1]], data: { a: t.a, ad: t.ad, b: t.b, bd: t.bd, off: true, at } satisfies TurnData as unknown as Record<string, unknown> }));
      }
      const spotIds = new Map<string, string>();
      for (const s of p?.spots ?? []) {
        const id = s.k ? `sspot:${s.k[0].toFixed(1)},${s.k[1].toFixed(1)}` : `sspot:${nextId('spot')}`;
        spotIds.set(`${s.x.toFixed(2)},${s.y.toFixed(2)}`, id);
        out.push(spotRow(id, [s.x, s.y], { ...(s.k ? { k: s.k } : {}), kind: s.kind ?? -1, ...(s.gone ? { gone: true } : {}) }));
      }
      // (the links: each on the row of its first spot, a row made for a spot of the city's that has none)
      for (const l of p?.links ?? []) {
        const key = `${l.a[0].toFixed(2)},${l.a[1].toFixed(2)}`;
        let id = spotIds.get(key), row = out.find((e) => e.id === id);
        if (!row) { id = `sspot:${l.a[0].toFixed(1)},${l.a[1].toFixed(1)}`; row = spotRow(id, l.a, { k: l.a, kind: -1 }); spotIds.set(key, id); out.push(row); }
        const d = spotOf(row);
        if (l.gone) d.unlinks = [...(d.unlinks ?? []), l.b]; else d.links = [...(d.links ?? []), l.b];
      }
      return out;
    },
    editing(on) {
      if (on) look(true); else look();
    },
    viewHide() { look(true); },
    apply(e, prev) {
      if (!isOurs(e)) return;
      // (a spot moved: the links to it from other spots follow it)
      if (isSpot(e) && prev && isSpot(prev)) {
        const from = spotAt(prev), to = spotAt(e);
        if (!near2(from, to)) {
          const s = useEditor.getState(), patch: Record<string, EntityBase> = {};
          for (const o of Object.values(s.entities)) {
            if (!isSpot(o) || o.id === e.id) continue;
            const d = spotOf(o);
            if (d.links?.some((q) => near2(q, from))) patch[o.id] = { ...o, data: { ...o.data, links: d.links.map((q) => (near2(q, from) ? to : q)) } };
          }
          if (Object.keys(patch).length) useEditor.setState((st) => ({ entities: { ...st.entities, ...patch } }));
        }
      }
      if (isPath(e)) takenOut.delete(e.id);
      compose();
    },
    removed(e) {
      if (!isOurs(e) || teardown.on) return;
      // (a section of the city's deleted: taken out, until undo brings its row back)
      if (isPath(e) && !dataOf(e).drawn && dataOf(e).key) takenOut.set(e.id, { ...(edgeEdit(e) ?? { k: dataOf(e).key!.map((v) => +v.toFixed(2)) as PathKey }), off: true });
      compose();
    },
    save() { compose(true); },
    // (three kinds of path: whichever is picked alone takes the press)
    pressAt: (probe) => streetPath.hooks.pressAt(probe) ?? streetLane.hooks.pressAt(probe) ?? streetWalk.hooks.pressAt(probe),
    doubleClickAt: (probe) => streetPath.hooks.doubleClickAt(probe) || streetLane.hooks.doubleClickAt(probe) || streetWalk.hooks.doubleClickAt(probe),
    ownOutline: (e) => isPath(e) || isLane(e) || isWalk(e),
    duplicable: () => false,
    gizmo: (e) => (isSpot(e) || isNode(e) ? { translate: true, planar: true } : isPath(e) ? streetPath.hooks.gizmo(e) : null),
    bounds(e, out) {
      const h = host();
      if (isSpot(e) || isNode(e) || isTurn(e) || isCross(e)) {
        // (flat, at the road: a turn or a crossing reaches about 6 m round its middle, a spot or a junction 1.5 m)
        const r = isTurn(e) || isCross(e) ? 6 : 1.5;
        out.makeEmpty().expandByPoint(new THREE.Vector3(e.position[0], e.position[1], e.position[2])).expandByVector(new THREE.Vector3(r, 0.4, r));
        return true;
      }
      if (!isPath(e) && !isLane(e) && !isWalk(e)) return false;
      const q = isPath(e) ? ptsOf(e) : dataOf2<LaneData>(e).pts;
      if (q.length < 2) return false;
      out.makeEmpty();
      for (const [x, y] of q) { const g = groundAt(x, y); out.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + 1, -y)); }
      out.expandByScalar(1);
      return true;
    },
    materialise(hit) {
      const row = (hit.subject as { make?: () => EntityBase } | null)?.make?.();
      if (row) { useEditor.setState((st) => ({ entities: { ...st.entities, [row.id]: row } })); keepShown([row]); }
    },
    canReparent: (e, parent) => (e.id === GROUP ? parent?.id === 'life' : parent?.id === GROUP),
    contextMenu: { hitTest: pathHit, provider: () => null },
    panel(e) {
      if (e.id === GROUP) return groupPanel();
      if (isPath(e)) return pathPanel(e);
      if (isSpot(e)) return spotPanel(e);
      if (isNode(e)) return nodePanel(e);
      if (isLane(e)) return lanePanel(e);
      if (isWalk(e)) return walkPanel(e);
      if (isTurn(e)) return turnPanel(e);
      if (isCross(e)) return crossPanel(e);
      return [];
    },
  };
}

if (typeof window !== 'undefined') (window as unknown as { __streetPaths: () => unknown }).__streetPaths = () => ({ near, drawMs, drawParts, workerMs, stopsMs, stopsWorkerMs, relineMs, relineWorkerMs, nPicks, applyMs, applyRust, addedOrder, edits: host().worldEdits.data.paths });
