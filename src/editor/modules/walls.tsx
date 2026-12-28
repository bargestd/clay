// Compound walls (Kobina, 15 Oct 2026: "select walls and edit them, and add walls to the walls"). The city's walls come
// from the pipeline's plots stage, a few hundred lines a block, built by the generation workers on High and Ultra
// (src/gen/walls.ts) as the buildings are. In an isolated block a click on a wall picks it (a row under the block's
// Walls, which also lists them all), and Properties (src/editor/panels/wall.tsx) sets its height, material and colour;
// the eye or Delete hides it. The Draw Wall tool lays new walls, drawn as every line in the editor is
// (src/editor/draw.ts): click along the ground (a point snaps to a wall's corner within 1.5 m), Enter or a double-click
// ends it, Esc drops it; they are rows under "Drawn walls", built by the same code as the city's. Any wall
// selected (Kobina, 16 Oct 2026: "see the wall path and edit the nodes") shows its line and a handle on each corner: a
// handle is dragged along the ground, a double-click on one takes it out, on the wall adds one there; the gizmo moves
// and turns the whole wall; the node menu breaks it apart, joins it across a gap, breaks a part away or deletes a
// stretch (src/editor/paths.ts: one wall in parts; a city wall given a gap becomes a drawn wall in its place, its look
// kept, Kobina, 6 Nov 2026). Saved in world.json `blocks["ci,cj"].walls` (`edits` by the wall's index in the block, with
// `pts` when a city wall's line changed; `added`: a drawn wall is kept in the block of its first point).
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { gapsIn } from '../paths';
import { definePath } from '../pathKind';
import { yardOver, yardOwner, type Owner } from '../yardFrame';
import { host } from '../host';
import { pickPoint } from '../pick';
import { cityShown } from './cityLayers';
import { regenBlock } from '../regen';
import { carriedKind } from '../carry';
import { blockWalls, loadedWalls } from '../blockData';
import { absorbedInto } from '../merge';
import { addBlockGroup, blockGroupList } from '../extensions';
import { useTools } from '../tools';
import { WALL_MATS, wallNameOf, type WallEdit, type WallLine } from '../../data/worldEdits';
import { FENCES, WALL_MAT, cityWallOpts, drawnWallOpts, wallOpts, type WallOptEdit, type WallOpts } from '../../gen/wallStyles';
import { keepShown } from '../shown';
import { pickRs, turfReady } from '../turfWasm';
import { surfaceLookOf } from '../../surface/look';

const DRAWN = 'g:walls';
const isWall = (e: EntityBase) => e.kind === 'wall';
export const isDrawn = (e: EntityBase) => isWall(e) && e.data.drawn === true;

const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};

/** every block a line passes through (they are built again when it changes) */
function blocksOf(pts: readonly (readonly [number, number])[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 100));
    for (let k = 0; k <= n; k++) { const key = blockOfPoint(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n); if (key) out.add(key); }
  }
  return out;
}

// ------------------------------------------------------------------ the city's walls
const cityId = (key: string, i: number) => `wall:${key}:${i}`;

/** a city wall's line as the data has it */
export function dataPts(key: string, i: number): Pt[] {
  const d = loadedWalls(key), out: Pt[] = [];
  if (!d || i >= d.n) return out;
  for (let k = d.at[i]; k < d.at[i + 1]; k += 2) out.push([d.pts[k], d.pts[k + 1]]);
  return out;
}

