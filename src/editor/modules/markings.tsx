// Road markings (Kobina, 3 Dec 2026: "road marking also look flat ... I also can't quite edit road markings"). The
// city's markings are the road pack's marking lines (pipeline roads.py: centre dashes and solids, lane dashes, edge and
// stop lines, zebras, arrows, a few hundred a block), drawn as decals with the road base (src/gen/roads.ts). As kerbs
// are (src/editor/modules/kerbs.tsx): a click on a marking picks it (in any block near the camera: its markings are read
// in the editor's worker as the camera comes; a row under the block's Markings, which also lists them all), its line
// shows with a handle on each node (dragged along the ground; a double-click on one takes it out, on the marking adds
// one; Ctrl or Cmd or a box picks several, Delete takes them out), the gizmo moves and turns the whole marking, and the
// node menu breaks it apart or deletes a stretch (src/editor/paths.ts: a city marking given a gap becomes a drawn one in
// its place, in its paint). Delete or the eye takes a city marking out (undo brings it back). Properties
// (src/editor/panels/marking.tsx) repaints it: its style (src/gen/markings.ts MARK_STYLES), colour, width, wear, its
// dashes, an arrow's type, and turns it round. The Draw Marking tool lays new ones, drawn as every line in the editor is
// (src/editor/draw.ts), a hatched area as a closed outline; its style and colour in the bar at the top; they are rows
// under "Drawn markings". Saved in world.json `blocks["ci,cj"].markings` (`edits` by the marking's index among the
// block's road lines, with `pts` once its line changed; `added`: a drawn marking is kept in the block of its first
// point); the block's road base is made again (the markings are its decals).
import * as THREE from 'three';
import { useSyncExternalStore } from 'react';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Hint } from '@sculptor/ui/Hint';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { inside, type Pt } from '../draw';
import { distToRuns, gapsIn } from '../paths';
import { definePath } from '../pathKind';
import { host } from '../host';
import { pickPoint } from '../pick';
import { cityShown } from './cityLayers';
import { regenBlock } from '../regen';
import { blockRoadBits, loadedRoadBits } from '../blockData';
import { addBlockGroup, addToolBar, blockGroupList } from '../extensions';
import { absorbedInto } from '../merge';
import { keepShown } from '../shown';
import type { MarkingEdit, MarkingLine, MarkStyle } from '../../data/worldEdits';
import { ARROW_TYPES, cityFade, DIRECTED, MARK_COLOURS, MARK_LK, MARK_STYLES, markWidth, styleOfLine, wearOfFade } from '../../gen/markings';
import type { LayerKind } from '../../workers/protocol';

const DRAWN = 'g:markings';
/** what a marking's change makes again: the road base (its decals) */
const LAYERS: LayerKind[] = ['roads'];
const isMarking = (e: EntityBase) => e.kind === 'marking';
export const isDrawnMarking = (e: EntityBase) => isMarking(e) && e.data.drawn === true;
/** a marking's paint, as its row keeps it (a city one's: only what the editor changed, the rest as the city has it) */
const LOOK = ['style', 'colour', 'width', 'wear', 'dash', 'gap', 'arrow'] as const;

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

/** the blocks round a point: its own and the eight about it */
function blocksRound(x: number, y: number, r: number): string[] {
  const out = new Set<string>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) { const k = blockOfPoint(x + dx, y + dy); if (k) out.add(k); }
  return [...out];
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
/** distance to the straight run from a line's first point to its last (an arrow's quad) */
const distToEnds = (x: number, y: number, pts: ArrayLike<number>, from: number, to: number): number =>
  distToLine(x, y, [pts[from], pts[from + 1], pts[to - 2], pts[to - 1]], 0, 4);

// ------------------------------------------------------------------ the city's markings
/** filed under its block's row while the block is isolated (its rows are in Layers then), else at the top */
const parentFor = (id: string): string | null => (useEditor.getState().entities[id] ? id : null);
const cityId = (key: string, j: number) => `mark:${key}:${j}`;
const editsOf = (key: string) => host().worldEdits.data.blocks[key]?.markings?.edits;
const SHORT: Record<string, string> = { dash: 'Centre line', solid: 'Solid line', laneDash: 'Lane line', edge: 'Edge line', stop: 'Stop line', zebra: 'Zebra', arrow: 'Arrow' };

