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
import { Btn, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { addDrawTool, addOutlineOwner, areaOf, bboxOf, handleDouble, handlePress, inside, lengthOf, lineDist, type Pt } from '../draw';
import { CELL, WATER_CLASS } from '../../gen/groundPaint';
import { SHORE_UP, type WaterJob } from '../../gen/place/water';
import { place } from '../../render/placeWorker';
import { onSeaExtent, seaExtentNow, setSeaRing } from '../../render/water/seaExtent';
import { DRY } from '../../gen/groundPaint';
import { DATA_ROOT } from '../../data/manifest';
import type { WaterTiles } from '../../gen/place/water';
import { pointIn } from '../../gen/place/geom';

const GROUP = 'g:water';
/** the Water bodies group: its row is world.tsx's (its eye and gpuocean's inland looks) */
export const WATER_GROUP = GROUP;
/** the Sea's row (world.tsx), which the sea's outline is filed under */
const SEA_ROW = 'sea';
const isBody = (e: EntityBase) => e.kind === 'water' && e.data.body === true;
const isRiver = (e: EntityBase) => e.data.shape === 'river';
const SEA = 'water:sea';
const isSea = (e: EntityBase) => e.kind === 'water' && e.data.sea === true;
const CITY = 'g:citywater';
const isCity = (e: EntityBase) => isBody(e) && typeof e.data.city === 'string';
/** a city body differs from how the pipeline made it (its layers then make it) */
const cityEdited = (e: EntityBase) => e.data.pts !== e.data.orig || Number(e.data.level) !== Number(e.data.origLevel);
/** gpuocean's look for a kind of OSM water */
const lookOf = (kind: string) => (kind === 'lagoon' ? 'lagoon' : kind === 'river' || kind === 'canal' ? 'river' : 'lake');
/** paint layers draw in order: the water's come last, so a painted cell under them is water */
const WATER_SEQ = 9e15;

type Tiles8 = Record<string, Uint8Array>;
type Tiles32 = Record<string, Float32Array>;
const ptsOf = (e: EntityBase) => (e.data.pts as Pt[] | undefined) ?? [];

// ------------------------------------------------------------------ drawing

/** the lowest ground round an outline (m): a lake filled to there stays in its basin */
function shoreLevel(q: Pt[]): number {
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

addDrawTool({ id: 'place.water', closed: true, noun: 'lake', done: (q) => addBody('lake', q) });
addDrawTool({ id: 'spline.river', closed: false, noun: 'river', done: (q) => addBody('river', q) });
addOutlineOwner({
  pts: (e) => (isBody(e) || isSea(e) ? ptsOf(e) : null),
  set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, pts: q, ...(isSea(e) ? { edited: true } : {}) } }),
  closed: (e) => !isRiver(e),
  label: (e) => (isSea(e) ? 'Reshape sea' : 'Reshape water'),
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
    if (cur) void setSeaRing(cur.data.edited ? ptsOf(cur) : null, host().terrain.t).catch((err: unknown) => console.warn('sea extent', err));
  }, 300);
}
/** back to the outline traced from the data */
async function seaReset(): Promise<void> {
  const st = useEditor.getState();
  st.pushHistory('Sea outline');
  await setSeaRing(null, host().terrain.t);
  const x = seaExtentNow();
  if (x) useEditor.getState().updateEntity(SEA, { data: { ...useEditor.getState().entities[SEA].data, pts: x.ring, edited: false } });
}

// ------------------------------------------------------------------ its layers
/** the body's bed and water, made again from its outline and levels in the place worker (no history step of their
 *  own: they follow the row); a newer ask for the same body replaces one on its way */