function cityWall(key: string, i: number): EntityBase | null {
  const d = loadedWalls(key);
  if (!d || i >= d.n) return null;
  const ed = host().worldEdits.data.blocks[key]?.walls?.edits?.[i] ?? {};
  const q = ed.pts ?? dataPts(key, i);
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x; cy += y; }
  cx /= q.length; cy /= q.length;
  return entity({
    // (under its block's Walls when the block is open in Layers; picked in the view in a block that is not, at the top)
    id: cityId(key, i), name: `${WALL_MATS[ed.mat ?? d.mat[i]] ?? 'Wall'} ${i}`, kind: 'wall', parentId: useEditor.getState().entities[`block:${key}:walls`] ? `block:${key}:walls` : null,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !ed.hidden,
    data: { block: key, i, mat: ed.mat ?? d.mat[i], h: ed.h ?? d.h[i], colour: ed.colour ?? '', src: d.src[i], baseMat: d.mat[i], baseH: d.h[i],
      local: q.map(([x, y]) => [x - cx, y - cy]), surfaceLook: ed.surfaceLook ?? null, ...cityOpts(key, i, ed) },
  });
}

// ------------------------------------------------------------------ a wall's options (piers, spikes, stagger, a rail's faces, a barrier's tapers)
const OPT_KEYS = ['piers', 'pierW', 'pierD', 'pierEvery', 'spikes', 'stagger', 'faces', 'taperA', 'taperB', 'plinth',
  'rails', 'gate', 'gateAt', 'barb', 'barbLean', 'barbGap', 'barbEvery', 'barbRust'] as const;
/** a city wall's options as the city has them (the walls job's: src/gen/wallStyles.ts), and with its edit */
function cityOpts(key: string, i: number, ed: WallOptEdit): WallOpts & { baseOpts: WallOpts } {
  const d = loadedWalls(key)!, [ci, cj] = key.split(',').map(Number);
  const base = cityWallOpts(d.mat[i], d.cs[i], d.first + i, ci, cj, host().q.wallPiers > 0);
  return { ...wallOpts(base, ed), baseOpts: base };
}
/** a wall's options for a type it is given in Properties: a drawn wall's type's own, a city wall's as the city would
 *  have them for that type */
export function optsForType(e: EntityBase, mat: number): WallOpts {
  if (isDrawn(e)) return drawnWallOpts(mat);
  const key = String(e.data.block), i = Number(e.data.i), d = loadedWalls(key), [ci, cj] = key.split(',').map(Number);
  return d ? cityWallOpts(mat, d.cs[i], d.first + i, ci, cj, host().q.wallPiers > 0) : drawnWallOpts(mat);
}
/** the options of an entity's data that differ from `base`, as an edit's fields */
function optsEdit(d: Record<string, unknown>, base: WallOpts): WallOptEdit {
  const out: WallOptEdit = {};
  for (const k of OPT_KEYS) {
    const v = d[k];
    if (v === undefined) continue;
    if (typeof base[k] === 'boolean') { if (!!v !== base[k]) (out as Record<string, unknown>)[k] = !!v; }
    else if (Math.abs(Number(v) - Number(base[k])) > 0.004) (out as Record<string, unknown>)[k] = +Number(v).toFixed(2);
  }
  return out;
}

/** a city wall's entity into its edit (only what differs from the data) */
function writeCity(e: EntityBase): void {
  const key = String(e.data.block), i = Number(e.data.i), d = e.data;
  const want: WallEdit = {};
  if (!shown(e)) want.hidden = true;
  // (deleted by a merge into another: its edit is that alone)
  if (!d.gone) {
    if (Number(d.h) !== Number(d.baseH)) want.h = +Number(d.h).toFixed(2);
    if (Number(d.mat) !== Number(d.baseMat)) want.mat = Number(d.mat);
    if (d.colour) want.colour = String(d.colour);
    const conc = surfaceLookOf(d);
    if (conc) want.surfaceLook = conc;
    if (d.baseOpts) Object.assign(want, optsEdit(d, d.baseOpts as WallOpts));
    // (its line, when it was moved, turned or reshaped)
    const now = wallPts(e), base = dataPts(key, i);
    if (base.length && (now.length !== base.length || now.some(([x, y], k) => Math.abs(x - base[k][0]) > 0.02 || Math.abs(y - base[k][1]) > 0.02))) want.pts = now;
  }
  const blocks = host().worldEdits.data.blocks;
  const cur = blocks[key]?.walls?.edits?.[i];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {}), w = (b.walls ??= {}), all = (w.edits ??= {});
  if (Object.keys(want).length) all[i] = want; else delete all[i];
  if (!Object.keys(all).length) delete w.edits;
  if (!Object.keys(w).length) delete b.walls;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, ['walls']);
}

