// Power lines: Clay's Power Line (flight-sim src/sculptor/modules/powerlines: a run of poles, wires sagging between
// them) drawn with the city's materials (src/render/powerLines.ts). Since 16 Oct 2026 (Kobina: power lines drawn and
// edited as rivers, walls and roads are) a line is drawn as every line in the editor is (src/editor/draw.ts): click
// along the ground, Enter or a double-click ends it; a pole stands on each node and between them no further apart than
// its interval. Selected, its path and nodes are the editor's outline (dragged, added, taken out, picked by the run or a
// box); the gizmo moves and turns it whole. Saved in world.json `powerLines`; "Power lines" in Entities holds them.
//
// 6 Nov 2026 (Kobina: "I can't select and edit/delete power lines ... the power lines you made seem basic and not true
// to life in accra ... let's make the power lines customisable"):
//   - the city's own lines are picked too: a click on one of the city's utility poles or on a cable between two picks
//     the whole run of poles its cables join (the road pack's poles and spans, src/workers/editor.worker.ts roadBits)
//     as one Power Line row. Left as it is, nothing is written. Deleted, its poles are taken out as street furniture is
//     (world.json `blocks[...].furniture[j].hidden`) and their cables with them (src/gen/roads.ts drops a span at a
//     hidden pole); changed in any way (a node, its look, moved), the city's poles go the same way and the line is
//     drawn here as one placed in the editor, its poles where the city's stood, its lamps where theirs were; undone
//     back to as it was, the city's come back;
//   - its look in Properties (src/editor/panels/powerLine.tsx): the pole (green treated timber, concrete, the city's,
//     a steel lattice pylon), how many wires and how they are arranged (horizontal, vertical, both, tower), its height,
//     how far apart, street lamps (src/data/powerLines.ts holds the kinds and what was found of Accra's).
//
// 7 Nov 2026 (Kobina: "I want power lines having the path node behaviour so I can add poles at nodes and lines become
// paths"): a pole stands on each node and nowhere else, so a node added is a pole added, dragged a pole moved, deleted a
// pole taken out; a line is a path as a kerb, wall or drain is (src/editor/paths.ts): broken apart at a node (no wires
// across the gap; the two ends either side stand on one pole until one is dragged away), joined, a part broken away as
// a line of its own, a stretch deleted, two lines merged end to end (src/editor/merge.ts). Drawn, the line gets a node
// wherever its poles must be no further apart than its spacing; Properties' Fill in poles does the same later. A line
// saved before opens with a node on each of its poles, as they stood.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { definePath } from '../pathKind';
import { fromParts, gapsIn, partsOf, type Path } from '../paths';
import { host } from '../host';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { keepShown } from '../shown';
import { blockRoadBits, loadedRoadBits, roadBitsRead } from '../blockData';
import { cityShown } from './cityLayers';
import { polesOf, type PowerLinePlace, type PowerLines } from '../../render/powerLines';
import { polesAlong } from '../../gen/place/lines';
import { CITY_POLE_H, cityWiresAt, lookOf, POLE_SPECS, type PoleKind, type WireArrange } from '../../data/powerLines';
import { PROP } from '../../render/props';
import { baysOf, towerOf, type TowerLook } from '../../render/grid/city';
import { TOWERS, type NodeOwn, type TowerKind } from '../../render/grid/doc';
import { useTools } from '../tools';

const GROUP = 'g:powerlines';
const isLine = (e: EntityBase) => e.kind === 'powerline';
/** a run of the city's poles, as a row (`cpl:<block>:<pole>`, the pole it was picked by); a copy of one is a line of its own */
const isCity = (e: EntityBase) => e.id.startsWith('cpl:') && !!e.data.city;
const pidOf = (e: EntityBase): string => (e.id.startsWith('pwr:') ? e.id.slice(4) : e.id.startsWith('cpl:') ? `city-${e.id.slice(4).replace(/[,:]/g, '-')}` : e.id);

let drawer: PowerLines | null = null;
const drawerReady = (): Promise<PowerLines> => host().powerLines().then((d) => (drawer = d));
const lines = new Map<string, PowerLinePlace>();

/** a line's points now (local m): its own points about its middle, turned and moved with its row */
function linePts(e: EntityBase): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return ((e.data.local as Pt[] | undefined) ?? []).map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)]);
}

/** points on the ground (local m) as a line's own, about its row's place and turn */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

