// The grass (Kobina, 9 Nov 2026: "I want grass areas to be selectable for editing. add a group entity called grass with
// one in it for now for selecting all grass, for editing. individual grass entities should be selected on the canvas
// when we click on them"; later: "making grass patches (areas) selectable and customisable individually /
// independently", "a lot of these disjoint patches should be merged, cos there's no space between them", "when I select
// a grass patch, the path that shows is weird and doesn't allow for editing nodes. also I can't apply transformations",
// "I can't edit median grass settings too").
//
// The Grass group holds All grass (the city's grass that is in no patch picked: its settings, src/grass/settings.ts, are
// its Properties, src/editor/panels/grass.tsx, and what grows on which ground is its alone), Road grass (the roads' grass
// in no patch picked) and a row for each patch picked. A patch is an area of grass of its own: the pipeline's
// (grasspatches stage: a stretch of one kind of ground that touches itself, cut only by roads, read by
// src/editor/grassPatches.ts) or a median's, island's, verge's or cutting bank's (traced from the road's or site's grass
// triangles). A click on grass picks its patch (a median before the road it is on), outlined with its nodes; picked, it
// has its own settings (a copy of All grass's or Road grass's) and nothing changes until it is edited. From its first
// edit its outline is its grass: drag its nodes, move, turn or scale it with the gizmo, and the grass goes with it (none
// left where it was picked and no longer is), as full as its fullness, in its settings. Ctrl or Cmd picks more, and a
// change in the pane goes to every patch picked.
// Kobina, 14 Nov 2026: "i can't merge grass areas", "i can't duplicate a grass area", and on deleting one: nothing is
// kept of an area deleted (its row and its record go, so where it was picked the city's grass is as the city has it;
// to clear grass there, edit an area over it). Areas merge (the selection's Merge) into one new area of their own round
// them all, meeting, overlapping or up to a few metres apart, with the first picked's settings; Duplicate makes a copy
// of an area beside it, its grass its own (nothing is cleared where the copy came from).
// Kobina, 17 Dec 2026, on a delete that left the grass there and a click that brought its row back: "delete means
// delete totally from the data we have. clear it completely to recover the storage it takes". So a delete takes the
// area's grass with it: at once in the view (the cells it was picked on made bare earth, as the data will have them),
// and on Save from the city's data itself (the stage's ground classes, ground.bin and the patches' file:
// pipeline/accra_pipeline/grassclear.py, run by the dev server, POST /__grass), with nothing kept in world.json and its
// saved record, if it had one, gone. A median's or a bank's grass is the road meshes', not the ground's: deleted, it
// keeps only its outline as picked, hidden (the least that stops it). Undone, it is as it was, in the data too at the
// next Save, for as long as the undo history holds the step (Save does not clear the history).
// Saved in world.json `grass` (All grass's, none while it is the defaults), `grassRoad` (Road grass's) and `grassPatches`
// (the patches edited). The game draws them in src/render/grass.ts and grassPlants.ts.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, lockedNow, moduleFor, seededRows, shown, worldOf, type AccraModule } from '../accra';
import { blockRoadBits } from '../blockData';
import { surfDataRings } from './surfaces';
import { L } from '../../gen/roadKinds';
import { host } from '../host';
import { keepShown } from '../shown';
import { type Pt } from '../draw';
import { definePath } from '../pathKind';
import { inside } from '../../gen/place/geom';
import { forgetPatches, nearestOnLines, patchAt, patchFill, patchIndex, patchRing, patchRuns, ringRuns, siteTurfSeeds, turfRingAt } from '../grassPatches';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { flat, f32, idx32, turfRs, u8 } from '../turfWasm';
import { recOf as bridgeRecOf } from './bridgePaths';
import { roadOf, sideSpan } from '../../bridges/road';
import { settingsOf, wallOf } from '../../bridges/types';
import { resolveRoadProfile } from '../vendor/roads/roadClasses';
import { lookOf } from '../../roads/look';
import { readSides } from '../../roads/sides';
import { setGrassDry } from '../../render/turfMap';
import { PATCH_KINDS, carryEdges, edgeLevel, grassOf, growsWeights, isDefaultGrass, patchCells, ringArea, type GrassPatchRec, type GrassRec, type GrassRoadRec } from '../../grass/settings';

export const GRASS_GROUP = 'g:grass';
export const GRASS_ALL = 'grass:all';
export const GRASS_ROAD = 'grass:road';
export const isGrass = (e: EntityBase) => e.kind === 'grass' && e.data.grass === true;
export const isGrassPatch = (e: EntityBase) => isGrass(e) && e.data.patch === true;
export const isGrassRoad = (e: EntityBase) => e.id === GRASS_ROAD;
export const isGrassGroup = (e: EntityBase) => e.id === GRASS_GROUP;
/** a row's settings (All grass's, a patch's own) */
export const recOf = (e: EntityBase | undefined): GrassRec => grassOf(e?.data.rec as Partial<GrassRec> | undefined);
/** the settings a row draws with: its own; Road grass's, until it is given some, All grass's */
export function effectiveRec(e: EntityBase): GrassRec {
  if (isGrassRoad(e) && !e.data.rec) return recOf(useEditor.getState().entities[GRASS_ALL]);
  return recOf(e);
}

// ------------------------------------------------------------------ a patch's outline
/** its outline (local m) from its points about its place, turned and scaled with it (the gizmo writes those) */
function ringWith(e: EntityBase, x: number, y: number, turn: number, sx: number, sy: number): Pt[] {
  const c = Math.cos(turn), s = Math.sin(turn);
  return ((e.data.local as Pt[] | undefined) ?? []).map(([u0, v0]) => {
    const u = u0 * sx, v = v0 * sy;
    return [+(x + u * c - v * s).toFixed(2), +(y + u * s + v * c).toFixed(2)] as Pt;
  });
}
export function ringOf(e: EntityBase): Pt[] {
  const w = worldOf(e);
  return ringWith(e, w.x, -w.z, w.rotationY, e.scale[0], e.scale[2]);
}
/** points (local m) as a patch's own, about its place, turn and scale */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY), sx = e.scale[0] || 1, sy = e.scale[2] || 1;
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+((dx * c + dy * s) / sx).toFixed(3), +((-dx * s + dy * c) / sy).toFixed(3)] as Pt; });
}
/** a ring's middle, and its points about it */
function centred(q: readonly Pt[]): { cx: number; cy: number; local: Pt[] } {
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
  return { cx, cy, local: q.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)] as Pt) };
}

