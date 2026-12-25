// Water bodies and rivers drawn in the editor (Clay's Water and River tools, made as the game makes its own water). The
// city's water is the pipeline's: its cells are the ground class "water" (10 m cells) and the ground under them is
// flattened to the water's level, so the terrain itself is the water's surface: it paints it (Low, Medium) or lays
// gpuocean's inland water over it (High, Ultra), and the water has the terrain's edge. A water body drawn here is made
// the same way, of two layers the editor already has, filed under its row: its bed (a sculpt layer: the ground inside
// at the water's level, a shore just above it round the edge, then back to the ground as it was) and its water (a
// paint layer of the water class over the cells inside). So it costs the frame nothing that the city's water does not.
// A lake is an outline (Lake tool: click round it, Enter closes it); a river a line with a width, its level falling
// from source to mouth (River tool). Properties set the level (or fill it to its shore's lowest point), a river's
// width and levels; the round handles reshape it. Saved as its layers (world.json `sculpt` and `paint`) and its row.
// The Sea's Outline row (under the Sea) is the sea's extent (src/gen/seaOutline.ts): the outline inside which there may
// be sea, traced from the data until it is reshaped here (world.json `sea`); ground lowered below sea level outside it
// stays dry ground.
// The eyes are views while editing, not saved: the Water bodies group's (world.tsx: it is also gpuocean's inland
// looks) shows or hides all the inland water, a body's (and City water's) only that body's water, its ground staying
// as it is, so the bed under it shows.
// City water: the city's own bodies (the pipeline's OSM water areas, with their outlines and levels: data water.json,
// made by pipeline waterbodies.py) are rows here too. Untouched, they are the pipeline's; reshaped (or their level
// moved), they are made as a drawn lake is, from their new outline, with a dry layer for what the old one covered and
// the new one does not (src/gen/place/water.ts), saved in world.json `cityWater`; Back to as mapped undoes it. Whenever
// a body's layers change, gpuocean's inland water is made again from the painted ground.
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, seededRows, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { bboxOf, inside, lineDist, type Pt } from '../draw';
import { definePath } from '../pathKind';
import { WATER_CLASS } from '../../gen/groundPaint';
import { SHORE_UP, type MaskBody, type WaterJob } from '../../gen/place/water';
import { place } from '../../render/placeWorker';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { busy } from '../busy';
import type { WaterMask } from '../../render/gpuocean';
import { onSeaExtent, seaExtentNow, setSeaRing } from '../../render/water/seaExtent';
import { DRY } from '../../gen/groundPaint';
import { DATA_ROOT } from '../../data/manifest';
import type { WaterTiles } from '../../gen/place/water';
import { pointIn } from '../../gen/place/geom';
import { InlandLooks, presetParams } from '../../render/gpuocean/inland';
import type { InlandLook } from '../../render/water/looks';
import type { BodyBed } from '../../gen/place/water';
import type { WaterLookRec } from '../../data/worldEdits';

const GROUP = 'g:water';
/** the Water bodies group: its row is world.tsx's (its eye and gpuocean's inland looks) */
export const WATER_GROUP = GROUP;
/** the Sea's row (world.tsx), which the sea's outline is filed under */
const SEA_ROW = 'sea';
export const isBody = (e: EntityBase) => e.kind === 'water' && e.data.body === true;
export const isRiver = (e: EntityBase) => e.data.shape === 'river';
const SEA = 'water:sea';
export const isSea = (e: EntityBase) => e.kind === 'water' && e.data.sea === true;
const CITY = 'g:citywater';
export const isCity = (e: EntityBase) => isBody(e) && typeof e.data.city === 'string';
/** a city body differs from how the pipeline made it (its layers then make it) */
export const cityEdited = (e: EntityBase) => e.data.pts !== e.data.orig || Number(e.data.level) !== Number(e.data.origLevel) || !!e.data.bed;
/** the inland water's look for a kind of OSM water */
const lookOf = (kind: string) => (kind === 'lagoon' ? 'lagoon' : ['river', 'canal', 'stream', 'drain', 'ditch'].includes(kind) ? 'river' : 'lake');
/** a row of the city's water in several pieces (water.json `extra`: a river's mapped lines, the streams, the ponds):
 *  picked, hidden, given a look of its own; not reshaped (its pieces are `more` outlines and `lines`) */