/** a block's Walls row opened: a row for each of its walls */
async function expandWalls(key: string): Promise<void> {
  const d = await blockWalls(key);
  const s = useEditor.getState();
  if (!d) { s.setStatus(`No compound walls in block ${key} (they are on High and Ultra, where the data has them)`); return; }
  const add: Record<string, EntityBase> = {};
  for (let i = 0; i < d.n; i++) if (!s.entities[cityId(key, i)]) { const e = cityWall(key, i); if (e) add[e.id] = e; }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  keepShown(Object.values(add));
}

// ------------------------------------------------------------------ a wall's line
/** a wall's line now (drawn or the city's): its points about its middle, turned and moved with its row */
function wallPts(e: EntityBase): Pt[] {
  if (!Array.isArray(e.data.local)) return isDrawn(e) ? [] : dataPts(String(e.data.block), Number(e.data.i));
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return (e.data.local as Pt[]).map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)]);
}

/** points on the ground (local metres) as a wall's own, about its row's place and turn */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

/** a wall's line set from its handles, with where it is broken when `gaps` is given (a drawn wall's only: the city's
 *  are one run). The history step is the caller's */
const setPts = (id: string) => (q: Pt[], gaps?: number[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const data: Record<string, unknown> = { ...cur.data, local: localOf(cur, q) };
  if (gaps && isDrawn(cur)) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
  useEditor.getState().updateEntity(id, { data });
};
/** where a wall is broken (a drawn one's; the city's are one run) */
const wallGaps = (e: EntityBase, n = wallPts(e).length): number[] => (isDrawn(e) ? gapsIn(e.data, n) : []);
// ------------------------------------------------------------------ drawn walls
/** a drawn wall's record id: its row's (a copy made with Duplicate has a row id of its own, so a record of its own) */
const recId = (e: EntityBase): string => (e.id.startsWith('dwall:') ? e.id.slice(6) : e.id);
/** the telecom mast a fence is filed under (its record's id; src/editor/mastFence.ts), or undefined */
const mastIdOf = (e: EntityBase): string | undefined => {
  const p = e.parentId ? useEditor.getState().entities[e.parentId] : undefined;
  return p?.kind === 'asset' ? (p.id.startsWith('asset:') ? p.id.slice(6) : p.id) : undefined;
};
/** where a mast stands (its row, or its record before the rows are there), and its row's id */
function mastAt(id: string): { row: string; x: number; y: number; z: number; turn: number; hidden: boolean } | null {
  const all = useEditor.getState().entities, e = all[`asset:${id}`] ?? all[id];
  if (e) { const w = worldOf(e); return { row: e.id, x: w.x, y: w.y, z: w.z, turn: w.rotationY, hidden: !e.visible }; }
  const r = host().worldEdits.data.assets?.find((a) => a.id === id);
  return r ? { row: `asset:${id}`, x: r.x, y: host().terrain.heightAt(r.x, r.y) + r.dz, z: -r.y, turn: r.turn, hidden: !!r.hidden } : null;
}

function drawnRec(e: EntityBase): WallLine {
  const q = wallPts(e), gaps = wallGaps(e, q.length);
  // (its own foot heights, WallLine zs, kept while it has as many points: walls on a model's bank, as Alajo's. Without
  // them the editor's first sync after boot wrote the wall again on the terrain, inside the bank: the rails "vanished")
  const zs = Array.isArray(e.data.zs) && e.data.zs.length === q.length ? (e.data.zs as number[]).map(Number) : undefined;
  const mast = mastIdOf(e);
  const r: WallLine = { id: recId(e), pts: q, ...(zs ? { zs } : {}), ...(gaps.length ? { gaps } : {}), h: Number(e.data.h), mat: Number(e.data.mat) };
  if (e.data.colour) r.colour = String(e.data.colour);
  const conc = surfaceLookOf(e.data);
  if (conc) r.surfaceLook = conc;
  Object.assign(r, optsEdit(e.data, drawnWallOpts(r.mat)));
  if (Array.isArray(e.data.look)) r.look = e.data.look as [number, number, number];
  if (!shown(e)) r.hidden = true;
  if (e.name !== wallNameOf(r.mat)) r.name = e.name;
  if (mast) r.mast = mast;
  const yard = yardOver(e);
  if (yard) r.yard = yard;
  return r;
}

/** a drawn wall's row; `about`: what it is filed under, where that has no row yet (a substation being placed) */
export function drawnEntity(r: WallLine, about?: Owner): EntityBase {
  let cx = 0, cy = 0;
  for (const [x, y] of r.pts) { cx += x; cy += y; }
  cx /= r.pts.length; cy /= r.pts.length;
  const g = host().terrain.heightAt(cx, cy), m = about ?? (r.mast ? mastAt(r.mast) : yardOwner(r.yard));
  const c = m ? Math.cos(m.turn) : 1, s = m ? Math.sin(m.turn) : 0, dx = cx - (m?.x ?? 0), dz = -cy - (m?.z ?? 0);
  return entity({
    id: `dwall:${r.id}`, name: r.name ?? wallNameOf(r.mat), kind: 'wall', parentId: m?.row ?? DRAWN,
    // (a mast's fence, a substation's walls: filed under it, its place and turn the mast's own; hidden with it, it is not hidden itself)
    position: m ? [dx * c - dz * s, g - m.y, dx * s + dz * c] : [cx, g, -cy], rotation: [0, m ? -m.turn : 0, 0], visible: !r.hidden || !!m?.hidden,
    // (to the mm, as a reshape's: its corners come back to the cm they were saved at, which rounding both to the cm
    // could move by one)
    data: { drawn: true, local: r.pts.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]), h: r.h, mat: r.mat, colour: r.colour ?? '', surfaceLook: r.surfaceLook ?? null, ...(r.look ? { look: r.look } : {}),
      ...wallOpts(drawnWallOpts(r.mat), r),
      ...(r.gaps?.length ? { gaps: [...r.gaps] } : {}), ...(r.zs?.length === r.pts.length ? { zs: [...r.zs] } : {}) },
  });
}

