// Drains (Kobina, 16 Oct 2026: "a drains drawing, adding, editing system: open and closed drains; open drains can be V
// or U or storm drains, with customisable depth and height; a storm drain tapered or not; V drains concrete or flat
// stone clad; standalone drains; and drains on either side of a road, like its other furniture"). The game builds them
// (src/gen/drains.ts, src/render/lines.ts); here they are rows under "Drains", drawn as every line in the editor is
// (src/editor/draw.ts: click along the ground, Enter or a double-click ends it, Esc drops it, Backspace takes a point
// back), their path and nodes edited as every path's are, moved and turned whole with the gizmo. Properties sets the
// kind (open U, open V, storm drain, covered), its width, depth and the walls' rise above the ground, a storm drain's
// sloped sides and floor, a V drain's lining, the water standing in it and the rubbish on it.
// A road drawn in the editor carries its own drains, among its sides' furniture (the Roads panel's Right & Left, Right
// and Left groups: src/editor/modules/roadSides.tsx), laid out with its sides in the worker that meshes the roads.
// Saved in world.json `drains` (a road's with the road's id and side, so the game builds them without the road's code).
// The city's road drains (Kobina, 4 Nov 2026: "I still can't select drains like I'm able to select roads, curbs and
// pavement") are picked as its kerbs are (src/editor/modules/kerbs.tsx): the road pack's drain lines (pipeline
// roads.py: open U channels, covered ones, earth ditches beside the roads), read in the editor's worker with the
// kerbs as the camera comes; a click on one picks it, a row under its block's Drains, which lists them all. Its line
// and nodes are edited, it is moved and turned whole, Delete or the eye takes it out (undo brings it back), and
// Properties makes it another kind or width. Every drain's node menu breaks it apart, joins it across a gap, breaks a
// part away or deletes a stretch (src/editor/paths.ts: one drain in parts; a city drain given a gap becomes a road drain
// made of it in its place, Kobina, 6 Nov 2026). Saved in world.json `blocks["ci,cj"].drains.edits` by its index among the
// block's road lines; the block's street detail (the drain, its cut in the ground, its collision) is made again.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { definePath } from '../pathKind';
import { distToRuns, gapsIn } from '../paths';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { regenBlock } from '../regen';
import { carriedKind } from '../carry';
import { blockRoadBits, loadedRoadBits } from '../blockData';
import { addBlockGroup, blockGroupList } from '../extensions';
import { cityShown } from './cityLayers';
import { centred, distToLine, drawnDrains, linesChanged, roadDrains, rowLocal, rowPts, writeLines } from '../lines';
import { CITY_DRAIN_KINDS, DRAIN_DEFAULTS, DRAIN_KINDS, DRAIN_LABELS, type CityDrainEdit, type CityDrainLine, type DrainKind, type DrainLine, type DrainSpec } from '../../data/worldEdits';
import { absorbedInto } from '../merge';
import type { LayerKind } from '../../workers/protocol';
import { keepShown } from '../shown';

const GROUP = 'g:drains';
export const isDrain = (e: EntityBase) => e.kind === 'drain';
export const isCityDrain = (e: EntityBase) => isDrain(e) && e.data.city === true;
/** a road drain the editor made of the city's (merged or broken apart): built as the city's are, kept in a block's
 *  `drains.added` (its rows `rdrain:<id>`, under Drains; a city drain to Properties, with its kind and width its own) */
export const isMadeDrain = (e: EntityBase) => isCityDrain(e) && e.data.made === true;
const didOf = (e: EntityBase): string => (e.id.startsWith('drain:') ? e.id.slice(6) : e.id);
/** a row's name while it is the kind's own (changing the kind renames it) */
const nameOf = (k: DrainKind) => (k === 'storm' ? 'Storm drain' : `${DRAIN_LABELS[k]} drain`);