export const isMulti = (e: EntityBase) => e.data.multi === true;
type Line = { pts: Pt[]; width: number };
/** a body's pieces: its outline or its line, and those of a row of several */
export function piecesOf(e: EntityBase): { rings: Pt[][]; lines: Line[] } {
  const q = ptsOf(e), river = isRiver(e);
  return { rings: [...(river || q.length < 3 ? [] : [q]), ...((e.data.more as Pt[][] | undefined) ?? [])],
    lines: [...(river && q.length >= 2 ? [{ pts: q, width: Number(e.data.width ?? 16) }] : []), ...((e.data.lines as Line[] | undefined) ?? [])] };
}
/** paint layers draw in order: the water's come last, so a painted cell under them is water */
const WATER_SEQ = 9e15;

type Tiles8 = Record<string, Uint8Array>;
type Tiles32 = Record<string, Float32Array>;
export const ptsOf = (e: EntityBase) => (e.data.pts as Pt[] | undefined) ?? [];

// ------------------------------------------------------------------ drawing

/** the lowest ground round an outline (m): a lake filled to there stays in its basin */
export function shoreLevel(q: Pt[]): number {
  const t = host().terrain;
  let lo = Infinity;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let k = 0; k < n; k++) lo = Math.min(lo, t.unsculptedAt(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n));
  }
  return +(lo - SHORE_UP).toFixed(2);
}

function addBody(shape: 'lake' | 'river', pts: Pt[]): void {
  const s = useEditor.getState(), t = host().terrain, id = nextId('water');
  const n = Object.values(s.entities).filter((e) => isBody(e) && e.data.shape === shape).length + 1;
  const data: Record<string, unknown> = { body: true, shape, pts };
  if (shape === 'lake') data.level = shoreLevel(pts);
  else {
    const l0 = +(t.unsculptedAt(...pts[0]) - 0.8).toFixed(2), l1 = +(t.unsculptedAt(...pts[pts.length - 1]) - 0.8).toFixed(2);
    Object.assign(data, { width: 16, level: l0, level1: Math.min(l0, l1) });
  }
  const e = entity({ id, name: `${shape === 'lake' ? 'Lake' : 'River'} ${n}`, kind: 'water', parentId: GROUP, position: [pts[0][0], t.heightAt(...pts[0]), -pts[0][1]], data });
  s.addEntities([e], [id], shape === 'lake' ? 'Draw lake' : 'Draw river');
}

// (the River tool draws the fountain project's rivers now: src/editor/modules/rivers.tsx; the rivers drawn here before
// stay water bodies, edited as they were)
// One path kind (src/editor/pathKind.ts): a water body's outline (a lake, a pond, the city's water) or line (a river
// drawn here before), and the sea's extent. Drawn lakes merge into one, level with the first picked
const setPts = (e: EntityBase, q: Pt[]) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, pts: q, ...(isSea(e) ? { edited: true } : {}) } });
export const waterPath = definePath({
  kind: 'water', noun: ['water body', 'water bodies'], is: (e) => isBody(e) || isSea(e), closed: (e) => !isRiver(e),
  pts: ptsOf, set: setPts,
  label: (e) => (isSea(e) ? 'Reshape sea' : 'Reshape water'),
  make: (q, _g, look) => entity({ id: nextId('water'), name: look!.name, kind: 'water', parentId: GROUP, position: [q[0][0], host().terrain.heightAt(...q[0]), -q[0][1]],
    data: { ...look!.data, pts: q } }),
  merge: {
    refuse: (sources) => (sources.some((e) => isSea(e) || isCity(e) || isMulti(e) || isRiver(e))
      ? 'Merge takes lakes and ponds drawn in the editor (the sea, the city\'s water and rivers keep their own outlines).' : undefined),
  },
  draw: { tool: 'place.water', noun: 'lake', done: (q) => addBody('lake', q) },
  bodyReach: (e) => Number(e.data.width ?? 16) / 2,
  off: {
    move: 'its outline is kept in world metres (data.pts): Move and Turn would leave it behind (a follow-up)',
    copy: 'Duplicate would lay a second on top of it (Draw another, or Merge)',
    flip: 'a river runs downhill from its first node: turned round it would run uphill',
  },
});