/** where a line is broken (src/editor/paths.ts) */
const lineGaps = (e: EntityBase, n = ((e.data.local as Pt[] | undefined) ?? []).length): number[] => gapsIn(e.data, n);

export function recOf(e: EntityBase): PowerLinePlace {
  const w = worldOf(e), d = e.data, pts = linePts(e), gaps = lineGaps(e, pts.length);
  const r: PowerLinePlace = {
    id: pidOf(e), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), turn: +w.rotationY.toFixed(4),
    poles: 2, height: +Number(d.height ?? 9.2).toFixed(2), pts, ...(gaps.length ? { gaps } : {}),
  };
  r.poles = polesAlong(r).length;
  if (e.name !== 'Power Line') r.name = e.name;
  const kind = (d.pole as PoleKind | undefined) ?? 'city', spec = POLE_SPECS[kind];
  const arrange = (d.arrange as WireArrange | undefined) ?? spec.arrange, wires = Number(d.wires ?? spec.wires);
  // (the city's pole as it was made keeps the record it had; any other says its look in full)
  if (kind !== 'city') { r.pole = kind; r.arrange = arrange; r.wires = wires; }
  else {
    if (d.timber) r.timber = true;
    if (arrange !== spec.arrange) r.arrange = arrange;
    if (wires !== spec.wires) r.wires = wires;
  }
  const lamps = ((d.lamps as number[] | undefined) ?? []).filter((i) => i >= 0 && i < pts.length);
  if (lamps.length && kind !== 'pylon') { r.lamps = lamps; if (d.lampSide === -1) r.lampSide = -1; }
  if (kind === 'pylon' && d.grid && Object.keys(d.grid).length) r.grid = d.grid as TowerLook;
  if (!shown(e)) r.hidden = true;
  return r;
}

/** a saved line as a row: its points about their middle. A line saved before 7 Nov 2026 (poles between its nodes, an
 *  `interval` apart at most; a straight run put down before 16 Oct 2026) opens with a node on each of its poles, where
 *  they stood, its lamps on the same poles */
function lineEntity(r: PowerLinePlace, id = `pwr:${r.id}`, city?: CityRun): EntityBase {
  let q: Pt[] = r.pts && r.pts.length >= 1 ? r.pts.map(([x, y]) => [x, y] as Pt) : [], gaps = r.gaps ?? [], lamps = r.lamps ?? [];
  if (r.interval !== undefined || !r.pts?.length) {
    const ps = polesAlong(r), on = new Set(lamps);
    q = ps.map((p) => [+p.x.toFixed(3), +p.y.toFixed(3)] as Pt);
    gaps = ps.flatMap((p, i) => (i && !p.wired ? [i - 1] : []));
    lamps = ps.flatMap((p, i) => (on.has(p.node) || on.has(p.also) ? [i] : []));
  }
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  const look = lookOf(r);
  return entity({
    id, name: r.name ?? 'Power Line', kind: 'powerline', parentId: GROUP,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: {
      local: q.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]), ...(gaps.length ? { gaps: [...gaps] } : {}),
      // (the spacing a line's poles are filled in to, drawn or with Fill in poles: its pole's own)
      interval: look.kind === 'pylon' ? TOWERS[towerOf(r)].span_m : POLE_SPECS[look.kind].interval, height: r.height, timber: !!r.timber,
      pole: look.kind, arrange: look.arrange, wires: look.wires, lamps, lampSide: r.lampSide ?? 1, ...(r.grid ? { grid: r.grid } : {}),
      ...(city ? { city: { poles: city.refs, rec0: '' } } : {}),
    },
  });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...lines.values()], d = host().worldEdits.data;
    if (list.length) d.powerLines = list; else delete d.powerLines;
    if (list.length || drawer) void drawerReady().then((a) => a.set(list));
  });
}

/** the ground under the lines changed (sculpting): their poles stand on it again */
export function linesGroundChanged(): void { drawer?.rebuild(); }
/** what a line's towers came to, as drawn (src/render/grid/city.ts told) */
export const towersTold = (e: EntityBase): { heights: number[]; clear: number[] } | null => drawer?.grid?.told(pidOf(e)) ?? null;
export { baysOf, towerOf };

/** a new line's look: the commonest pole in Accra, timber, with the street mains on it one above another */
function newLine(id: string, x: number, y: number, pts: Pt[]): PowerLinePlace {
  const { interval: _, ...s } = newKind();
  return { id, x, y, turn: 0, poles: pts.length, pts, ...s };
}