// ------------------------------------------------------------------ a drain's record and row
/** the section of a record, as the record keeps it (only what its kind uses) */
function specOf(d: Record<string, unknown>): DrainSpec {
  const kind = (DRAIN_KINDS as readonly string[]).includes(String(d.kind)) ? (d.kind as DrainKind) : 'u';
  const r: DrainSpec = { kind, w: +Number(d.w ?? DRAIN_DEFAULTS[kind].w).toFixed(2), d: +Number(d.d ?? DRAIN_DEFAULTS[kind].d).toFixed(2), h: +Number(d.h ?? DRAIN_DEFAULTS[kind].h).toFixed(2) };
  if (kind === 'storm' && d.taper) { r.taper = true; r.base = +Math.min(Number(d.base ?? r.w / 2), r.w - 0.4).toFixed(2); }
  if (kind === 'v' && d.stone) r.stone = true;
  if (kind !== 'closed') {
    if (Number(d.water) > 0) r.water = +Number(d.water).toFixed(2);
    if (Number(d.litter) > 0) r.litter = +Number(d.litter).toFixed(2);
  }
  // (a drain laid in pieces keeps its taper along it and its ends: pipeline stormdrains.py)
  if (Number(d.w1) > 0) r.w1 = +Number(d.w1).toFixed(2);
  if (r.taper && Number(d.base1) > 0) r.base1 = +Math.min(Number(d.base1), (r.w1 ?? r.w) - 0.4).toFixed(2);
  if (Array.isArray(d.ends)) r.ends = d.ends as DrainLine['ends'];
  if (kind === 'closed' && Array.isArray(d.cover) && (d.cover as number[]).some((v) => v > 0)) r.cover = [...(d.cover as number[])];
  return r;
}

// ------------------------------------------------------------------ a covered drain's top a stretch at a time
/** a covered drain's cover a stretch at a time (Kobina, 10 Dec 2026: "some parts are fully covered and some with slabs.
 *  just like we did for the bridges"): one a stretch between nodes, 0 the drain's own (a road drain's mix of slabs and
 *  cast, a drawn one's slabs), 1 slabs, 2 cast over and brushed (src/gen/roads.ts COVER + 1) */
export function coverOf(e: EntityBase): number[] {
  const n = Math.max(0, rowPts(e).length - 1), c = (e.data.cover as number[] | undefined) ?? [];
  return Array.from({ length: n }, (_, i) => c[i] ?? 0);
}
/** the cover of the stretches along `q` (world metres), from drain `e`'s: a stretch starting at one of its nodes keeps
 *  that stretch's, one starting at a node put in keeps the stretch it was put in */
function coverAlong(e: EntityBase, q: readonly Pt[]): number[] {
  const was = rowPts(e), c = coverOf(e), out: number[] = [];
  let at = 0;
  for (let i = 0; i + 1 < q.length; i++) {
    const k = was.findIndex(([x, y]) => Math.hypot(x - q[i][0], y - q[i][1]) < 0.02);
    if (k >= 0) at = Math.min(k, c.length - 1);
    out.push(c[at] ?? 0);
  }
  return out;
}
/** the stretches `which` (by the node each starts at) given cover `v`, as one step */
export function setCover(e: EntityBase, which: readonly number[], v: number): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const c = coverOf(cur);
  for (const i of which) if (i >= 0 && i < c.length) c[i] = v;
  s.pushHistory('Drain cover');
  const data: Record<string, unknown> = { ...cur.data };
  if (c.some((x) => x > 0)) data.cover = c; else delete data.cover;
  s.updateEntity(e.id, { data });
}

/** where a drain is broken (a drawn or made one's; the city's are one run) */
export const drainGaps = (e: EntityBase, n = rowPts(e).length): number[] => (isCityDrain(e) && !isMadeDrain(e) ? [] : gapsIn(e.data, n));