// ------------------------------------------------------------------ the sea's extent
function seaEntity(pts: Pt[], edited: boolean): EntityBase {
  return entity({ id: SEA, name: 'Outline', kind: 'water', parentId: SEA_ROW, position: pts.length ? [pts[0][0], 0, -pts[0][1]] : [0, 0, 0],
    data: { sea: true, pts, edited, undeletable: true } });
}
/** the reshaped outline made into the sea's extent, a moment after the last change (a drag changes it every move) */
let seaTimer = 0;
function seaReshaped(): void {
  clearTimeout(seaTimer);
  seaTimer = window.setTimeout(() => {
    // (an undo back to the traced outline makes the default again)
    const cur = useEditor.getState().entities[SEA];
    if (cur) void busy('Sea outline', setSeaRing(cur.data.edited ? ptsOf(cur) : null, host().terrain.t)).catch((err: unknown) => console.warn('sea extent', err));
  }, 300);
}
/** back to the outline traced from the data */
export async function seaReset(): Promise<void> {
  const st = useEditor.getState();
  st.pushHistory('Sea outline');
  await busy('Sea outline', setSeaRing(null, host().terrain.t));
  const x = seaExtentNow();
  if (x) useEditor.getState().updateEntity(SEA, { data: { ...useEditor.getState().entities[SEA].data, pts: x.ring, edited: false } });
}

// ------------------------------------------------------------------ its layers
/** the body's bed and water, made again from its outline and levels in the place worker (no history step of their
 *  own: they follow the row); a newer ask for the same body replaces one on its way */
const asked = new Map<string, number>();
/** bodies whose job is in the worker, and those changed meanwhile: one job at a time a body, then the newest (a drag
 *  over a large body would otherwise queue a job a move) */
const making = new Set<string>(), again = new Set<string>();
async function regenerate(e: EntityBase): Promise<void> {
  if (making.has(e.id)) { again.add(e.id); return; }
  making.add(e.id);
  try { await regenerateNow(e); } finally {
    making.delete(e.id);
    const cur = useEditor.getState().entities[e.id];
    if (again.delete(e.id) && cur) void regenerate(cur).catch((err: unknown) => console.warn('water body', err));
  }
}
async function regenerateNow(e: EntityBase): Promise<void> {
  const s = useEditor.getState(), d = e.data, q = ptsOf(e), river = isRiver(e);
  if (q.length < (river ? 2 : 3)) return;
  const bedId = `${e.id}:bed`, wetId = `${e.id}:wet`, bed = s.entities[bedId];
  const mine = (asked.get(e.id) ?? 0) + 1;
  asked.set(e.id, mine);
  const job: WaterJob = { shape: river ? 'river' : 'lake', pts: q, level: Number(d.level ?? 0), level1: d.level1 === null || d.level1 === undefined ? undefined : Number(d.level1),
    width: d.width === null || d.width === undefined ? undefined : Number(d.width), mine: bed && shown(bed) ? (bed.data.tiles as Tiles32) : undefined,
    // (a city body's old outline only when it was reshaped: what the new one leaves out is dry ground)
    orig: isCity(e) && d.pts !== d.orig ? (d.orig as Pt[]) : undefined, kind: isCity(e) ? String(d.cityKind) : String(d.look ?? (river ? 'river' : 'lake')),
    bed: (d.bed as BodyBed | undefined) ?? undefined, natural: isCity(e) };
  const r = await busy(`Water body: ${e.name}`, place<WaterTiles>({ type: 'water', job }));
  const cur = useEditor.getState().entities[e.id];
  if (asked.get(e.id) !== mine || !cur) return;
  const now = useEditor.getState().entities, wet = now[wetId], dryId = `${e.id}:dry`;
  // (its layers keep their own eyes: the body's is its water's)
  const vis = (id: string) => now[id]?.visible ?? true;
  const seq = WATER_SEQ + (wet ? Number(wet.data.seq) - WATER_SEQ : Date.now() % 1e9);
  const bedRow = entity({ id: bedId, name: `${cur.name}: bed`, kind: 'terrain', parentId: cur.id, visible: vis(bedId), data: { sculpt: true, tool: 'sculpt.flatten', tiles: r.bed, strokes: 1, waterOf: cur.id } });
  const wetRow = entity({ id: wetId, name: `${cur.name}: water`, kind: 'paint', parentId: cur.id, visible: vis(wetId), data: { cls: WATER_CLASS, tiles: r.wet, strokes: 1, seq, waterOf: cur.id } });
  // (the city's water the new outline leaves out: land again, painted over the pipeline's water: DRY)
  const dryRow = Object.keys(r.dry).length ? entity({ id: dryId, name: `${cur.name}: dry ground`, kind: 'paint', parentId: cur.id, visible: vis(dryId), data: { cls: DRY | r.dryCls, tiles: r.dry, strokes: 1, seq: seq - 1, waterOf: cur.id } }) : null;
  useEditor.setState((st) => {
    const entities = { ...st.entities, [bedId]: bedRow, [wetId]: wetRow };
    if (dryRow) entities[dryId] = dryRow; else delete entities[dryId];
    return { entities };
  });
  inlandAgain();
}