/** a block's marking whose road line index is `j`: its place among the block's markings (-1: none) */
function slotOf(key: string, j: number): number {
  const b = loadedRoadBits(key);
  if (!b) return -1;
  let lo = 0, hi = b.mn - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (b.mIdx[m] === j) return m; if (b.mIdx[m] < j) lo = m + 1; else hi = m - 1; }
  return -1;
}

/** a city marking's line as the data has it */
export function markDataPts(key: string, j: number): Pt[] {
  const b = loadedRoadBits(key), k = slotOf(key, j), out: Pt[] = [];
  if (!b || k < 0) return out;
  for (let i = b.mAt[k]; i < b.mAt[k + 1]; i += 2) out.push([+b.mPts[i].toFixed(2), +b.mPts[i + 1].toFixed(2)]);
  return out;
}

/** how the city paints its marking `j` of block `key`: its style, width (m: 0 an arrow), an arrow's type, its wear */
export function cityLook(key: string, j: number): { own: MarkStyle; w: number; arrow: number; wear: number } | null {
  const b = loadedRoadBits(key), k = slotOf(key, j);
  if (!b || k < 0) return null;
  const kind = b.mKind[k], own = styleOfLine(kind), isArrow = kind === MARK_LK.arrow;
  if (!own) return null;
  const [ci, cj] = key.split(',').map(Number);
  return { own, w: isArrow ? 0 : b.mW[k] / 10, arrow: isArrow ? Math.max(1, Math.min(6, Math.round(b.mW[k] / 10))) : 1, wear: wearOfFade(cityFade(b.lineFirst + j, ci, cj, isArrow)) };
}

function cityMark(key: string, j: number): EntityBase | null {
  const city = cityLook(key, j);
  if (!city) return null;
  const ed = editsOf(key)?.[j] ?? {};
  const q = ed.pts ?? markDataPts(key, j);
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x; cy += y; }
  cx /= q.length; cy /= q.length;
  const data: Record<string, unknown> = { block: key, j, local: q.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]) };
  for (const f of LOOK) if (ed[f] !== undefined) data[f] = ed[f];
  return entity({
    id: cityId(key, j), name: `${SHORT[city.own] ?? 'Marking'} ${j}`, kind: 'marking', parentId: parentFor(`block:${key}:markings`),
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !ed.hidden, data,
  });
}

/** a city marking's entity into its edit (only what differs from the data) */
function writeCity(e: EntityBase): void {
  const key = String(e.data.block), j = Number(e.data.j), d = e.data;
  const want: MarkingEdit = {};
  if (!shown(e)) want.hidden = true;
  // (deleted by a merge or replaced by a drawn one: its edit is that alone, nothing kept that will not be used)
  if (!d.gone) {
    const city = cityLook(key, j);
    for (const f of LOOK) {
      if (d[f] === undefined) continue;
      if (f === 'style' && d[f] === city?.own) continue;
      (want as Record<string, unknown>)[f] = d[f];
    }
    // (its line, when it was moved, turned, reshaped)
    const now = markPts(e), base = markDataPts(key, j);
    if (base.length && (now.length !== base.length || now.some(([x, y], k) => Math.abs(x - base[k][0]) > 0.02 || Math.abs(y - base[k][1]) > 0.02))) want.pts = now;
  }
  const blocks = host().worldEdits.data.blocks;
  const cur = blocks[key]?.markings?.edits?.[j];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {}), w = (b.markings ??= {}), all = (w.edits ??= {});
  if (Object.keys(want).length) all[j] = want; else delete all[j];
  if (!Object.keys(all).length) delete w.edits;
  if (!Object.keys(w).length) delete b.markings;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, LAYERS);
}

