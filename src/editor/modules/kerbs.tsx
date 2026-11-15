// Road kerbs (Kobina, 24 Oct 2026: "on some roads, there are curbs in wrong places ... the curb editing experience
// should be like the wall editing one ... I should be able to delete any instance"). The city's kerbs are the road
// pack's kerb lines (pipeline roads.py: the outline of the kerbed surfaces in the kerb zones, a few hundred a block,
// the carriageway on each line's left), built by the generation workers with the street detail (src/gen/roads.ts).
// As walls are: a click on a kerb picks it (in any block near the camera: its kerbs are read in the editor's worker
// as the camera comes; a row under the block's Kerbs, which also lists them all), its line shows with a handle on each
// corner (dragged along the ground; a double-click on one takes it out, on the kerb adds one; Ctrl or Cmd or a box
// picks several, Delete takes them out), the gizmo moves and turns the whole kerb, and the node menu breaks it apart,
// joins it across a gap, breaks a part away or deletes a stretch (src/editor/paths.ts: one kerb in parts; a city kerb
// given a gap becomes a drawn kerb in its place, in its paint, Kobina, 6 Nov 2026). Delete or the eye takes a
// city kerb out (undo brings it back). Properties (src/editor/panels/kerb.tsx) paints it: bare, black and yellow,
// black and white, or as the city has it, and turns it round (which side the carriageway is). The Draw Kerb tool lays
// new kerbs, drawn as every line in the editor is (src/editor/draw.ts), a point snapping to a kerb's corner within
// 1.5 m; they are rows under "Drawn kerbs". Saved in world.json `blocks["ci,cj"].kerbs` (`edits` by the kerb's index
// among the block's road lines, with `pts` once its line changed; `added`: a drawn kerb is kept in the block of its
// first point); the block's street detail and road base (the gully grates along its kerbs) are made again.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { addDrawTool, addNodeOnRun, addOutlineOwner, handleAt, handleDouble, handlePress, pathLength, type Pt } from '../draw';
import { distToRuns, filletCorner, filletPath, gapsIn, isEnd, nearestRun, reversed } from '../paths';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { carriedKind } from '../carry';
import { blockRoadBits, loadedRoadBits } from '../blockData';
import { addBlockGroup, blockGroupList } from '../extensions';
import { hash32, rand01 } from '../../core/hash';
import { KERB_PAINTS, type KerbEdit, type KerbLine } from '../../data/worldEdits';
import { fillCorner, roundPavementsNear } from './surfaces';
import { absorbedInto, addMergeKind } from '../merge';
import type { LayerKind } from '../../workers/protocol';
import { keepShown } from '../shown';

const DRAWN = 'g:kerbs';
/** what a kerb's change makes again: the kerbs themselves (street detail) and their gully grates (road base) */
const LAYERS: LayerKind[] = ['detail', 'roads'];
const isKerb = (e: EntityBase) => e.kind === 'kerb';
export const isDrawnKerb = (e: EntityBase) => isKerb(e) && e.data.drawn === true;

const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};

/** every block a line passes through */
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
const lengthOf = (q: readonly Pt[]) => { let l = 0; for (let i = 1; i < q.length; i++) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); return l; };

// ------------------------------------------------------------------ the city's kerbs
/** filed under its block's row while the block is isolated (its rows are in Layers then), else at the top */
const parentFor = (id: string): string | null => (useEditor.getState().entities[id] ? id : null);
const cityId = (key: string, j: number) => `kerb:${key}:${j}`;
const editsOf = (key: string) => host().worldEdits.data.blocks[key]?.kerbs?.edits;

/** a block's kerb whose road line index is `j`: its place among the block's kerbs (-1: none) */
function slotOf(key: string, j: number): number {
  const b = loadedRoadBits(key);
  if (!b) return -1;
  let lo = 0, hi = b.kn - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (b.kIdx[m] === j) return m; if (b.kIdx[m] < j) lo = m + 1; else hi = m - 1; }
  return -1;
}