/** a patch's area in words */
export function areaText(m2: number): string {
  const ha = m2 / 1e4;
  return ha >= 10 ? `${Math.round(ha)} ha` : ha >= 1 ? `${ha.toFixed(1)} ha` : `${Math.round(m2).toLocaleString()} m²`;
}
/** a patch's name until it is given one: its ground and its size */
export const patchName = (kind: number, m2: number) => `${PATCH_KINDS[kind]?.name ?? 'Grass'} ${areaText(m2)}`;
/** a patch's area now (m²: its outline as it is drawn) */
export const patchArea = (e: EntityBase) => ringArea(ringOf(e));

/** a patch's row: `edited` (a saved one, or once a setting, its fullness, its eye or its shape changes) puts its grass
 *  in the game as its outline says */
function patchRow(p: GrassPatchRec & { name: string }, edited: boolean): EntityBase {
  const { cx, cy, local } = centred(p.ring);
  return entity({ id: p.id, name: p.name, kind: 'grass', parentId: GRASS_GROUP, visible: !p.hidden, position: [cx, host().terrain.heightAt(cx, cy), -cy],
    data: { grass: true, patch: true, kind: p.kind, local, edge: p.edge, orig: p.orig, rec: p.rec, fullness: p.fullness, named: p.name, edited } });
}

function rows(saved: GrassRec | undefined, road: GrassRoadRec | undefined, patches: GrassPatchRec[] | undefined): EntityBase[] {
  const p = host().camera.position;
  // (a median's or bank's deleted: no row, kept as it was saved)
  roadGone.clear();
  for (const r of patches ?? []) if (Array.isArray(r.orig) && Array.isArray(r.ring) && r.ring.length < 3) roadGone.set(r.id, { id: r.id, kind: r.kind, ring: [], orig: r.orig, hidden: true });
  return [
    entity({ id: GRASS_GROUP, name: 'Grass', kind: 'group', data: { undeletable: true } }),
    entity({ id: GRASS_ALL, name: 'All grass', kind: 'grass', parentId: GRASS_GROUP, position: [p.x, 0, p.z], data: { grass: true, undeletable: true, rec: grassOf(saved) } }),
    entity({ id: GRASS_ROAD, name: 'Road grass', kind: 'grass', parentId: GRASS_GROUP, visible: !road?.hidden, position: [p.x, 0, p.z],
      data: { grass: true, road: true, undeletable: true, rec: road?.rec ?? null } }),
    ...(patches ?? []).filter((r) => Array.isArray(r.ring) && Array.isArray(r.orig) && r.ring.length >= 3)
      .map((r) => patchRow({ ...r, name: r.name ?? patchName(r.kind, ringArea(r.ring)), rec: grassOf(r.rec), fullness: r.fullness ?? 0.8 }, true)),
  ];
}

// ------------------------------------------------------------------ deleted
/** The ground's grass areas deleted in this session, by row id: the cells (runs of the class grid: row, first, past the
 *  last) they were picked on and each cell's class as it was (the low nibble, the runs' order); `deleted`: whether the
 *  row is deleted now (an undo brings it back, a redo deletes it again); `cleared`: whether the city's data has them
 *  cleared (a Save makes the data match the row: clears what is deleted, puts back what was undone; Kobina, 17 Dec
 *  2026: "even after save, we should be able to restore a grass patch that was deleted ... the undo history ...
 *  shouldn't be cleared on save"). Kept while the history can still bring the row back (its records hold it), so an
 *  undo after Save restores the grass; dropped once no record does (the history cleared, or past its length). */
interface Gone { runs: Uint16Array; cls: Uint8Array; deleted: boolean; cleared: boolean; busy: boolean }
const gone = new Map<string, Gone>();
/** the cells deleted now (cell index), for a click: nothing to pick there */
let goneCells = new Set<number>();
/** the medians and banks deleted (saved, or since): their outline as picked, hidden */
const roadGone = new Map<string, GrassPatchRec>();
const GROWS = new Set([2, 3, 4, 6]);
const BARE = 1;
const gridW = () => { const d = host().frame.detail; return Math.round((d[2] - d[0]) / 10); };

/** a grass area deleted: its grass with it */
function deleteArea(e: EntityBase): void {
  const kind = Number(e.data.kind), orig = (e.data.orig as Pt[] | undefined) ?? [];
  if (orig.length < 3) return;                     // (a copy or a merge: its grass was its outline's alone)
  if (kind >= 4) { void roadGrassOff(e.id, kind, orig); return; }
  const was = gone.get(e.id);
  if (was) { was.deleted = true; goneCellsAgain(); return; }       // (a redo)
  const ix = patchIndex();
  const m = ix && e.id.startsWith(`grass:${ix.tag}-`) ? Number(e.id.slice(`grass:${ix.tag}-`.length)) : -1;
  // (its own cells while the patches' file is the one it was picked from; else the cells its outline as picked holds)
  const d = host().frame.detail, gw = ix?.w ?? gridW(), gh = ix?.h ?? Math.round((d[3] - d[1]) / 10);
  const runs = ix && m >= 0 && m < ix.n ? patchRuns(ix, m).slice() : ringRuns(orig, gw, gh, ix?.x0 ?? d[0], ix?.y1 ?? d[3], ix?.cell ?? 10);
  if (!runs.length) return;
  // (each cell's class as it is in the data now: what an undo after Save puts back)
  let n = 0;
  for (let s = 0; s < runs.length; s += 3) n += runs[s + 2] - runs[s + 1];
  const cls = new Uint8Array(n), x0 = d[0], y1 = d[3];
  for (let s = 0, o = 0; s < runs.length; s += 3) for (let i = runs[s + 1]; i < runs[s + 2]; i++) {
    cls[o++] = (host().groundClassAt(x0 + (i + 0.5) * 10, y1 - (runs[s] + 0.5) * 10) ?? 0) & 15;
  }
  gone.set(e.id, { runs, cls, deleted: true, cleared: false, busy: false });
  goneCellsAgain();
}
/** A median's grass deleted (Kobina, 17 Dec 2026: "go with the tiny marker for medians"): the city's median islands
 *  under it (the pipeline's, roads.py: planted where 2.4 m wide or wider) laid in laterite, as the Surfaces editor lays
 *  them: their surface rows' material, saved as `blocks["ci,cj"].surfaces.edits[j] = { mat: 6 }`, the road bakes
 *  carrying it, the blocks built again without the grass. The rows are written into the history as they were, so an
 *  undo puts the grass back. A road's grass that is no city median (a bridge's, a drawn road's, a site's bank) keeps
 *  its outline as picked, hidden, until it has a marker of its own. */