export function drainRec(e: EntityBase): DrainLine {
  const q = rowPts(e), gaps = drainGaps(e, q.length);
  const r: DrainLine = { id: didOf(e), pts: q, ...(gaps.length ? { gaps } : {}), ...specOf(e.data) };
  if (e.name !== nameOf(r.kind)) r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function drainEntity(r: DrainLine): EntityBase {
  const { cx, cy, local } = centred(r.pts);
  return entity({
    id: `drain:${r.id}`, name: r.name ?? nameOf(r.kind), kind: 'drain', parentId: GROUP,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { local, kind: r.kind, w: r.w, d: r.d, h: r.h, taper: !!r.taper, base: r.base ?? Math.max(0.6, r.w / 2), stone: !!r.stone, water: r.water ?? 0, litter: r.litter ?? 0,
      ...(r.w1 ? { w1: r.w1 } : {}), ...(r.base1 ? { base1: r.base1 } : {}), ...(r.ends ? { ends: r.ends } : {}), ...(r.gaps?.length ? { gaps: [...r.gaps] } : {}),
      ...(r.cover ? { cover: [...r.cover] } : {}) },
  });
}

// ------------------------------------------------------------------ the city's road drains
/** what a city drain's change makes again: the street detail (the drain, the opening cut in the ground, its collision) */
const LAYERS: LayerKind[] = ['detail'];
const CITY_NAMES = ['Open drain', 'Covered drain', 'Ditch'] as const;
const cityId = (key: string, j: number) => `cdrain:${key}:${j}`;
const cityEdits = (key: string) => host().worldEdits.data.blocks[key]?.drains?.edits;

/** the block (ci,cj) of a point, and the blocks round it */
function blockOfPoint(x: number, y: number): string | null {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
}
function blocksRound(x: number, y: number, r: number): string[] {
  const out = new Set<string>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) { const k = blockOfPoint(x + dx, y + dy); if (k) out.add(k); }
  return [...out];
}

/** a block's drain whose road line index is `j`: its place among the block's drains (-1: none) */
function slotOf(key: string, j: number): number {
  const b = loadedRoadBits(key);
  if (!b) return -1;
  let lo = 0, hi = b.dn - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (b.dIdx[m] === j) return m; if (b.dIdx[m] < j) lo = m + 1; else hi = m - 1; }
  return -1;
}

/** a city drain's line, kind (CITY_DRAIN_KINDS) and width as the data has them */
export function cityDrainData(key: string, j: number): { pts: Pt[]; kind: number; w: number } {
  const b = loadedRoadBits(key), k = slotOf(key, j), pts: Pt[] = [];
  if (!b || k < 0) return { pts, kind: 0, w: 0.6 };
  for (let i = b.dAt[k]; i < b.dAt[k + 1]; i += 2) pts.push([+b.dPts[i].toFixed(2), +b.dPts[i + 1].toFixed(2)]);
  return { pts, kind: b.dKind[k], w: +b.dW[k].toFixed(2) };
}

/** a city drain's kind and width now (the edit's, else the data's) */
export function cityDrainNow(e: EntityBase): { kind: number; w: number } {
  if (isMadeDrain(e)) return { kind: Math.max(0, Number(e.data.as)), w: Number(e.data.w) > 0 ? Number(e.data.w) : 0.6 };
  const own = cityDrainData(String(e.data.block), Number(e.data.j));
  return { kind: Number(e.data.as) >= 0 ? Number(e.data.as) : own.kind, w: Number(e.data.w) > 0 ? Number(e.data.w) : own.w };
}

function cityDrain(key: string, j: number): EntityBase | null {
  if (slotOf(key, j) < 0) return null;
  const ed: CityDrainEdit = cityEdits(key)?.[j] ?? {}, own = cityDrainData(key, j);
  const { cx, cy, local } = centred(ed.pts ?? own.pts);
  // (filed under its block's row while the block is isolated: its rows are in Layers then)
  const parent = `block:${key}:drains`;
  return entity({
    id: cityId(key, j), name: `${CITY_NAMES[ed.kind ?? own.kind] ?? 'Drain'} ${j}`, kind: 'drain', parentId: useEditor.getState().entities[parent] ? parent : null,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !ed.hidden,
    data: { city: true, block: key, j, local, as: ed.kind ?? -1, w: ed.w ?? 0, ...(ed.cover ? { cover: [...ed.cover] } : {}) },
  });
}