/** a city kerb's line as the data has it */
export function kerbDataPts(key: string, j: number): Pt[] {
  const b = loadedRoadBits(key), k = slotOf(key, j), out: Pt[] = [];
  if (!b || k < 0) return out;
  for (let i = b.kAt[k]; i < b.kAt[k + 1]; i += 2) out.push([b.kPts[i], b.kPts[i + 1]]);
  return out;
}

/** how the city paints a kerb, as src/gen/roads.ts does (0 bare, 1 black and yellow, 2 black and white) */
export function cityPaint(key: string, j: number): number {
  const b = loadedRoadBits(key), k = slotOf(key, j);
  if (!b || k < 0) return 0;
  const q = kerbDataPts(key, j);
  if (!q.length) return 0;
  const hk = hash32((Math.imul(Math.round(q[0][0]), 73856093) ^ Math.imul(Math.round(q[0][1]), 19349663)) >>> 0);
  const painted = (b.kPaint[k] === 1 || rand01(hk, 17) < 0.2) && lengthOf(q) >= 12;
  return painted ? (rand01(hk, 19) < 0.55 ? 1 : 2) : 0;
}

function cityKerb(key: string, j: number): EntityBase | null {
  if (slotOf(key, j) < 0) return null;
  const ed = editsOf(key)?.[j] ?? {};
  const q = ed.pts ?? kerbDataPts(key, j);
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x; cy += y; }
  cx /= q.length; cy /= q.length;
  return entity({
    id: cityId(key, j), name: `Kerb ${j}`, kind: 'kerb', parentId: parentFor(`block:${key}:kerbs`),
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !ed.hidden,
    data: { block: key, j, paint: ed.paint ?? -1, local: q.map(([x, y]) => [x - cx, y - cy]) },
  });
}

/** a city kerb's entity into its edit (only what differs from the data) */
function writeCity(e: EntityBase): void {
  const key = String(e.data.block), j = Number(e.data.j), d = e.data;
  const want: KerbEdit = {};
  if (!shown(e)) want.hidden = true;
  // (deleted by a merge into another: its edit is that alone, nothing kept that will not be used)
  if (!d.gone) {
    if (Number(d.paint) >= 0) want.paint = Number(d.paint);
    // (its line, when it was moved, turned, reshaped or cut)
    const now = kerbPts(e), base = kerbDataPts(key, j);
    if (base.length && (now.length !== base.length || now.some(([x, y], k) => Math.abs(x - base[k][0]) > 0.02 || Math.abs(y - base[k][1]) > 0.02))) want.pts = now;
  }
  const blocks = host().worldEdits.data.blocks;
  const cur = blocks[key]?.kerbs?.edits?.[j];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {}), w = (b.kerbs ??= {}), all = (w.edits ??= {});
  if (Object.keys(want).length) all[j] = want; else delete all[j];
  if (!Object.keys(all).length) delete w.edits;
  if (!Object.keys(w).length) delete b.kerbs;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, LAYERS);
}

/** a block's Kerbs row opened: a row for each of its kerbs */
async function expandKerbs(key: string): Promise<void> {
  const d = await blockRoadBits(key);
  const s = useEditor.getState();
  if (!d || !d.kn) { s.setStatus(`No kerbs in block ${key}`); return; }
  const add: Record<string, EntityBase> = {};
  for (let k = 0; k < d.kn; k++) if (!s.entities[cityId(key, d.kIdx[k])]) { const e = cityKerb(key, d.kIdx[k]); if (e) add[e.id] = e; }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  keepShown(Object.values(add));
}

// ------------------------------------------------------------------ a kerb's line
/** a kerb's line now (drawn or the city's): its points about its middle, turned and moved with its row */
function kerbPts(e: EntityBase): Pt[] {
  if (!Array.isArray(e.data.local)) return isDrawnKerb(e) ? [] : kerbDataPts(String(e.data.block), Number(e.data.j));
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return (e.data.local as Pt[]).map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)]);
}

/** points on the ground (local metres) as a kerb's own, about its row's place and turn */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

/** the kerb selected alone, if it may be reshaped */
function selectedKerb(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isKerb(e) && !lockedNow(e) ? e : null;
}

/** a kerb's line set from its handles, with where it is broken when `gaps` is given (a drawn kerb's only: the city's
 *  are one run, src/editor/draw.ts makes one in parts a drawn kerb). The history step is the caller's */