/** a body's layers are gone (a city body back to as mapped) */
function dropLayers(id: string): void {
  const s = useEditor.getState(), gone = [`${id}:bed`, `${id}:wet`, `${id}:dry`].filter((k) => s.entities[k]);
  if (!gone.length) return;
  useEditor.setState((st) => { const entities = { ...st.entities }; for (const k of gone) delete entities[k]; return { entities }; });
  inlandAgain();
}

/** whether a body's water is drawn: its eye, and City water's for the city's (views while editing: play shows all) */
let playing = false;
function drawn(e: EntityBase, all: Record<string, EntityBase>): boolean {
  return playing || (e.visible && (!isCity(e) || all[CITY]?.visible !== false));
}
/** the bodies' eyes changed (once, however many rows changed): the flat surfaces of those drawn (Low, Medium) at once;
 *  on High and Ultra each body newly hidden has its cells masked out of gpuocean's inland water, and each shown again
 *  unmasked (src/render/gpuocean/hidden.ts). The inland water itself is not made again: hiding is a few kilobytes
 *  written to the GPU, a moment after the click (Kobina, 18 Oct 2026: "it takes a long time to go... let's make it
 *  fast"; it was made again without the body, 4 s) */
let hiddenNow = '', seenQueued = false;
/** each body masked now, with the geometry its mask was made from (a reshape while hidden masks it again) */
const masked = new Map<string, { pts: unknown; width: unknown; painted: boolean }>();
function seen(): void {
  if (seenQueued) return;
  seenQueued = true;
  queueMicrotask(() => {
    seenQueued = false;
    const all = useEditor.getState().entities, hidden = Object.values(all).filter((e) => isBody(e) && !drawn(e, all));
    const ids = hidden.map((e) => e.id).sort().join();
    if (ids !== hiddenNow) { hiddenNow = ids; surfaces(); }
    const g = host().gpuSea();
    if (!g) return;
    const want = new Set(hidden.map((e) => e.id));
    for (const id of [...masked.keys()]) if (!want.has(id)) { masked.delete(id); g.hideInland(id, null); }
    const ask = hidden.filter((e) => { const m = masked.get(e.id); return !m || m.pts !== e.data.pts || m.width !== e.data.width || m.painted !== painted(e); });
    if (!ask.length) return;
    for (const e of ask) masked.set(e.id, { pts: e.data.pts, width: e.data.width, painted: painted(e) });
    void busy(ask.length > 1 ? `Hiding ${ask.length} water bodies` : `Hiding ${ask[0].name}`, place<WaterMask[]>({ type: 'waterMasks', bodies: ask.map(maskOf) })).then((ms) => {
      ms.forEach((m, k) => {
        // (still hidden, as it was when asked)
        const e = ask[k], cur = masked.get(e.id);
        if (cur && cur.pts === e.data.pts && cur.width === e.data.width) g.hideInland(e.id, m);
      });
    }).catch((err: unknown) => console.warn('water hidden', err));
  });
}
/** a body's water is the editor's paint (drawn, or the city's reshaped), not the pipeline's classes */
const painted = (e: EntityBase) => !isCity(e) || cityEdited(e);
/** a body as the place worker's mask takes it: its outlines and its lines */
function maskOf(e: EntityBase): MaskBody {
  return { ...piecesOf(e), painted: painted(e) };
}
/** the flat surfaces of the inland water drawn (Low, Medium: src/render/water/inlandSurface.ts), and whether the terrain
 *  draws the beds (some water is hidden) */
function surfaces(): void {
  const all = useEditor.getState().entities;
  const rings: { ring: [number, number][]; level: number }[] = [];
  for (const e of Object.values(all)) {
    if (!isBody(e) || isRiver(e) || !drawn(e, all)) continue;
    if (ptsOf(e).length >= 3) rings.push({ ring: ptsOf(e) as [number, number][], level: Number(e.data.level) });
    // (a row's ponds, each at its own level)
    const more = (e.data.more as Pt[][] | undefined) ?? [], lv = (e.data.moreLevels as number[] | undefined) ?? [];
    more.forEach((q, k) => rings.push({ ring: q as [number, number][], level: lv[k] ?? Number(e.data.level) }));
  }
  host().inlandWater({ rings, bed: allHidden || hiddenNow !== '' });
}

/** the inland water made again, a moment after the water bodies' layers last changed (the paint module lays the layers
 *  on the ground first): gpuocean's from the painted ground, every body in it (the hidden ones are masked out of it
 *  after: seen) (High, Ultra); the flat surfaces of the bodies drawn (Low, Medium) */
