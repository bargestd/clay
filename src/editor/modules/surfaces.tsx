// Road surfaces (Kobina, 25 Oct 2026: "like the kerbs you drew that I'm able to edit now, let's make the pavement
// selectable and editable ... when I select a paved area, I should be able to edit the pavement design ... I also want
// to be able to select dirt grounds and foot paths. some you applied asphalt or dirt wrongly so I can edit them"). The
// city's surfaces are the road pack's surface polygons (pipeline roads.py: per block, the union of each material's
// carriageways, footpaths, parking and squares, the raised sidewalks, the shoulders, the median islands), built by the
// generation workers (src/gen/roads.ts): the flat ones with the road base, the raised ones with the street detail.
// As kerbs are: a click on one picks it (a pavement or a median over the road under it; a carriageway, a footpath or a
// dirt ground where no road of the editor's road index is under the click, the road winning there), its outline shows
// with a node on each corner (dragged along the ground; a double-click on one takes it out, on the outline adds one;
// the context menu rounds a corner, and a kerb's corner by it goes round with it), the gizmo moves and turns it, Delete
// or the eye takes it out (the ground shows). Properties (src/editor/panels/surface.tsx) sets what it is made of (the
// road layers, rough laterite and grass among them) and a paved one's design: its pattern, colours, tone, laying
// direction. A block's Surfaces row lists them all. The Draw Surface tool lays a flat surface (a footpath, a dirt
// ground, asphalt where the city has dirt, or bare ground: it cuts the city's surfaces away under it unless kept over
// them) and Draw Pavement a raised one, faced all round; they are rows under "Drawn surfaces". Saved in world.json
// `blocks["ci,cj"].surfaces` (`edits` by the surface's index among the block's, with `rings` once its outline changed;
// `added`: a drawn one is kept in the block of its first point); the road base and street detail of the blocks it
// reaches are made again.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { addDrawTool, addOutlineOwner, filletCorner, handleDouble, handlePress, inside, type Pt } from '../draw';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { carriedKind } from '../carry';
import { blockRoadBits, loadedRoadBits } from '../blockData';
import { addBlockGroup, blockGroupList } from '../extensions';
import { roundKerbsNear } from './kerbs';
import { absorbedInto, addMergeKind } from '../merge';
import { L } from '../../gen/roadKinds';
import { SURFACE_MATS, type PaveLook, type SurfArea, type SurfEdit } from '../../data/worldEdits';
import type { LayerKind } from '../../workers/protocol';
import { keepShown } from '../shown';

const DRAWN = 'g:surfaces';
/** what a surface's change makes again: the flat ones (road base) and the raised ones (street detail) */
const LAYERS: LayerKind[] = ['roads', 'detail'];
const isSurf = (e: EntityBase) => e.kind === 'surface';
export const isDrawnSurf = (e: EntityBase) => isSurf(e) && e.data.drawn === true;
/** a kerb's width: a pavement's edge runs this far behind its kerb's face (src/gen/roads.ts KERB_W) */
const KERB_W = 0.18;
/** a new pavement's paving, as the city's sidewalks mostly are */
export const DEFAULT_PAVE: PaveLook = { pattern: 1, scheme: 4, tone: 0.55 };

const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};
/** the blocks round a point: its own and the eight about it */
function blocksRound(x: number, y: number, r: number): string[] {
  const out = new Set<string>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) { const k = blockOfPoint(x + dx, y + dy); if (k) out.add(k); }
  return [...out];
}
/** every block a box of rings reaches */
function blocksOfBox(rings: readonly (readonly Pt[])[]): Set<string> {
  const out = new Set<string>();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (!Number.isFinite(x0)) return out;
  const f = host().frame;
  for (let x = x0; x <= x1 + f.chunk; x += f.chunk) for (let y = y0; y <= y1 + f.chunk; y += f.chunk) {
    const k = blockOfPoint(Math.min(x, x1), Math.min(y, y1));
    if (k) out.add(k);
  }
  return out;
}