/** what a line of steel towers starts with: the kind's own voltage, two wires a phase on the wide one */
const startLook = (tower: TowerKind): TowerLook => ({ tower, ...(tower === 'delta' ? { kv: 330 as const, twin: true } : tower === 'low' || tower === 'terminal' ? { kv: 33 as const } : {}) });
/** the kind the Power Line tool draws next, as a new line's record has it */
function newKind(): { pole: PoleKind; height: number; interval: number; arrange: WireArrange; wires: number; grid?: TowerLook } {
  const t = useTools.getState().lineKind as TowerKind | 'poles', s = POLE_SPECS[t in TOWERS ? 'pylon' : 'wood'];
  if (!(t in TOWERS)) return { pole: 'wood', height: s.height, interval: s.interval, arrange: s.arrange, wires: s.wires };
  const w = TOWERS[t as TowerKind];
  return { pole: 'pylon', height: w.height_m, interval: w.span_m, arrange: s.arrange, wires: s.wires, grid: startLook(t as TowerKind) };
}
/** a line's nodes for another spacing: the ones on a straight run let go, then filled in to `iv` (street poles made into towers) */
export function respaced(p: Path, iv: number): { path: Path; added: number } {
  const parts = partsOf(p.q, p.gaps).map((part) => part.filter((b, k) => {
    const a = part[k - 1], c = part[k + 1];
    if (!a || !c) return true;
    const u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]);
    return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > 0.09;
  }));
  return filledIn(fromParts(parts), iv);
}

/**
 * A line with nodes put in along each run longer than `iv` (m), evenly, so its poles (one a node) stand no further
 * apart; its gaps kept. How many were put in.
 */
export function filledIn(p: Path, iv: number): { path: Path; added: number } {
  let added = 0;
  const parts = partsOf(p.q, p.gaps).map((part) => part.flatMap((a, k) => {
    const b = part[k + 1];
    if (!b) return [a];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(5, iv) - 1e-6);
    added += Math.max(0, n - 1);
    return [a, ...Array.from({ length: Math.max(0, n - 1) }, (_, i) => [+(a[0] + ((b[0] - a[0]) * (i + 1)) / n).toFixed(2), +(a[1] + ((b[1] - a[1]) * (i + 1)) / n).toFixed(2)] as Pt)];
  }));
  return { path: fromParts(parts), added };
}

/** Clay's createPowerline: a line 96 m long east-west through the point, a pole each 40 m at most */
export function createPowerLine(pos: readonly number[]): EntityBase {
  const x = pos[0], y = -pos[2], iv = newKind().interval, w = iv > 100 ? iv / 2 : 48, q = filledIn({ q: [[x - w, y], [x + w, y]], gaps: [] }, iv).path.q;
  return lineEntity(newLine(nextId('pwr'), x, y, q));
}

/** which nodes of `q` carry a lamp, given the lamps a line had on `old`: those within 0.3 m of a lamp's node (a node
 *  broken apart keeps its lamp on both ends; a node added has none) */
function lampsOn(q: readonly Pt[], old: readonly Pt[], lamps: readonly number[]): number[] {
  const had = lamps.map((i) => old[i]).filter(Boolean);
  return q.flatMap(([x, y], i) => (had.some(([a, b]) => Math.hypot(a - x, b - y) < 0.3) ? [i] : []));
}

/** the towers' own (TowerLook.own) once a line's nodes are `q`: kept by the node it stood on, dropped with it */
function ownOn(q: readonly Pt[], old: readonly Pt[], look: TowerLook | undefined): TowerLook | undefined {
  if (!look?.own || q.length === old.length) return look;
  const own: Record<number, NodeOwn> = {};
  for (const [k, o] of Object.entries(look.own)) { const a = old[Number(k)], i = a ? q.findIndex(([x, y]) => Math.hypot(a[0] - x, a[1] - y) < 0.3) : -1; if (i >= 0) own[i] = o; }
  const { own: _, ...rest } = look;
  return Object.keys(own).length ? { ...rest, own } : rest;
}

/** a line's points set from its nodes, with where it is broken when `gaps` is given (the history step is the caller's);
 *  its lamps stay on their nodes (a node added or taken out: on the nodes still where a lamp's was) */