/** a block's Markings row opened: a row for each of its markings */
async function expandMarks(key: string): Promise<void> {
  const d = await blockRoadBits(key);
  const s = useEditor.getState();
  if (!d || !d.mn) { s.setStatus(`No road markings in block ${key}`); return; }
  const add: Record<string, EntityBase> = {};
  for (let k = 0; k < d.mn; k++) if (!s.entities[cityId(key, d.mIdx[k])]) { const e = cityMark(key, d.mIdx[k]); if (e) add[e.id] = e; }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  keepShown(Object.values(add));
}

// ------------------------------------------------------------------ a marking's line and paint
/** a marking's line now (drawn or the city's): its points about its middle, turned and moved with its row */
function markPts(e: EntityBase): Pt[] {
  if (!Array.isArray(e.data.local)) return isDrawnMarking(e) ? [] : markDataPts(String(e.data.block), Number(e.data.j));
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return (e.data.local as Pt[]).map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)]);
}

/** points on the ground (local metres) as a marking's own, about its row's place and turn */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

/** whether a marking closes on its first point (a hatched area's outline: a drawn one's only) */
const closedNow = (e: EntityBase): boolean => isDrawnMarking(e) && e.data.closed === true;

/** a marking's line set from its handles, with where it is broken when `gaps` is given (a drawn one's only: the city's
 *  are one run, src/editor/draw.ts makes one in parts a drawn marking). The history step is the caller's */
const setPts = (id: string) => (q: Pt[], gaps?: number[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const data: Record<string, unknown> = { ...cur.data, local: localOf(cur, q) };
  if (gaps && isDrawnMarking(cur)) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
  useEditor.getState().updateEntity(id, { data });
};
/** where a marking is broken (a drawn line's; the city's are one run, an outline none) */
const markGaps = (e: EntityBase, n = markPts(e).length): number[] => (isDrawnMarking(e) && !closedNow(e) ? gapsIn(e.data, n) : []);

/** a marking's paint now, every part of it (a city one's as the city has it where the editor left it alone) */
export interface MarkLookNow { style: MarkStyle; colour: 0 | 1; width: number; wear: number; dash: number; gap: number; arrow: number;
  /** the city's own style (null: a drawn marking) */
  own: MarkStyle | null }
export function lookNow(e: EntityBase): MarkLookNow {
  const d = e.data, city = isDrawnMarking(e) ? null : cityLook(String(d.block), Number(d.j));
  const style = (d.style as MarkStyle | undefined) ?? city?.own ?? 'solid';
  const arrow = d.arrow !== undefined ? Number(d.arrow) : city?.arrow ?? 1;
  return {
    style, arrow, own: city?.own ?? null,
    colour: Number(d.colour) === 1 ? 1 : 0,
    width: markWidth(style, d.width !== undefined ? Number(d.width) : undefined, city?.own ?? null, city?.w ?? 0, arrow),
    wear: d.wear !== undefined ? Number(d.wear) : city?.wear ?? 0,
    dash: d.dash !== undefined ? Number(d.dash) : 3, gap: d.gap !== undefined ? Number(d.gap) : 6,
  };
}

/** a new drawn marking along `q` (broken at `gaps`) painted as marking `e` is now */
function markLike(e: EntityBase, q: Pt[], gaps: number[] = []): EntityBase {
  const l = lookNow(e);
  return drawnEntity({
    id: nextId('mark'), pts: q, ...(gaps.length ? { gaps } : {}), style: l.style, ...(l.colour ? { colour: 1 as const } : {}), width: +l.width.toFixed(3),
    ...(l.wear ? { wear: +l.wear.toFixed(3) } : {}), ...(l.style === 'customDash' ? { dash: l.dash, gap: l.gap } : {}), ...(l.style === 'arrow' ? { arrow: l.arrow } : {}),
    ...(closedNow(e) ? { closed: true } : {}), ...(isDrawnMarking(e) && e.name !== 'Marking' ? { name: e.name } : {}),
  });
}

/** a marking's style changed (one step): its width the new style's own (a zebra's 3 m is no line's), an area's outline
 *  closed when it becomes a hatched area */
export function setMarkStyle(e: EntityBase, style: MarkStyle): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  s.pushHistory('Marking style');
  const data: Record<string, unknown> = { ...cur.data, style };
  // (a width is the style's own; an arrow's type and custom dashes' lengths are kept only by the style that uses them,
  // none stored for nothing: an arrow with no type is a straight one, or the city's arrow's own)
  delete data.width;
  if (style !== 'arrow') delete data.arrow;
  if (style !== 'customDash') { delete data.dash; delete data.gap; }
  if (style === 'hatch' && isDrawnMarking(cur)) { data.closed = true; delete data.gaps; }
  s.updateEntity(e.id, { data });
}

