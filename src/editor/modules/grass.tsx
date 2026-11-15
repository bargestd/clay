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
// Saved in world.json `grass` (All grass's, none while it is the defaults), `grassRoad` (Road grass's) and `grassPatches`
// (the patches edited). The game draws them in src/render/grass.ts and grassPlants.ts.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, lockedNow, seededRows, shown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { keepShown } from '../shown';
import { addOutlineOwner, handleDouble, handlePress, type Pt } from '../draw';
import { addMergeKind } from '../merge';
import { inside } from '../../gen/place/geom';
import { patchAt, patchFill, patchIndex, patchRing, patchRuns, turfRingAt } from '../grassPatches';
import { PATCH_KINDS, grassOf, growsWeights, isDefaultGrass, patchCells, ringArea, type GrassPatchRec, type GrassRec, type GrassRoadRec } from '../../grass/settings';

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
function patchRow(p: GrassPatchRec, edited: boolean): EntityBase {
  const { cx, cy, local } = centred(p.ring);
  return entity({ id: p.id, name: p.name, kind: 'grass', parentId: GRASS_GROUP, visible: !p.hidden, position: [cx, host().terrain.heightAt(cx, cy), -cy],
    data: { grass: true, patch: true, kind: p.kind, local, orig: p.orig, rec: p.rec, fullness: p.fullness, named: p.name, edited } });
}

function rows(saved: GrassRec | undefined, road: GrassRoadRec | undefined, patches: GrassPatchRec[] | undefined): EntityBase[] {
  const p = host().camera.position;
  return [
    entity({ id: GRASS_GROUP, name: 'Grass', kind: 'group', data: { undeletable: true } }),
    entity({ id: GRASS_ALL, name: 'All grass', kind: 'grass', parentId: GRASS_GROUP, position: [p.x, 0, p.z], data: { grass: true, undeletable: true, rec: grassOf(saved) } }),
    entity({ id: GRASS_ROAD, name: 'Road grass', kind: 'grass', parentId: GRASS_GROUP, visible: !road?.hidden, position: [p.x, 0, p.z],
      data: { grass: true, road: true, undeletable: true, rec: road?.rec ?? null } }),
    ...(patches ?? []).filter((r) => Array.isArray(r.ring) && Array.isArray(r.orig)).map((r) => patchRow({ ...r, rec: grassOf(r.rec) }, true)),
  ];
}

// ------------------------------------------------------------------ to the game
/** All grass's settings */
function flush(e: EntityBase): void {
  const g = host().grass();
  if (!g) return;
  g.set(recOf(e));
  g.setEnabled(shown(e));
}
function flushRoad(e: EntityBase): void {
  host().grass()?.setRoad(e.data.rec ? grassOf(e.data.rec as Partial<GrassRec>) : null, !e.visible);
}
/** the patches edited, as their outlines say (once for all the rows a change touched); `moving`: a patch the gizmo is
 *  dragging, its outline as it is now */