const areaOf = (q: readonly Pt[]): number => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return a / 2; };
const insideRings = (x: number, y: number, rings: readonly (readonly Pt[])[]) => !!rings[0] && inside(x, y, rings[0]) && !rings.slice(1).some((h) => inside(x, y, h));

// ------------------------------------------------------------------ the city's surfaces
const parentFor = (id: string): string | null => (useEditor.getState().entities[id] ? id : null);
const cityId = (key: string, j: number) => `surf:${key}:${j}`;
const editsOf = (key: string) => host().worldEdits.data.blocks[key]?.surfaces?.edits;

/** a city surface's rings as the data has them (the outer first) */
export function surfDataRings(key: string, j: number): Pt[][] {
  const b = loadedRoadBits(key), out: Pt[][] = [];
  if (!b || j < 0 || j >= b.sn) return out;
  for (let r = b.sRing[j]; r < b.sRing[j + 1]; r++) {
    const ring: Pt[] = [];
    for (let i = b.rAt[r]; i < b.rAt[r + 1]; i += 2) ring.push([b.sPts[i], b.sPts[i + 1]]);
    out.push(ring);
  }
  return out;
}

/** its kind (pack rs_kind) and the layer it is laid in as the city has it */
export function cityKind(key: string, j: number): { kind: number; mat: number } {
  const b = loadedRoadBits(key);
  return b && j < b.sn ? { kind: b.sKind[j], mat: b.sMat[j] } : { kind: 0, mat: 0 };
}

const MAT_NAME = new Map(SURFACE_MATS);
/** what a surface is called: by what it is and what it is made of */
export function surfaceName(kind: number, mat: number): string {
  if (kind === 1) return 'Pavement';
  if (kind === 4) return 'Median';
  if (kind === 2) return 'Shoulder';
  if (mat === 6 || mat === 13) return 'Dirt ground';
  if (mat === 7) return 'Gravel ground';
  if (mat === 5) return 'Paved area';
  if (mat === 3 || mat === 4 || mat === 8) return 'Concrete area';
  return 'Road surface';
}
export const matName = (mat: number): string => MAT_NAME.get(mat) ?? `Layer ${mat}`;

function cityEntity(key: string, j: number): EntityBase | null {
  const b = loadedRoadBits(key);
  if (!b || j < 0 || j >= b.sn) return null;
  const ed = editsOf(key)?.[j] ?? {};
  const rings = ed.rings ?? surfDataRings(key, j);
  if (!rings.length || rings[0].length < 3) return null;
  let cx = 0, cy = 0;
  for (const [x, y] of rings[0]) { cx += x / rings[0].length; cy += y / rings[0].length; }
  const loc = (r: Pt[]) => r.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]);
  return entity({
    id: cityId(key, j), name: `${surfaceName(b.sKind[j], ed.mat ?? b.sMat[j])} ${j}`, kind: 'surface', parentId: parentFor(`block:${key}:surfaces`),
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !ed.hidden,
    data: { block: key, j, sk: b.sKind[j], mat: ed.mat ?? -1, pave: ed.pave ?? null, local: loc(rings[0]), holes: rings.slice(1).map(loc) },
  });
}

/** a surface's rings now (drawn or the city's), turned and moved with its row: the outer first, then its holes */
export function ringsNow(e: EntityBase): Pt[][] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  const tf = (r: Pt[]) => r.map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)] as Pt);
  if (!Array.isArray(e.data.local)) return isDrawnSurf(e) ? [] : surfDataRings(String(e.data.block), Number(e.data.j));
  return [tf(e.data.local as Pt[]), ...((e.data.holes as Pt[][] | undefined) ?? []).map(tf)];
}

/** points on the ground (local metres) as a surface's own, about its row's place and turn */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

const differs = (a: readonly Pt[], b: readonly Pt[]) => a.length !== b.length || a.some(([x, y], k) => Math.abs(x - b[k][0]) > 0.02 || Math.abs(y - b[k][1]) > 0.02);