/** a city marking painted as the city has it again (its line left where it is) */
export function markCityLook(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || isDrawnMarking(cur)) return;
  s.pushHistory('Marking as the city has it');
  const data = { ...cur.data };
  for (const f of LOOK) delete data[f];
  s.updateEntity(e.id, { data });
}
/** whether a city marking's paint differs from the city's */
export const markRepainted = (e: EntityBase): boolean => !isDrawnMarking(e) && LOOK.some((f) => e.data[f] !== undefined);

/** a city marking's line back as the data has it */
export function markBack(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || isDrawnMarking(cur)) return;
  const q = markDataPts(String(cur.data.block), Number(cur.data.j));
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  s.pushHistory('Marking line');
  s.updateEntity(e.id, { position: [cx, host().terrain.heightAt(cx, cy), -cy], rotation: [0, 0, 0], data: { ...cur.data, local: q.map(([x, y]) => [x - cx, y - cy]) } });
}

/** whether a city marking's line differs from the data's */
export const markMoved = (e: EntityBase): boolean => !isDrawnMarking(e) && !!editsOf(String(e.data.block))?.[Number(e.data.j)]?.pts;
export const markClosed = closedNow;

// ------------------------------------------------------------------ drawn markings
function drawnRec(e: EntityBase): MarkingLine {
  const q = markPts(e), gaps = markGaps(e, q.length), d = e.data;
  const r: MarkingLine = { id: e.id.startsWith('dmark:') ? e.id.slice(6) : e.id, pts: q, ...(gaps.length ? { gaps } : {}), style: (d.style as MarkStyle) ?? 'solid' };
  if (Number(d.colour) === 1) r.colour = 1;
  if (d.width !== undefined) r.width = Number(d.width);
  if (Number(d.wear) > 0) r.wear = Number(d.wear);
  if (d.dash !== undefined) r.dash = Number(d.dash);
  if (d.gap !== undefined) r.gap = Number(d.gap);
  if (d.arrow !== undefined) r.arrow = Number(d.arrow);
  if (d.closed === true) r.closed = true;
  if (!shown(e)) r.hidden = true;
  if (e.name !== 'Marking') r.name = e.name;
  return r;
}

function drawnEntity(r: MarkingLine): EntityBase {
  let cx = 0, cy = 0;
  for (const [x, y] of r.pts) { cx += x; cy += y; }
  cx /= r.pts.length; cy /= r.pts.length;
  const data: Record<string, unknown> = { drawn: true, local: r.pts.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]), style: r.style };
  if (r.colour) data.colour = r.colour;
  if (r.width !== undefined) data.width = r.width;
  if (r.wear !== undefined) data.wear = r.wear;
  if (r.dash !== undefined) data.dash = r.dash;
  if (r.gap !== undefined) data.gap = r.gap;
  if (r.arrow !== undefined) data.arrow = r.arrow;
  if (r.closed) data.closed = true;
  if (r.gaps?.length) data.gaps = [...r.gaps];
  return entity({ id: `dmark:${r.id}`, name: r.name ?? 'Marking', kind: 'marking', parentId: DRAWN, position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden, data });
}

/** where each drawn marking is kept (its id -> block) and the blocks it passes through */
const keptIn = new Map<string, { key: string; blocks: Set<string> }>();