/** a new drawn wall along `q` (broken at `gaps`) in the look of wall `e` (the city's colour kept: its building's type
 *  and palette) */
function wallLike(e: EntityBase, q: Pt[], gaps: number[] = []): EntityBase {
  let look = Array.isArray(e.data.look) ? (e.data.look as [number, number, number]) : undefined;
  if (!isDrawn(e) && !look) {
    const d = loadedWalls(String(e.data.block)), i = Number(e.data.i);
    if (d && i < d.n) look = [d.typ[i], d.cs[i], d.pal[i]];
  }
  return drawnEntity({ id: nextId('wall'), pts: q, ...(gaps.length ? { gaps } : {}), h: +Number(e.data.h).toFixed(2), mat: Number(e.data.mat), ...(e.data.colour ? { colour: String(e.data.colour) } : {}),
    ...(surfaceLookOf(e.data) ? { surfaceLook: surfaceLookOf(e.data) } : {}), ...(look ? { look } : {}), ...(isDrawn(e) && e.name !== wallNameOf(Number(e.data.mat)) ? { name: e.name } : {}),
    // (its options as it had them: a fence's low wall, a wall's piers and spikes)
    ...optsEdit(e.data, drawnWallOpts(Number(e.data.mat))) });
}


/** where each drawn wall is kept (its id -> block) and the blocks it passes through */
const keptIn = new Map<string, { key: string; blocks: Set<string> }>();