const mediansOf = new Map<string, [string, number][]>();
async function roadGrassOff(id: string, kind: number, orig: Pt[]): Promise<void> {
  // (a redo: the islands the delete laid, which are laterite by now)
  if (kind === 5) {
    // (a site's grass: bare earth when the site is built again, at Save)
    const was = siteGone.get(id);
    if (was) { was.deleted = true; flushPatches(); return; }        // (a redo)
    const seeds = siteTurfSeeds(orig);
    if (seeds.size) { siteGone.set(id, { orig, seeds, deleted: true, inFile: false, busy: false }); flushPatches(); return; }
  }
  const found = mediansOf.get(id) ?? (kind === 4 ? await cityMediansUnder(orig) : []);
  if (found.length) mediansOf.set(id, found);
  if (!found.length) {
    // (a drawn road's or a bridge's grass: its own setting made bare earth)
    const own = settingOf.get(id) ?? (kind === 4 ? drawnGrassUnder(orig) : null);
    if (own) { settingOf.set(id, own); setEarth(own); return; }
    roadGone.set(id, { id, kind, ring: [], orig, hidden: true }); flushPatches(); return;
  }
  const surf = moduleFor('surface');
  for (const [key, j] of found) {
    const sid = `surf:${key}:${j}`;
    if (!useEditor.getState().entities[sid]) surf?.materialise?.({ entityId: sid, kind: 'surface', subject: { key, j }, specificity: 0, distance: 0 });
  }
  useEditor.setState((st) => {
    const ents = { ...st.entities };
    for (const [key, j] of found) {
      const r = ents[`surf:${key}:${j}`];
      if (r && Number(r.data.mat) !== L.laterite) ents[r.id] = { ...r, data: { ...r.data, mat: L.laterite } };
    }
    return { entities: ents };
  });
}
/** a drawn road's or a bridge's setting that lays grass: the row, the path in its data, the value it takes for bare
 *  earth (Kobina, 17 Dec 2026: their grass deleted, "do bridges and drawn roads"); by grass row, for a redo */
interface OwnGrass { row: string; path: string[]; earth: unknown; what: string }
const settingOf = new Map<string, OwnGrass>();

/** the value at `path` in `data` set to `v`, copying each level on the way */
function setIn(data: Record<string, unknown>, path: readonly string[], v: unknown): Record<string, unknown> {
  const [k, ...rest] = path;
  const here = (data[k] && typeof data[k] === 'object' ? data[k] : {}) as Record<string, unknown>;
  return { ...data, [k]: rest.length ? setIn(Array.isArray(here) ? ({ ...here } as unknown as Record<string, unknown>) : here, rest, v) : v };
}
function setEarth(o: OwnGrass): void {
  useEditor.setState((st) => {
    const e = st.entities[o.row];
    if (!e) return {};
    let data = setIn(e.data as Record<string, unknown>, o.path, o.earth);
    // (an array kept an array: walls)
    if (o.path[0] === 'walls') data = { ...data, walls: Object.values(data.walls as Record<string, unknown>) };
    return { entities: { ...st.entities, [o.row]: { ...e, data } } };
  });
}

type Ents = ReturnType<typeof useEditor.getState>['entities'];
/** every drawn road's and bridge's line in the map's metres (x east, y north) */
function ownerLines(all: Ents): { owners: Ents[string][]; lines: Pt[][] } {
  const o: { owners: Ents[string][]; lines: Pt[][] } = { owners: [], lines: [] };
  for (const e of Object.values(all)) {
    if (e.kind !== 'road' && e.kind !== 'bridgepath') continue;
    let line: Pt[];
    if (e.kind === 'road') {
      const pts = (e.data.points as number[][] | undefined) ?? [];
      line = pts.map((p) => [e.position[0] + p[0], -(e.position[2] + p[2])] as Pt);
    } else line = bridgeRecOf(e).nodes.map((n) => [n.x, n.y] as Pt);
    if (line.length >= 2) { o.owners.push(e); o.lines.push(line); }
  }
  return o;
}

/**
 * The drawn road or bridge whose grass an area deleted lies on, and which of its settings lays that grass: by where
 * the area's middle is across the nearest line (its distance out, and which side): a median within the median's half
 * width, a verge's plants beyond the carriageway, a bridge's fill slope beyond its deck. Only a setting that is grass
 * now; if the place says none, the one such setting the road has, if it has one. A click's work.
 */
function drawnGrassUnder(ring: Pt[]): OwnGrass | null {
  const { cx, cy } = centred(ring);
  // (whose meshes the grass is in: the drawn roads', the bridges', neither; city grass by a drawn road is not its)
  const road = turfIn(ring, (m) => m.parent?.name === 'drawn_roads'), bridge = turfIn(ring, (m) => m.name.startsWith('roads_br'));
  if (!road && !bridge) return null;
  type Cand = OwnGrass & { d: number; fit: boolean };
  const cands: Cand[] = [];
  const { owners, lines } = ownerLines(useEditor.getState().entities);
  // the nearest point of each line
  const near = nearestOnLines(lines, cx, cy);
  for (let q = 0; q < owners.length; q++) {
    const e = owners[q], best = near[q * 3], side = near[q * 3 + 1], seg = near[q * 3 + 2];
    if (!(e.kind === 'road' && road) && !(e.kind === 'bridgepath' && bridge)) continue;
    if (best > 60) continue;
    const s = side === 1 ? 'l' : 'r', data = e.data as Record<string, unknown>;
    const look = lookOf(e.id, data), sides = readSides(data);
    let hw: number, medianHalf: number, deck = Infinity;
    if (e.kind === 'road') {
      const prof = resolveRoadProfile(data);
      hw = prof.carriagewayHalfWidth;
      medianHalf = (data.furniture as { median?: boolean } | undefined)?.median === true ? prof.medianWidth / 2 : 0;
      deck = hw + prof.shoulderWidth + sideSpan((data.sides as Record<string, unknown> | undefined)?.[s]);
    } else {
      const def = bridgeRecOf(e), r = roadOf(def);
      hw = r.hw; medianHalf = r.median ? r.profile.medianWidth / 2 : 0;
      deck = r.hw + r.shoulder + (side === 1 ? r.spanL : r.spanR);
      // a fill slope of grass on this side of the stretch
      const st = settingsOf(def), n = def.nodes[seg], w = n ? wallOf(def, st, n) : null, key = side === 1 ? 'left' : 'right';
      if (w && w[key] === 'grass') {
        const k = n.wall ? ((data.walls as { id: string }[] | undefined) ?? []).findIndex((x) => x.id === n.wall) : -1;
        const path = k >= 0 ? ['walls', String(k), key] : ['settings', 'wall'];
        const earth = k >= 0 ? 'earth' : { ...st.wall, [key]: 'earth' };
        cands.push({ row: e.id, path, earth, what: `${e.name}: its ${s === 'l' ? 'left' : 'right'} slope`, d: best, fit: best > deck - 0.3 });
      }
    }
    if (medianHalf > 0 && look.median === 'grass')
      cands.push({ row: e.id, path: ['look', 'median'], earth: 'earth', what: `${e.name}: its median`, d: best, fit: best <= medianHalf + 0.5 });
    if (sides?.[s].on.plants && sides[s].plants.ground === 'grass' && data.sides)
      cands.push({ row: e.id, path: ['sides', s, 'plants', 'ground'], earth: 'earth', what: `${e.name}: its ${s === 'l' ? 'left' : 'right'} verge`, d: best,
        fit: best > hw - 0.3 && best < deck + 0.3 });
  }
  const fits = cands.filter((c) => c.fit).sort((a, b) => a.d - b.d);
  return fits[0] ?? null;
}