function writeDrawn(rec: MarkingLine | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptIn.get(id);
  if (was) {
    const w = blocks[was.key]?.markings;
    if (w?.added) { w.added = w.added.filter((a) => a.id !== id); if (!w.added.length) delete w.added; }
    if (w && !Object.keys(w).length) delete blocks[was.key]!.markings;
    if (blocks[was.key] && !Object.keys(blocks[was.key]).length) delete blocks[was.key];
  }
  const touched = new Set<string>(was ? [was.key, ...was.blocks] : []);
  const key = rec ? blockOfPoint(rec.pts[0][0], rec.pts[0][1]) : null;
  if (rec && key) {
    const b = (blocks[key] ??= {}), w = (b.markings ??= {});
    (w.added ??= []).push(rec);
    const through = blocksOf(rec.closed ? [...rec.pts, rec.pts[0]] : rec.pts);
    touched.add(key);
    for (const k of through) touched.add(k);
    keptIn.set(id, { key, blocks: through });
  } else keptIn.delete(id);
  // (each block it passes through builds its own part of it: src/gen/worldEdits.ts blockEditsOf)
  for (const k of touched) regenBlock(k, LAYERS);
}

// ------------------------------------------------------------------ the draw tool
/** what the Draw Marking tool lays next (its bar at the top) */
const next = { style: 'solid' as MarkStyle, colour: 0 as 0 | 1, arrow: 1 };
let nextVersion = 0;
const nextSubs = new Set<() => void>();
const setNext = (p: Partial<typeof next>): void => { Object.assign(next, p); nextVersion++; for (const f of nextSubs) f(); };
const subscribeNext = (f: () => void) => { nextSubs.add(f); return () => { nextSubs.delete(f); }; };

/** a point near a marking's node snaps to it (within 0.6 m): the city's of the blocks round it, and drawn ones */
function snap(x: number, y: number): [number, number] {
  let best: [number, number] = [x, y], bd = 0.6;
  for (const key of blocksRound(x, y, 2)) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    for (let k = 0; k < b.mPts.length; k += 2) { const dd = Math.hypot(b.mPts[k] - x, b.mPts[k + 1] - y); if (dd < bd) { bd = dd; best = [b.mPts[k], b.mPts[k + 1]]; } }
  }
  for (const e of Object.values(useEditor.getState().entities)) if (isDrawnMarking(e)) for (const [px, py] of markPts(e)) { const dd = Math.hypot(px - x, py - y); if (dd < bd) { bd = dd; best = [px, py]; } }
  return [+best[0].toFixed(2), +best[1].toFixed(2)];
}

// a marking is a path (src/editor/pathKind.ts): its nodes dragged, added and taken out, one marking in parts (a city
// marking given a gap becomes a drawn one in its place, in its paint), merged (Kobina, 5 Dec 2026: "just like we're able
// to merge walls and curbs etc, let's make it possible to merge lane markings": lines end to end into one drawn marking
// painted as the first picked, a dashed and solid line or an arrow kept running its way; hatched areas into one outline),
// drawn with Draw Marking (a line, or a hatched area's outline: closed; a point snapping to a marking's node within
// 0.6 m), turned round where its way shows, put back where the city has it
export const markPath = definePath({
  kind: 'marking', noun: ['marking', 'markings'],
  is: isMarking,
  pts: markPts,
  set: (e, q, gaps) => setPts(e.id)(q, gaps),
  closed: (e) => closedNow(e),
  gaps: (e) => markGaps(e),
  // (which side a dashed and solid line is dashed, where give-way triangles and an arrow point: Join and Merge never
  // turn a part of it round)
  directed: (e) => DIRECTED.has(lookNow(e).style),
  turned: 'its dashes, triangles or arrow pointing the other way',
  make(q, gaps, look) {
    if (look) return markLike(look, q, gaps);
    // (an arrow from its tail to its tip: a line of more points, its first and its last)
    const pts = next.style === 'arrow' && q.length > 2 ? [q[0], q[q.length - 1]] : q;
    return drawnEntity({ id: nextId('mark'), pts, ...(gaps.length ? { gaps } : {}), style: next.style, ...(next.colour && next.style !== 'arrow' ? { colour: 1 as const } : {}),
      ...(next.style === 'arrow' ? { arrow: next.arrow } : {}), ...(next.style === 'hatch' ? { closed: true } : {}) });
  },
  city: (e) => !isDrawnMarking(e),
  back: { moved: markMoved, run: markBack },
  flip: {
    when: (e) => DIRECTED.has(lookNow(e).style),
    label: (e) => { const st = lookNow(e).style; return st === 'arrow' ? 'Turn round (point the other way)' : st === 'giveWay' ? 'Turn round (triangles the other way)' : 'Turn round (dashes on the other side)'; },
  },
  draw: {
    tool: 'marking.draw', snap,
    closed: () => next.style === 'hatch',
    noun: () => (next.style === 'hatch' ? 'hatched area' : next.style === 'arrow' ? 'arrow' : 'marking'),
    done(q) {
      useEditor.getState().addEntity(markPath.spec.make!(q, []), true, next.style === 'hatch' ? 'Draw hatched area' : 'Draw marking');
    },
  },
  snapReach: 0.6,
  bodyReach: (e) => Math.max(0.8, lookNow(e).width / 2 + 0.2),
  origin: (e) => (isDrawnMarking(e) ? '' : ' · laid by the roads stage'),
});

