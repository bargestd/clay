// The city's buildings, one entity each: picked with a click in the view (any block's, isolated or not: Kobina, 12 Dec
// 2026, "make buildings selectable without isolating their block first"; a block not isolated has its outlines read on
// the press, its picked buildings filed under "Buildings picked") or in Layers (Buildings under an isolated block), moved and turned with the gizmo, hidden with the eye or Delete, and their floors, storey height, roof
// and walls set in Properties (src/editor/panels/building.tsx). While one is edited it is outlined on its own; each
// change goes into the world edits and the block's buildings are generated again with it, into the one merged mesh
// the block always draws them in (the authored-building path the M5 shells already take: src/gen/buildingsM5.ts
// applyOverride).
import * as THREE from 'three';
import { MENU_HIT, menuContributions, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { host } from '../host';
import { cityShown } from './cityLayers';
import { blockBuildings, forgetBuildings, loadedBuildings } from '../blockData';
import { blockAt, parseKey } from './blocks';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import type { BuildingEdit } from '../../data/worldEdits';
import { surfaceLookOf } from '../../surface/look';
import { applyPlaced, createPlaced, isPlaced, placedHit, placedOutline, placedReach, recOf, removedPlaced, seedPlaced } from './placedBuildings';
import { placedHeight } from '../../gen/placedBuildings';
import { keepShown } from '../shown';
import { onShape, outlineRings, shapeDouble, shapePress } from './buildingShape';
import { openingsData, openingsEdit } from '../panels/openings';
import { aerialsData, aerialsEdit } from '../panels/aerials';
import { yardPlantsData, yardPlantsEdit, yardRegen } from '../panels/yardPlants';

const TYP_NAMES = ['Building', 'Compound house', 'Bungalow', 'Villa', 'Block of flats', 'Shops and flats', 'Unfinished building', 'Kiosk', 'Hut',
  'Shed', 'Warehouse', 'Church', 'Mosque', 'School', 'Hospital', 'Hotel', 'Tower', 'Mid-rise', 'Shop', 'Civic building', 'Market', 'Fuel station',
  'Carport', 'Construction site', 'Stadium', 'Station'];

const idOf = (key: string, bid: string) => `bld:${key}:${bid}`;

/** a building of a block as an entity: placed at its centroid; its data has what it is and what was changed */
function buildingEntity(key: string, i: number): EntityBase | null {
  const d = loadedBuildings(key);
  if (!d) return null;
  const bid = d.ids[i], h = host();
  const ed = h.worldEdits.data.blocks[key]?.buildings?.[bid] ?? {};
  const cx = d.cx[i], cy = d.cy[i];
  const g = h.terrain.heightAt(cx, cy);
  const typ = d.typ[i] === 255 ? 0 : d.typ[i];
  return entity({
    id: idOf(key, bid), name: `${TYP_NAMES[typ] ?? 'Building'} ${bid}`, kind: 'building', parentId: `block:${key}:buildings`,
    position: [cx + (ed.dx ?? 0), g, -(cy + (ed.dy ?? 0))], rotation: [0, ed.turn ?? 0, 0], visible: !ed.hidden,
    scale: [ed.sx ?? 1, ed.sh ?? 1, ed.sz ?? 1],
    data: {
      block: key, bid, i, h: d.h[i], levels: d.levels[i], typ,
      floors: ed.floors ?? null, floorH: ed.floorH ?? null, roof: ed.roof ?? '', roofMat: ed.roofMat ?? '',
      roofColour: ed.roofColour ?? '', wallColour: ed.wallColour ?? '', wallMat: ed.wallMat ?? '',
      roofKind: ed.roofKind ?? '', roofAge: ed.roofAge ?? -1,
      // (its concrete's look, only what was set: src/gen/buildingConcrete.ts)
      surfaceLook: ed.surfaceLook ?? null,
      parapet: ed.parapet ?? -1, coping: ed.coping === undefined ? '' : ed.coping ? 'on' : 'off', tankDeck: ed.tankDeck === undefined ? '' : ed.tankDeck ? 'on' : 'off',
      shopGate: ed.shopGate ?? -1, shopOpen: ed.shopOpen ?? -1, shopSells: ed.shopSells ?? -1, shopStock: ed.shopStock ?? -1,
      // (its outline reshaped: src/editor/modules/buildingShape.tsx)
      shape: ed.shape ?? null,
      // (its balconies: src/editor/panels/balcony.tsx)
      balcony: ed.balcony ?? null,
      // (its doors and windows: src/editor/panels/openings.tsx)
      ...openingsData(ed),
      // (its TV aerials: src/editor/panels/aerials.tsx)
      ...aerialsData(ed),
      // (its yard's plants: src/editor/panels/yardPlants.tsx)
      ...yardPlantsData(ed),
    },
  });
}

/** opening Buildings under a block in Layers: every building of it becomes an entity (no history step) */
export async function expandBuildings(key: string): Promise<void> {
  const s0 = useEditor.getState();
  s0.setStatus(`Reading the buildings of block ${key}…`);
  const d = await blockBuildings(key);
  const s = useEditor.getState();
  s.setStatus(d ? '' : `Block ${key} has no buildings`);
  if (!d || !s.entities[`block:${key}`]) return;
  const add: Record<string, EntityBase> = {};
  for (let i = 0; i < d.n; i++) {
    if (s.entities[idOf(key, d.ids[i])]) continue;
    const e = buildingEntity(key, i);
    if (e) add[e.id] = e;
  }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
  keepShown(Object.values(add));
}

/** whether `parent` is the block's row or something filed in it (a building or plant of the block may go only there) */
export function inBlock(parent: EntityBase | null, key: string): boolean {
  const all = useEditor.getState().entities;
  for (let p = parent, n = 0; p && n < 16; p = p.parentId ? all[p.parentId] ?? null : null, n++) if (p.id === `block:${key}`) return true;
  return false;
}

/** the edit an entity says (only what differs from the data) */
function editOf(e: EntityBase): BuildingEdit {
  const key = String(e.data.block), i = Number(e.data.i);
  const d = loadedBuildings(key);
  const out: BuildingEdit = {};
  if (!shown(e)) out.hidden = true;
  if (d) {
    const w = worldOf(e);
    const dx = w.x - d.cx[i], dy = -w.z - d.cy[i];
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) { out.dx = +dx.toFixed(2); out.dy = +dy.toFixed(2); }
    if (Math.abs(w.rotationY) > 0.0005) out.turn = +w.rotationY.toFixed(4);
  }
  // stretched with the gizmo: its footprint along its own axes, its height
  const [sx, sh, sz] = e.scale;
  if (Math.abs(sx - 1) > 0.001) out.sx = +sx.toFixed(3);
  if (Math.abs(sz - 1) > 0.001) out.sz = +sz.toFixed(3);
  if (Math.abs(sh - 1) > 0.001) out.sh = +sh.toFixed(3);
  const x = e.data;
  if (x.floors !== null && x.floors !== undefined) out.floors = Number(x.floors);
  if (x.floorH !== null && x.floorH !== undefined) out.floorH = Number(x.floorH);
  for (const k of ['roof', 'roofMat', 'roofColour', 'roofKind', 'wallColour', 'wallMat'] as const) if (x[k]) out[k] = String(x[k]);
  if (Number(x.roofAge) >= 0) out.roofAge = +Number(x.roofAge).toFixed(2);
  const conc = surfaceLookOf(x);
  if (conc) out.surfaceLook = conc;
  // a flat or secret roof's parapet: its height, its coping, a secret roof's open deck for the tanks
  if (Number(x.parapet) >= 0) out.parapet = +Number(x.parapet).toFixed(2);
  if (x.coping === 'on' || x.coping === 'off') out.coping = x.coping === 'on';
  if (x.tankDeck === 'on' || x.tankDeck === 'off') out.tankDeck = x.tankDeck === 'on';
  // its shops' gates (src/render/shopGates.ts): their kind and how many stand open
  if (Number(x.shopGate) >= 0) out.shopGate = Number(x.shopGate);
  if (Number(x.shopOpen) >= 0) out.shopOpen = +Number(x.shopOpen).toFixed(2);
  // and what they sell, how full (src/render/shopStock.ts)
  if (Number(x.shopSells) >= 0) out.shopSells = Number(x.shopSells);
  if (Number(x.shopStock) >= 0) out.shopStock = +Number(x.shopStock).toFixed(2);
  // its outline, reshaped (src/editor/modules/buildingShape.tsx)
  if (Array.isArray(x.shape) && x.shape.length) out.shape = x.shape as number[][];
  // its balconies (src/gen/balconies.ts BalconyEdit; src/editor/panels/balcony.tsx)
  if (x.balcony && typeof x.balcony === 'object' && Object.keys(x.balcony).length) out.balcony = x.balcony as BuildingEdit['balcony'];
  // its doors, windows and bars (src/gen/openings.ts; src/editor/panels/openings.tsx)
  openingsEdit(x, out);
  // its TV dishes and Yagi (src/gen/aerials.ts)
  aerialsEdit(x, out);
  // its yard's plants (src/gen/yardPlants.ts)
  yardPlantsEdit(x, out);
  return out;
}