/** a city surface's entity into its edit (only what differs from the data) */
function writeCity(e: EntityBase): void {
  const key = String(e.data.block), j = Number(e.data.j), d = e.data;
  const want: SurfEdit = {};
  if (!shown(e)) want.hidden = true;
  // (deleted by a merge into another: its edit is that alone)
  if (!d.gone) {
    if (Number(d.mat) >= 0) want.mat = Number(d.mat);
    if (d.pave) want.pave = d.pave as PaveLook;
    const now = ringsNow(e), base = surfDataRings(key, j);
    if (base.length && (now.length !== base.length || now.some((r, i) => differs(r, base[i])))) want.rings = now;
  }
  const blocks = host().worldEdits.data.blocks;
  const cur = blocks[key]?.surfaces?.edits?.[j];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {}), w = (b.surfaces ??= {}), all = (w.edits ??= {});
  if (Object.keys(want).length) all[j] = want; else delete all[j];
  if (!Object.keys(all).length) delete w.edits;
  if (!Object.keys(w).length) delete b.surfaces;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, LAYERS);
}

/** a block's Surfaces row opened: a row for each of its surfaces */
async function expandSurfaces(key: string): Promise<void> {
  const d = await blockRoadBits(key);
  const s = useEditor.getState();
  if (!d || !d.sn) { s.setStatus(`No road surfaces in block ${key}`); return; }
  const add: Record<string, EntityBase> = {};
  for (let j = 0; j < d.sn; j++) if (!s.entities[cityId(key, j)]) { const e = cityEntity(key, j); if (e) add[e.id] = e; }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  keepShown(Object.values(add));
}

/** the layer a surface is laid in now (its own, or the city's) */
export function matNow(e: EntityBase): number {
  if (Number(e.data.mat) >= 0) return Number(e.data.mat);
  return isDrawnSurf(e) ? 0 : cityKind(String(e.data.block), Number(e.data.j)).mat;
}
/** whether it stands a kerb's height up (a city pavement, or a drawn one) */
export const raisedNow = (e: EntityBase): boolean => (isDrawnSurf(e) ? !!e.data.raised : Number(e.data.sk) === 1);

/** a city surface's outline back as the data has it */
export function surfBack(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || isDrawnSurf(cur)) return;
  const rings = surfDataRings(String(cur.data.block), Number(cur.data.j));
  if (!rings.length) return;
  let cx = 0, cy = 0;
  for (const [x, y] of rings[0]) { cx += x / rings[0].length; cy += y / rings[0].length; }
  const loc = (r: Pt[]) => r.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]);
  s.pushHistory('Surface outline');
  s.updateEntity(e.id, { position: [cx, host().terrain.heightAt(cx, cy), -cy], rotation: [0, 0, 0], data: { ...cur.data, local: loc(rings[0]), holes: rings.slice(1).map(loc) } });
}
/** whether a city surface's outline differs from the data's */
export const surfMoved = (e: EntityBase): boolean => !isDrawnSurf(e) && !!editsOf(String(e.data.block))?.[Number(e.data.j)]?.rings;
export function surfArea(e: EntityBase): number { const r = ringsNow(e); return r.length ? Math.abs(areaOf(r[0])) - r.slice(1).reduce((a, h) => a + Math.abs(areaOf(h)), 0) : 0; }
export function surfPoints(e: EntityBase): number { return ringsNow(e)[0]?.length ?? 0; }

// ------------------------------------------------------------------ the outline
/** the surface selected alone, if it may be reshaped */
function selectedSurf(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isSurf(e) && !lockedNow(e) ? e : null;
}