/** the Draw Marking tool's bar: the style, colour (an arrow's type) the next marking is laid in */
function MarkingBar() {
  useSyncExternalStore(subscribeNext, () => nextVersion);
  return (
    <>
      <span className="to-name">marking</span>
      <label className="to-field" title={MARK_STYLES.find((s) => s.id === next.style)?.hint}>
        <span>Style</span>
        <select value={next.style} onChange={(ev) => setNext({ style: ev.target.value as MarkStyle })}>
          {MARK_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      {next.style === 'arrow' ? (
        <label className="to-field"><span>Arrow</span>
          <select value={next.arrow} onChange={(ev) => setNext({ arrow: Number(ev.target.value) })}>
            {ARROW_TYPES.map((t, i) => <option key={t} value={i + 1}>{t}</option>)}
          </select>
        </label>
      ) : (
        <label className="to-field"><span>Colour</span>
          <select value={next.colour} onChange={(ev) => setNext({ colour: Number(ev.target.value) === 1 ? 1 : 0 })}>
            {MARK_COLOURS.map((c, i) => <option key={c} value={i}>{c}</option>)}
          </select>
        </label>
      )}
      <Hint>{next.style === 'hatch'
        ? 'click round the area on the road, Enter or a double-click closes it · Backspace takes a corner back, Esc drops it · the stripes\' width, wear and colour in Properties'
        : next.style === 'arrow'
          ? 'click its tail, then its tip (the way traffic goes), Enter or a double-click ends it · its type in Properties too'
          : 'click along the road (a point snaps to a marking\'s node within 0.6 m), Enter or a double-click ends it · Backspace takes a point back, Esc drops it · width, wear and dashes in Properties'}</Hint>
    </>
  );
}

// the markings of the blocks round the camera are read in the editor's worker while the editor is open (twice a second
// at most it looks where the camera is: the click that picks a marking finds them read)
let watch = 0;
function readNear(): void {
  const c = host().camera.position;
  for (const k of blocksRound(c.x, -c.z, 300)) void blockRoadBits(k);
}

// ------------------------------------------------------------------ picking
const P = new THREE.Vector3();
/** a marking under the pointer: on its paint (a hair round it) it wins over the road and the kerb beside it; within a
 *  quarter of a metre of its paint it is picked when nothing else is */
function markHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, g = host().terrain.heightAt(x, y);
  // (paint lies on the road: the click is on the road, not on a kerb's top, a car or a wall over it)
  if (p.y < g - 0.4 || p.y > g + 0.12) return null;
  let best: { id: string; key?: string; j?: number; over: number } | null = null;
  const take = (over: number, id: string, key?: string, j?: number) => { if (over < 0.25 && (!best || over < best.over)) best = { id, key, j, over }; };
  for (const e of Object.values(s.entities)) {
    if (!isDrawnMarking(e) || !shown(e)) continue;
    const q = markPts(e), l = lookNow(e);
    if (q.length < 2) continue;
    if (l.style === 'hatch' && q.length >= 3) { take(inside(x, y, q) ? -1 : distToRuns(x, y, [...q, q[0]].flat()) - 0.075, e.id); continue; }
    const flat = (closedNow(e) ? [...q, q[0]] : q).flat();
    take((l.style === 'arrow' ? distToEnds(x, y, flat, 0, flat.length) : distToRuns(x, y, flat, markGaps(e, q.length))) - l.width / 2, e.id);
  }
  for (const key of blocksRound(x, y, 1)) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    const eds = editsOf(key);
    for (let k = 0; k < b.mn; k++) {
      const j = b.mIdx[k], ed = eds?.[j];
      if (ed?.hidden) continue;
      const kind = b.mKind[k], own = styleOfLine(kind), isArrow = kind === MARK_LK.arrow, arrow = ed?.arrow ?? (isArrow ? Math.round(b.mW[k] / 10) : 1);
      const style = ed?.style ?? own ?? 'solid', hw = markWidth(style, ed?.width, own, isArrow ? 0 : b.mW[k] / 10, arrow) / 2;
      // (a marking moved in the editor is where its edit says; an arrow is the quad from its tail to its tip)
      const pts: ArrayLike<number> = ed?.pts ? ed.pts.flat() : b.mPts, from = ed?.pts ? 0 : b.mAt[k], to = ed?.pts ? ed.pts.length * 2 : b.mAt[k + 1];
      const d = style === 'arrow' ? distToEnds(x, y, pts, from, to) : distToLine(x, y, pts, from, to);
      take(d - hw, cityId(key, j), key, j);
    }
  }
  const b = best as { id: string; key?: string; j?: number; over: number } | null;
  if (!b) return null;
  const on = b.over <= 0.03;
  return { entityId: b.id, kind: 'marking', subject: b.key ? { key: b.key, j: b.j } : null, specificity: MENU_HIT.BODY + (on ? 2 : 1),
    distance: probe.ray.origin.distanceTo(P.copy(p)) + (on ? 0 : 0.5) };
}