/** whether grass of the meshes `which` takes lies under the area: a point of its inside (a grid of at most about 400)
 *  in one of their grass triangles */
export function turfIn(ring: Pt[], which: (m: THREE.Mesh) => boolean): boolean {
  let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
  for (const [x, y] of ring) { xa = Math.min(xa, x); xb = Math.max(xb, x); ya = Math.min(ya, y); yb = Math.max(yb, y); }
  const step = Math.max(0.3, Math.sqrt(((xb - xa) * (yb - ya)) / 400)), pts: Pt[] = [];
  // (the points and each mesh's triangles in Rust, wasm/accra-turf; `?turf=ts` the TypeScript below)
  const T = turfRs();
  let ptsF = T ? T.ring_grid(flat(ring), step, 0) : null;
  if (!T) for (let y = ya + step / 2; y < yb; y += step) for (let x = xa + step / 2; x < xb; x += step) if (inside(x, y, ring)) pts.push([x, y]);
  if (T && !ptsF!.length) { const c = centred(ring); ptsF = new Float64Array([c.cx, c.cy]); }
  if (!T && !pts.length) { const c = centred(ring); pts.push([c.cx, c.cy]); }
  let hit = false;
  const sph = new THREE.Sphere(), cx = (xa + xb) / 2, cz = -(ya + yb) / 2, r = Math.hypot(xb - xa, yb - ya) / 2;
  host().scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (hit || !m.isMesh || !which(m)) return;
    const g = m.geometry, a = g.getAttribute('aLayer') as THREE.BufferAttribute | undefined, p = g.getAttribute('position');
    if (!a || !p) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    sph.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld);
    if (Math.hypot(sph.center.x - cx, sph.center.z - cz) > sph.radius + r) return;
    if (T) { hit = T.turf_hit(f32(p.array), idx32(g.index?.array), u8(a.array), L.turf, new Float64Array(m.matrixWorld.elements), ptsF!); return; }
    const e = m.matrixWorld.elements, P = p.array, A = a.array, idx = g.index?.array, n = idx ? idx.length : p.count;
    const X = (v: number) => e[0] * P[v * 3] + e[4] * P[v * 3 + 1] + e[8] * P[v * 3 + 2] + e[12];
    const Y = (v: number) => -(e[2] * P[v * 3] + e[6] * P[v * 3 + 1] + e[10] * P[v * 3 + 2] + e[14]);
    for (let t = 0; t + 2 < n && !hit; t += 3) {
      const v0 = idx ? idx[t] : t, v1 = idx ? idx[t + 1] : t + 1, v2 = idx ? idx[t + 2] : t + 2;
      if (A[v0] !== L.turf || A[v1] !== L.turf || A[v2] !== L.turf) continue;
      const tri: Pt[] = [[X(v0), Y(v0)], [X(v1), Y(v1)], [X(v2), Y(v2)]];
      const txa = Math.min(tri[0][0], tri[1][0], tri[2][0]), txb = Math.max(tri[0][0], tri[1][0], tri[2][0]);
      const tya = Math.min(tri[0][1], tri[1][1], tri[2][1]), tyb = Math.max(tri[0][1], tri[1][1], tri[2][1]);
      if (txb < xa || txa > xb || tyb < ya || tya > yb) continue;
      for (const [x, y] of pts) if (x >= txa && x <= txb && y >= tya && y <= tyb && inside(x, y, tri)) { hit = true; break; }
    }
  });
  return hit;
}

/** the city's planted median islands (block, index) that a grass area's outline lies over: a point of the outline's
 *  inside (on a grid of about a metre) in the island's outline */
export async function cityMediansUnder(ring: Pt[]): Promise<[string, number][]> {
  if (ring.length < 3) return [];
  let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
  for (const [x, y] of ring) { xa = Math.min(xa, x); xb = Math.max(xb, x); ya = Math.min(ya, y); yb = Math.max(yb, y); }
  const step = Math.min(2, Math.max(0.4, Math.hypot(xb - xa, yb - ya) / 400)), pts: Pt[] = [];
  // (the points and the islands' tests in Rust, wasm/accra-turf; `?turf=ts` the TypeScript)
  const T = turfRs();
  let ptsF = T ? T.ring_grid(flat(ring), step, 20000) : null;
  if (!T) for (let y = ya + step / 2; y < yb && pts.length < 20000; y += step) for (let x = xa + step / 2; x < xb; x += step) if (inside(x, y, ring)) pts.push([x, y]);
  if (T && !ptsF!.length) { const c = centred(ring); ptsF = new Float64Array([c.cx, c.cy]); }
  if (!T && !pts.length) { const c = centred(ring); pts.push([c.cx, c.cy]); }
  const f = host().frame, out: [string, number][] = [];
  const i0 = Math.max(0, Math.floor((xa - f.detail[0]) / f.chunk)), i1 = Math.min(f.chunksX - 1, Math.floor((xb - f.detail[0]) / f.chunk));
  const j0 = Math.max(0, Math.floor((ya - f.detail[1]) / f.chunk)), j1 = Math.min(f.chunksY - 1, Math.floor((yb - f.detail[1]) / f.chunk));
  for (let ci = i0; ci <= i1; ci++) for (let cj = j0; cj <= j1; cj++) {
    const key = `${ci},${cj}`, b = await blockRoadBits(key);
    if (!b) continue;
    const eds = host().worldEdits.data.blocks[key]?.surfaces?.edits;
    for (let j = 0; j < b.sn; j++) {
      const ed = eds?.[j];
      if (b.sKind[j] !== 4 || ed?.hidden || (ed?.mat ?? b.sMat[j]) !== L.turf) continue;
      const rings = ed?.rings ?? surfDataRings(key, j);
      if (!rings[0] || rings[0].length < 3) continue;
      let ra = Infinity, rb = -Infinity, sa = Infinity, sb = -Infinity;
      for (const [x, y] of rings[0]) { ra = Math.min(ra, x); rb = Math.max(rb, x); sa = Math.min(sa, y); sb = Math.max(sb, y); }
      if (rb < xa || ra > xb || sb < ya || sa > yb) continue;
      if (T) {
        const starts = new Uint32Array(rings.length);
        let n = 0;
        rings.forEach((r, k) => { starts[k] = n; n += r.length; });
        if (T.any_in_area(ptsF!, flat(rings.flat() as Pt[]), starts)) out.push([key, j]);
      } else if (pts.some(([x, y]) => x >= ra && x <= rb && y >= sa && y <= sb && inside(x, y, rings[0]) && !rings.slice(1).some((h) => inside(x, y, h)))) out.push([key, j]);
    }
  }
  return out;
}
/** the hand-built sites' grass deleted in this session, by row id: its outline as picked (its blades gone from the view
 *  at once), a point on each stretch of it by site (siteTurfSeeds), whether the row is deleted now and whether the
 *  site's file has the points (blender/landmarks/edits/<id>.bare.json: a Save makes the file match and builds the site
 *  again, the grass bare earth in its model); kept while the history can bring the row back */