/** a surface's outer ring set from its handles (its holes stay; the history step is the caller's) */
const setOuter = (id: string) => (q: Pt[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const holes = ringsNow(cur).slice(1);
  useEditor.getState().updateEntity(id, { data: { ...cur.data, local: localOf(cur, q), holes: holes.map((h) => localOf(cur, h)) } });
};

/**
 * The pavement corners near a point rounded to go with a kerb rounded there (src/editor/modules/kerbs.tsx): a corner of
 * a raised surface (a city pavement, a median, a drawn pavement) within 0.8 m of it, the city's of the blocks round it
 * and drawn ones, rounded about the same centre: `kerbR` the kerb's radius, `kerbTurn` the way the kerb turned there
 * (the pavement is behind it, on its right: inside a right turn, outside a left one). In the caller's history step.
 */
export function roundPavementsNear(corner: Pt, kerbR: number, kerbTurn: number): number {
  const r = kerbTurn < 0 ? Math.max(0.2, kerbR - KERB_W) : kerbR + KERB_W;
  const s = useEditor.getState(), found: { e: EntityBase; k: number }[] = [];
  const near = (q: readonly Pt[]) => { let best = -1, bd = 0.8; q.forEach(([x, y], k) => { const d = Math.hypot(x - corner[0], y - corner[1]); if (d < bd) { bd = d; best = k; } }); return best; };
  for (const e of Object.values(s.entities)) if (isDrawnSurf(e) && e.data.raised && shown(e) && !lockedNow(e)) { const k = near(ringsNow(e)[0] ?? []); if (k >= 0) found.push({ e, k }); }
  for (const key of blocksRound(corner[0], corner[1], 2)) {
    const b = loadedRoadBits(key);
    if (!b) continue;
    for (let j = 0; j < b.sn; j++) {
      if (b.sKind[j] !== 1 && b.sKind[j] !== 4) continue;
      const x0 = b.sBox[j * 4] - 1, y0 = b.sBox[j * 4 + 1] - 1, x1 = b.sBox[j * 4 + 2] + 1, y1 = b.sBox[j * 4 + 3] + 1;
      const id = cityId(key, j), have = s.entities[id], ed = editsOf(key)?.[j];
      if (!have && !ed?.rings && (corner[0] < x0 || corner[0] > x1 || corner[1] < y0 || corner[1] > y1)) continue;
      if (ed?.hidden) continue;
      const e = have ?? cityEntity(key, j);
      if (!e || lockedNow(e)) continue;
      const k = near(ringsNow(e)[0] ?? []);
      if (k < 0) continue;
      if (!have) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
      found.push({ e, k });
    }
  }
  for (const { e, k } of found) {
    const cur = useEditor.getState().entities[e.id] ?? e, q = ringsNow(cur)[0];
    const f = q ? filletCorner(q, k, r, true) : null;
    if (f) setOuter(e.id)(f.q);
  }
  return found.length;
}

// the selected surface's outer ring and corners are the editor's outline (src/editor/draw.ts); a rounded corner takes the
// kerb by it round with it
addOutlineOwner({
  pts: (e) => (isSurf(e) && !lockedNow(e) ? ringsNow(e)[0] ?? null : null),
  set: (e, q) => setOuter(e.id)(q),
  closed: () => true,
  label: () => 'Reshape surface',
  rounded(e, corner, r, turn) {
    if (!raisedNow(e)) return;
    // (convex where the outline turns the way its inside lies: its kerb runs round the outside, and the road comes in to
    // the kerb's new line)
    const ring = ringsNow(e)[0] ?? [], convex = (turn > 0) === (areaOf(ring) > 0);
    const kerbs = roundKerbsNear(corner, convex ? r + KERB_W : Math.max(0.2, r - KERB_W));
    let filled = 0;
    for (const k of kerbs) if (k.turn < 0 && fillCorner(k.corner, k.arc)) filled++;
    if (kerbs.length) useEditor.getState().setStatus(`Corner rounded, and ${kerbs.length === 1 ? 'the kerb' : `${kerbs.length} kerbs`} by it${filled ? '; the road laid up to it' : ''}`);
  },
});

/**
 * The sliver a kerb's corner rounded leaves between its old corner and its arc, on the road's side (where the corner
 * was a pavement's, and the road's surface stopped at the old kerb): laid as the road beside it is (the city surface
 * under a point a metre out from the corner, as the editor left it; worn asphalt where there is none), as a drawn
 * surface (a row under Drawn surfaces, edited as any). In the caller's history step; whether one was laid.
 */
export function fillCorner(corner: Pt, arc: readonly Pt[]): boolean {
  if (arc.length < 2) return false;
  const poly: Pt[] = [[+corner[0].toFixed(3), +corner[1].toFixed(3)], ...arc.map((p) => [p[0], p[1]] as Pt)];
  if (Math.abs(areaOf(poly)) < 0.01) return false;
  if (areaOf(poly) < 0) poly.reverse();
  const m = arc[Math.floor(arc.length / 2)], dx = corner[0] - m[0], dy = corner[1] - m[1], dl = Math.hypot(dx, dy) || 1;
  const px = corner[0] + (dx / dl) * 1.0, py = corner[1] + (dy / dl) * 1.0;
  let mat = 1;
  for (const key of blocksRound(px, py, 1)) {
    const b = loadedRoadBits(key);
    if (!b) continue;
    for (let j = 0; j < b.sn; j++) {
      if ((b.sKind[j] !== 0 && b.sKind[j] !== 3) || px < b.sBox[j * 4] || px > b.sBox[j * 4 + 2] || py < b.sBox[j * 4 + 1] || py > b.sBox[j * 4 + 3]) continue;
      const ed = editsOf(key)?.[j];
      if (ed?.hidden || !insideRings(px, py, ed?.rings ?? surfDataRings(key, j))) continue;
      mat = ed?.mat ?? b.sMat[j];
    }
  }
  const e = drawnEntity({ id: nextId('surf'), rings: [poly], mat, name: 'Corner fill' });
  useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } }));
  return true;
}