export function markingsModule(): AccraModule {
  return {
    id: 'markings',
    title: 'Markings',
    kind: 'marking',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'markings')) addBlockGroup({ key: 'markings', title: 'Markings', expand: (block) => void expandMarks(block) });
      addToolBar('marking.draw', MarkingBar);
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: DRAWN, name: 'Drawn markings', kind: 'group', data: { undeletable: true } })];
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.markings?.added ?? []) {
        keptIn.set(r.id, { key, blocks: blocksOf(r.closed ? [...r.pts, r.pts[0]] : r.pts) });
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
      if (!isMarking(e)) return;
      if (!isDrawnMarking(e)) { writeCity(e); return; }
      const rec = drawnRec(e), id = rec.id, was = keptIn.get(id);
      const cur = was ? host().worldEdits.data.blocks[was.key]?.markings?.added?.find((a) => a.id === id) : undefined;
      if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
      writeDrawn(rec, id);
    },
    removed(e) {
      if (!isMarking(e) || teardown.on) return;
      // (the city's: taken out, its edit only that when a drawn one took its place; a drawn one: gone)
      if (isDrawnMarking(e)) writeDrawn(null, e.id.slice(6));
      else writeCity({ ...e, visible: false, data: absorbedInto(e.id) ? { ...e.data, gone: true } : e.data });
    },
    ...markPath.hooks,
    bounds(e, out) {
      if (!isMarking(e)) return false;
      const q = markPts(e), h = host();
      if (q.length < 2) return false;
      out.makeEmpty();
      for (const [x, y] of q) {
        const g = h.terrain.heightAt(x, y);
        out.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + 0.1, -y));
      }
      out.expandByScalar(Math.max(0.2, lookNow(e).width / 2));
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { key: string; j: number } | null;
      if (!sub) return;
      const e = cityMark(sub.key, sub.j);
      if (e) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
    },
    canReparent: (e, parent) => (!isDrawnMarking(e) ? parent?.id === `block:${e.data.block}:markings` : true),
    // (not while the City's Roads are hidden from the view)
    contextMenu: { hitTest: (p) => (cityShown('roads') ? markHit(p) : null), provider: () => null },
  };
}