interface SiteGone { orig: Pt[]; seeds: Map<string, number[][]>; deleted: boolean; inFile: boolean; busy: boolean }
const siteGone = new Map<string, SiteGone>();

/** Save: each site whose grass was deleted or undone since built again with its points as the rows say, one site at a
 *  time, in the background (a few minutes a site); then the game's copy read again. A word for the status line. */
function sitesOwed(to: 'file' | 'browser'): string {
  for (const [id, g] of siteGone) if (!g.busy && g.deleted === g.inFile && !inHistory(id) && !useEditor.getState().entities[id]) siteGone.delete(id);
  const owed = [...siteGone.entries()].filter(([, g]) => !g.busy && g.deleted !== g.inFile);
  if (!owed.length) return '';
  const lids = new Set(owed.flatMap(([, g]) => [...g.seeds.keys()]));
  if (to !== 'file') return `; ${lids.size} site${lids.size === 1 ? '' : 's'} to build again on the dev server's Save`;
  for (const [, g] of owed) g.busy = true;
  void (async () => {
    for (const lid of lids) {
      const mine = owed.filter(([, g]) => g.seeds.has(lid));
      const add = mine.filter(([, g]) => g.deleted).flatMap(([, g]) => g.seeds.get(lid)!), remove = mine.filter(([, g]) => !g.deleted).flatMap(([, g]) => g.seeds.get(lid)!);
      useEditor.getState().setStatus(`Building ${lid} again with its grass as edited (a few minutes)…`);
      try {
        const r = await fetch('/__sitegrass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lid, add, remove }) });
        const out = await r.json().catch(() => null) as { ok?: boolean; error?: string; ms?: number; said?: string[] } | null;
        if (!r.ok || !out?.ok) throw new Error(out?.error ?? String(r.status));
        // (the game's copy made again from the file)
        const e = LANDMARKS.find((l) => l.id === lid);
        if (e) host().streaming.refresh(['landmark'], ...e.bounds);
        useEditor.getState().setStatus(`${e?.name ?? lid} built again: ${out.said?.find((l) => /bare earth/.test(l)) ?? 'its grass as edited'} (${Math.round((out.ms ?? 0) / 1000)} s)`);
      } catch (err) {
        console.error('site grass', lid, err);
        useEditor.getState().setStatus(`${lid} not built again (Save tries again): ${err instanceof Error ? err.message : String(err)}`);
        for (const [, g] of mine) g.busy = false;
        continue;
      }
    }
    // (done where every site it lies on was built; a failed one is asked again at the next Save: adding a point it has,
    // or taking one it has not, changes nothing)
    for (const [, g] of owed) if (g.busy) { g.inFile = g.deleted; g.busy = false; }
  })();
  return `; building ${lids.size} site${lids.size === 1 ? '' : 's'} again with the grass deleted (in the background)`;
}

/** a delete undone: its grass as it was (in the data too, at the next Save, if one cleared it) */
function undelete(id: string): void {
  roadGone.delete(id);
  const sg = siteGone.get(id);
  if (sg?.deleted) { sg.deleted = false; flushPatches(); }
  const g = gone.get(id);
  if (g?.deleted) { g.deleted = false; goneCellsAgain(); }
}
function goneCellsAgain(): void {
  const w = gridW();
  goneCells = new Set();
  for (const { runs, deleted } of gone.values()) if (deleted) for (let s = 0; s < runs.length; s += 3) for (let i = runs[s + 1]; i < runs[s + 2]; i++) goneCells.add(runs[s] * w + i);
}
/** whether a record of the undo history holds the row */
function inHistory(id: string): boolean {
  const s = useEditor.getState();
  return [...s.past, ...s.future].some((h) => id in (h.entities as Record<string, EntityBase>));
}

/** Save: the city's data made to match the rows by the dev server (in the background): the areas deleted since cleared
 *  from it, those undone after a Save cleared them put back; a word for the status line */
function clearOwed(to: 'file' | 'browser'): string {
  // (what no undo can bring back any more, and is as the data has it, is forgotten)
  for (const [id, g] of gone) if (!g.busy && g.deleted === g.cleared && !inHistory(id) && !useEditor.getState().entities[id]) gone.delete(id);
  const owed = [...gone.entries()].filter(([, g]) => !g.busy && g.deleted !== g.cleared);
  if (!owed.length) return '';
  const clear = owed.filter(([, g]) => g.deleted), back = owed.filter(([, g]) => !g.deleted);
  const words = [clear.length && `${clear.length} deleted grass area${clear.length === 1 ? '' : 's'} from`, back.length && `${back.length} grass area${back.length === 1 ? '' : 's'} undone back into`]
    .filter(Boolean).join(' and ');
  if (to !== 'file') return `; ${words} the city's data on the dev server's Save`;
  const runsOf = (g: Gone) => { const out: number[][] = []; for (let s = 0; s < g.runs.length; s += 3) out.push([g.runs[s], g.runs[s + 1], g.runs[s + 2]]); return out; };
  const body = { runs: clear.flatMap(([, g]) => runsOf(g)), restore: back.map(([, g]) => ({ runs: runsOf(g), cls: [...g.cls] })) };
  // (what each is asked to become, taken as done when the server says so)
  const want = owed.map(([id, g]) => [id, g.deleted] as const);
  for (const [, g] of owed) g.busy = true;
  void fetch('/__grass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(async (r) => {
      const t = await r.text();
      if (!r.ok) throw new Error(t || String(r.status));
      const m = /^grassclear (\{.*\})$/m.exec(t), res = m ? JSON.parse(m[1]) as { cells: number; restored?: number; after?: Record<string, number>; before?: Record<string, number> } : null;
      for (const [id, d] of want) { const g = gone.get(id); if (g) { g.cleared = d; g.busy = false; } }
      // (the patches' file is written again: read anew at the next click)
      forgetPatches();
      patchIndex();
      const kb = (b?: Record<string, number>) => (b ? Math.round(((b['ground.bin'] ?? 0) + (b['grass_patches.bin'] ?? 0)) / 1024) : 0);
      useEditor.getState().setStatus(`City's grass data: ${(res?.cells ?? 0).toLocaleString()} cells cleared, ${(res?.restored ?? 0).toLocaleString()} put back`
        + (res?.before && res.after ? `; ground files ${kb(res.before).toLocaleString()} KB → ${kb(res.after).toLocaleString()} KB` : ''));
    })
    .catch((err: unknown) => {
      for (const [id] of want) { const g = gone.get(id); if (g) g.busy = false; }
      console.error('grass clear', err);
      useEditor.getState().setStatus(`The city's grass data not changed (the view is as you left it; Save tries again): ${err instanceof Error ? err.message : String(err)}`);
    });
  return `; ${words} the city's data`;
}