// ------------------------------------------------------------------ drawn surfaces
function drawnRec(e: EntityBase): SurfArea {
  const r: SurfArea = { id: e.id.startsWith('dsurf:') ? e.id.slice(6) : e.id, rings: ringsNow(e), mat: matNow(e) };
  if (e.data.raised) r.raised = true;
  if (e.data.pave) r.pave = e.data.pave as PaveLook;
  if (e.data.keep) r.keep = true;
  if (Number(e.data.sk) === 4 || Number(e.data.sk) === 2) r.sk = Number(e.data.sk);
  if (!shown(e)) r.hidden = true;
  if (e.name !== (r.raised ? 'Pavement' : 'Surface')) r.name = e.name;
  return r;
}

function drawnEntity(r: SurfArea): EntityBase {
  const o = r.rings[0];
  let cx = 0, cy = 0;
  for (const [x, y] of o) { cx += x / o.length; cy += y / o.length; }
  const loc = (q: Pt[]) => q.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]);
  return entity({
    id: `dsurf:${r.id}`, name: r.name ?? (r.raised ? 'Pavement' : 'Surface'), kind: 'surface', parentId: DRAWN,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { drawn: true, local: loc(o), holes: r.rings.slice(1).map(loc), mat: r.mat, raised: !!r.raised, keep: !!r.keep, pave: r.pave ?? null, ...(r.sk ? { sk: r.sk } : {}) },
  });
}

/** what a surface is, for merging like with like: 1 a pavement (raised), 4 a median, 2 a shoulder, 0 any other */
const sortOf = (e: EntityBase): number => (raisedNow(e) ? 1 : Number(e.data.sk) === 4 ? 4 : Number(e.data.sk) === 2 ? 2 : 0);
/** the layer it is laid in as it looks (a city pavement is block paving, a city median turf, unless made otherwise) */
function looksLaid(e: EntityBase): number {
  if (isDrawnSurf(e) || Number(e.data.mat) >= 0) return matNow(e);
  const k = sortOf(e), m = matNow(e);
  return k === 1 ? L.pavers : k === 4 ? (m === L.pavers ? L.pavers : L.turf) : m;
}
const SORT_NAMES = ['surfaces', 'pavements', 'shoulders', '', 'medians'];