function writeDrawn(rec: WallLine | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptIn.get(id);
  if (was) {
    const w = blocks[was.key]?.walls;
    if (w?.added) { w.added = w.added.filter((a) => a.id !== id); if (!w.added.length) delete w.added; }
    if (w && !Object.keys(w).length) delete blocks[was.key]!.walls;
    if (blocks[was.key] && !Object.keys(blocks[was.key]).length) delete blocks[was.key];
  }
  const touched = new Set(was?.blocks ?? []);
  const key = rec ? blockOfPoint(rec.pts[0][0], rec.pts[0][1]) : null;
  if (rec && key) {
    const b = (blocks[key] ??= {}), w = (b.walls ??= {});
    (w.added ??= []).push(rec);
    const through = blocksOf(rec.pts);
    for (const k of through) touched.add(k);
    touched.add(key);
    keptIn.set(id, { key, blocks: through });
  } else keptIn.delete(id);
  // (the block that keeps it builds all of it; the others it crosses are built again for what was there before)
  for (const k of touched) regenBlock(k, ['walls']);
}

// a bake's new numbering of the wall packs (src/editor/carry.ts)
carriedKind('walls', {
  row: 'wall', layers: ['walls'],
  drawn: {
    row: 'dwall', kept: keptIn, entity: (r) => drawnEntity(r as WallLine),
    keep: (key, r) => { const through = blocksOf((r as WallLine).pts); keptIn.set(r.id, { key, blocks: through }); return [key, ...through]; },
  },
});

// ------------------------------------------------------------------ the draw tool
/** a point near a wall's corner snaps to it (within 1.5 m): the city's walls of the isolated blocks, and drawn ones */
function snap(x: number, y: number): [number, number] {
  let best: [number, number] = [x, y], bd = 1.5;
  const s = useEditor.getState();
  for (const key of s.isolated) {
    const d = loadedWalls(key);
    if (!d) continue;
    for (let k = 0; k < d.pts.length; k += 2) { const dd = Math.hypot(d.pts[k] - x, d.pts[k + 1] - y); if (dd < bd) { bd = dd; best = [d.pts[k], d.pts[k + 1]]; } }
  }
  for (const e of Object.values(s.entities)) if (isDrawn(e)) for (const [px, py] of wallPts(e)) { const dd = Math.hypot(px - x, py - y); if (dd < bd) { bd = dd; best = [px, py]; } }
  return [+best[0].toFixed(2), +best[1].toFixed(2)];
}

/** whether a city wall's line differs from the data's */
export const wallMoved = (e: EntityBase): boolean => !isDrawn(e) && !!host().worldEdits.data.blocks[String(e.data.block)]?.walls?.edits?.[Number(e.data.i)]?.pts;

/** a city wall's line back as the data has it (its row on the line's middle, not turned) */
export function wallBack(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || isDrawn(cur)) return;
  const q = dataPts(String(cur.data.block), Number(cur.data.i));
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  s.pushHistory('Wall line');
  s.updateEntity(e.id, { position: [cx, host().terrain.heightAt(cx, cy), -cy], rotation: [0, 0, 0], data: { ...cur.data, local: q.map(([x, y]) => [x - cx, y - cy]) } });
}

