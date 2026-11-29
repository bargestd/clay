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
import { addDrawTool, addNodeOnRun, addOutlineOwner, handleAt, handleDouble, handlePress, type Pt } from '../draw';
import { distToRuns, gapsIn, nearestRun } from '../paths';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { carriedKind } from '../carry';
import { blockWalls, loadedWalls } from '../blockData';
import { absorbedInto, addMergeKind } from '../merge';
import { addBlockGroup, blockGroupList } from '../extensions';
import { useTools } from '../tools';
import { WALL_MATS, type WallEdit, type WallLine } from '../../data/worldEdits';
import { cityWallOpts, drawnWallOpts, wallOpts, type WallOptEdit, type WallOpts } from '../../gen/wallStyles';
import { keepShown } from '../shown';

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

const distToLine = (x: number, y: number, pts: ArrayLike<number>, from: number, to: number): number => {
  let d = Infinity;
  for (let i = from; i + 3 < to; i += 2) {
    const ax = pts[i], ay = pts[i + 1], ex = pts[i + 2] - ax, ey = pts[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
};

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
      local: q.map(([x, y]) => [x - cx, y - cy]), ...cityOpts(key, i, ed) },
  });
}

// ------------------------------------------------------------------ a wall's options (piers, spikes, stagger, a rail's faces, a barrier's tapers)
const OPT_KEYS = ['piers', 'pierW', 'pierD', 'pierEvery', 'spikes', 'stagger', 'faces', 'taperA', 'taperB'] as const;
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

/** the wall selected alone, if it may be reshaped */
function selectedWall(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isWall(e) && !lockedNow(e) ? e : null;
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
// the selected wall's line and corners are the editor's outline (src/editor/draw.ts): its path in yellow, a blue node
// on each corner (green when picked), picked with Ctrl or Cmd or a box, the picked ones dragged together or deleted;
// one wall that may be in parts
addOutlineOwner({
  pts: (e) => (isWall(e) && !lockedNow(e) ? wallPts(e) : null),
  gaps: (e) => wallGaps(e),
  set: (e, q, gaps) => setPts(e.id)(q, gaps),
  own: (e, q, gaps) => wallLike(e, q, gaps),
  city: (e) => !isDrawn(e),
  closed: () => false,
  label: () => 'Reshape wall',
});

// ------------------------------------------------------------------ drawn walls
function drawnRec(e: EntityBase): WallLine {
  const q = wallPts(e), gaps = wallGaps(e, q.length);
  // (its own foot heights, WallLine zs, kept while it has as many points: walls on a model's bank, as Alajo's. Without
  // them the editor's first sync after boot wrote the wall again on the terrain, inside the bank: the rails "vanished")
  const zs = Array.isArray(e.data.zs) && e.data.zs.length === q.length ? (e.data.zs as number[]).map(Number) : undefined;
  const r: WallLine = { id: e.id.startsWith('dwall:') ? e.id.slice(6) : e.id, pts: q, ...(zs ? { zs } : {}), ...(gaps.length ? { gaps } : {}), h: Number(e.data.h), mat: Number(e.data.mat) };
  if (e.data.colour) r.colour = String(e.data.colour);
  Object.assign(r, optsEdit(e.data, drawnWallOpts(r.mat)));
  if (Array.isArray(e.data.look)) r.look = e.data.look as [number, number, number];
  if (!shown(e)) r.hidden = true;
  if (e.name !== 'Wall') r.name = e.name;
  return r;
}

function drawnEntity(r: WallLine): EntityBase {
  let cx = 0, cy = 0;
  for (const [x, y] of r.pts) { cx += x; cy += y; }
  cx /= r.pts.length; cy /= r.pts.length;
  return entity({
    id: `dwall:${r.id}`, name: r.name ?? 'Wall', kind: 'wall', parentId: DRAWN,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    // (to the mm, as a reshape's: its corners come back to the cm they were saved at, which rounding both to the cm
    // could move by one)
    data: { drawn: true, local: r.pts.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]), h: r.h, mat: r.mat, colour: r.colour ?? '', ...(r.look ? { look: r.look } : {}),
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
    ...(look ? { look } : {}), ...(isDrawn(e) && e.name !== 'Wall' ? { name: e.name } : {}) });
}