const setPts = (id: string) => (q: Pt[], gaps?: number[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const lamps = (cur.data.lamps as number[] | undefined) ?? [];
  const old = linePts(cur), next = lamps.length && q.length !== old.length ? lampsOn(q, old, lamps) : lamps;
  const data: Record<string, unknown> = { ...cur.data, local: localOf(cur, q), lamps: next };
  if (data.grid) data.grid = ownOn(q, old, data.grid as TowerLook);
  if (gaps) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
  useEditor.getState().updateEntity(id, { data });
};

/** a new line of the editor's own along `q` (broken at `gaps`) in the look of line `e` (a part broken away, a merge):
 *  its lamps where `e`'s were (and any line's picked with it, merged) */
function lineLike(e: EntityBase, q: Pt[], gaps: number[] = [], also: readonly EntityBase[] = []): EntityBase {
  const d = e.data, kind = (d.pole as PoleKind | undefined) ?? 'city', spec = POLE_SPECS[kind];
  const r: PowerLinePlace = {
    id: nextId('pwr'), x: q[0][0], y: q[0][1], turn: 0, poles: q.length, height: Number(d.height ?? spec.height), pts: q, ...(gaps.length ? { gaps } : {}),
    pole: kind, arrange: (d.arrange as WireArrange | undefined) ?? spec.arrange, wires: Number(d.wires ?? spec.wires),
    ...(d.timber ? { timber: true } : {}), ...(d.lampSide === -1 ? { lampSide: -1 as const } : {}),
    ...(kind === 'pylon' && d.grid ? { grid: ownOn(q, linePts(e), d.grid as TowerLook) } : {}),
  };
  const lamps = [e, ...also].flatMap((x) => (x.kind === 'powerline' ? lampsOn(q, linePts(x), (x.data.lamps as number[] | undefined) ?? []) : []));
  if (lamps.length && kind !== 'pylon') r.lamps = [...new Set(lamps)].sort((a, b) => a - b);
  if (!e.id.startsWith('cpl:') && e.name !== 'Power Line') r.name = e.name;
  return lineEntity(r);
}

// a power line is a path (src/editor/pathKind.ts): a pole on each node, dragged, added and taken out (drawn along the
// poles' tops, where the wires are: on the ground they were a hairline at the poles' feet), one line in parts (no wires
// across a gap), merged end to end into one in the look of the first picked (their lamps on the poles they were on; a
// line of one pole, as most of the city's poles are picked where no cable joins them, goes in as a point: ⌘-click poles
// one after another along a street and Merge strings them into one line, wired pole to pole; a run of the city's merged
// in is deleted, its poles taken out of the city and drawn on the merged line), drawn with Power Line (a pole on each
// point clicked, and nodes put in between so none is further from the next than a timber line's spacing, 40 m)
export const powerLinePath = definePath({
  kind: 'powerline', noun: ['power line', 'power lines'],
  is: isLine,
  pts: linePts,
  set: (e, q, gaps) => setPts(e.id)(q, gaps),
  closed: false,
  gaps: (e) => lineGaps(e),
  make(q, gaps, look) {
    if (look) return lineLike(look, q, gaps);
    return lineEntity(newLine(nextId('pwr'), q[0][0], q[0][1], filledIn({ q: [...q], gaps }, newKind().interval).path.q));
  },
  city: (e) => isCity(e),
  merge: {
    points: true,
    make: (home, q, gaps) => {
      const s = useEditor.getState();
      return lineLike(home, q as Pt[], gaps, s.selectedIds.map((id) => s.entities[id]).filter((x): x is EntityBase => !!x && x.id !== home.id));
    },
  },
  draw: {
    tool: 'place.powerline',
    done(q) {
      const iv = newKind().interval, what = iv > 100 ? 'towers' : 'poles', f = filledIn({ q: [...q], gaps: [] }, iv);
      useEditor.getState().addEntity(lineEntity(newLine(nextId('pwr'), q[0][0], q[0][1], f.path.q)), true, 'Draw power line');
      if (f.added) useEditor.getState().setStatus(`Power line drawn: ${f.path.q.length} ${what}, ${f.added} of them put in so none is more than ${iv} m from the next · each is a node: drag one, double-click the line to add one, a node to take it out`);
    },
  },
  // (a line of towers is drawn at their feet: its wires are 30 m up and hang far under its nodes' heights)
  lift: (e) => (e.data.pole === 'pylon' ? 0.4 : Number(e.data.height ?? 9)),
  // (a click on a pole or a wire: within a metre and a half of its line on the map)
  bodyReach: (e) => (e.data.pole === 'pylon' ? 8 : 1.5),
  duplicable: () => true,
  off: { round: 'a pole stands on each node: a rounded corner would be a run of poles a few centimetres apart' },
});

/**
 * How sure a click on a pole or a wire is (a pole is a pixel or two wide from afar, a wire one): right on it, as sure
 * as a click on street furniture (over a kerb or a wall beside it); within a few pixels of it, only over what has no
 * more to say (a road, a building, the ground), so a click on a kerb or a wall by a pole is still the kerb's or the
 * wall's.
 */
const ON_POLE = MENU_HIT.BODY + 2, ON_WIRE = MENU_HIT.BODY + 1, NEAR = MENU_HIT.BODY;

/** the row a drawn line is (its record's id: a line's own `pwr:<id>`; a run of the city's changed, drawn here as
 *  `city-<block>-<pole>`, is its `cpl:<block>:<pole>` row while the editor is open) */
function rowOf(rid: string): string | null {
  const ents = useEditor.getState().entities;
  if (ents[`pwr:${rid}`]) return `pwr:${rid}`;
  for (const e of Object.values(ents)) if (isLine(e) && pidOf(e) === rid) return e.id;
  return null;
}

/** the line a click hit: one of its poles or wires */
function lineHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = drawer?.lineAt(probe.ray);
  if (!h) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  // (Kobina, 7 Nov 2026: a run of the city's, once changed, could not be picked again: its hit named no row)
  const id = rowOf(h.id);
  return id ? { entityId: id, kind: 'powerline', subject: null, specificity: h.tight ? (h.wire ? ON_WIRE : ON_POLE) : NEAR, distance: h.distance } : null;
}