function writeEdit(e: EntityBase): void {
  const key = String(e.data.block), bid = String(e.data.bid);
  const blocks = host().worldEdits.data.blocks;
  const want = editOf(e);
  const cur = blocks[key]?.buildings?.[bid];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {});
  const all = (b.buildings ??= {});
  if (Object.keys(want).length) all[bid] = want; else delete all[bid];
  if (!Object.keys(all).length) delete b.buildings;
  if (!Object.keys(b).length) delete blocks[key];
  // (the authored buildings' small parts too: 'hdetail' is the same buildings again, near the camera)
  // (and its collision, where the game has it: a moved or reshaped building is solid where it now stands)
  regenBlock(key, ['buildings', 'opens', 'bdetail', 'hdetail', 'rparts', 'collide']);
  // (and its plants: the yard's dealt again, src/editor/panels/yardPlants.tsx)
  yardRegen(key);
}

// ------------------------------------------------------------------ the outline of the one being edited
const outline = new THREE.Group();
outline.name = 'editor_building';
/** thick and bright over anything (src/editor/fatLine.ts) */
let outlineLines: FatLine | null = null;

/** a building's outline about its centroid: the footprint at the ground and at its top, and the corners */
function drawOutline(e: EntityBase | null): void {
  if (!outline.parent) host().overlay.add(outline);
  if (!outlineLines) { outlineLines = new FatLine(4096, EDITOR_LINE.select, 2.5, 'editor_building_outline'); outline.add(outlineLines.group); }
  outlineLines.visible = false;
  if (!e) { outline.visible = false; return; }
  if (isPlaced(e)) {
    // (a placed building: its footprint at its top, in world coordinates)
    const p = placedOutline(e);
    outlineLines.segments(p, p.length / 6);
    outlineLines.visible = true;
    outline.position.set(0, 0, 0);
    outline.rotation.set(0, 0, 0);
    outline.visible = true;
    return;
  }
  const key = String(e.data.block), i = Number(e.data.i), d = loadedBuildings(key);
  if (!d) return;
  const h = buildingHeight(e);
  const pts: number[] = [];
  // (its rings as it now stands: the data's or its reshaped ones, stretched; src/editor/modules/buildingShape.tsx)
  for (const r of outlineRings(e)) for (let k = 0; k < r.length; k += 2) {
    const n = (k + 2) % r.length;
    const ax = r[k], ay = r[k + 1], bx = r[n], by = r[n + 1];
    pts.push(ax, 0, -ay, bx, 0, -by, ax, h, -ay, bx, h, -by, ax, 0, -ay, ax, h, -ay);
  }
  outlineLines.segments(pts, pts.length / 6);
  outlineLines.visible = true;
  const w = worldOf(e);
  outline.position.set(w.x, w.y, w.z);
  outline.rotation.set(0, w.rotationY, 0);
  outline.visible = true;
}