const setPts = (id: string) => (q: Pt[], gaps?: number[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const data: Record<string, unknown> = { ...cur.data, local: localOf(cur, q) };
  if (gaps && isDrawnKerb(cur)) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
  useEditor.getState().updateEntity(id, { data });
};
/** where a kerb is broken (a drawn one's; the city's are one run) */
const kerbGaps = (e: EntityBase, n = kerbPts(e).length): number[] => (isDrawnKerb(e) ? gapsIn(e.data, n) : []);

/** the paint a kerb has now (0 bare, 1 black and yellow, 2 black and white) */
export const paintNow = (e: EntityBase): number =>
  Number(e.data.paint) >= 0 ? Number(e.data.paint) : isDrawnKerb(e) ? 0 : cityPaint(String(e.data.block), Number(e.data.j));

/** a new drawn kerb along `q` (broken at `gaps`) painted as kerb `e` is, with a drawn one's name */
const kerbLike = (e: EntityBase, q: Pt[], gaps: number[] = []): EntityBase =>
  drawnEntity({ id: nextId('kerb'), pts: q, ...(gaps.length ? { gaps } : {}), paint: paintNow(e), ...(isDrawnKerb(e) && e.name !== 'Kerb' ? { name: e.name } : {}) });

/**
 * The kerb corners near a point rounded to go with a pavement rounded there (src/editor/modules/surfaces.tsx): a corner
 * (not an end) of a kerb within 0.8 m of it, the city's of the blocks round it and drawn ones, rounded to radius `r`.
 * In the caller's history step; how many were.
 */
export function roundKerbsNear(corner: Pt, r: number): { corner: Pt; arc: Pt[]; turn: number }[] {
  const s = useEditor.getState(), found: { id: string; k: number }[] = [];
  // (a corner, not an end of the kerb or of one of its parts)
  const near = (q: readonly Pt[], gaps: readonly number[] = []) => { let best = -1, bd = 0.8; q.forEach(([x, y], k) => { if (isEnd(q.length, gaps, k)) return; const d = Math.hypot(x - corner[0], y - corner[1]); if (d < bd) { bd = d; best = k; } }); return best; };
  for (const e of Object.values(s.entities)) if (isDrawnKerb(e) && shown(e) && !lockedNow(e)) { const q = kerbPts(e), k = near(q, kerbGaps(e, q.length)); if (k >= 0) found.push({ id: e.id, k }); }
  for (const key of blocksRound(corner[0], corner[1], 2)) {
    const b = loadedRoadBits(key);
    if (!b) continue;
    const eds = editsOf(key);
    for (let m = 0; m < b.kn; m++) {
      const j = b.kIdx[m], ed = eds?.[j];
      if (ed?.hidden) continue;
      const id = cityId(key, j), have = s.entities[id];
      const q = have ? kerbPts(have) : ed?.pts ?? kerbDataPts(key, j), k = near(q);
      if (k < 0) continue;
      const e = have ?? cityKerb(key, j);
      if (!e || lockedNow(e)) continue;
      if (!have) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
      found.push({ id, k });
    }
  }
  const out: { corner: Pt; arc: Pt[]; turn: number }[] = [];
  for (const { id, k } of found) {
    const e = useEditor.getState().entities[id], q = e ? kerbPts(e) : [], gaps = e ? kerbGaps(e, q.length) : [];
    if (gaps.length) {
      const f = filletPath({ q, gaps }, k, r);
      if (f) { setPts(id)(f.path.q, f.path.gaps); out.push({ corner: q[k], arc: f.arc, turn: f.turn }); }
      continue;
    }
    const f = e ? filletCorner(q, k, r, false) : null;
    if (f) { setPts(id)(f.q); out.push({ corner: q[k], arc: f.arc, turn: f.turn }); }
  }
  return out;
}

// the selected kerb's line and corners are the editor's outline (src/editor/draw.ts), as a wall's: one kerb that may be
// in parts (broken apart, joined, a part broken away, a stretch deleted); a rounded corner takes the pavement behind it
// round with it
addOutlineOwner({
  pts: (e) => (isKerb(e) && !lockedNow(e) ? kerbPts(e) : null),
  gaps: (e) => kerbGaps(e),
  // (its road on its left: Join never turns a part of it round)
  directed: () => true,
  set: (e, q, gaps) => setPts(e.id)(q, gaps),
  own: (e, q, gaps) => kerbLike(e, q, gaps),
  city: (e) => !isDrawnKerb(e),
  closed: () => false,
  label: () => 'Reshape kerb',
  rounded(_e, corner, r, turn, arc) {
    const n = roundPavementsNear(corner, r, turn);
    // (round a right turn, the pavement inside it, the road comes in to the new kerb: the sliver laid as the road is)
    const filled = turn < 0 && fillCorner(corner, arc);
    if (n || filled) useEditor.getState().setStatus(`Corner rounded${n ? `, and ${n === 1 ? 'the pavement' : `${n} pavements`} behind it` : ''}${filled ? '; the road laid up to it' : ''}`);
  },
});

/** a kerb turned round: the carriageway on its other side (its line run backwards) */
export function flipKerb(e: EntityBase): void {
  const s = useEditor.getState();
  s.pushHistory('Turn kerb round');
  const r = reversed({ q: kerbPts(e), gaps: kerbGaps(e) });
  setPts(e.id)(r.q, r.gaps);
}

/** a city kerb's line back as the data has it */
export function kerbBack(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || isDrawnKerb(cur)) return;
  const q = kerbDataPts(String(cur.data.block), Number(cur.data.j));
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  s.pushHistory('Kerb line');
  s.updateEntity(e.id, { position: [cx, host().terrain.heightAt(cx, cy), -cy], rotation: [0, 0, 0], data: { ...cur.data, local: q.map(([x, y]) => [x - cx, y - cy]) } });
}