// ------------------------------------------------------------------ the city's lines
/** a run of the city's poles: each pole's block and index among its furniture, where it stands, which have lamps, which
 *  side of the line the road is (the lamps reach over it), whether its poles are timber */
interface CityRun { refs: [string, number][]; pts: Pt[]; lamps: number[]; lampSide: 1 | -1; timber: boolean }

const utility = (t: number) => t === PROP.utilityPole || t === PROP.utilityPoleLamp;
const blocks = () => host().worldEdits.data.blocks;
const hiddenPole = (key: string, j: number) => !!blocks()[key]?.furniture?.[j]?.hidden;
/** the city row a pole is in, once picked (`<block>:<pole>` -> row id) */
const poleRow = new Map<string, string>();

const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};
/** the blocks within r m of a point */
function blocksNear(x: number, y: number, r: number): string[] {
  const out = new Set<string>(), n = Math.max(1, Math.ceil((2 * r) / (host().frame.chunk / 2)));
  for (let a = 0; a <= n; a++) for (let c = 0; c <= n; c++) { const k = blockOfPoint(x - r + (2 * r * a) / n, y - r + (2 * r * c) / n); if (k) out.add(k); }
  return [...out];
}

/**
 * The run of the city's poles the pole (block `key`, index `j`) stands in: the poles the cable spans join to it, end to
 * end (from the blocks within 1.5 km that are read: a run is a street's, a few hundred metres), each still standing.
 */