// ------------------------------------------------------------------ to the game
/** the withering of the grass in no patch: the ground's on every preset */
function flushDry(): void {
  const s = useEditor.getState().entities, road = s[GRASS_ROAD];
  setGrassDry(recOf(s[GRASS_ALL]), road?.data.rec ? recOf(road) : null);
}
/** All grass's settings */
function flush(e: EntityBase): void {
  flushDry();
  const g = host().grass();
  if (!g) return;
  g.set(recOf(e));
  g.setEnabled(shown(e));
}
function flushRoad(e: EntityBase): void {
  flushDry();
  host().grass()?.setRoad(e.data.rec ? grassOf(e.data.rec as Partial<GrassRec>) : null, !e.visible);
}
/** the patches edited, as their outlines say (once for all the rows a change touched); `moving`: a patch the gizmo is
 *  dragging, its outline as it is now */
let patchesDue = false;
let moving: { id: string; ring: Pt[] } | null = null;
/** whether the last flush drew areas deleted (one that undoes the last of them draws the fields again too) */
let goneDrawn = false;
function flushPatches(): void {
  if (patchesDue) return;
  patchesDue = true;
  queueMicrotask(() => {
    patchesDue = false;
    const g = host().grass();
    const rows = seededRows(isGrassPatch).filter((e) => edited(e) || moving?.id === e.id);
    const all = recOf(useEditor.getState().entities[GRASS_ALL]);
    const list = [...rows.map((e) => ({
      ring: moving?.id === e.id ? moving.ring : ringOf(e), orig: e.data.orig as Pt[], rec: recOf(e), cover: Number(e.data.fullness), hidden: !e.visible,
      road: Number(e.data.kind) === 4, edge: edgesOf(e),
    })), ...[...roadGone.values()].map((r) => ({ ring: [], orig: r.orig, rec: all, cover: 0, hidden: true, road: r.kind === 4 })),
    ...[...siteGone.values()].filter((g) => g.deleted).map((g) => ({ ring: [], orig: g.orig, rec: all, cover: 0, hidden: true, road: false }))];
    g?.setPatches(list);
    // (the ground under them: its grass colour, its texture and the blades follow their outlines: src/render/groundPaint.ts;
    // under the areas deleted, bare earth where it grew grass, an area's outline now over it as it says)
    const kinds = [...rows.map((e) => Number(e.data.kind)), ...[...roadGone.values()].map((r) => r.kind), ...[...siteGone.values()].filter((g) => g.deleted).map(() => 5)];
    const deleted = goneCells.size;
    void host().groundPaint().then((gp) => {
      if (!gp) return;
      const base = (o: number) => host().groundClassAt(gp.x0 + ((o % gp.w) + 0.5) * 10, gp.y1 - (Math.floor(o / gp.w) + 0.5) * 10) ?? 0;
      const cells = new Map<number, number>();
      for (const o of goneCells) if (GROWS.has(base(o) & 15)) cells.set(o, BARE);
      for (const [o, c] of patchCells(list, kinds, base, gp.w, gp.h, gp.x0, gp.y1)) cells.set(o, c);
      gp.overlay(cells);
      host().turf()?.set(list);
      // (the blades read the ground's classes: drawn again from them)
      if (deleted || goneDrawn) g?.groundChanged();
      goneDrawn = deleted > 0;
    }).catch((err: unknown) => console.warn('grass patches: the ground', err));
  });
}

// ------------------------------------------------------------------ picking
/** the cell (10 m) of the ground classes' grid under (x, y) */
const cellOf = (x: number, y: number) => { const d = host().frame.detail; return [Math.floor((x - d[0]) / 10), Math.floor((d[3] - y) / 10)]; };