// a wall is a path (src/editor/pathKind.ts): its corners dragged, added and taken out, one wall in parts (a city wall given
// a gap becomes a drawn wall in its place, in its look), merged end to end, drawn with Draw Wall (a point snapping to
// walls' corners within 1.5 m), put back where the city has it
export const wallPath = definePath({
  kind: 'wall', noun: ['wall', 'walls'],
  is: isWall,
  pts: wallPts,
  set: (e, q, gaps) => setPts(e.id)(q, gaps),
  closed: false,
  gaps: (e) => wallGaps(e),
  make(q, gaps, look) {
    if (look) return wallLike(look, q, gaps);
    const t = useTools.getState();
    return drawnEntity({ id: nextId('wall'), pts: q, ...(gaps.length ? { gaps } : {}), h: t.wallHeight, mat: t.wallMat });
  },
  city: (e) => !isDrawn(e),
  back: { moved: wallMoved, run: wallBack },
  // (a guard rail with its beams on one side of its line runs one way: turned round, they face the other side)
  flip: { label: () => 'Turn round (its beams on the other side)', when: (e) => Number(e.data.mat) === WALL_MAT.guardrail && Number(e.data.faces ?? 0) > 0 },
  draw: { tool: 'wall.draw', snap },
  bodyReach: () => 0.8,
  origin: (e) => (isDrawn(e) ? '' : e.data.src === 1 ? ' · mapped in OpenStreetMap' : e.data.src === 2 ? ' · a jersey barrier laid along its road' : ' · laid out by the plots stage'),
});

// ------------------------------------------------------------------ picking and the outline
const P = new THREE.Vector3(), NO_GAPS = new Uint32Array(0);
void turfReady();
/** walls' lines one after another, as the picks take them (wasm/accra-turf walls.rs): their points, where each begins, and
 *  the points whose stretch on is a gap */
function packed(rows: readonly EntityBase[]): [Float64Array, Uint32Array, Uint32Array] {
  const pts: number[] = [], at = [0], broken: number[] = [];
  for (const e of rows) {
    const q = wallPts(e), n = pts.length / 2;
    for (const k of wallGaps(e, q.length)) broken.push(n + k);
    for (const [x, y] of q) pts.push(x, y);
    at.push(pts.length);
  }
  return [Float64Array.from(pts), Uint32Array.from(at), Uint32Array.from(broken)];
}
function wallHit(probe: MenuProbe): MenuHitCandidate | null {
  const T = pickRs();
  if (!T) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y), o = probe.ray.origin, r = probe.ray.direction, land = host().terrain;
  const drawn = Object.values(useEditor.getState().entities).filter((e) => isDrawn(e) && shown(e));
  // a mesh fence, each stretch an upright panel from the ground to its top: the mesh is not in the depth the pointer's point
  // is read from, so a click on it lands on what is behind
  const fences = drawn.filter((e) => FENCES.has(Number(e.data.mat)));
  const hits = T.line_rays(Float64Array.of(o.x, -o.z, o.y), Float64Array.of(r.x, -r.z, r.y), ...packed(fences), p ? o.distanceTo(p) + 0.3 : 2000);
  for (let k = 0; k < hits.length; k += 4) {
    const e = fences[hits[k + 1]], up = o.y + r.y * hits[k] - land.heightAt(hits[k + 2], hits[k + 3]);
    // (over a placed model's hit: a mast is hit by its box, wider than its fence where its dishes stand out, while this
    // one is known to be in front of what is drawn under the pointer)
    if (up > -0.1 && up < Number(e.data.h) + 0.05) return { entityId: e.id, kind: 'wall', subject: null, specificity: MENU_HIT.BODY + 3, distance: hits[k] };
  }
  if (!p) return null;
  const x = p.x, y = -p.z, h = host();
  let best: { id: string; key?: string; i?: number; d: number } | null = null;
  const g = h.terrain.heightAt(x, y);
  T.line_dists(x, y, ...packed(drawn)).forEach((d, i) => {
    if (d < 0.6 && p.y > g - 0.5 && p.y < g + Number(drawn[i].data.h) + 0.6 && (!best || d < best.d)) best = { id: drawn[i].id, d };
  });
  // the city's: in the block of the point and any within a metre of it (read round the camera while the editor is open:
  // src/editor/modules/gates.tsx readNear), isolated or not, as kerbs and pavements are (Kobina, 5 Nov 2026: walls were
  // picked only in isolated blocks)
  const near = new Set<string>();
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const k = blockOfPoint(x + dx, y + dy); if (k) near.add(k); }
  for (const key of near) {
    const d = loadedWalls(key);
    if (!d) { void blockWalls(key); continue; }
    const eds = h.worldEdits.data.blocks[key]?.walls?.edits, far = T.line_dists(x, y, Float64Array.from(d.pts), Uint32Array.from(d.at), NO_GAPS);
    for (let i = 0; i < d.n; i++) {
      if (eds?.[i]?.hidden) continue;
      // (a wall moved in the editor is where its edit says)
      const moved = eds?.[i]?.pts, dd = moved ? T.line_dists(x, y, Float64Array.from(moved.flat()), Uint32Array.of(0, moved.length * 2), NO_GAPS)[0] : far[i];
      if (dd > 0.6) continue;
      const top = eds?.[i]?.h ?? d.h[i];
      if (p.y < g - 0.5 || p.y > g + top + 0.6) continue;
      if (!best || dd < best.d) best = { id: cityId(key, i), key, i, d: dd };
    }
  }
  if (!best) return null;
  return { entityId: best.id, kind: 'wall', subject: best.key ? { key: best.key, i: best.i } : null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) };
}