let inlandTimer = 0;
function inlandAgain(ms = 1200): void {
  clearTimeout(inlandTimer);
  inlandTimer = window.setTimeout(() => {
    surfaces();
    const g = host().gpuSea();
    if (!g) return;
    void busy('Inland water', (cityLoad ?? Promise.resolve()).then(() => {
      const bodies = Object.values(useEditor.getState().entities).filter((e) => isBody(e) && (isMulti(e) || ptsOf(e).length >= (isRiver(e) ? 2 : 3)));
      // (with the level of every body drawn or reshaped here: their beds have a depth, so the ground is not their surface)
      const levels = bodies.filter((e) => painted(e) && !isMulti(e)).map((e) => { const [x, y] = pointIn(ptsOf(e), !isRiver(e)); return { x, y, level: Number(e.data.level) }; });
      return host().groundPaint().then((gp) => {
        if (!gp) return;
        // (the bodies with looks of their own: slots of their own in the inland water's looks)
        const custom = bodies.filter((e) => ownLook(e)).map((e) => ({ id: e.id, pts: ptsOf(e) as [number, number][], river: isRiver(e), width: Number(e.data.width ?? 16), params: bodyParams(e),
          more: e.data.more as Pt[][] | undefined, lines: e.data.lines as Line[] | undefined }));
        return g.refreshInland({ classes: gp.classesNow(), w: gp.w, h: gp.h, data: host().terrain.t, levels, custom, waters: `${DATA_ROOT}water.json` });
      });
    })).catch((err: unknown) => console.warn('inland water', err));
  }, ms);
}

/** the Water bodies group's eye (world.tsx): all the inland water shown or hidden */
let allHidden = false;
export function waterView(hidden: boolean): void {
  allHidden = hidden;
  const i = host().gpuSea()?.inland;
  if (i) i.on = !hidden;
  host().inlandWater({ shown: !hidden, bed: hidden || hiddenNow !== '' });
}

// ------------------------------------------------------------------ a body's own look
// (its Properties' Look, Reflections and gpuocean's groups: `data.ocean`, a WaterLookRec. With one, its water wears it
// as a look of its own in the inland water: src/render/gpuocean/inland.ts InlandCustom)
export type Num = number | string | boolean;
export const ownLook = (e: EntityBase): WaterLookRec | null => (e.data.ocean as WaterLookRec | undefined) ?? null;
/** the kind's look a body wears without one of its own */
export const kindLook = (e: EntityBase): InlandLook => (isCity(e) ? lookOf(String(e.data.cityKind)) : (String(e.data.look ?? (isRiver(e) ? 'river' : 'lake')) as InlandLook));
/** the numbers a body's water wears: from its preset (else its kind's look as the Water bodies group has it now), its
 *  own over them, and its reflections (switches and amounts) */
export function bodyParams(e: EntityBase): Record<string, Num> {
  const o = ownLook(e) ?? {}, kind = kindLook(e);
  const base = o.preset ? presetParams(o.preset) : { ...(host().gpuSea()?.inland?.looks.table[kind] ?? InlandLooks.params(kind)) };
  const p = Object.assign(base, o.params ?? {}) as unknown as Record<string, Num>;
  p.reflSky = o.sky === false ? 0 : o.skyAmt ?? 1;
  p.reflSun = o.sun === false ? 0 : o.sunAmt ?? 1;
  p.dive = o.dive ? 1 : 0;
  if (o.env !== undefined) p.reflEnv = o.env ? 1 : 0;
  if (o.envAmt !== undefined) p.reflEnvAmt = o.envAmt;
  return p;
}
/** the record without what says nothing (no preset, no numbers, the reflections on): null when nothing is left */
export function lookRec(o: WaterLookRec): WaterLookRec | null {
  const r: WaterLookRec = {};
  if (o.preset) r.preset = o.preset;
  if (o.params && Object.keys(o.params).length) r.params = o.params;
  if (o.sky === false) r.sky = false;
  if (o.sun === false) r.sun = false;
  if (o.dive) r.dive = true;
  if (o.env !== undefined) r.env = o.env;
  for (const k of ['skyAmt', 'sunAmt', 'envAmt'] as const) if (o[k] !== undefined) r[k] = o[k];
  return Object.keys(r).length ? r : null;
}
/** a body's look changed: its numbers into its slot live, or the inland water made again for a slot that is new or gone */
function lookChanged(e: EntityBase, prev: EntityBase | undefined): void {
  const has = ownLook(e) !== null, had = !!prev && ownLook(prev) !== null;
  if (has && host().gpuSea()?.inland?.looks.setCustom(e.id, bodyParams(e))) return;
  if (has || had) inlandAgain(prev ? 300 : 1200);
}