/** what a click on grass picks: the roads' grass (before the road it is on), a patch row whose outline holds it, the
 *  pipeline's patch there (where its ground grows grass), else All grass (until the patches are read) */
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const s = useEditor.getState(), all = s.entities[GRASS_ALL];
  if (!all || !shown(all)) return null;
  const x = g.x, y = -g.z, dist = probe.ray.origin.distanceTo(g);
  const hit = (id: string, spec: number, k?: number): MenuHitCandidate => ({ entityId: id, kind: 'grass', subject: { grass: id, k }, specificity: spec, distance: dist + 0.8 });
  // a patch picked before (a median's before the road it is on; the others below anything standing on them: a road, a
  // building, a lawn's landmark is picked first)
  for (const e of Object.values(s.entities)) {
    if (!isGrassPatch(e) || !shown(e) || e.locked) continue;
    if (inside(x, y, ringOf(e))) return hit(e.id, Number(e.data.kind) >= 4 ? MENU_HIT.BODY + 1 : MENU_HIT.BODY - 6);
  }
  // the roads' grass (the field knows it round the camera: a texel read on the click): the median, island, verge or bank
  // under it, its outline traced from the road's or site's grass triangles
  const road = s.entities[GRASS_ROAD];
  if (road && shown(road) && !road.locked && host().grass()?.groundAt(g.x, g.z) === 'road') {
    const t = turfRingAt(x, y);
    if (!t) return hit(GRASS_ROAD, MENU_HIT.BODY + 1);
    const c = t.ring.reduce((a, [px, py]) => [a[0] + px / t.ring.length, a[1] + py / t.ring.length], [0, 0]);
    // (a median or bank deleted: its grass is gone, nothing to pick)
    const tid = `grass:m${Math.round(c[0])}_${Math.round(c[1])}`;
    if (roadGone.has(tid) || siteGone.get(tid)?.deleted) return null;
    return { ...hit(`grass:m${Math.round(c[0])}_${Math.round(c[1])}`, MENU_HIT.BODY + 1), subject: { grass: `grass:m${Math.round(c[0])}_${Math.round(c[1])}`, turf: t } };
  }
  const c = host().groundClassAt(x, y);
  if (c === null || !(growsWeights(recOf(all).grows)[c & 15] > 0) || all.locked) return null;
  const ix = patchIndex();
  const [i, j] = cellOf(x, y), k = ix ? patchAt(ix, i, j) : -1;
  // (an area deleted: its grass is gone, nothing to pick)
  const d = host().frame.detail;
  if (goneCells.has(j * Math.round((d[2] - d[0]) / 10) + i)) return null;
  return ix && k >= 0 ? hit(`grass:${ix.tag}-${k}`, MENU_HIT.BODY - 6, k) : hit(GRASS_ALL, MENU_HIT.BODY - 6);
}

/** a patch a click hit, as a row under Grass with its outline traced and its own settings (a copy of All grass's, a
 *  median's of Road grass's), made as the click lands without a history step; nothing in the game changes until it is
 *  edited */
function materialise(hit: MenuHitCandidate): void {
  const sub = hit.subject as { grass: string; k?: number; turf?: { ring: Pt[]; kind: number; heightAt?: (x: number, y: number) => number | null } };
  const s = useEditor.getState();
  if (s.entities[sub.grass]) return;
  const all = s.entities[GRASS_ALL], road = s.entities[GRASS_ROAD];
  let rec: GrassPatchRec & { name: string };
  if (sub.turf) {
    // (a median's grass is the road's: full where it is)
    const ring = sub.turf.ring;
    if (sub.turf.heightAt) surfaces.set(sub.grass, sub.turf.heightAt);
    rec = { id: sub.grass, name: patchName(sub.turf.kind, ringArea(ring)), kind: sub.turf.kind, ring, orig: ring,
      rec: structuredClone(road ? effectiveRec(road) : recOf(all)), fullness: 0.9 };
  } else {
    const ix = patchIndex();
    if (sub.k === undefined || !ix) return;
    const runs = patchRuns(ix, sub.k), ring = patchRing(runs, ix.x0, ix.y1, ix.cell);
    if (ring.length < 3) return;
    rec = { id: sub.grass, name: patchName(ix.kind[sub.k], ringArea(ring)), kind: ix.kind[sub.k], ring, orig: ring, rec: structuredClone(recOf(all)),
      fullness: patchFill(runs, ix.x0, ix.y1, ix.cell, growsWeights(recOf(all).grows)) };
  }
  const e = patchRow(rec, false);
  useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } }));
  keepShown([e]);
}

/** whether a patch's grass is its outline's: it was edited (a setting, its fullness, its nodes: `data.edited`), hidden,
 *  or moved, turned or scaled by the gizmo (its place no longer its outline's middle as picked) */
function edited(e: EntityBase): boolean {
  if (e.data.edited || !e.visible) return true;
  const o = e.data.orig as Pt[] | undefined, w = worldOf(e);
  let cx = 0, cy = 0;
  for (const [x, y] of o ?? []) { cx += x / o!.length; cy += y / o!.length; }
  return Math.hypot(w.x - cx, -w.z - cy) > 0.01 || Math.abs(w.rotationY) > 1e-4 || Math.abs(e.scale[0] - 1) > 1e-4 || Math.abs(e.scale[2] - 1) > 1e-4;
}

// ------------------------------------------------------------------ its path and nodes
const setRing = (id: string) => (q: Pt[]): void => {
  const cur = useEditor.getState().entities[id];
  // (each node keeps how sharp its edge is through the reshape)
  if (cur) useEditor.getState().updateEntity(id, { data: { ...cur.data, local: localOf(cur, q), edge: carryEdges(ringOf(cur), edgesOf(cur), q), edited: true } });
};
/** how sharp the edge is at each node (0 natural .. 1 sharp: src/grass/settings.ts edgeLevel); none: all natural */
export const edgesOf = (e: EntityBase): number[] | undefined => e.data.edge as number[] | undefined;
/** whether an area's edge may be cut sharp: the ground's grass (a median's or a bank's ends at its kerb) */
export const hasEdges = (e: EntityBase): boolean => isGrassPatch(e) && Number(e.data.kind) < 4;
/** how sharp the edge is at these nodes: with `label` an undo step of its own, else part of a field's move */
export function setEdges(e: EntityBase, nodes: readonly number[], level: number, label?: string): void {
  const n = ringOf(e).length, next = Array.from({ length: n }, (_, i) => (nodes.includes(i) ? edgeLevel(level) : edgesOf(e)?.[i] ?? 0));
  const s = useEditor.getState();
  if (label) s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...e.data, edge: next.some((k) => k > 0) ? next : undefined, edited: true } });
}
/** the surface a road's grass patch lies on (a median's, a bridge's slope, a cutting's bank), by patch: its outline
 *  drawn, picked and dragged on it, not on the ground under it (traced with the patch, or again when first asked) */