/** whether a city kerb's line differs from the data's */
export const kerbMoved = (e: EntityBase): boolean => !isDrawnKerb(e) && !!editsOf(String(e.data.block))?.[Number(e.data.j)]?.pts;

export function kerbLength(e: EntityBase): number { return pathLength(kerbPts(e), false, kerbGaps(e)); }
export function kerbPoints(e: EntityBase): number { return kerbPts(e).length; }
/** how many parts a kerb is in (src/editor/paths.ts) */
export function kerbParts(e: EntityBase): number { return kerbGaps(e).length + 1; }

// ------------------------------------------------------------------ drawn kerbs
function drawnRec(e: EntityBase): KerbLine {
  const q = kerbPts(e), gaps = kerbGaps(e, q.length);
  const r: KerbLine = { id: e.id.startsWith('dkerb:') ? e.id.slice(6) : e.id, pts: q, ...(gaps.length ? { gaps } : {}) };
  if (Number(e.data.paint) > 0) r.paint = Number(e.data.paint);
  if (!shown(e)) r.hidden = true;
  if (e.name !== 'Kerb') r.name = e.name;
  return r;
}

function drawnEntity(r: KerbLine): EntityBase {
  let cx = 0, cy = 0;
  for (const [x, y] of r.pts) { cx += x; cy += y; }
  cx /= r.pts.length; cy /= r.pts.length;
  return entity({
    id: `dkerb:${r.id}`, name: r.name ?? 'Kerb', kind: 'kerb', parentId: DRAWN,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { drawn: true, local: r.pts.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]), paint: r.paint ?? 0, ...(r.gaps?.length ? { gaps: [...r.gaps] } : {}) },
  });
}

/** where each drawn kerb is kept (its id -> block) and the blocks it passes through */
const keptIn = new Map<string, { key: string; blocks: Set<string> }>();

function writeDrawn(rec: KerbLine | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptIn.get(id);
  if (was) {
    const w = blocks[was.key]?.kerbs;
    if (w?.added) { w.added = w.added.filter((a) => a.id !== id); if (!w.added.length) delete w.added; }
    if (w && !Object.keys(w).length) delete blocks[was.key]!.kerbs;
    if (blocks[was.key] && !Object.keys(blocks[was.key]).length) delete blocks[was.key];
  }
  const touched = new Set<string>(was ? [was.key, ...was.blocks] : []);
  const key = rec ? blockOfPoint(rec.pts[0][0], rec.pts[0][1]) : null;
  if (rec && key) {
    const b = (blocks[key] ??= {}), w = (b.kerbs ??= {});
    (w.added ??= []).push(rec);
    const through = blocksOf(rec.pts);
    touched.add(key);
    for (const k of through) touched.add(k);
    keptIn.set(id, { key, blocks: through });
  } else keptIn.delete(id);
  // (each block it passes through builds its own part of it: src/gen/worldEdits.ts blockEditsOf)
  for (const k of touched) regenBlock(k, LAYERS);
}