// ------------------------------------------------------------------ the city's own water
interface CityBody { osm: string; name: string | null; kind: string; level: number; ring: Pt[]; more?: Pt[][] }
/** a row of several pieces (water.json `extra`, pipeline waterbodies.py): a named river's mapped lines, the rest of
 *  the rivers and canals, the streams, the ponds and the water only the satellite saw. A line's levels are its
 *  surface's; an outline's level is its shore's (the surface 0.3 m under it), as a body's */
interface CityExtra { osm: string; name: string; kind: string; x: number; y: number; cells: number;
  lines?: { pts: Pt[]; width: number; level: number; level1: number }[]; rings?: { pts: Pt[]; level: number }[] }
/** a saved row of several: water.json has its pieces, the world its look (it is never reshaped) */
const isExtraKey = (osm: string) => /^w[wc]:/.test(osm);
function extraEntity(x: CityExtra, saved?: { name?: string; ocean?: WaterLookRec }): EntityBase {
  const none: Pt[] = [], rings = x.rings ?? [], lines = x.lines ?? [];
  const level = +((lines[0]?.level ?? (rings[0] ? rings[0].level - 0.3 : 0))).toFixed(2);
  return entity({ id: `cw:${x.osm}`, name: saved?.name ?? x.name, kind: 'water', parentId: CITY, position: [x.x, level, -x.y],
    data: { body: true, city: x.osm, cityKind: x.kind, shape: 'lake', multi: true, pts: none, orig: none, origLevel: level, level,
      more: rings.map((r) => r.pts), moreLevels: rings.map((r) => +(r.level - 0.3).toFixed(2)), lines: lines.map((l) => ({ pts: l.pts, width: l.width })),
      cells: x.cells, look: lookOf(x.kind), undeletable: true, ...(saved?.ocean ? { ocean: saved.ocean } : {}) } });
}
function cityEntity(b: CityBody, saved?: { pts: Pt[]; level: number; ocean?: WaterLookRec; bed?: BodyBed }): EntityBase {
  // (the water's surface: the pipeline lays the ground inside 0.3 m below the body's shore level)
  const origLevel = +(b.level - 0.3).toFixed(2), orig = b.ring;
  const name = b.name ?? `${b.kind[0].toUpperCase()}${b.kind.slice(1)} ${b.osm}`;
  // (a saved outline the same as the pipeline's is not a reshape: a body saved for its look alone)
  const same = saved && saved.pts.length === orig.length && saved.pts.every((p, k) => p[0] === orig[k][0] && p[1] === orig[k][1]);
  return entity({ id: `cw:${b.osm}`, name, kind: 'water', parentId: CITY, position: [orig[0][0], origLevel, -orig[0][1]],
    data: { body: true, city: b.osm, cityKind: b.kind, shape: 'lake', orig, origLevel, pts: same || !saved ? orig : saved.pts, level: saved?.level ?? origLevel,
      look: lookOf(b.kind), undeletable: true, ...(saved?.ocean ? { ocean: saved.ocean } : {}), ...(saved?.bed ? { bed: saved.bed } : {}),
      ...(b.more?.length ? { more: b.more, moreLevels: b.more.map(() => origLevel) } : {}) } });
}
let cityLoad: Promise<void> | null = null;
/** the city's bodies the world has not reshaped, added as rows once their outlines are in (no history step) */
function loadCity(): void {
  cityLoad ??= fetch(`${DATA_ROOT}water.json`).then((r) => (r.ok ? r.json() as Promise<{ bodies: CityBody[]; extra?: CityExtra[] }> : { bodies: [] })).then(({ bodies, extra }) => {
    const saved = host().worldEdits.data.cityWater ?? [];
    useEditor.setState((st) => {
      const entities = { ...st.entities };
      for (const b of bodies) if (!entities[`cw:${b.osm}`] && b.ring.length >= 3) entities[`cw:${b.osm}`] = cityEntity(b);
      // (and the rows of several: a few named rivers, the other rivers and canals, the streams, the ponds)
      for (const x of extra ?? []) if (!entities[`cw:${x.osm}`]) entities[`cw:${x.osm}`] = extraEntity(x, saved.find((r) => r.osm === x.osm));
      return { entities };
    });
  }).catch((err: unknown) => console.warn('city water', err));
}

const sameShape = (a: EntityBase, b: EntityBase) => a.data.pts === b.data.pts && a.data.level === b.data.level && a.data.level1 === b.data.level1 && a.data.width === b.data.width
  && a.data.bed === b.data.bed;