const surfaces = new Map<string, ((x: number, y: number) => number | null) | null>();
function surfaceFor(e: EntityBase): ((x: number, y: number) => number | null) | null {
  if (Number(e.data.kind) < 4) return null;
  if (!surfaces.has(e.id)) {
    const q = ringOf(e);
    let f: ((x: number, y: number) => number | null) | null = null;
    // (traced from a point of its grass: its middle, or a little in from a corner)
    const cx = q.reduce((a, p) => a + p[0], 0) / Math.max(1, q.length), cy = q.reduce((a, p) => a + p[1], 0) / Math.max(1, q.length);
    for (const [x, y] of [[cx, cy], ...q.map(([x, y]) => [x + (cx - x) * 0.1, y + (cy - y) * 0.1])].slice(0, 6)) {
      const t = turfRingAt(x, y);
      if (t) { f = t.heightAt; break; }
    }
    surfaces.set(e.id, f);
  }
  return surfaces.get(e.id) ?? null;
}
// One path kind (src/editor/pathKind.ts): a grass area's outline, drawn on what it lies on; merged into one of its own,
// the outline round them all (the areas they were are deleted: nothing kept of them), with the settings and fullness of
// the first picked; moved, turned and scaled on the ground with the gizmo
export const grassPath = definePath({
  kind: 'grass', noun: ['grass area', 'grass areas'], is: isGrassPatch, closed: true, pts: ringOf,
  set: (e, q) => setRing(e.id)(q),
  label: () => 'Reshape grass patch',
  heightAt(e) {
    const f = surfaceFor(e);
    if (!f) return null;
    const g = host().terrain;
    // (above the ground only where its grass is: a few centimetres over it, as every path's line is over the ground)
    return (x, y) => Math.max(f(x, y) ?? -Infinity, g.heightAt(x, y)) + 0.05;
  },
  merge: {
    bridge: 5,
    refuse(sources) {
      const road = new Set(sources.map((e) => Number(e.data.kind) >= 4));
      return road.size > 1 ? 'A median\'s or a bank\'s grass lies on the road: merge it only with grass like it.' : undefined;
    },
    make(home, rings) {
      // (the first picked's edges where the outline is still its)
      const ring = (rings as Pt[][])[0], edge = carryEdges(ringOf(home), edgesOf(home), ring), kind = Number(home.data.kind);
      const named = home.name !== home.data.named;
      return patchRow({ id: nextId('grass'), name: named ? home.name : patchName(kind, ringArea(ring)), kind, ring, edge, orig: [], rec: structuredClone(recOf(home)),
        fullness: Number(home.data.fullness) }, true);
    },
  },
  gizmo: { translate: true, rotate: true, scale: true, planar: true },
  off: { draw: 'a grass area is the city\'s grass picked (a click on it): a Draw Grass tool is a follow-up' },
});
/** a grass area Duplicate made: its grass is its own where it is now; nothing is cleared where it came from */
function ownCopy(e: EntityBase): void {
  queueMicrotask(() => {
    const cur = useEditor.getState().entities[e.id];
    if (!cur || !((cur.data.orig as Pt[] | undefined)?.length)) return;
    useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: { ...cur, data: { ...cur.data, orig: [], edited: true, named: cur.name } } } }));
  });
}


const box = new THREE.Box3();
export function grassModule(): AccraModule {
  return {
    id: 'grass',
    title: 'Grass',
    kind: 'grass',
    seed: () => {
      // (the patches read in the background: a click finds them ready)
      patchIndex();
      const w = host().worldEdits.data;
      return rows(w.grass, w.grassRoad, w.grassPatches);
    },
    apply(e, prev) {
      if (!isGrass(e)) return;
      if (prev && prev.data === e.data && prev.visible === e.visible && prev.position === e.position && prev.rotation === e.rotation && prev.scale === e.scale) return;
      if (isGrassPatch(e)) {
        // (a copy Duplicate made: its ids are the store's, not a picked area's)
        if (!prev && !e.id.startsWith('grass:') && (e.data.orig as Pt[] | undefined)?.length) ownCopy(e);
        // (a delete undone: its grass as it was)
        if (!prev && (gone.has(e.id) || roadGone.has(e.id) || siteGone.has(e.id))) undelete(e.id);
        if (moving?.id === e.id) moving = null;
        flushPatches();
      } else if (isGrassRoad(e)) flushRoad(e);
      else flush(e);
    },
    removed(e) { if (isGrassPatch(e)) { deleteArea(e); flushPatches(); } },
    // (while the gizmo drags it: the game's patch goes with it)
    preview(e, o) {
      if (!isGrassPatch(e)) return;
      moving = { id: e.id, ring: ringWith(e, o.position.x, -o.position.z, o.rotation.y, o.scale.x, o.scale.z) };
      flushPatches();
    },
    save() {
      const s = useEditor.getState(), w = host().worldEdits.data;
      const rec = recOf(s.entities[GRASS_ALL]);
      if (s.entities[GRASS_ALL] && !isDefaultGrass(rec)) w.grass = rec; else delete w.grass;
      const road = s.entities[GRASS_ROAD];
      if (road && (road.data.rec || !road.visible)) w.grassRoad = { rec: (road.data.rec as GrassRec | null) ?? null, ...(road.visible ? {} : { hidden: true }) };
      else delete w.grassRoad;
      // (a patch is kept once edited, or renamed)
      const keep = seededRows(isGrassPatch).filter((e) => edited(e) || e.name !== e.data.named);
      const list: GrassPatchRec[] = keep.map((e) => ({ id: e.id, name: e.name, kind: Number(e.data.kind), ring: ringOf(e), orig: e.data.orig as Pt[], rec: recOf(e),
        fullness: Number(e.data.fullness), ...(edgesOf(e)?.some((k) => k > 0) ? { edge: edgesOf(e) } : {}), ...(e.visible ? {} : { hidden: true }) }));
      for (const r of roadGone.values()) if (!list.some((p) => p.id === r.id)) list.push(r);
      if (list.length) w.grassPatches = list; else delete w.grassPatches;
    },
    saved: (to) => clearOwed(to) + sitesOwed(to),
    canReparent: (e, parent) => !isGrass(e) || parent?.id === GRASS_GROUP,
    // (a patch is moved, turned and scaled on the ground; All grass and Road grass are not places, and have no box round them)
    ...grassPath.hooks,
    ownOutline: (e) => isGrass(e),
    bounds(e: EntityBase, out: THREE.Box3) {
      if (!isGrassPatch(e)) return false;
      const q = ringOf(e), t = host().terrain;
      if (q.length < 3) return false;
      box.makeEmpty();
      for (const [x, y] of q) box.expandByPoint(new THREE.Vector3(x, t.heightAt(x, y), -y));
      out.copy(box).expandByScalar(2);
      return true;
    },
    materialise: (hit) => { if (hit.kind === 'grass') materialise(hit); },
    contextMenu: { hitTest, provider: () => null },
  };
}

/** the Grass group's own row: its eye hides its rows' grass (each row's apply sees its parent hidden) */
export function grassGroupModule(): AccraModule {
  return {
    id: GRASS_GROUP,
    title: 'Grass',
    apply(e, prev) {
      if (prev && prev.visible !== e.visible) {
        const all = useEditor.getState().entities[GRASS_ALL];
        if (all) flush(all);
      }
    },
    duplicable: () => false,
  };
}