function cityRun(key: string, j: number): CityRun | null {
  const b0 = loadedRoadBits(key);
  if (!b0 || j >= b0.fn) return null;
  const sx = b0.fX[j], sy = b0.fY[j];
  const refs: [string, number][] = [], at: number[] = [], kind: number[] = [], head: number[] = [], timber: boolean[] = [];
  const grid = new Map<string, number[]>(), cell = (x: number, y: number) => `${Math.floor(x)},${Math.floor(y)}`;
  // (the blocks read so far: the click reads those the run reaches before it is picked, unreadBy)
  const keys = blocksNear(sx, sy, 1500);
  for (const k of keys) {
    const b = loadedRoadBits(k);
    if (!b) continue;
    for (let i = 0; i < b.fn; i++) {
      if (!utility(b.fType[i]) || hiddenPole(k, i)) continue;
      const n = refs.length;
      refs.push([k, i]); at.push(b.fX[i], b.fY[i]); kind.push(b.fType[i]); head.push(b.fHead[i]); timber.push((b.fVar[i] & 1) === 1);
      const c = cell(b.fX[i], b.fY[i]);
      const list = grid.get(c);
      if (list) list.push(n); else grid.set(c, [n]);
    }
  }
  /** the pole standing at (x, y) (a span's end and its pole agree to a few cm: they are quantised in their own blocks) */
  const find = (x: number, y: number): number => {
    let best = -1, bd = 0.15;
    for (let gx = Math.floor(x) - 1; gx <= Math.floor(x) + 1; gx++) for (let gy = Math.floor(y) - 1; gy <= Math.floor(y) + 1; gy++) {
      for (const n of grid.get(`${gx},${gy}`) ?? []) { const d = Math.hypot(at[n * 2] - x, at[n * 2 + 1] - y); if (d < bd) { bd = d; best = n; } }
    }
    return best;
  };
  const links = new Map<number, number[]>();
  const link = (a: number, b: number) => { (links.get(a) ?? (links.set(a, []), links.get(a)!)).push(b); };
  for (const k of keys) {
    const b = loadedRoadBits(k);
    if (!b) continue;
    for (let c = 0; c < b.cn; c++) {
      const a = find(b.cQ[c * 4], b.cQ[c * 4 + 1]), d = find(b.cQ[c * 4 + 2], b.cQ[c * 4 + 3]);
      if (a >= 0 && d >= 0 && a !== d) { link(a, d); link(d, a); }
    }
  }
  const start = find(sx, sy);
  if (start < 0) return null;
  // its poles, then from one end of them to the other
  const seen = new Set<number>([start]), todo = [start];
  while (todo.length) for (const n of links.get(todo.pop()!) ?? []) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  let end = start;
  for (const n of seen) if ((links.get(n)?.length ?? 0) <= 1) { end = n; break; }
  const order: number[] = [end], went = new Set<number>([end]);
  for (;;) {
    const next = (links.get(order[order.length - 1]) ?? []).find((n) => !went.has(n));
    if (next === undefined) break;
    order.push(next); went.add(next);
  }
  const pts: Pt[] = order.map((n) => [+at[n * 2].toFixed(2), +at[n * 2 + 1].toFixed(2)]);
  // the lamps reach over the road: the side of the line the poles face
  let side = 0;
  order.forEach((n, i) => {
    if (kind[n] !== PROP.utilityPoleLamp || order.length < 2) return;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    side += Math.sin(head[n]) * -(b[1] - a[1]) + Math.cos(head[n]) * (b[0] - a[0]);
  });
  const lamps = order.flatMap((n, i) => (kind[n] === PROP.utilityPoleLamp ? [i] : []));
  return { refs: order.map((n) => refs[n]), pts, lamps, lampSide: side < 0 ? -1 : 1, timber: timber[order[0]] };
}

/** the blocks within reach of a run's poles (a cable is 80 m at most) not read yet: a run picked before they were was cut
 *  short at them (Kobina, 7 Nov 2026: a street's poles came as runs of one, two or six from one load to the next) */
function unreadBy(pts: readonly Pt[]): string[] {
  const out = new Set<string>();
  for (const [x, y] of pts) for (const k of blocksNear(x, y, 100)) if (!roadBitsRead(k)) out.add(k);
  return [...out];
}

/** Ctrl or Cmd at the last press (a run picked once its blocks are read is added to the selection as the click asked) */
let pressAdd = false;
addEventListener('pointerdown', (e) => { pressAdd = e.ctrlKey || e.metaKey; }, { capture: true, passive: true });

/** a city run as a row, as the city has it */
function cityEntity(id: string, run: CityRun): EntityBase {
  const s = POLE_SPECS.city;
  const r: PowerLinePlace = {
    id: '', x: run.pts[0][0], y: run.pts[0][1], turn: 0, poles: run.pts.length, height: s.ref, pts: run.pts, timber: run.timber || undefined,
    lamps: run.lamps.length ? run.lamps : undefined, lampSide: run.lampSide,
  };
  const e = lineEntity(r, id, run);
  // (what it is as the city has it: changed from this, it is drawn as an edited line and the city's poles go)
  const { hidden: _h, ...rec0 } = recOf(e);
  (e.data.city as { rec0: string }).rec0 = JSON.stringify(rec0);
  return e;
}

/** the city's poles of a row taken out (or put back), their blocks' street detail made again */
function cityPoles(refs: [string, number][], off: boolean): void {
  const bl = blocks(), touched = new Set<string>();
  for (const [key, j] of refs) {
    const cur = bl[key]?.furniture?.[j];
    if (!!cur?.hidden === off) continue;
    if (off) ((bl[key] ??= {}).furniture ??= {})[j] = { hidden: true };
    else if (cur) {
      const b = bl[key]!, all = b.furniture!;
      delete all[j];
      if (!Object.keys(all).length) delete b.furniture;
      if (!Object.keys(b).length) delete bl[key];
    }
    touched.add(key);
  }
  for (const k of touched) regenBlock(k, ['detail']);
}