function buildingHeight(e: EntityBase): number {
  const f = e.data.floors as number | null;
  return f ? 3.2 + (f - 1) * Number(e.data.floorH ?? 3.1) + 0.5 : Math.max(3, Number(e.data.h) || 6);
}

// ------------------------------------------------------------------ picking
const P = new THREE.Vector3();

function onRing(d: NonNullable<ReturnType<typeof loadedBuildings>>, i: number, x: number, y: number, pad: number): boolean {
  const r0 = d.ringAt[i], r1 = d.ringAt[i + 1];
  let inside = false, near = Infinity;
  for (let k = r0, j = r1 - 2; k < r1; j = k, k += 2) {
    const xi = d.ring[k], yi = d.ring[k + 1], xj = d.ring[j], yj = d.ring[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l2));
    near = Math.min(near, Math.hypot(xi + dx * t - x, yi + dy * t - y));
  }
  return inside || near < pad;
}

// ------------------------------------------------------------------ blocks read for a pick outside isolation
/** blocks whose outlines were read for a pick while not isolated, the latest last (a few kept for the next clicks) */
const loose: string[] = [];
const LOOSE_MAX = 12;
const PICKED = 'g:buildingspicked';

/** a block's outlines read for picking outside isolation; the oldest let go past LOOSE_MAX (not an isolated block's,
 *  nor one with a building row open: its edits need them) */