// merged (src/editor/merge.ts): end to end, either way round, into one new drawn wall in the look of the first picked
// (their parts kept)
addMergeKind('wall', {
  noun: ['wall', 'walls'], shape: 'line', city: (e) => !isDrawn(e),
  geom: (e) => wallPts(e),
  gaps: (e) => wallGaps(e),
  make: (home, q, gaps) => wallLike(home, q as Pt[], gaps),
});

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

// Draw Wall is drawn as every line is (src/editor/draw.ts: the cyan line with its nodes, Enter or a double-click ends
// it, Esc drops it, Backspace takes a point back), its points snapping to walls' corners
addDrawTool({
  id: 'wall.draw', closed: false, noun: 'wall', snap,
  done(q) {
    const t = useTools.getState();
    useEditor.getState().addEntity(drawnEntity({ id: nextId('wall'), pts: q, h: t.wallHeight, mat: t.wallMat }), true, 'Draw wall');
  },
});

// ------------------------------------------------------------------ picking and the outline
const P = new THREE.Vector3();
function wallHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, h = host();
  let best: { id: string; key?: string; i?: number; d: number } | null = null;
  for (const e of Object.values(s.entities)) {
    if (!isDrawn(e) || !shown(e)) continue;
    const q = wallPts(e), d = distToRuns(x, y, q.flat(), wallGaps(e, q.length));
    const g = h.terrain.heightAt(x, y);
    if (d < 0.6 && p.y > g - 0.5 && p.y < g + Number(e.data.h) + 0.6 && (!best || d < best.d)) best = { id: e.id, d };
  }
  // the city's: in the block of the point and any within a metre of it (read round the camera while the editor is open:
  // src/editor/modules/gates.tsx readNear), isolated or not, as kerbs and pavements are (Kobina, 5 Nov 2026: walls were
  // picked only in isolated blocks)
  const near = new Set<string>();
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const k = blockOfPoint(x + dx, y + dy); if (k) near.add(k); }
  for (const key of near) {
    const d = loadedWalls(key);
    if (!d) { void blockWalls(key); continue; }
    const eds = h.worldEdits.data.blocks[key]?.walls?.edits;
    for (let i = 0; i < d.n; i++) {
      if (eds?.[i]?.hidden) continue;
      // (a wall moved in the editor is where its edit says)
      const moved = eds?.[i]?.pts;
      const dd = moved ? distToLine(x, y, moved.flat(), 0, moved.length * 2) : distToLine(x, y, d.pts, d.at[i], d.at[i + 1]);
      if (dd > 0.6) continue;
      const g = h.terrain.heightAt(x, y), top = eds?.[i]?.h ?? d.h[i];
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
    title: 'Walls',
    kind: 'wall',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'walls')) addBlockGroup({ key: 'walls', title: 'Walls', expand: (block) => void expandWalls(block) });
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: DRAWN, name: 'Drawn walls', kind: 'group', data: { undeletable: true } })];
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
      if (isDrawn(e)) writeDrawn(null, e.id.slice(6));
      else writeCity({ ...e, visible: false, data: absorbedInto(e.id) ? { ...e.data, gone: true } : e.data });
    },
    gizmo: (e) => (isWall(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true } : null),
    // a press on a corner's handle drags it (the selected wall's; not while a wall is being drawn)
    pressAt(probe) {
      const e = useEditor.getState().activeTool === 'wall.draw' ? null : selectedWall();
      return e ? handlePress(probe, wallPts(e), setPts(e.id), 'Reshape wall') : null;
    },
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
    doubleClickAt(probe) {
      const e = selectedWall();
      if (!e) return false;
      const q = wallPts(e);
      // on the wall itself (not a corner): a corner where the pointer lands on it, on the line under the hit (on one of
      // its parts, not a gap)
      const p = handleAt(probe.ray, q) < 0 ? pickPoint(probe.pointer.x, probe.pointer.y) : null;
      const on = p ? nearestRun(q, wallGaps(e, q.length), p.x, -p.z, 0.8) : null;
      if (on && addNodeOnRun(on.k, on.at[0], on.at[1], 'Reshape wall')) return true;
      return handleDouble(probe, q, false, setPts(e.id), 'Reshape wall');
    },
    ownOutline: (e) => isWall(e),
    duplicable: (e) => isDrawn(e),
    canReparent: (e, parent) => !isDrawn(e) ? parent?.id === `block:${e.data.block}:walls` : true,
    // (not while the City's Walls are hidden from the view)
    contextMenu: { hitTest: (p) => (cityShown('walls') ? wallHit(p) : null), provider: () => null },
  };
}