/** a city row written: as the city has it, nothing (the city's poles stand); otherwise its poles out, and, shown, the
 *  line drawn here */
function writeCity(e: EntityBase, gone = false): void {
  const c = e.data.city as { poles: [string, number][]; rec0: string };
  const r = recOf(e), { hidden, ...look } = r, same = !gone && !hidden && JSON.stringify(look) === c.rec0;
  for (const [k, j] of c.poles) poleRow.set(`${k}:${j}`, e.id);
  cityPoles(c.poles, !same);
  const had = lines.has(r.id);
  if (same || hidden || gone) lines.delete(r.id); else lines.set(r.id, r);
  if (had || lines.has(r.id)) flush();
}

const B0 = new THREE.Vector3(), B1 = new THREE.Vector3(), ON = new THREE.Vector3();
/** a city pole or a cable a click hit, and how far along the ray */
function cityHit(probe: MenuProbe): MenuHitCandidate | null {
  if (!cityShown('power')) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y), o = probe.ray.origin, dir = probe.ray.direction, t = host().terrain;
  // (what the depth hit, or 400 m along the ray: a pole or a cable is often missed by the depth pick)
  const pd = p ? o.distanceTo(p) : 400, reach = Math.min(pd, 400);
  const cx = o.x, cy = -o.z, sx = dir.x * reach, sy = -dir.z * reach, sl2 = sx * sx + sy * sy || 1e-9;
  const onTrack = (x: number, y: number, r: number) => {
    const u = Math.max(0, Math.min(1, ((x - cx) * sx + (y - cy) * sy) / sl2));
    return Math.hypot(cx + sx * u - x, cy + sy * u - y) < r;
  };
  const keys = new Set<string>();
  for (let u = 0; u <= 1; u += 0.25) for (const k of blocksNear(cx + sx * u, cy + sy * u, 20)) keys.add(k);
  let best: { key: string; j: number; d: number; spec: number } | null = null;
  /** within a few pixels of the segment B0-B1: how far along the ray, and how sure (right on it: `on`, else NEAR) */
  const near = (on: number, core: number, px: number): { d: number; spec: number } | null => {
    const d = Math.sqrt(probe.ray.distanceSqToSegment(B0, B1, ON)), dist = ON.distanceTo(o);
    return d < Math.max(core, dist * 0.006) ? { d: dist, spec: d < Math.max(core * 0.6, dist * px) ? on : NEAR } : null;
  };
  const better = (h: { d: number; spec: number }) => !best || h.spec > best.spec || (h.spec === best.spec && h.d < best.d);
  for (const key of keys) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    for (let j = 0; j < b.fn; j++) {
      if (!utility(b.fType[j]) || !onTrack(b.fX[j], b.fY[j], 10) || hiddenPole(key, j)) continue;
      const x = b.fX[j], y = b.fY[j], g = t.heightAt(x, y);
      B0.set(x, g, -y); B1.set(x, g + CITY_POLE_H, -y);
      const h = near(ON_POLE, 0.4, 0.0025);
      if (h && better(h)) best = { key, j, ...h };
    }
    // a cable: each of its wires as the street detail strings it (src/gen/roads.ts: the pole's insulators there,
    // src/data/powerLines.ts cityWiresAt; across the span here, sagging), in four chords; picked by the pole at its nearer
    // end
    for (let c = 0; c < b.cn; c++) {
      const x0 = b.cQ[c * 4], y0 = b.cQ[c * 4 + 1], x1 = b.cQ[c * 4 + 2], y1 = b.cQ[c * 4 + 3], len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 2 || len > 80 || !onTrack((x0 + x1) / 2, (y0 + y1) / 2, len / 2 + 5)) continue;
      const g0 = t.heightAt(x0, y0), g1 = t.heightAt(x1, y1), nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
      let h: { d: number; spec: number } | null = null, hx = 0, hy = 0;
      for (const w of cityWiresAt(x0, y0)) {
        const at = (f: number, v: THREE.Vector3) => v.set(x0 + (x1 - x0) * f + nx * w.off, g0 + (g1 - g0) * f + w.z - w.sag * len * 4 * f * (1 - f), -(y0 + (y1 - y0) * f + ny * w.off));
        for (let k = 0; k < 4; k++) {
          at(k / 4, B0); at((k + 1) / 4, B1);
          const hk = near(ON_WIRE, 0.25, 0.002);
          if (hk && (!h || hk.spec > h.spec || (hk.spec === h.spec && hk.d < h.d))) { h = hk; hx = ON.x; hy = -ON.z; }
        }
      }
      if (!h || !better(h)) continue;
      // (the pole at the cable's nearer end to the click)
      const first = Math.hypot(hx - x0, hy - y0) <= Math.hypot(hx - x1, hy - y1);
      const px = first ? x0 : x1, py = first ? y0 : y1;
      for (const k2 of blocksNear(px, py, 1)) {
        const b2 = loadedRoadBits(k2);
        if (!b2) continue;
        for (let j = 0; j < b2.fn; j++) if (utility(b2.fType[j]) && Math.hypot(b2.fX[j] - px, b2.fY[j] - py) < 0.15 && !hiddenPole(k2, j)) best = { key: k2, j, ...h };
      }
    }
  }
  const b = best as { key: string; j: number; d: number; spec: number } | null;
  if (!b || pd < b.d - 1.5) return null;
  const row = poleRow.get(`${b.key}:${b.j}`), id = row && useEditor.getState().entities[row] ? row : `cpl:${b.key}:${b.j}`;
  return { entityId: id, kind: 'powerline', subject: { city: { key: b.key, j: b.j } }, specificity: b.spec, distance: b.d };
}