function readLoose(key: string): Promise<unknown> {
  const i = loose.indexOf(key);
  if (i >= 0) loose.splice(i, 1);
  loose.push(key);
  if (loose.length > LOOSE_MAX) {
    const s = useEditor.getState(), open = new Set<string>();
    for (const e of Object.values(s.entities)) if (e.kind === 'building' && e.data.block !== undefined) open.add(String(e.data.block));
    for (let k = 0; loose.length > LOOSE_MAX && k < loose.length - 1; ) {
      const old = loose[k];
      if (s.isolated.includes(old) || open.has(old)) { k++; continue; }
      forgetBuildings(old);
      loose.splice(k, 1);
    }
  }
  return blockBuildings(key);
}

/** the blocks a pick at (x, y) looks in outside isolation: its block and those round it whose outlines are read (a
 *  moved building may stand over the line) */
function blocksNear(x: number, y: number): string[] {
  const k = blockAt(x, y);
  if (!k) return [];
  const [ci, cj] = parseKey(k), out = [k];
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const n = `${ci + di},${cj + dj}`;
    if ((di || dj) && loadedBuildings(n)) out.push(n);
  }
  return out;
}

/** the last press in the view (src/editor/interaction.ts onDown, through pressAt): its block's outlines are read then,
 *  so the click that follows finds its building */
let press = { x: NaN, y: NaN, t: 0 };
function notePress(probe: MenuProbe): void {
  press = { x: probe.pointer.x, y: probe.pointer.y, t: performance.now() };
  if (useEditor.getState().isolated.length || !cityShown('buildings')) return;
  const p = pickPoint(probe.pointer.x, probe.pointer.y), k = p ? blockAt(p.x, -p.z) : null;
  if (k && !loadedBuildings(k)) void readLoose(k);
}

/** a click that came before its block's outlines: the building picked once they are in, if nothing else was meanwhile */
function pickWhenRead(probe: MenuProbe, key: string): void {
  let sel: string | null = null;
  queueMicrotask(() => { sel = useEditor.getState().selectedIds.join(); });
  useEditor.getState().setStatus('Reading the buildings here…');
  void readLoose(key).then(() => {
    const st = useEditor.getState();
    if (st.status === 'Reading the buildings here…') st.setStatus('');
    if (!st.editing || sel === null || st.selectedIds.join() !== sel) return;
    const hit = buildingHit(probe);
    if (!hit) return;
    // (what the click did pick stays, when it would have been picked over the building all the same: a pole, a wire, a tower
    // or a lamp in front of it lost its first click in a block to the house behind; 27 Dec 2026. 'outline-nodes' is draw.ts OUTLINE_MENU: importing it here is a loading loop)
    for (const c of menuContributions()) {
      const o = c.id === 'outline-nodes' || c.id === 'buildings' ? null : c.hitTest?.(probe);
      if (o && sel.split(',').includes(o.entityId) && (o.specificity > hit.specificity || (o.specificity === hit.specificity && (o.distance ?? Infinity) <= (hit.distance ?? Infinity)))) return;
    }
    if (!st.entities[hit.entityId]) materialiseBuilding(hit);
    if (useEditor.getState().entities[hit.entityId]) st.select([hit.entityId]);
  });
}