/** a city drain's row into its edit (only what differs from the data) */
function writeCity(e: EntityBase): void {
  const key = String(e.data.block), j = Number(e.data.j), d = e.data;
  const want: CityDrainEdit = {};
  if (!shown(e)) want.hidden = true;
  // (deleted by a merge into another: its edit is that alone)
  if (!d.gone) {
    if (Number(d.as) >= 0) want.kind = Number(d.as);
    if (Number(d.w) > 0) want.w = +Number(d.w).toFixed(2);
    if (Array.isArray(d.cover) && (d.cover as number[]).some((v) => v > 0)) want.cover = [...(d.cover as number[])];
    // (its line, when it was moved, turned or reshaped)
    const now = rowPts(e), base = cityDrainData(key, j).pts;
    if (base.length && (now.length !== base.length || now.some(([x, y], k) => Math.abs(x - base[k][0]) > 0.02 || Math.abs(y - base[k][1]) > 0.02))) want.pts = now;
  }
  const blocks = host().worldEdits.data.blocks;
  if (JSON.stringify(blocks[key]?.drains?.edits?.[j] ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {}), w = (b.drains ??= {}), all = (w.edits ??= {});
  if (Object.keys(want).length) all[j] = want; else delete all[j];
  if (!Object.keys(all).length) delete w.edits;
  if (!Object.keys(w).length) delete b.drains;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, LAYERS);
}

/** a block's Drains row opened: a row for each of its drains */
async function expandDrains(key: string): Promise<void> {
  const d = await blockRoadBits(key);
  const s = useEditor.getState();
  if (!d || !d.dn) { s.setStatus(`No road drains in block ${key}`); return; }
  const add: Record<string, EntityBase> = {};
  for (let k = 0; k < d.dn; k++) if (!s.entities[cityId(key, d.dIdx[k])]) { const e = cityDrain(key, d.dIdx[k]); if (e) add[e.id] = e; }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  keepShown(Object.values(add));
}

/** a city drain's line back as the data has it */
export function cityDrainBack(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || !isCityDrain(cur)) return;
  const { cx, cy, local } = centred(cityDrainData(String(cur.data.block), Number(cur.data.j)).pts);
  s.pushHistory('Drain line');
  s.updateEntity(e.id, { position: [cx, host().terrain.heightAt(cx, cy), -cy], rotation: [0, 0, 0], data: { ...cur.data, local } });
}

/** whether a city drain's line differs from the data's */
export const cityDrainMoved = (e: EntityBase): boolean => isCityDrain(e) && !!cityEdits(String(e.data.block))?.[Number(e.data.j)]?.pts;