// a bake's new numbering of the road packs (src/editor/carry.ts): every block a drawn kerb passes through builds its part
carriedKind('kerbs', {
  row: 'kerb', layers: LAYERS,
  drawn: { row: 'dkerb', kept: keptIn, keep: (key, r) => { const through = blocksOf((r as KerbLine).pts); keptIn.set(r.id, { key, blocks: through }); return [key, ...through]; }, entity: (r) => drawnEntity(r as KerbLine) },
});

// merged (src/editor/merge.ts): end to end, each keeping its road on its left, into one drawn kerb painted as the first
// picked (their parts kept)
addMergeKind('kerb', {
  noun: ['kerb', 'kerbs'], shape: 'line', directed: true, city: (e) => !isDrawnKerb(e),
  geom: (e) => kerbPts(e),
  gaps: (e) => kerbGaps(e),
  make: (home, q, gaps) => kerbLike(home, q as Pt[], gaps),
});

// ------------------------------------------------------------------ the draw tool, and the blocks near the camera
/** the blocks round a point: its own and the eight about it */
function blocksRound(x: number, y: number, r: number): string[] {
  const out = new Set<string>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) { const k = blockOfPoint(x + dx, y + dy); if (k) out.add(k); }
  return [...out];
}

/** a point near a kerb's corner snaps to it (within 1.5 m): the city's of the blocks round it, and drawn ones */
function snap(x: number, y: number): [number, number] {
  let best: [number, number] = [x, y], bd = 1.5;
  for (const key of blocksRound(x, y, 2)) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    for (let k = 0; k < b.kPts.length; k += 2) { const dd = Math.hypot(b.kPts[k] - x, b.kPts[k + 1] - y); if (dd < bd) { bd = dd; best = [b.kPts[k], b.kPts[k + 1]]; } }
  }
  for (const e of Object.values(useEditor.getState().entities)) if (isDrawnKerb(e)) for (const [px, py] of kerbPts(e)) { const dd = Math.hypot(px - x, py - y); if (dd < bd) { bd = dd; best = [px, py]; } }
  return [+best[0].toFixed(2), +best[1].toFixed(2)];
}

// Draw Kerb is drawn as every line is (src/editor/draw.ts), its points snapping to kerbs' corners; the carriageway is
// on the left of the way it is drawn (Properties turns it round)
addDrawTool({
  id: 'kerb.draw', closed: false, noun: 'kerb', snap,
  done(q) { useEditor.getState().addEntity(drawnEntity({ id: nextId('kerb'), pts: q }), true, 'Draw kerb'); },
});

// the kerbs of the blocks round the camera are read in the editor's worker while the editor is open (twice a second
// at most it looks where the camera is: the click that picks a kerb finds them read)
let watch = 0;
function readNear(): void {
  const c = host().camera.position;
  for (const k of blocksRound(c.x, -c.z, 300)) void blockRoadBits(k);
}