/** the building under the pointer: the surface the depth buffer holds there, inside (or within 60 cm of) a footprint,
 *  at a height the building reaches; in the isolated blocks, or, with none isolated, in the block there. A moved
 *  building is looked for where it now stands. */
function buildingHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState();
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const h = host();
  let keys = s.isolated;
  if (!keys.length) {
    keys = blocksNear(p.x, -p.z);
    // (its outlines not in yet: read, and the building picked when they are, for the click this press began)
    const k = keys[0];
    if (k && !loadedBuildings(k) && Math.hypot(probe.pointer.x - press.x, probe.pointer.y - press.y) < 6 && performance.now() - press.t < 2000) pickWhenRead(probe, k);
  }
  let best: { id: string; key: string; i: number; d: number } | null = null;
  for (const key of keys) {
    const d = loadedBuildings(key);
    if (!d) { if (s.isolated.length) void blockBuildings(key); continue; }
    for (let i = 0; i < d.n; i++) {
      const ed = h.worldEdits.data.blocks[key]?.buildings?.[d.ids[i]];
      // (a reshaped one by its own outline: src/editor/modules/buildingShape.tsx)
      if (ed?.shape) {
        const cx = d.cx[i] + (ed.dx ?? 0), cy = d.cy[i] + (ed.dy ?? 0), g = h.terrain.heightAt(cx, cy);
        if (Math.abs(p.x - cx) > 160 || Math.abs(-p.z - cy) > 160 || p.y < g - 2 || p.y > g + 400 || !onShape(ed, d.cx[i], d.cy[i], p.x, -p.z, 0.6)) continue;
        const dist = Math.hypot(p.x - cx, -p.z - cy);
        if (!best || dist < best.d) best = { id: idOf(key, d.ids[i]), key, i, d: dist };
        continue;
      }
      // into the building's own frame when it was moved or turned
      let x = p.x, y = -p.z;
      if (ed?.dx || ed?.dy || ed?.turn) {
        const cx = d.cx[i] + (ed.dx ?? 0), cy = d.cy[i] + (ed.dy ?? 0), c = Math.cos(-(ed.turn ?? 0)), sn = Math.sin(-(ed.turn ?? 0));
        const lx = x - cx, ly = y - cy;
        x = d.cx[i] + lx * c - ly * sn; y = d.cy[i] + lx * sn + ly * c;
      }
      if (Math.abs(x - d.cx[i]) > 120 || Math.abs(y - d.cy[i]) > 120) continue;
      if (!onRing(d, i, x, y, 0.6)) continue;
      const g = h.terrain.heightAt(d.cx[i], d.cy[i]);
      // (an authored building may stand much taller than the data says: anything over its outline up to 400 m is it)
      if (p.y < g - 2 || p.y > g + 400) continue;
      const dist = Math.hypot(x - d.cx[i], y - d.cy[i]);
      if (!best || dist < best.d) best = { id: idOf(key, d.ids[i]), key, i, d: dist };
    }
  }
  if (!best) return null;
  return { entityId: best.id, kind: 'building', subject: { key: best.key, i: best.i }, specificity: MENU_HIT.BODY, distance: probe.ray.origin.distanceTo(P.copy(p)) };
}