// merged (src/editor/merge.ts): those that meet, overlap or stand a few metres apart (a footway's two pieces either side
// of a crossing), of one sort (pavements, medians, shoulders, or the flat rest: lawns, carriageways, dirt and paved
// grounds), into one new drawn surface laid as the first picked looks
addMergeKind('surface', {
  noun: ['surface', 'surfaces'], shape: 'area', city: (e) => !isDrawnSurf(e), bridge: 5,
  geom: (e) => ringsNow(e),
  refuse(sources) {
    const sorts = new Set(sources.map(sortOf));
    return sorts.size > 1 ? `Merge needs one sort of surface at a time (selected: ${[...sorts].map((k) => SORT_NAMES[k]).join(', ')}).` : undefined;
  },
  make(home, rings) {
    const k = sortOf(home), pave = (home.data.pave as PaveLook | null) ?? undefined;
    return drawnEntity({
      id: nextId('surf'), rings: rings as Pt[][], mat: looksLaid(home), ...(k === 1 ? { raised: true } : {}), ...(k === 4 || k === 2 ? { sk: k } : {}),
      ...(pave ? { pave } : {}), ...(isDrawnSurf(home) && home.data.keep ? { keep: true } : !isDrawnSurf(home) && k !== 1 ? { keep: true } : {}),
      ...(isDrawnSurf(home) && home.name !== (k === 1 ? 'Pavement' : 'Surface') ? { name: home.name } : {}),
    });
  },
});

/** where each drawn surface is kept (its id -> block) and the blocks it reaches */
const keptIn = new Map<string, { key: string; blocks: Set<string> }>();

function writeDrawn(rec: SurfArea | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptIn.get(id);
  const touched = new Set<string>(was ? [was.key, ...was.blocks] : []);
  if (was) {
    const w = blocks[was.key]?.surfaces;
    if (w?.added) { w.added = w.added.filter((a) => a.id !== id); if (!w.added.length) delete w.added; }
    if (w && !Object.keys(w).length) delete blocks[was.key]!.surfaces;
    if (blocks[was.key] && !Object.keys(blocks[was.key]).length) delete blocks[was.key];
  }
  const key = rec && rec.rings[0]?.length ? blockOfPoint(rec.rings[0][0][0], rec.rings[0][0][1]) : null;
  if (rec && key) {
    const b = (blocks[key] ??= {}), w = (b.surfaces ??= {});
    (w.added ??= []).push(rec);
    const reach = blocksOfBox(rec.rings);
    touched.add(key);
    for (const k of reach) touched.add(k);
    keptIn.set(id, { key, blocks: reach });
  } else keptIn.delete(id);
  // (the block that keeps it builds it; the blocks it reaches cut their surfaces under it)
  for (const k of touched) regenBlock(k, LAYERS);
}

// a bake's new numbering of the road packs (src/editor/carry.ts)
carriedKind('surfaces', {
  row: 'surf', layers: LAYERS,
  drawn: {
    row: 'dsurf', kept: keptIn, entity: (r) => drawnEntity(r as SurfArea),
    keep: (key, r) => { const reach = blocksOfBox((r as SurfArea).rings); keptIn.set(r.id, { key, blocks: reach }); return [key, ...reach]; },
  },
});