const box = new THREE.Box3();
export function powerLinesModule(): AccraModule {
  return {
    id: 'powerlines',
    title: 'Power Lines',
    kind: 'powerline',
    seed() {
      lines.clear();
      poleRow.clear();
      const saved = host().worldEdits.data.powerLines ?? [];
      for (const r of saved) lines.set(r.id, r);
      if (saved.length) void drawerReady();
      return [entity({ id: GROUP, name: 'Power lines', kind: 'group', data: { undeletable: true } }), ...saved.map((r) => lineEntity(r))];
    },
    apply(e) {
      if (!isLine(e)) return;
      if (isCity(e)) { writeCity(e); return; }
      const r = recOf(e), was = lines.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      lines.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isLine(e) || teardown.on) return;
      if (isCity(e)) { writeCity(e, true); return; }
      lines.delete(pidOf(e));
      flush();
    },
    ...powerLinePath.hooks,
    bounds(e, out) {
      if (!isLine(e)) return false;
      const r = recOf(e);
      box.makeEmpty();
      for (const [x, y] of polesOf(r)) {
        const g = host().terrain.heightAt(x, y);
        box.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + r.height, -y));
      }
      out.copy(box);
      return true;
    },
    save() {
      const list = [...lines.values()], d = host().worldEdits.data;
      if (list.length) d.powerLines = list; else delete d.powerLines;
    },
    createEntity: (pos) => createPowerLine(pos),
    // a run of the city's poles as a row: the whole run, its blocks read first where it reaches into one not read yet
    // (then picked as the click asked, if nothing else was picked meanwhile; a few rounds at most, a block each way)
    materialise(hit) {
      const sub = hit.subject as { city?: { key: string; j: number } } | null;
      if (!sub?.city) return;
      const { key, j } = sub.city, add = pressAdd, before = useEditor.getState().selectedIds;
      const make = (late: boolean, round: number): void => {
        const b = loadedRoadBits(key), run = cityRun(key, j), missing = run ? unreadBy(run.pts) : b ? unreadBy([[b.fX[j], b.fY[j]]]) : [key];
        if (missing.length && round < 6) {
          if (!late) useEditor.getState().setStatus('Reading the blocks this line of poles runs through…');
          void Promise.all(missing.map(blockRoadBits)).then(() => {
            if (useEditor.getState().selectedIds === before && !useEditor.getState().entities[hit.entityId]) make(true, round + 1);
          });
          return;
        }
        if (!run) { useEditor.getState().setStatus('That block\'s poles could not be read'); return; }
        const e = cityEntity(hit.entityId, run);
        for (const [k, i] of run.refs) poleRow.set(`${k}:${i}`, e.id);
        useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } }));
        keepShown([e]);
        if (late) { useEditor.getState().select([e.id], add); useEditor.getState().setStatus(''); }
      };
      make(false, 0);
    },
    contextMenu: {
      hitTest(p) {
        const a = lineHit(p), b = cityHit(p);
        return !a ? b : !b ? a : a.specificity !== b.specificity ? (a.specificity > b.specificity ? a : b) : (a.distance ?? 0) <= (b.distance ?? 0) ? a : b;
      },
      provider: () => null,
    },
  };
}