export function buildingsModule(): AccraModule {
  return {
    id: 'buildings',
    title: 'Buildings',
    kind: 'building',
    seed: seedPlaced,
    apply(e, prev) {
      if (isPlaced(e)) {
        applyPlaced(e, prev);
        if (useEditor.getState().selectedIds[0] === e.id) drawOutline(e);
        return;
      }
      if (!prev) return;                         // materialised as the data has it: nothing to write
      writeEdit(e);
      const s = useEditor.getState();
      if (s.selectedIds[0] === e.id) drawOutline(e);
    },
    removed(e) {
      if (isPlaced(e)) { removedPlaced(e); return; }
      if (teardown.on) return;
      // deleting one of the city's buildings hides it (undo brings it back)
      writeEdit({ ...e, visible: false });
    },
    // move, turn and stretch (sideways its footprint, upwards its height: a placed one's floors)
    gizmo: () => ({ translate: true, rotate: true, scale: true, planar: true }),
    // (its outline's corners: src/editor/modules/buildingShape.tsx)
    pressAt: (probe) => { notePress(probe); return shapePress(probe); },
    doubleClickAt: (probe) => shapeDouble(probe),
    createEntity: createPlaced,
    preview(e, o) {
      if (useEditor.getState().selectedIds[0] !== e.id) return;
      if (isPlaced(e)) return;
      outline.position.set(o.position.x, outline.position.y, o.position.z);
      outline.rotation.y = o.rotation.y;
    },
    bounds(e, out) {
      if (isPlaced(e)) {
        const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), half = placedReach(r);
        out.set(new THREE.Vector3(r.x - half, g, -r.y - half), new THREE.Vector3(r.x + half, g + placedHeight(r), -r.y + half));
        return true;
      }
      const w = worldOf(e), h = buildingHeight(e);
      const key = String(e.data.block), i = Number(e.data.i), d = loadedBuildings(key);
      let r = 10;
      if (d) for (const ring of outlineRings(e)) for (let k = 0; k < ring.length; k += 2) r = Math.max(r, Math.hypot(ring[k], ring[k + 1]));
      out.set(new THREE.Vector3(w.x - r, w.y, w.z - r), new THREE.Vector3(w.x + r, w.y + h, w.z + r));
      return true;
    },
    editing(on) { if (!on) drawOutline(null); },
    // (a building is one of the city's: there is no new one to copy it into, and it stays in its block)
    // (a placed one is copied beside itself; one of the city's has nothing to copy into, and stays in its block)
    duplicable: (e) => isPlaced(e),
    canReparent: (e, parent) => isPlaced(e) || inBlock(parent, String(e.data.block)),
    materialise: materialiseBuilding,
    // (not while the City's Buildings are hidden from the view)
    contextMenu: { hitTest: (p) => (cityShown('buildings') ? placedHit(p) ?? buildingHit(p) : null), provider: () => null },
  };
}

// the outline follows the selection
let lastSel = '';
useEditor.subscribe((s) => {
  const id = s.selectedIds[0] ?? '';
  if (id === lastSel) return;
  lastSel = id;
  const e = s.entities[id];
  drawOutline(e?.kind === 'building' && s.editing ? e : null);
});

/** materialise the building a click hit (it may not have been opened in Layers yet): in its block's Buildings when the
 *  block is isolated, else under "Buildings picked" */
export function materialiseBuilding(hit: MenuHitCandidate): void {
  const sub = hit.subject as { key: string; i: number };
  const e = buildingEntity(sub.key, sub.i);
  if (!e) return;
  const st0 = useEditor.getState();
  if (!st0.entities[e.parentId ?? '']) {
    e.parentId = PICKED;
    if (!st0.entities[PICKED]) {
      // (its rows hide or show the buildings; the group itself cannot be deleted, which would hide them all)
      const g = entity({ id: PICKED, name: 'Buildings picked', kind: 'group', data: { undeletable: true } });
      useEditor.setState((st) => ({ entities: { ...st.entities, [PICKED]: g }, order: [...st.order, PICKED] }));
      keepShown([g]);
    }
  }
  useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } }));
  keepShown([e]);
}