// ------------------------------------------------------------------ picking and handles
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState(), dist = probe.ray.origin.distanceTo(g);
  for (const e of Object.values(s.entities)) {
    if (!isBody(e) || !drawn(e, s.entities)) continue;
    const { rings, lines } = piecesOf(e);
    // (a stream is a few metres wide: within 6 m of its line picks it)
    const inIt = rings.some((q) => inside(x, y, q)) || lines.some((l) => lineDist(x, y, l.pts).d < Math.max(l.width / 2, 6));
    if (inIt) return { entityId: e.id, kind: 'water', subject: { water: e.id }, specificity: MENU_HIT.BODY - 1, distance: dist + 0.3 };
  }
  // (the sea: open water, below sea level inside its extent; anything else there is picked first). It picks the Sea's
  // row, whose Properties are the sea's look, reflections, bed and the view under it; its outline is a row of its own
  const sea = s.entities[SEA];
  if (sea && host().terrain.heightAt(x, y) < 0 && inside(x, y, ptsOf(sea))) return { entityId: SEA_ROW, kind: 'water', subject: { water: SEA_ROW }, specificity: MENU_HIT.BODY - 4, distance: dist + 1 };
  return null;
}

// ------------------------------------------------------------------ a row of several, selected
/** its pieces outlined while it is the one row selected (the outline owner draws one line, and a box round rows spread
 *  over the city, the streams, says nothing); made again when the selection changes, nothing per frame */
let pieces: FatLine | null = null, piecesFor: EntityBase | null = null, piecesWatched = false;
function showPieces(): void {
  const s = useEditor.getState(), e = s.editing && s.selectedIds.length === 1 ? s.entities[s.selectedIds[0]] : undefined;
  const now = e && isBody(e) && isMulti(e) ? e : null;
  if (now === piecesFor) return;
  piecesFor = now;
  if (!now) { if (pieces) pieces.visible = false; return; }
  const h = host(), p: number[] = [], { rings, lines } = piecesOf(now);
  const add = (q: Pt[], closed: boolean) => {
    for (let i = 0; i + (closed ? 0 : 1) < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length];
      p.push(a[0], h.terrain.heightAt(a[0], a[1]) + 0.5, -a[1], b[0], h.terrain.heightAt(b[0], b[1]) + 0.5, -b[1]);
    }
  };
  for (const q of rings) add(q, true);
  for (const l of lines) add(l.pts, false);
  if (!pieces) { pieces = new FatLine(16384, EDITOR_LINE.select, 2, 'editor_water_pieces'); h.overlay.add(pieces.group); }
  pieces.segments(p, p.length / 6);
  pieces.visible = true;
}