// ------------------------------------------------------------------ picking
const P = new THREE.Vector3();
function kerbHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, h = host(), g = h.terrain.heightAt(x, y);
  // (a kerb stands 15 cm over the road: the click is on it, its face or the road beside it)
  if (p.y < g - 0.4 || p.y > g + 0.7) return null;
  let best: { id: string; key?: string; j?: number; d: number } | null = null;
  for (const e of Object.values(s.entities)) {
    if (!isDrawnKerb(e) || !shown(e)) continue;
    const q = kerbPts(e), d = distToRuns(x, y, q.flat(), kerbGaps(e, q.length));
    if (d < 0.45 && (!best || d < best.d)) best = { id: e.id, d };
  }
  for (const key of blocksRound(x, y, 1)) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    const eds = editsOf(key);
    for (let k = 0; k < b.kn; k++) {
      const j = b.kIdx[k], ed = eds?.[j];
      if (ed?.hidden) continue;
      // (a kerb moved in the editor is where its edit says)
      const dd = ed?.pts ? distToLine(x, y, ed.pts.flat(), 0, ed.pts.length * 2) : distToLine(x, y, b.kPts, b.kAt[k], b.kAt[k + 1]);
      if (dd < 0.45 && (!best || dd < best.d)) best = { id: cityId(key, j), key, j, d: dd };
    }
  }
  if (!best) return null;
  return { entityId: best.id, kind: 'kerb', subject: best.key ? { key: best.key, j: best.j } : null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) };
}

export function kerbsModule(): AccraModule {
  return {
    id: 'kerbs',
    title: 'Kerbs',
    kind: 'kerb',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'kerbs')) addBlockGroup({ key: 'kerbs', title: 'Kerbs', expand: (block) => void expandKerbs(block) });
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: DRAWN, name: 'Drawn kerbs', kind: 'group', data: { undeletable: true } })];
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.kerbs?.added ?? []) {
        keptIn.set(r.id, { key, blocks: blocksOf(r.pts) });
        out.push(drawnEntity(r));
      }
      return out;
    },
    editing(on) {
      clearInterval(watch);
      watch = 0;
      if (on) { readNear(); watch = window.setInterval(readNear, 500); }
    },
    apply(e) {
      if (!isKerb(e)) return;
      if (!isDrawnKerb(e)) { writeCity(e); return; }
      const rec = drawnRec(e), id = rec.id, was = keptIn.get(id);
      const cur = was ? host().worldEdits.data.blocks[was.key]?.kerbs?.added?.find((a) => a.id === id) : undefined;
      if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
      writeDrawn(rec, id);
    },
    removed(e) {
      if (!isKerb(e) || teardown.on) return;
      // (the city's: taken out, as a wall is, its edit only that when it went into another; a drawn one: gone)
      if (isDrawnKerb(e)) writeDrawn(null, e.id.slice(6));
      else writeCity({ ...e, visible: false, data: absorbedInto(e.id) ? { ...e.data, gone: true } : e.data });
    },
    gizmo: (e) => (isKerb(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true } : null),
    pressAt(probe) {
      const e = useEditor.getState().activeTool === 'kerb.draw' ? null : selectedKerb();
      return e ? handlePress(probe, kerbPts(e), setPts(e.id), 'Reshape kerb') : null;
    },
    bounds(e, out) {
      if (!isKerb(e)) return false;
      const q = kerbPts(e), h = host();
      if (q.length < 2) return false;
      out.makeEmpty();
      for (const [x, y] of q) {
        const g = h.terrain.heightAt(x, y);
        out.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + 0.3, -y));
      }
      out.expandByScalar(0.3);
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { key: string; j: number } | null;
      if (!sub) return;
      const e = cityKerb(sub.key, sub.j);
      if (e) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
    },
    doubleClickAt(probe) {
      const e = selectedKerb();
      if (!e) return false;
      const q = kerbPts(e);
      // on the kerb itself (not a corner): a corner where the pointer lands on it (on one of its parts, not a gap)
      const p = handleAt(probe.ray, q) < 0 ? pickPoint(probe.pointer.x, probe.pointer.y) : null;
      const on = p ? nearestRun(q, kerbGaps(e, q.length), p.x, -p.z, 0.8) : null;
      if (on && addNodeOnRun(on.k, on.at[0], on.at[1], 'Reshape kerb')) return true;
      return handleDouble(probe, q, false, setPts(e.id), 'Reshape kerb');
    },
    ownOutline: (e) => isKerb(e),
    duplicable: (e) => isDrawnKerb(e),
    canReparent: (e, parent) => !isDrawnKerb(e) ? parent?.id === `block:${e.data.block}:kerbs` : true,
    // (not while the City's Street detail is hidden from the view)
    contextMenu: { hitTest: (p) => (cityShown('detail') ? kerbHit(p) : null), provider: () => null },
  };
}

export { KERB_PAINTS };