// ------------------------------------------------------------------ road drains made of the city's
const madeId = (e: EntityBase) => (e.id.startsWith('rdrain:') ? e.id.slice(7) : e.id);
function madeRec(e: EntityBase): CityDrainLine {
  const q = rowPts(e), gaps = drainGaps(e, q.length);
  const r: CityDrainLine = { id: madeId(e), pts: q, ...(gaps.length ? { gaps } : {}), kind: Math.max(0, Number(e.data.as)), w: +(Number(e.data.w) > 0 ? Number(e.data.w) : 0.6).toFixed(2) };
  if (!shown(e)) r.hidden = true;
  if (e.name !== CITY_NAMES[r.kind]) r.name = e.name;
  if (Array.isArray(e.data.cover) && (e.data.cover as number[]).some((v) => v > 0)) r.cover = [...(e.data.cover as number[])];
  return r;
}
function madeEntity(r: CityDrainLine): EntityBase {
  const { cx, cy, local } = centred(r.pts);
  return entity({
    id: `rdrain:${r.id}`, name: r.name ?? CITY_NAMES[r.kind] ?? 'Drain', kind: 'drain', parentId: GROUP,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { city: true, made: true, local, as: r.kind, w: r.w, ...(r.gaps?.length ? { gaps: [...r.gaps] } : {}), ...(r.cover ? { cover: [...r.cover] } : {}) },
  });
}
/** where each made road drain is kept (its id -> block) and the blocks it passes through (each builds its part) */
const keptMade = new Map<string, { key: string; blocks: Set<string> }>();
function blocksThrough(pts: readonly Pt[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 100));
    for (let k = 0; k <= n; k++) { const key = blockOfPoint(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n); if (key) out.add(key); }
  }
  return out;
}
function writeMade(rec: CityDrainLine | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptMade.get(id);
  const touched = new Set<string>(was ? [was.key, ...was.blocks] : []);
  if (was) {
    const w = blocks[was.key]?.drains;
    if (w?.added) { w.added = w.added.filter((a) => a.id !== id); if (!w.added.length) delete w.added; }
    if (w && !Object.keys(w).length) delete blocks[was.key]!.drains;
    if (blocks[was.key] && !Object.keys(blocks[was.key]).length) delete blocks[was.key];
  }
  const key = rec ? blockOfPoint(rec.pts[0][0], rec.pts[0][1]) : null;
  if (rec && key) {
    const b = (blocks[key] ??= {}), w = (b.drains ??= {});
    (w.added ??= []).push(rec);
    const through = blocksThrough(rec.pts);
    touched.add(key);
    for (const k of through) touched.add(k);
    keptMade.set(id, { key, blocks: through });
  } else keptMade.delete(id);
  for (const k of touched) regenBlock(k, LAYERS);
}

// a bake's new numbering of the road packs (src/editor/carry.ts): the city drains' edits go with their drains, the made
// ones with the blocks that keep them
carriedKind('drains', {
  row: 'cdrain', layers: LAYERS,
  drawn: {
    row: 'rdrain', kept: keptMade, entity: (r) => madeEntity(r as CityDrainLine),
    keep: (key, r) => { const through = blocksThrough((r as CityDrainLine).pts); keptMade.set(r.id, { key, blocks: through }); return [key, ...through]; },
  },
});

/** a new drain along `q` (broken at `gaps`) as drain `e` is: a road drain made of the city's like it, or a drawn drain
 *  of its kind */
function drainLike(e: EntityBase, q: Pt[], gaps: number[] = []): EntityBase {
  const cov = coverAlong(e, q), g = { ...(gaps.length ? { gaps } : {}), ...(cov.some((v) => v > 0) ? { cover: cov } : {}) };
  if (isCityDrain(e)) {
    const { kind, w } = cityDrainNow(e);
    return madeEntity({ id: nextId('rdrain'), pts: q, ...g, kind, w, ...(isMadeDrain(e) && e.name !== CITY_NAMES[kind] ? { name: e.name } : {}) });
  }
  return drainEntity({ id: nextId('drain'), pts: q, ...specOf(e.data), ...g, ...(e.name !== nameOf(specOf(e.data).kind) ? { name: e.name } : {}) });
}

/** a drain's line set from its nodes, with where it is broken when `gaps` is given (a drawn or made one's only: the
 *  city's are one run). The history step is the caller's */