// ------------------------------------------------------------------ the draw tools, and the blocks near the camera
/** a point near a surface's or a kerb's corner snaps to it (within 1 m): the city's of the blocks round it */
function snap(x: number, y: number): Pt {
  let best: Pt = [x, y], bd = 1;
  const at = (px: number, py: number) => { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = [px, py]; } };
  for (const key of blocksRound(x, y, 2)) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    for (let j = 0; j < b.sn; j++) {
      if (x < b.sBox[j * 4] - 1 || x > b.sBox[j * 4 + 2] + 1 || y < b.sBox[j * 4 + 1] - 1 || y > b.sBox[j * 4 + 3] + 1) continue;
      for (let r = b.sRing[j]; r < b.sRing[j + 1]; r++) for (let i = b.rAt[r]; i < b.rAt[r + 1]; i += 2) at(b.sPts[i], b.sPts[i + 1]);
    }
    for (let k = 0; k < b.kPts.length; k += 2) at(b.kPts[k], b.kPts[k + 1]);
  }
  for (const e of Object.values(useEditor.getState().entities)) if (isDrawnSurf(e)) for (const [px, py] of ringsNow(e)[0] ?? []) at(px, py);
  return [+best[0].toFixed(2), +best[1].toFixed(2)];
}

// Draw Surface: a flat surface, asphalt to start with (Properties sets what it is made of); Draw Pavement: a raised one,
// block paving. Drawn as every area is (src/editor/draw.ts), their corners snapping to the surfaces' and kerbs' near
addDrawTool({
  id: 'surface.draw', closed: true, noun: 'surface', snap,
  done(q) {
    if (areaOf(q) < 0) q.reverse();
    useEditor.getState().addEntity(drawnEntity({ id: nextId('surf'), rings: [q], mat: 0 }), true, 'Draw surface');
  },
});
addDrawTool({
  id: 'pavement.draw', closed: true, noun: 'pavement', snap,
  done(q) {
    if (areaOf(q) < 0) q.reverse();
    useEditor.getState().addEntity(drawnEntity({ id: nextId('surf'), rings: [q], mat: 5, raised: true, pave: { ...DEFAULT_PAVE } }), true, 'Draw pavement');
  },
});

// the surfaces of the blocks round the camera are read in the editor's worker while the editor is open (with the kerbs
// and furniture: one request a block)
let watch = 0;
function readNear(): void {
  const c = host().camera.position;
  for (const k of blocksRound(c.x, -c.z, 300)) void blockRoadBits(k);
}

// ------------------------------------------------------------------ picking
const P = new THREE.Vector3();
function surfHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, h = host(), g = h.terrain.heightAt(x, y);
  if (p.y < g - 0.5 || p.y > g + 0.6) return null;
  // (on top of a pavement: the click is a kerb's height up)
  const up = p.y > g + 0.11;
  let best: { id: string; key?: string; j?: number; rank: number; area: number } | null = null;
  const offer = (id: string, rank: number, area: number, key?: string, j?: number) => {
    if (!best || rank > best.rank || (rank === best.rank && area < best.area)) best = { id, rank, area, key, j };
  };
  for (const e of Object.values(s.entities)) {
    if (!isDrawnSurf(e) || !shown(e)) continue;
    const rings = ringsNow(e);
    if (!insideRings(x, y, rings)) continue;
    offer(e.id, e.data.raised ? (up ? 4 : 2.5) : 3, Math.abs(areaOf(rings[0])));
  }
  for (const key of blocksRound(x, y, 1)) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    const eds = editsOf(key);
    for (let j = 0; j < b.sn; j++) {
      const ed = eds?.[j];
      if (ed?.hidden) continue;
      const kind = b.sKind[j];
      if (kind === 1 ? !cityShown('detail') : !cityShown('roads')) continue;
      if (!ed?.rings && (x < b.sBox[j * 4] || x > b.sBox[j * 4 + 2] || y < b.sBox[j * 4 + 1] || y > b.sBox[j * 4 + 3])) continue;
      // (a surface moved in the editor is where its edit says)
      const live = s.entities[cityId(key, j)];
      const rings = live ? ringsNow(live) : ed?.rings ?? surfDataRings(key, j);
      if (!insideRings(x, y, rings)) continue;
      // (a small paved patch level with the road, a crossing's landing among them, over the road it touches: Kobina,
      // 14 Nov 2026, "I can't even select them to delete")
      const a = Math.abs(areaOf(rings[0])), landing = kind === 0 && (ed?.mat ?? b.sMat[j]) === L.pavers && a < 30;
      const rank = kind === 1 ? (up ? 4 : 2) : kind === 4 || landing ? 2 : 1;
      offer(cityId(key, j), rank, a, key, j);
    }
  }
  if (!best) return null;
  const b: { id: string; key?: string; j?: number; rank: number } = best;
  // (a pavement, a median or a drawn surface over the road under it; a carriageway, a footpath or a dirt ground below
  // a road the road index picks there)
  return { entityId: b.id, kind: 'surface', subject: b.key ? { key: b.key, j: b.j } : null, specificity: b.rank >= 2 ? MENU_HIT.BODY : MENU_HIT.BODY - 2,
    distance: probe.ray.origin.distanceTo(P.copy(p)) + (b.rank >= 2 ? 0 : 0.5) };
}