let patchesDue = false;
let moving: { id: string; ring: Pt[] } | null = null;
function flushPatches(): void {
  if (patchesDue) return;
  patchesDue = true;
  queueMicrotask(() => {
    patchesDue = false;
    const g = host().grass();
    if (!g) return;
    const rows = seededRows(isGrassPatch).filter((e) => edited(e) || moving?.id === e.id);
    const list = rows.map((e) => ({
      ring: moving?.id === e.id ? moving.ring : ringOf(e), orig: e.data.orig as Pt[], rec: recOf(e), cover: Number(e.data.fullness), hidden: !e.visible,
      road: Number(e.data.kind) === 4,
    }));
    g.setPatches(list);
    // (the ground under them: its grass colour, its texture and the blades follow their outlines: src/render/groundPaint.ts)
    const kinds = rows.map((e) => Number(e.data.kind));
    void host().groundPaint().then((gp) => {
      if (!gp) return;
      const base = (o: number) => host().groundClassAt(gp.x0 + ((o % gp.w) + 0.5) * 10, gp.y1 - (Math.floor(o / gp.w) + 0.5) * 10) ?? 0;
      gp.overlay(patchCells(list, kinds, base, gp.w, gp.h, gp.x0, gp.y1));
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
    return { ...hit(`grass:m${Math.round(c[0])}_${Math.round(c[1])}`, MENU_HIT.BODY + 1), subject: { grass: `grass:m${Math.round(c[0])}_${Math.round(c[1])}`, turf: t } };
  }
  const c = host().groundClassAt(x, y);
  if (c === null || !(growsWeights(recOf(all).grows)[c & 15] > 0) || all.locked) return null;
  const ix = patchIndex();
  const [i, j] = cellOf(x, y), k = ix ? patchAt(ix, i, j) : -1;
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
  let rec: GrassPatchRec;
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
  if (cur) useEditor.getState().updateEntity(id, { data: { ...cur.data, local: localOf(cur, q), edited: true } });
};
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
addOutlineOwner({
  pts: (e) => (isGrassPatch(e) && !lockedNow(e) ? ringOf(e) : null),
  set: (e, q) => setRing(e.id)(q),
  closed: () => true,
  label: () => 'Reshape grass patch',
  heightAt(e) {
    const f = surfaceFor(e);
    if (!f) return null;
    const g = host().terrain;
    // (above the ground only where its grass is: a few centimetres over it, as every path's line is over the ground)
    return (x, y) => Math.max(f(x, y) ?? -Infinity, g.heightAt(x, y)) + 0.05;
  },
});
// merged (src/editor/merge.ts): grass areas into one of their own, the outline round them all (the areas they were are
// deleted: nothing kept of them), with the settings and fullness of the first picked
addMergeKind('grass', {
  noun: ['grass area', 'grass areas'], shape: 'area', bridge: 5, city: () => false,
  geom: (e) => [ringOf(e)],
  refuse(sources) {
    const not = sources.find((e) => !isGrassPatch(e));
    if (not) return `${not.name} is the whole city's grass, not an area: pick grass areas to merge.`;
    const road = new Set(sources.map((e) => Number(e.data.kind) >= 4));
    return road.size > 1 ? 'A median\'s or a bank\'s grass lies on the road: merge it only with grass like it.' : undefined;
  },
  make(home, rings) {
    const ring = (rings as Pt[][])[0], kind = Number(home.data.kind);
    const named = home.name !== home.data.named;
    return patchRow({ id: nextId('grass'), name: named ? home.name : patchName(kind, ringArea(ring)), kind, ring, orig: [], rec: structuredClone(recOf(home)),
      fullness: Number(home.data.fullness) }, true);
  },
});
/** a grass area Duplicate made: its grass is its own where it is now; nothing is cleared where it came from */
function ownCopy(e: EntityBase): void {
  queueMicrotask(() => {
    const cur = useEditor.getState().entities[e.id];
    if (!cur || !((cur.data.orig as Pt[] | undefined)?.length)) return;
    useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: { ...cur, data: { ...cur.data, orig: [], edited: true, named: cur.name } } } }));
  });
}

const editingPatch = (): EntityBase | null => {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && e && isGrassPatch(e) && s.selectedIds.length === 1 && !lockedNow(e) ? e : null;
};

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
        if (moving?.id === e.id) moving = null;
        flushPatches();
      } else if (isGrassRoad(e)) flushRoad(e);
      else flush(e);
    },
    removed(e) { if (isGrassPatch(e)) flushPatches(); },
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
        fullness: Number(e.data.fullness), ...(e.visible ? {} : { hidden: true }) }));
      if (list.length) w.grassPatches = list; else delete w.grassPatches;
    },
    duplicable: (e) => isGrassPatch(e),
    canReparent: (e, parent) => !isGrass(e) || parent?.id === GRASS_GROUP,
    // (a patch is moved, turned and scaled on the ground; All grass and Road grass are not places)
    gizmo: (e) => (isGrassPatch(e) && !lockedNow(e) ? { translate: true, rotate: true, scale: true, planar: true } : null),
    pressAt(probe) {
      const e = editingPatch();
      return e ? handlePress(probe, ringOf(e), setRing(e.id), 'Reshape grass patch') : null;
    },
    doubleClickAt(probe) {
      const e = editingPatch();
      return e ? handleDouble(probe, ringOf(e), true, setRing(e.id), 'Reshape grass patch') : false;
    },
    // (a patch's path and nodes are drawn; All grass and Road grass have no box round them)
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