const setPts = (id: string) => (q: Pt[], gaps?: number[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const data: Record<string, unknown> = { ...cur.data, local: rowLocal(cur, q) };
  if (gaps && !(isCityDrain(cur) && !isMadeDrain(cur))) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
  // (its cover a stretch at a time: each node's stretch with it, nodes put in or taken out)
  if (Array.isArray(cur.data.cover) && q.length !== rowPts(cur).length) data.cover = coverAlong(cur, q);
  useEditor.getState().updateEntity(id, { data });
};
// a drain is a path (src/editor/pathKind.ts): its nodes dragged, added and taken out, one drain in parts (a city drain
// given a gap becomes a road drain made of the city's, built as the city's are), merged end to end either way round into
// one as the first picked is, drawn with Draw Drain (its kind, width and depth from the tool's options), a city one put
// back where the city has it
export const drainPath = definePath({
  kind: 'drain', noun: ['drain', 'drains'],
  is: isDrain,
  pts: rowPts,
  set: (e, q, gaps) => setPts(e.id)(q, gaps),
  closed: false,
  gaps: (e) => drainGaps(e),
  make(q, gaps, look) {
    if (look) return drainLike(look, q, gaps);
    const t = useTools.getState(), spec = { ...DRAIN_DEFAULTS[t.drainKind], w: t.drainW, d: t.drainD };
    return drainEntity({ id: nextId('drain'), pts: q, ...(gaps.length ? { gaps } : {}), ...spec });
  },
  city: (e) => isCityDrain(e) && !isMadeDrain(e),
  back: { moved: (e) => cityDrainMoved(e), run: (e) => cityDrainBack(e) },
  draw: { tool: 'drain.draw' },
  // (a drain is sunk in the ground: a click inside it lands within its width of its line)
  bodyReach: (e) => Math.max(0.8, (isCityDrain(e) ? cityDrainNow(e).w : Number(e.data.w)) / 2 + 0.3),
  origin: (e) => (isMadeDrain(e) ? ' · made in the editor of the city\'s' : isCityDrain(e) ? ' · laid by the roads stage' : ''),
});

/** the drain a click landed on: within its width (and a little) of its line; a city drain's (with the street detail
 *  shown) within its width and its lip. Inside an opening it wins over the kerb beside it */
const P = new THREE.Vector3();
function drainHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z;
  let best: { id: string; d: number; half: number; key?: string; j?: number } | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isDrain(e) || !shown(e) || (isCityDrain(e) && !isMadeDrain(e))) continue;
    const q = rowPts(e), d = distToRuns(x, y, q.flat(), drainGaps(e, q.length)), half = Number(e.data.w) / 2, reach = half + 0.5;
    if (d < reach && (!best || d < best.d)) best = { id: e.id, d, half };
  }
  if (cityShown('detail')) {
    const s = useEditor.getState();
    for (const key of blocksRound(x, y, 1)) {
      const b = loadedRoadBits(key);
      if (!b) { void blockRoadBits(key); continue; }
      const eds = cityEdits(key);
      for (let k = 0; k < b.dn; k++) {
        const j = b.dIdx[k], ed = eds?.[j], row = s.entities[cityId(key, j)];
        if (ed?.hidden || (row && !shown(row))) continue;
        // (one moved in the editor is where its row, or its edit, says)
        const q = row ? rowPts(row) : ed?.pts ?? null;
        const d = q ? distToLine(x, y, q) : lineDist(x, y, b.dPts, b.dAt[k], b.dAt[k + 1]);
        const half = (ed?.w ?? b.dW[k]) / 2;
        if (d < half + 0.15 && (!best || d < best.d)) best = { id: cityId(key, j), d, half, key, j };
      }
    }
  }
  if (!best) return null;
  return { entityId: best.id, kind: 'drain', subject: best.key ? { key: best.key, j: best.j } : null, specificity: MENU_HIT.BODY + (best.d <= best.half ? 2 : 1),
    distance: probe.ray.origin.distanceTo(P.copy(p)) };
}