// ------------------------------------------------------------------ the module
export function waterBodiesModule(): AccraModule {
  return {
    id: 'waterbodies',
    title: 'Water bodies',
    kind: 'water',
    seed() {
      if (!piecesWatched) { piecesWatched = true; useEditor.subscribe((st, old) => { if (st.selectedIds !== old.selectedIds || st.editing !== old.editing) showPieces(); }); }
      // the bodies are rows of the layout (world.json `layers`); their bed and water are the sculpt and paint modules'
      // rows, filed under them
      const saved = host().worldEdits.data.water ?? [];
      // (the sea's outline: as reshaped, or as traced once its extent is made: onSeaExtent fills it in)
      const edited = host().worldEdits.data.sea?.ring;
      const sea = seaEntity(edited ?? seaExtentNow()?.ring ?? [], !!edited);
      if (!edited && !seaExtentNow()) {
        const stop = onSeaExtent((x) => {
          stop();
          const cur = useEditor.getState().entities[SEA];
          if (cur && !cur.data.edited && !ptsOf(cur).length) useEditor.getState().updateEntity(SEA, { data: { ...cur.data, pts: x.ring } });
        });
      }
      // (the city's water: its reshaped bodies now, from the world; the rest once water.json is in)
      const city = (host().worldEdits.data.cityWater ?? []).filter((r) => !isExtraKey(r.osm)).map((r) => cityEntity({ osm: r.osm, name: r.name ?? null, kind: r.kind, level: r.origLevel + 0.3, ring: r.orig }, r));
      queueMicrotask(loadCity);
      // (the Water bodies group is world.tsx's row; City water's eye is a view of this module's, as a body's is)
      return [sea, entity({ id: CITY, name: 'City water', kind: 'group', parentId: GROUP, data: { undeletable: true, view: 'waterbodies' } }), ...city, ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'water', parentId: GROUP,
        position: [r.pts[0][0], host().terrain.heightAt(...r.pts[0]), -r.pts[0][1]],
        data: { body: true, shape: r.shape, pts: r.pts, level: r.level, level1: r.level1 ?? null, width: r.width ?? null, look: r.look ?? null,
          ...(r.ocean ? { ocean: r.ocean } : {}), ...(r.bed ? { bed: r.bed } : {}) } }))];
    },
    apply(e, prev) {
      if (isSea(e)) { if (prev && prev.data.pts !== e.data.pts && ptsOf(prev).length) seaReshaped(); return; }
      if (!isBody(e)) return;
      // (its eye: whether its water is drawn; a reshape while hidden masks it again)
      if (!prev || prev === e || prev.visible !== e.visible || !sameShape(prev, e)) seen();
      // (its look of its own, or its kind's that its own starts from)
      if (!prev || prev.data.ocean !== e.data.ocean || (ownLook(e) && prev.data.look !== e.data.look)) lookChanged(e, prev === e ? undefined : prev);
      const s = useEditor.getState();
      // (a city body untouched is the pipeline's: no layers; back to as mapped, its layers go)
      if (isCity(e) && !cityEdited(e)) { if (s.entities[`${e.id}:bed`]) dropLayers(e.id); return; }
      if (!prev || !sameShape(prev, e) || !s.entities[`${e.id}:bed`]) queueMicrotask(() => { const cur = useEditor.getState().entities[e.id]; if (cur) void regenerate(cur).catch((err: unknown) => console.warn('water body', err)); });
      else if (prev.name !== e.name) {
        // its layers follow its name
        for (const k of ['bed', 'water'] as const) {
          const id = `${e.id}:${k === 'water' ? 'wet' : 'bed'}`, c = s.entities[id];
          if (c && c.name !== `${e.name}: ${k}`) s.updateEntity(id, { name: `${e.name}: ${k}` });
        }
      }
    },
    viewHide(e) { if (e.id === CITY) seen(); },
    editing(on) { playing = !on; seen(); },
    removed(e) {
      if (!isBody(e)) return;
      // (its layers go with it)
      const s = useEditor.getState(), gone = [`${e.id}:bed`, `${e.id}:wet`].filter((id) => s.entities[id]);
      if (gone.length) queueMicrotask(() => useEditor.setState((st) => { const entities = { ...st.entities }; for (const id of gone) delete entities[id]; return { entities }; }));
    },
    save() {
      const list = seededRows((e) => isBody(e) && !isCity(e)).map((e) => ({
        id: e.id, name: e.name, shape: String(e.data.shape) as 'lake' | 'river', pts: ptsOf(e), level: Number(e.data.level),
        ...(isRiver(e) ? { level1: Number(e.data.level1), width: Number(e.data.width) } : {}),
        ...(e.data.look ? { look: String(e.data.look) } : {}),
        ...(ownLook(e) ? { ocean: ownLook(e)! } : {}), ...(e.data.bed ? { bed: e.data.bed as BodyBed } : {}),
      }));
      const d = host().worldEdits.data;
      if (list.length) d.water = list; else delete d.water;
      const city = seededRows((e) => isCity(e) && (cityEdited(e) || ownLook(e))).map((e) => ({
        osm: String(e.data.city), name: e.name, kind: String(e.data.cityKind), orig: e.data.orig as [number, number][], origLevel: Number(e.data.origLevel),
        pts: ptsOf(e) as [number, number][], level: Number(e.data.level),
        ...(ownLook(e) ? { ocean: ownLook(e)! } : {}), ...(e.data.bed ? { bed: e.data.bed as BodyBed } : {}),
      }));
      if (city.length) d.cityWater = city; else delete d.cityWater;
      const sea = useEditor.getState().entities[SEA];
      if (sea?.data.edited && ptsOf(sea).length >= 3) d.sea = { ring: ptsOf(sea).map((p) => [p[0], p[1]] as [number, number]) }; else delete d.sea;
    },
    canReparent: (e, parent) => (isCity(e) ? parent?.id === CITY : isSea(e) ? parent?.id === SEA_ROW : !isBody(e) || parent?.id === GROUP),
    ...waterPath.hooks,
    bounds(e, out) {
      if (!isBody(e) && !isSea(e)) return false;
      const { rings, lines } = isBody(e) ? piecesOf(e) : { rings: [ptsOf(e)], lines: [] }, t = host().terrain;
      const b = bboxOf([...rings.flat(), ...lines.flatMap((l) => l.pts)], 10);
      out.min.set(b[0], t.heightAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) - 5, -b[3]);
      out.max.set(b[2], out.min.y + 20, -b[1]);
      return true;
    },

    contextMenu: { hitTest, provider: () => null },
  };
}