const asked = new Map<string, number>();
async function regenerate(e: EntityBase): Promise<void> {
  const s = useEditor.getState(), d = e.data, q = ptsOf(e), river = isRiver(e);
  if (q.length < (river ? 2 : 3)) return;
  const bedId = `${e.id}:bed`, wetId = `${e.id}:wet`, bed = s.entities[bedId];
  const mine = (asked.get(e.id) ?? 0) + 1;
  asked.set(e.id, mine);
  const job: WaterJob = { shape: river ? 'river' : 'lake', pts: q, level: Number(d.level ?? 0), level1: d.level1 === null || d.level1 === undefined ? undefined : Number(d.level1),
    width: d.width === null || d.width === undefined ? undefined : Number(d.width), mine: bed && shown(bed) ? (bed.data.tiles as Tiles32) : undefined,
    orig: isCity(e) ? (d.orig as Pt[]) : undefined, kind: isCity(e) ? String(d.cityKind) : String(d.look ?? (river ? 'river' : 'lake')) };
  const r = await place<WaterTiles>({ type: 'water', job });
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
/** the bodies' eyes changed: their water drawn again if the set not drawn did (once, however many rows changed) */
let hiddenNow = '', seenQueued = false;
function seen(): void {
  if (seenQueued) return;
  seenQueued = true;
  queueMicrotask(() => {
    seenQueued = false;
    const all = useEditor.getState().entities;
    const ids = Object.values(all).filter((e) => isBody(e) && !drawn(e, all)).map((e) => e.id).sort().join();
    if (ids !== hiddenNow) { hiddenNow = ids; inlandAgain(150); }
  });
}

/** a hidden body's class cells, and the ring round it (the pipeline's cells along its edge), land in `cls` where they
 *  are water: gpuocean then lays no water there (the terrain still paints its ground) */
function dryCells(cls: Uint8Array, g: { w: number; h: number; x0: number; y1: number }, e: EntityBase): void {
  const q = ptsOf(e), river = isRiver(e), half = river ? Number(e.data.width ?? 16) / 2 : 0;
  const mark = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= g.w || j >= g.h) return;
    const o = j * g.w + i;
    if ((cls[o] & 15) === WATER_CLASS) cls[o] &= 0xf0;
  };
  if (!river) {
    // inside: by rows of cell centres
    const [, y0, , y1] = bboxOf(q, 0), xs: number[] = [];
    for (let j = Math.max(0, Math.floor((g.y1 - y1) / CELL)), jN = Math.min(g.h - 1, Math.ceil((g.y1 - y0) / CELL)); j <= jN; j++) {
      const y = g.y1 - (j + 0.5) * CELL;
      xs.length = 0;
      for (let k = 0, l = q.length - 1; k < q.length; l = k++) if ((q[l][1] > y) !== (q[k][1] > y)) xs.push(q[l][0] + ((y - q[l][1]) / (q[k][1] - q[l][1])) * (q[k][0] - q[l][0]));
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.ceil((xs[k] - g.x0) / CELL - 0.5), iN = Math.floor((xs[k + 1] - g.x0) / CELL - 0.5); i <= iN; i++) mark(i, j);
    }
  }
  // along its edge (a river: along its line, its width round it), a cell further out
  const r = half + CELL, n = Math.ceil(r / CELL);
  for (let k = 0; k + (river ? 1 : 0) < q.length; k++) {
    const a = q[k], b = q[(k + 1) % q.length], steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 2)));
    for (let t = 0; t <= steps; t++) {
      const x = a[0] + ((b[0] - a[0]) * t) / steps, y = a[1] + ((b[1] - a[1]) * t) / steps;
      const ci = Math.floor((x - g.x0) / CELL), cj = Math.floor((g.y1 - y) / CELL);
      for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
        const cx = g.x0 + (ci + di + 0.5) * CELL, cy = g.y1 - (cj + dj + 0.5) * CELL;
        if (Math.hypot(cx - x, cy - y) <= r) mark(ci + di, cj + dj);
      }
    }
  }
}

/** the inland water made again, a moment after the water bodies' layers or eyes last changed (the paint module lays
 *  the layers on the ground first): gpuocean's from the painted ground, less the bodies not drawn (High, Ultra); the
 *  flat surfaces of the bodies drawn (Low, Medium) */