/** the distance from (x, y) to a line among packed x, y pairs (from `from` to `to`) */
function lineDist(x: number, y: number, pts: ArrayLike<number>, from: number, to: number): number {
  let d = Infinity;
  for (let i = from; i + 3 < to; i += 2) {
    const ax = pts[i], ay = pts[i + 1], ex = pts[i + 2] - ax, ey = pts[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}

/** a drain's kind changed: the new kind's section (its own sizes: a storm drain is not a gutter) */
export function kindChange(id: string, kind: DrainKind): void {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  const def = DRAIN_DEFAULTS[kind];
  s.pushHistory('Drain kind');
  s.updateEntity(id, {
    name: cur.name === nameOf(specOf(cur.data).kind) ? nameOf(kind) : cur.name,
    data: { ...cur.data, kind, w: def.w, d: def.d, h: def.h, taper: !!def.taper, base: def.base ?? Math.max(0.6, def.w / 2), stone: !!def.stone, water: def.water ?? 0, litter: def.litter ?? 0 },
  });
}

// ------------------------------------------------------------------ the module
const box = new THREE.Box3();
export function drainsModule(): AccraModule {
  return {
    id: 'drains',
    title: 'Drains',
    kind: 'drain',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'drains')) addBlockGroup({ key: 'drains', title: 'Drains', expand: (block) => void expandDrains(block) });
      drawnDrains.clear();
      const out: EntityBase[] = [entity({ id: GROUP, name: 'Drains', kind: 'group', data: { undeletable: true } })];
      for (const r of host().worldEdits.data.drains ?? []) {
        // (a road's drains are the road's: laid again from it)
        if (r.road) { if (!roadDrains.has(r.id)) roadDrains.set(r.id, r); continue; }
        drawnDrains.set(r.id, r);
        out.push(drainEntity(r));
      }
      // (the road drains made of the city's, kept in the blocks)
      keptMade.clear();
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.drains?.added ?? []) {
        if (r.pts.length < 2) continue;
        keptMade.set(r.id, { key, blocks: blocksThrough(r.pts) });
        out.push(madeEntity(r));
      }
      return out;
    },
    apply(e) {
      if (!isDrain(e)) return;
      if (isMadeDrain(e)) {
        const r = madeRec(e), was = keptMade.get(r.id), cur = was ? host().worldEdits.data.blocks[was.key]?.drains?.added?.find((a) => a.id === r.id) : undefined;
        if (!cur || JSON.stringify(cur) !== JSON.stringify(r)) writeMade(r, r.id);
        return;
      }
      if (isCityDrain(e)) { writeCity(e); return; }
      const r = drainRec(e), was = drawnDrains.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      drawnDrains.set(r.id, r);
      linesChanged();
    },
    removed(e) {
      if (!isDrain(e) || teardown.on) return;
      // (the city's: taken out, as a kerb is, its edit only that when it went into another; a made or drawn one: gone)
      if (isMadeDrain(e)) { writeMade(null, madeId(e)); return; }
      if (isCityDrain(e)) { writeCity({ ...e, visible: false, data: absorbedInto(e.id) ? { ...e.data, gone: true } : e.data }); return; }
      drawnDrains.delete(didOf(e));
      linesChanged();
    },
    save() { writeLines(); },
    ...drainPath.hooks,
    bounds(e, out) {
      if (!isDrain(e)) return false;
      // (a city drain's depth as roads.ts builds it: 0.6 m, a ditch 0.35)
      const city = isCityDrain(e) ? cityDrainNow(e) : null;
      const q = rowPts(e), h = host(), dep = city ? (city.kind === 2 ? 0.35 : 0.6) : Number(e.data.d);
      if (q.length < 2) return false;
      box.makeEmpty();
      for (const [x, y] of q) { const g = h.terrain.heightAt(x, y); box.expandByPoint(new THREE.Vector3(x, g - dep, -y)).expandByPoint(new THREE.Vector3(x, g + 0.5, -y)); }
      out.copy(box).expandByScalar((city ? city.w : Number(e.data.w)) / 2 + 0.3);
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { key: string; j: number } | null;
      if (!sub || hit.kind !== 'drain') return;
      const e = cityDrain(sub.key, sub.j);
      if (e) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
    },
    canReparent: (e, parent) => (isCityDrain(e) && !isMadeDrain(e) ? parent?.id === `block:${e.data.block}:drains` : true),
    contextMenu: { hitTest: drainHit, provider: () => null },
  };
}