export function lineOf(e: EntityBase): number[] {
  return wallPts(e).flat();
}
/** a wall's line and where it is broken (src/editor/paths.ts) */
export function wallLine(e: EntityBase): { q: Pt[]; gaps: number[] } {
  const q = wallPts(e);
  return { q, gaps: wallGaps(e, q.length) };
}

export function wallsModule(): AccraModule {
  return {
    id: 'walls',
    title: 'Walls and fences',
    kind: 'wall',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'walls')) addBlockGroup({ key: 'walls', title: 'Walls', expand: (block) => void expandWalls(block) });
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: DRAWN, name: 'Drawn walls and fences', kind: 'group', data: { undeletable: true } })];
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.walls?.added ?? []) {
        // (a settlement's walls are its row's: src/editor/modules/settlements.tsx)
        if (r.settlement) continue;
        keptIn.set(r.id, { key, blocks: blocksOf(r.pts) });
        out.push(drawnEntity(r));
      }
      return out;
    },
    apply(e) {
      if (!isWall(e)) return;
      if (!isDrawn(e)) { writeCity(e); return; }
      const rec = drawnRec(e), id = rec.id, was = keptIn.get(id);
      const cur = was ? host().worldEdits.data.blocks[was.key]?.walls?.added?.find((a) => a.id === id) : undefined;
      if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
      writeDrawn(rec, id);
    },
    removed(e) {
      if (!isWall(e) || teardown.on) return;
      // (the city's: hidden, as a building is, its edit only that when it went into another; a drawn one: gone)
      if (isDrawn(e)) writeDrawn(null, recId(e));
      else writeCity({ ...e, visible: false, data: absorbedInto(e.id) ? { ...e.data, gone: true } : e.data });
    },
    ...wallPath.hooks,
    bounds(e, out) {
      if (!isWall(e)) return false;
      const q = lineOf(e), h = host();
      if (q.length < 4) return false;
      out.makeEmpty();
      for (let k = 0; k < q.length; k += 2) {
        const g = h.terrain.heightAt(q[k], q[k + 1]);
        out.expandByPoint(new THREE.Vector3(q[k], g, -q[k + 1])).expandByPoint(new THREE.Vector3(q[k], g + Number(e.data.h), -q[k + 1]));
      }
      out.expandByScalar(0.3);
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { key: string; i: number } | null;
      if (!sub) return;
      const e = cityWall(sub.key, sub.i);
      if (e) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
    },
    canReparent: (e, parent) => !isDrawn(e) ? parent?.id === `block:${e.data.block}:walls` : true,
    // (not while the City's Walls are hidden from the view)
    contextMenu: { hitTest: (p) => (cityShown('walls') ? wallHit(p) : null), provider: () => null },
  };
}