let inlandTimer = 0;
function inlandAgain(ms = 1200): void {
  clearTimeout(inlandTimer);
  inlandTimer = window.setTimeout(() => {
    void (cityLoad ?? Promise.resolve()).then(() => {
      const all = useEditor.getState().entities;
      const bodies = Object.values(all).filter((e) => isBody(e) && ptsOf(e).length >= (isRiver(e) ? 2 : 3)), shownNow = bodies.filter((e) => drawn(e, all));
      host().inlandWater({ rings: shownNow.filter((e) => !isRiver(e)).map((e) => ({ ring: ptsOf(e) as [number, number][], level: Number(e.data.level) })), bed: allHidden || hiddenNow !== '' });
      const g = host().gpuSea();
      if (!g) return;
      // (with the level of every body drawn or reshaped here: their beds have a depth, so the ground is not their surface)
      const levels = shownNow.filter((e) => !isCity(e) || cityEdited(e)).map((e) => { const [x, y] = pointIn(ptsOf(e), !isRiver(e)); return { x, y, level: Number(e.data.level) }; });
      const hidden = bodies.filter((e) => !drawn(e, all));
      return host().groundPaint().then((gp) => {
        if (!gp) return;
        const classes = gp.classesNow();
        for (const e of hidden) dryCells(classes, gp, e);
        return g.refreshInland({ classes, w: gp.w, h: gp.h, data: host().terrain.t, levels });
      });
    }).catch((err: unknown) => console.warn('inland water', err));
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

// ------------------------------------------------------------------ the city's own water
interface CityBody { osm: string; name: string | null; kind: string; level: number; ring: Pt[] }
function cityEntity(b: CityBody, saved?: { pts: Pt[]; level: number }): EntityBase {
  // (the water's surface: the pipeline lays the ground inside 0.3 m below the body's shore level)
  const origLevel = +(b.level - 0.3).toFixed(2), orig = b.ring;
  const name = b.name ?? `${b.kind[0].toUpperCase()}${b.kind.slice(1)} ${b.osm}`;
  return entity({ id: `cw:${b.osm}`, name, kind: 'water', parentId: CITY, position: [orig[0][0], origLevel, -orig[0][1]],
    data: { body: true, city: b.osm, cityKind: b.kind, shape: 'lake', orig, origLevel, pts: saved?.pts ?? orig, level: saved?.level ?? origLevel, look: lookOf(b.kind), undeletable: true } });
}
let cityLoad: Promise<void> | null = null;
/** the city's bodies the world has not reshaped, added as rows once their outlines are in (no history step) */
function loadCity(): void {
  cityLoad ??= fetch(`${DATA_ROOT}water.json`).then((r) => (r.ok ? r.json() as Promise<{ bodies: CityBody[] }> : { bodies: [] })).then(({ bodies }) => {
    useEditor.setState((st) => {
      const entities = { ...st.entities };
      for (const b of bodies) if (!entities[`cw:${b.osm}`] && b.ring.length >= 3) entities[`cw:${b.osm}`] = cityEntity(b);
      return { entities };
    });
  }).catch((err: unknown) => console.warn('city water', err));
}

const sameShape = (a: EntityBase, b: EntityBase) => a.data.pts === b.data.pts && a.data.level === b.data.level && a.data.level1 === b.data.level1 && a.data.width === b.data.width;

// ------------------------------------------------------------------ picking and handles
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState(), dist = probe.ray.origin.distanceTo(g);
  for (const e of Object.values(s.entities)) {
    if (!isBody(e) || !drawn(e, s.entities)) continue;
    const q = ptsOf(e);
    const inIt = isRiver(e) ? lineDist(x, y, q).d < Number(e.data.width ?? 16) / 2 : inside(x, y, q);
    if (inIt) return { entityId: e.id, kind: 'water', subject: { water: e.id }, specificity: MENU_HIT.BODY - 1, distance: dist + 0.3 };
  }
  // (the sea: open water, below sea level inside its extent; anything else there is picked first)
  const sea = s.entities[SEA];
  if (sea && host().terrain.heightAt(x, y) < 0 && inside(x, y, ptsOf(sea))) return { entityId: SEA, kind: 'water', subject: { water: SEA }, specificity: MENU_HIT.BODY - 4, distance: dist + 1 };
  return null;
}

const editing = (): EntityBase | null => {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && e && (isBody(e) || isSea(e)) && s.selectedIds.length === 1 ? e : null;
};

// ------------------------------------------------------------------ the sea's properties
function SeaProps({ entity: e }: { entity: EntityBase }) {
  const q = ptsOf(e);
  return (
    <>
      <Section title="Sea outline">
        <Row label="Outline">{q.length} points, {(areaOf(q) / 1e6).toFixed(0)} km²{e.data.edited ? ', reshaped' : ', traced from the data'}</Row>
        {e.data.edited ? <Btn onClick={() => void seaReset()}>Back to the traced outline</Btn> : null}
      </Section>
      <Note>Where there may be sea. Its edge is the ground's (where the bed is below sea level, and the beach); this outline only says where it may be, so ground lowered below sea level outside it, sculpted or left by a reshape, stays dry ground. Drag a round handle to reshape it; a double-click on the outline adds one, on a handle removes it.</Note>
    </>
  );
}

// ------------------------------------------------------------------ properties
function BodyProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, q = ptsOf(e), river = isRiver(e), t = host().terrain;
  if (isCity(e)) {
    const lo = Math.floor(Number(d.origLevel) - 6), hi = Math.ceil(Number(d.origLevel) + 6);
    return (
      <>
        <Section title="City water">
          <Row label="Mapped as">{String(d.cityKind)} (OSM {String(d.city).replace(/^w/, 'way ').replace(/^r/, 'relation ')})</Row>
          <Row label="Area">{(areaOf(q) / 1e4).toFixed(2)} ha{cityEdited(e) ? ', reshaped' : ', as mapped'}</Row>
          <HistorySlider label="Level (m)" history="Water level" value={Number(d.level)} min={lo} max={hi} step={0.1} onChange={(v) => setData(e.id, 'level', v)} />
          {cityEdited(e) ? <Btn onClick={() => { const st = useEditor.getState(); st.pushHistory('Water as mapped'); st.updateEntity(e.id, { data: { ...st.entities[e.id].data, pts: d.orig, level: d.origLevel } }); }}>Back to as mapped</Btn> : null}
        </Section>
        <Note>The city's own water, as the pipeline made it from the map. Drag a round handle to reshape it; a double-click on the outline adds one, on a handle removes it. Reshaped, it is made as a drawn lake is: the ground inside laid at its level, its cells water; what it no longer covers becomes land again (the dry ground row). Its layers are the rows under it.</Note>
      </>
    );
  }
  const lo = Math.floor(Math.min(...q.map((p) => t.unsculptedAt(p[0], p[1]))) - 15), hi = Math.ceil(Math.max(...q.map((p) => t.unsculptedAt(p[0], p[1]))) + 5);
  return (
    <>
      <Section title={river ? 'River' : 'Water body'}>
        <Row label={river ? 'Length' : 'Area'}>{river ? `${Math.round(lengthOf(q))} m` : `${(areaOf(q) / 1e4).toFixed(2)} ha`}</Row>
        {river ? (
          <>
            <HistorySlider label="Width (m)" history="River width" value={Number(d.width ?? 16)} min={12} max={120} step={1} onChange={(v) => setData(e.id, 'width', v)} />
            <HistorySlider label="Level at its source (m)" history="River level" value={Number(d.level)} min={lo} max={hi} step={0.1} onChange={(v) => setData(e.id, 'level', v)} />
            <HistorySlider label="Level at its mouth (m)" history="River level" value={Number(d.level1)} min={lo} max={hi} step={0.1} onChange={(v) => setData(e.id, 'level1', Math.min(v, Number(d.level)))} />
          </>
        ) : (
          <>
            <HistorySlider label="Level (m)" history="Water level" value={Number(d.level)} min={lo} max={hi} step={0.1} onChange={(v) => setData(e.id, 'level', v)} />
            <Btn onClick={() => setDataStep(e.id, 'level', shoreLevel(q), 'Water level')}>Fill to its shore</Btn>
          </>
        )}
        <Select label="Kind" value={String(d.look ?? (river ? 'river' : 'lake'))} options={[{ value: 'lake', label: 'Lake, pond, reservoir' }, { value: 'lagoon', label: 'Lagoon' }, { value: 'river', label: 'River, stream, drain' }]}
          onChange={(v) => setDataStep(e.id, 'look', v, 'Water kind')} />
      </Section>
      <Note>The ground inside is laid at the water's level and the ground class there is water, as the city's own water is: the terrain paints it (Low, Medium) or gpuocean's inland water lies on it (High, Ultra). Drag a round handle to reshape it; a double-click on the outline adds one, on a handle removes it. Its bed and water are the rows under it.</Note>
    </>
  );
}

// ------------------------------------------------------------------ the module
export function waterBodiesModule(): AccraModule {
  return {
    id: 'waterbodies',
    title: 'Water bodies',
    kind: 'water',
    seed() {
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
      const city = (host().worldEdits.data.cityWater ?? []).map((r) => cityEntity({ osm: r.osm, name: r.name ?? null, kind: r.kind, level: r.origLevel + 0.3, ring: r.orig }, r));
      queueMicrotask(loadCity);
      // (the Water bodies group is world.tsx's row; City water's eye is a view of this module's, as a body's is)
      return [sea, entity({ id: CITY, name: 'City water', kind: 'group', parentId: GROUP, data: { undeletable: true, view: 'waterbodies' } }), ...city, ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'water', parentId: GROUP,
        position: [r.pts[0][0], host().terrain.heightAt(...r.pts[0]), -r.pts[0][1]],
        data: { body: true, shape: r.shape, pts: r.pts, level: r.level, level1: r.level1 ?? null, width: r.width ?? null, look: r.look ?? null } }))];
    },
    apply(e, prev) {
      if (isSea(e)) { if (prev && prev.data.pts !== e.data.pts && ptsOf(prev).length) seaReshaped(); return; }
      if (!isBody(e)) return;
      // (its eye: whether its water is drawn)
      if (!prev || prev === e || prev.visible !== e.visible) seen();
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
      const list = Object.values(useEditor.getState().entities).filter((e) => isBody(e) && !isCity(e)).map((e) => ({
        id: e.id, name: e.name, shape: String(e.data.shape) as 'lake' | 'river', pts: ptsOf(e), level: Number(e.data.level),
        ...(isRiver(e) ? { level1: Number(e.data.level1), width: Number(e.data.width) } : {}),
        ...(e.data.look ? { look: String(e.data.look) } : {}),
      }));
      const d = host().worldEdits.data;
      if (list.length) d.water = list; else delete d.water;
      const city = Object.values(useEditor.getState().entities).filter((e) => isCity(e) && cityEdited(e)).map((e) => ({
        osm: String(e.data.city), name: e.name, kind: String(e.data.cityKind), orig: e.data.orig as [number, number][], origLevel: Number(e.data.origLevel),
        pts: ptsOf(e) as [number, number][], level: Number(e.data.level),
      }));
      if (city.length) d.cityWater = city; else delete d.cityWater;
      const sea = useEditor.getState().entities[SEA];
      if (sea?.data.edited && ptsOf(sea).length >= 3) d.sea = { ring: ptsOf(sea).map((p) => [p[0], p[1]] as [number, number]) }; else delete d.sea;
    },
    duplicable: () => false,
    canReparent: (e, parent) => (isCity(e) ? parent?.id === CITY : isSea(e) ? parent?.id === SEA_ROW : !isBody(e) || parent?.id === GROUP),
    gizmo: () => null,
    // (its outline and nodes are drawn: no box round it as well)
    ownOutline: (e) => isBody(e) || isSea(e),
    pressAt(probe) {
      const e = editing();
      return e ? handlePress(probe, ptsOf(e), (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, pts: q, ...(isSea(e) ? { edited: true } : {}) } }), isSea(e) ? 'Reshape sea' : 'Reshape water') : null;
    },
    doubleClickAt(probe) {
      const e = editing();
      return e ? handleDouble(probe, ptsOf(e), !isRiver(e), (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, pts: q, ...(isSea(e) ? { edited: true } : {}) } }), isSea(e) ? 'Reshape sea' : 'Reshape water') : false;
    },
    bounds(e, out) {
      if (!isBody(e) && !isSea(e)) return false;
      const t = host().terrain, b = bboxOf(ptsOf(e), 10);
      out.min.set(b[0], t.heightAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) - 5, -b[3]);
      out.max.set(b[2], out.min.y + 20, -b[1]);
      return true;
    },

    contextMenu: { hitTest, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isSea(e) ? <SeaProps entity={e} /> : isBody(e) ? <BodyProps entity={e} /> : null),
  };
}