/** the road surface under a click, whatever stands on it (an Alt-click: src/editor/interaction.ts) */
export const surfaceUnder = (probe: MenuProbe): MenuHitCandidate | null => surfHit(probe);

export function surfacesModule(): AccraModule {
  return {
    id: 'surfaces',
    title: 'Surfaces',
    kind: 'surface',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'surfaces')) addBlockGroup({ key: 'surfaces', title: 'Surfaces', expand: (block) => void expandSurfaces(block) });
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: DRAWN, name: 'Drawn surfaces', kind: 'group', data: { undeletable: true } })];
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.surfaces?.added ?? []) {
        if (!r.rings[0]?.length) continue;
        keptIn.set(r.id, { key, blocks: blocksOfBox(r.rings) });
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
      if (!isSurf(e)) return;
      if (!isDrawnSurf(e)) { writeCity(e); return; }
      const rec = drawnRec(e), id = rec.id, was = keptIn.get(id);
      const cur = was ? host().worldEdits.data.blocks[was.key]?.surfaces?.added?.find((a) => a.id === id) : undefined;
      if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
      writeDrawn(rec, id);
    },
    removed(e) {
      if (!isSurf(e) || teardown.on) return;
      // (the city's: taken out, the ground showing, its edit only that when it went into another; a drawn one: gone)
      if (isDrawnSurf(e)) writeDrawn(null, e.id.slice(6));
      else writeCity({ ...e, visible: false, data: absorbedInto(e.id) ? { ...e.data, gone: true } : e.data });
    },
    gizmo: (e) => (isSurf(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true } : null),
    pressAt(probe) {
      const t = useEditor.getState().activeTool, e = t === 'surface.draw' || t === 'pavement.draw' ? null : selectedSurf();
      return e ? handlePress(probe, ringsNow(e)[0] ?? [], setOuter(e.id), 'Reshape surface') : null;
    },
    bounds(e, out) {
      if (!isSurf(e)) return false;
      const q = ringsNow(e)[0], h = host();
      if (!q || q.length < 3) return false;
      out.makeEmpty();
      for (const [x, y] of q) {
        const g = h.terrain.heightAt(x, y);
        out.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + 0.3, -y));
      }
      out.expandByScalar(0.2);
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { key: string; j: number } | null;
      if (!sub) return;
      const e = cityEntity(sub.key, sub.j);
      if (e) { useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } })); keepShown([e]); }
    },
    doubleClickAt(probe) {
      const e = selectedSurf();
      return e ? handleDouble(probe, ringsNow(e)[0] ?? [], true, setOuter(e.id), 'Reshape surface') : false;
    },
    ownOutline: (e) => isSurf(e),
    duplicable: (e) => isDrawnSurf(e),
    canReparent: (e, parent) => (!isDrawnSurf(e) ? parent?.id === `block:${e.data.block}:surfaces` : true),
    contextMenu: { hitTest: (p) => surfHit(p), provider: () => null },
  };
}
