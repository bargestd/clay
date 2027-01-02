// Assets placed in the editor: Clay's asset browser (its procedural props and arrangements, the models dropped into its
// folder, models imported here), drawn by the game instanced (src/render/placedAssets.ts). Arm a card (or drag it into
// the view) and click the ground; move, turn and stretch it with the gizmo, lift it and swap its model in Properties.
// An arrangement places as a group of assets, each its own row, as Clay places it. A placed asset can be a placeholder:
// standing in for a hand-built model (the model stands, turns and scales with it, and the placeholder is not drawn) or
// for a custom model of the library (drawn in its place). Saved in world.json `assets`; the imported models in
// public/edits/assets (`assetFiles`); "Placed assets" in Layers holds them all.
import * as THREE from 'three';
import { useMemo, useRef, useSyncExternalStore, type MouseEvent } from 'react';
import { MENU_HIT, MENU_ITEM, type MenuContext, type MenuHitCandidate, type MenuProbe, type MenuSection } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { hashString } from '@sculptor/math/prng';
import { assetStore, type AssetDef } from '@sculptor/modules/assets/assetRegistry';
import { ASSET_GROUPS, groupById, resolveGroup, type AssetGroupDef } from '@sculptor/modules/assets/assetGroups';
import { formatBytes } from '@sculptor/modules/assets/assetPath';
import { entity, moduleOf, shown, teardown, worldOf } from '../accra';
import { blenderItem, type BlenderTarget } from '../blender';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { armTool } from '../toolAvailability';
import { menuAt } from '../ui/dockFloat';
import type { BrowseItem } from '../frame/browse';
import { setData } from '../ui/props';
import { hasCompound, mastFence, refitFence } from '../mastFence';
import { piecer, rowHit } from '../prefab/piecers';
import { placeCopy } from '../prefab/prefabs';
import { isPiece } from '../../prefab/lay';
import type { AssetPlace } from '../../data/worldEdits';
import type { HullHoleRec } from '../../shore/boats';
import { drawnAsset, registerAssetFiles, type PlacedAssets } from '../../render/placedAssets';
import { canFloat as floats } from '../../render/assetGeo';
import { exportOrigin } from '../exportGlb';
import { takeFile, useAccepts } from '../plugins/parts';
import { bringIn } from '../project/files';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { KIT_DEFS } from '../../render/kit/models';

// the props kit's Accra models, in the library with Clay's own, and arrangements of them as Clay's groups are (one
// card, a group of pieces)
const ACCRA_GROUPS: AssetGroupDef[] = [
  { id: 'accra-roadside', name: 'Roadside trade', icon: '🏪', description: 'A container shop, a provisions kiosk, a MoCa booth, corn and fruit sellers under their umbrellas, and a bin', members: [
    { assetId: 'accra/trade/container-blessed-hour', count: [1, 1], radius: [0, 2] },
    { assetId: 'accra/trade/provisions-gods-time', count: [1, 1], radius: [7, 9], spacing: 4 },
    { assetId: 'accra/trade/moca-booth', count: [1, 1], radius: [6, 9], spacing: 4 },
    { assetId: 'accra/trade/corn', count: [1, 1], radius: [6, 11], spacing: 4 },
    { assetId: 'accra/trade/fruit', count: [1, 2], radius: [6, 11], spacing: 4 },
    { assetId: 'accra/waste/wheelie', count: [1, 1], radius: [5, 9] },
  ] },
  { id: 'accra-market', name: 'Market corner', icon: '🧺', description: 'A row of market sellers: vegetables, grain, smoked fish, yams, shoes and second-hand clothes', members: [
    { assetId: 'accra/trade/vegetables', count: [1, 2], radius: [0, 8], spacing: 4 },
    { assetId: 'accra/trade/grain', count: [1, 1], radius: [3, 8], spacing: 4 },
    { assetId: 'accra/trade/smoked-fish', count: [1, 1], radius: [3, 9], spacing: 4 },
    { assetId: 'accra/trade/yam', count: [1, 1], radius: [4, 10], spacing: 4 },
    { assetId: 'accra/trade/shoe-ground', count: [1, 1], radius: [5, 11], spacing: 4.5 },
    { assetId: 'accra/trade/secondhand-heap', count: [1, 1], radius: [5, 11], spacing: 4.5 },
  ] },
  { id: 'accra-beach', name: 'Fishing beach', icon: '🛶', description: 'Canoes drawn up on the sand, their nets, fish smokers behind them', members: [
    { assetId: 'accra/canoe#18', count: [1, 2], radius: [6, 16], arc: [0.15, 0.35], spacing: 4 },
    { assetId: 'accra/canoe#19', count: [1, 2], radius: [6, 16], arc: [0.15, 0.35], spacing: 4 },
    { assetId: 'accra/canoe#21', count: [1, 1], radius: [6, 16], arc: [0.15, 0.35], spacing: 4 },
    { assetId: 'accra/fish-smoker', count: [2, 3], radius: [8, 14], arc: [0.6, 0.9], spacing: 4 },
    { assetId: 'accra/trade/umbrella-beach', count: [1, 2], radius: [4, 10], spacing: 4 },
  ] },
  { id: 'accra-outdooring', name: 'Outdooring', icon: '⛺', description: 'Two canopies of chairs, tables and a canopy kept clear for the family', members: [
    { assetId: 'accra/canopy#0', count: [2, 2], radius: [4, 7], spacing: 6.5 },
    { assetId: 'accra/canopy#2', count: [1, 1], radius: [9, 11] },
    { assetId: 'accra/plastic-table', count: [2, 3], radius: [10, 13], spacing: 2 },
    { assetId: 'accra/generator', count: [1, 1], radius: [13, 15] },
  ] },
];
(ASSET_GROUPS as AssetGroupDef[]).push(...ACCRA_GROUPS.filter((g) => !groupById(g.id)));
assetStore.addMany([
  ...KIT_DEFS.map((k) => ({ id: k.id, name: k.name, category: k.category, icon: k.icon, kind: 'procedural' as const, proto: k.id,
    tags: `${k.category} ${k.name} ${k.tags ?? ''}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean) })),
  ...ACCRA_GROUPS.map((g) => ({ id: `group/${g.id}`, name: g.name, category: 'Groups', icon: g.icon, kind: 'group' as const, group: g.id,
    tags: ['group', 'accra', ...g.name.toLowerCase().split(/\s+/)] })),
]);

export const ASSETS = 'g:assets';

export const isAsset = (e: EntityBase) => e.kind === 'asset';

/** a placed asset's id: its row's (a copy made with Duplicate has a row id of its own, so a record of its own) */
const pidOf = (e: EntityBase): string => (e.id.startsWith('asset:') ? e.id.slice(6) : e.id);

/** the game's drawer, once made (the first placement, or the editor opening on a world that has some) */
let drawer: PlacedAssets | null = null;
const drawerReady = (): Promise<PlacedAssets> => host().placedAssets().then((d) => {
  if (!drawer) d.onBuilt = settleAfloat;
  return (drawer = d);
});

/** where a placement's model stands before its lift: afloat, the height it floats at (the water's level less its draft,
 *  as the last build found it); else its own height (`abs`) or the ground's */
function baseOf(r: AssetPlace): number {
  const f = r.buoyant === false ? undefined : drawer?.restOf(r.id);
  return f ?? r.abs ?? host().terrain.heightAt(r.x, r.y);
}

/** whether a placed asset floats now (on the water, and not made to lie under it) */
export function afloat(e: EntityBase): boolean {
  const r = recOf(e);
  return r.buoyant !== false && drawer?.restOf(r.id) !== undefined;
}

/** whether it is a thing that can float (a whole canoe, a buoy): the Floats switch is for these */
export const canFloat = (e: EntityBase): boolean => floats(String(e.data.assetId));

/** after a build: what floats has its gizmo and box at its height on the water (and what stopped floating, on the
 *  ground), without a history step */
function settleAfloat(): void {
  const st = useEditor.getState();
  for (const e of Object.values(st.entities)) {
    if (!isAsset(e) || !canFloat(e)) continue;
    const r = recOf(e), want = baseOf(r) + r.dz, w = worldOf(e);
    if (Math.abs(w.y - want) > 0.01) st.updateEntity(e.id, { position: [e.position[0], e.position[1] + want - w.y, e.position[2]] });
  }
}

/** the ground under the assets changed (sculpting): they stand on it again */
export function assetsGroundChanged(): void { drawer?.rebuild(); }

/** the drawer made (and its programs used) ahead of the first placement */
export function warmAssets(): void {
  if (!drawer && host().q.placedAssets > 0) void drawerReady();
}

/** the placements as the game draws them and world.json keeps them, by id */
const placements = new Map<string, AssetPlace>();
/** the placements an aquatic zone made (no rows of their own: src/editor/modules/aquatic.tsx), by zone */
const zones = new Map<string, AssetPlace[]>();

/** a zone's placements (null: none any more) */
export function setZoneAssets(zone: string, list: AssetPlace[] | null): void {
  if (list?.length) zones.set(zone, list); else zones.delete(zone);
  flush();
}

/** an asset as the world edits keep it, from its entity (its world placement; the gizmo's stretch) */
export function recOf(e: EntityBase): AssetPlace {
  const w = worldOf(e), d = e.data;
  const r: AssetPlace = {
    id: pidOf(e), asset: String(d.assetId), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), dz: +Number(d.dz ?? 0).toFixed(2),
    turn: +w.rotationY.toFixed(4), scale: [+e.scale[0].toFixed(3), +e.scale[1].toFixed(3), +e.scale[2].toFixed(3)],
  };
  if (e.name !== assetStore.get(r.asset)?.name) r.name = e.name;
  if (d.fit === false) r.fit = false;
  if (typeof d.abs === 'number') r.abs = d.abs;
  if (d.buoyant === false) r.buoyant = false;
  if (d.model) r.model = String(d.model);
  if (d.colour) r.colour = String(d.colour);
  // (an advert stand's pictures, size and fit: src/editor/panels/adStand.tsx)
  if (d.ad && typeof d.ad === 'object') r.ad = d.ad as AssetPlace['ad'];
  // (what is in and about a dumpster: src/editor/panels/waste.tsx)
  if (d.waste && typeof d.waste === 'object') r.waste = d.waste as AssetPlace['waste'];
  // (a telecom mast's paint, age and what stands with it: src/editor/panels/mast.tsx)
  if (d.mast && typeof d.mast === 'object' && Object.values(d.mast).some((v) => v !== undefined)) r.mast = d.mast as AssetPlace['mast'];
  // (a market stand's colours, stock, age and hours: src/editor/panels/trade.tsx)
  if (d.trade && typeof d.trade === 'object' && Object.values(d.trade).some((v) => v !== undefined)) r.trade = d.trade as AssetPlace['trade'];
  // (a boat's load, age, engine, the water in her: src/editor/panels/hullHoles.tsx)
  if (d.boat && typeof d.boat === 'object') r.boat = d.boat as AssetPlace['boat'];
  // (what this copy changes of its model's lights: src/render/lights/gameLights.ts)
  if (d.lights && typeof d.lights === 'object' && Object.keys(d.lights).length) r.lights = d.lights as AssetPlace['lights'];
  // (the project's scripts on it: src/editor/scripts)
  if (Array.isArray(d.scripts) && d.scripts.length) r.scripts = d.scripts as AssetPlace['scripts'];
  if (!shown(e)) r.hidden = true;
  return r;
}

/** an asset's entity (filed under `parentId`: its position is then the world's, which the caller makes local) */
export function assetEntity(r: AssetPlace, parentId: string = ASSETS): EntityBase {
  const g = baseOf(r);
  return entity({
    id: `asset:${r.id}`, name: r.name ?? assetStore.get(r.asset)?.name ?? r.asset, kind: 'asset', parentId,
    position: [r.x, g + r.dz, -r.y], rotation: [0, r.turn, 0], scale: [r.scale[0], r.scale[1], r.scale[2]], visible: !r.hidden,
    data: { assetId: r.asset, dz: r.dz, fit: r.fit !== false, model: r.model ?? '', colour: r.colour ?? '', ...(r.abs !== undefined ? { abs: r.abs } : {}),
      ...(r.buoyant === false ? { buoyant: false } : {}), ...(r.lights ? { lights: r.lights } : {}), ...(r.scripts ? { scripts: r.scripts } : {}), ...(r.ad ? { ad: r.ad } : {}), ...(r.waste ? { waste: r.waste } : {}), ...(r.mast ? { mast: r.mast } : {}), ...(r.trade ? { trade: r.trade } : {}), ...(r.boat ? { boat: r.boat } : {}) },
  });
}

/** placements held out of the game's drawing while the model editor draws their model in their place
 *  (src/editor/model/assetModel.ts); the world edits keep them as they are */
const held = new Set<string>();
export function holdAsset(id: string, on: boolean): void {
  if (on === held.has(id)) return;
  if (on) held.add(id); else held.delete(id);
  flush();
}

/** the placements to the game (once a frame at most) and into the world edits */
let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    host().worldEdits.set('assets', [...placements.values(), ...[...zones.values()].flat()]);
    // (and the pieces of the prefabs' copies: src/prefab)
    const list = (host().worldEdits.data.assets ?? []) as AssetPlace[];
    const drawn = held.size ? list.map((p) => (held.has(p.id) ? { ...p, hidden: true } : p)) : list;
    // (the boats' own first, so that a holed one is drawn with the program that cuts holes: src/render/shore/boats.ts)
    if (list.length || drawer) void drawerReady().then(async (a) => { await host().floods()?.set(drawn, hullHoles); await a.set(drawn); });
  });
}
/** the holes in the boats, each a row under its boat (src/editor/modules/hullHoles.tsx) */
let hullHoles: readonly HullHoleRec[] = [], holesDue = false;
export function setHullHoles(l: readonly HullHoleRec[]): void {
  hullHoles = l;
  if (holesDue) return;
  holesDue = true;
  queueMicrotask(() => { holesDue = false; if (!queued) void drawerReady().then(() => host().floods()?.set([...placements.values(), ...[...zones.values()].flat()].filter((p) => !held.has(p.id)), hullHoles)); });
}
/** where a ray meets this placed asset first */
export function pointOnAsset(ray: THREE.Ray, id: string): THREE.Vector3 | null {
  const h = drawer?.placementAt(ray);
  return h && h.id === id ? h.point : null;
}

/** the placements of world.json, as entities (with their group); the library gets the imported models */
export function seedAssets(): EntityBase[] {
  const d = host().worldEdits.data;
  registerAssetFiles(d.assetFiles ?? []);
  const out: EntityBase[] = [entity({ id: ASSETS, name: 'Placed assets', kind: 'group', data: { undeletable: true } })];
  placements.clear();
  zones.clear();
  for (const r of d.assets ?? []) {
    if (isPiece(r.id)) continue;
    // (a zone's placements are its row's)
    if (r.zone) { const l = zones.get(r.zone) ?? []; l.push(r); zones.set(r.zone, l); continue; }
    placements.set(r.id, r);
    out.push(assetEntity(r));
  }
  if (d.assets?.length) void drawerReady();
  return out;
}

/** the same rows, and nothing else done (others' changes: src/editor/live/room.ts) */
export function assetRows(): EntityBase[] {
  const d = host().worldEdits.data;
  registerAssetFiles(d.assetFiles ?? []);
  return [entity({ id: ASSETS, name: 'Placed assets', kind: 'group', data: { undeletable: true } }), ...(d.assets ?? []).filter((r) => !r.zone && !isPiece(r.id)).map((r) => assetEntity(r))];
}
/** kept in the world's order: written in another, the list itself would be a change */
export function assetsLaid(ids: string[]): void {
  const was = new Map(placements);
  placements.clear();
  for (const id of ids) { const r = was.get(id.slice(6)); if (r) { placements.set(r.id, r); was.delete(r.id); } }
  for (const r of was.values()) placements.set(r.id, r);
}

/** a library entry placed at a point (three.js coordinates): an arrangement becomes a group of its pieces, as Clay
 *  places it (one undo takes it back) */
export function placeLibraryAsset(id: string, point: readonly number[]): void {
  if (id.startsWith('prefab/')) { placeCopy(id.slice(7), point); return; }
  const def = assetStore.get(id);
  if (!def) return;
  const s = useEditor.getState();
  if (def.kind === 'group' && def.group) {
    const arr = groupById(def.group);
    if (!arr) return;
    const gid = nextId('group');
    const parent = entity({ id: gid, name: def.name, kind: 'group', parentId: ASSETS, position: [point[0], point[1], point[2]], data: { groupAsset: def.group } });
    const kids = resolveGroup(arr, hashString(gid)).map((m, i) => {
      const x = point[0] + m.position[0], z = point[2] + m.position[2];
      const e = assetEntity({ id: `${gid}_m${i}`, asset: m.assetId, x, y: -z, dz: 0, turn: m.rotationY, scale: [m.scale, m.scale, m.scale] }, gid);
      // (filed in the group: its numbers are the group's local ones; each piece stands on the ground where it is)
      return { ...e, position: [m.position[0], e.position[1] - point[1], m.position[2]] as [number, number, number] };
    });
    s.addEntities([parent, ...kids], [gid], `Add ${def.name}`);
    return;
  }
  const pid = nextId('asset');
  // (turned by its id, not at random: the same world opened twice is the same world)
  const turn = ((hashString(pid) % 3600) / 3600) * Math.PI * 2;
  // it stands where it was clicked: on the ground, or on the roof the click met (a thing that floats, at its waterline:
  // a click on the water is not a lift)
  const lift = point[1] - host().terrain.heightAt(point[0], -point[2]);
  const dz = lift > 0.05 && !floats(def.id) ? +lift.toFixed(2) : 0;
  const e = assetEntity({ id: pid, asset: def.id, x: point[0], y: -point[2], dz, turn, scale: [1, 1, 1] });
  // (a telecom mast on the ground comes with its fence: src/editor/mastFence.ts)
  s.addEntities([e, ...(dz === 0 && hasCompound(def.id) ? [mastFence(e.id, def.id, 1)] : [])], [e.id], `Add ${def.name}`);
}

/** a model exported from the city (src/editor/exportGlb.ts) placed back at the origin its file's name carries: its own
 *  units, its own origin at that height */
export function placeAtOrigin(id: string, o: { x: number; y: number; z: number }): void {
  const def = assetStore.get(id), pid = nextId('asset');
  const e = assetEntity({ id: pid, asset: id, x: o.x, y: o.y, dz: 0, turn: 0, scale: [1, 1, 1], fit: false, abs: o.z });
  useEditor.getState().addEntities([{ ...e, data: { ...e.data, fit: false } }], [e.id], `Add ${def?.name ?? 'model'} where it came from`);
}

/** the Place Asset tool's click: the armed asset, there */
export function placeArmedAsset(point: readonly number[]): void {
  placeLibraryAsset(useTools.getState().assetId, point);
}

/** a placeholder standing in for a hand-built model: the model's placement is the placeholder's (its module writes
 *  it into the world edits and moves the model) */
function linkModel(e: EntityBase, r: AssetPlace): void {
  const m = r.model;
  if (!m?.startsWith('landmark:')) return;
  const lm = useEditor.getState().entities[`lm:${m.slice(9)}`];
  if (!lm) return;
  const g = host().terrain.heightAt(r.x, r.y), sc = e.scale;
  const want: Partial<EntityBase> = { position: [r.x, g + r.dz, -r.y], rotation: [0, r.turn, 0], scale: [sc[0], sc[1], sc[2]], visible: !r.hidden };
  const same = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-3);
  const w = worldOf(lm);
  if (same([w.x, w.y, w.z, w.rotationY], [...want.position!, r.turn]) && same(lm.scale, want.scale!) && lm.visible === want.visible) return;
  queueMicrotask(() => useEditor.getState().updateEntity(lm.id, want));
}

export function applyAsset(e: EntityBase, prev: EntityBase | undefined): void {
  const r = recOf(e), base = baseOf(r), w = worldOf(e);
  // afloat, the Move gizmo's up arrow sets its height on the water: a move up or down alone is its lift
  if (prev && afloat(e) && prev.position[1] !== e.position[1] && prev.position[0] === e.position[0] && prev.position[2] === e.position[2]
    && Math.abs(w.y - (base + r.dz)) > 0.01) {
    r.dz = +(w.y - base).toFixed(2);
    const dz = r.dz;
    queueMicrotask(() => setData(e.id, 'dz', dz));
  }
  // its height: the ground under it, or the water it floats on, and its lift (a move on the ground leaves the height
  // where it was)
  const want = base + r.dz;
  if (Math.abs(w.y - want) > 0.01) queueMicrotask(() => {
    const cur = useEditor.getState().entities[e.id];
    if (cur) useEditor.getState().updateEntity(e.id, { position: [cur.position[0], cur.position[1] + want - w.y, cur.position[2]] });
  });
  linkModel(e, r);
  if (prev) refitFence(e, prev);
  const was = placements.get(r.id);
  if (was && JSON.stringify(was) === JSON.stringify(r)) return;
  placements.set(r.id, r);
  // (only its lights or its scripts: nothing of its model is built again)
  if (was && JSON.stringify({ ...was, lights: 0, scripts: 0 }) === JSON.stringify({ ...r, lights: 0, scripts: 0 })) {
    const d = host().worldEdits.data, i = d.assets?.findIndex((p) => p.id === r.id) ?? -1;
    if (i >= 0) d.assets![i] = r;
    const p = drawer?.placed.find((x) => x.id === r.id);
    if (p) { if (r.lights) p.lights = r.lights; else delete p.lights; }
    host().lights.derive();
    return;
  }
  // only moved (a slider dragged, the gizmo let go): its instances move now, the batches are built again once it rests
  if (drawer && was && was.asset === r.asset && was.model === r.model && !was.hidden === !r.hidden && was.fit === r.fit && was.colour === r.colour
    && JSON.stringify(was.ad) === JSON.stringify(r.ad) && JSON.stringify(was.waste) === JSON.stringify(r.waste) && JSON.stringify(was.mast) === JSON.stringify(r.mast)
    && JSON.stringify(was.trade) === JSON.stringify(r.trade) && JSON.stringify(was.boat) === JSON.stringify(r.boat)) {
    drawer.moveLive(r);
    host().lights.derive(r);
    clearTimeout(resting);
    resting = setTimeout(flush, 400);
  } else flush();
}
let resting: ReturnType<typeof setTimeout> | undefined;

export function removedAsset(e: EntityBase): void {
  if (teardown.on) return;
  placements.delete(pidOf(e));
  flush();
}

/** the gizmo drags: the placement moves on screen (its instances only), the release builds it again */
export function previewAsset(e: EntityBase, o: THREE.Object3D): void {
  if (!drawer) return;
  const r = { ...recOf(e), x: o.position.x, y: -o.position.z, turn: o.rotation.y, scale: [o.scale.x, o.scale.y, o.scale.z] as [number, number, number] };
  drawer.moveLive(r);
}

/** the placed asset a click hit: the first model the ray meets */
export function assetHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = drawer?.placementAt(probe.ray);
  if (!h) return null;
  // (behind a building or a hill: the surface the pointer is on is nearer)
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  return { entityId: rowHit(`asset:${h.id}`, h.id), kind: 'asset', subject: null, specificity: MENU_HIT.BODY + 2, distance: h.distance };
}

/** the right-click on a placed asset with a custom model (the hand-built model it stands in for, the library model it
 *  stands in for or is): open that model in Blender. Kit and procedural models are made in code: nothing to open. */
export function assetMenu(ctx: MenuContext): MenuSection[] | null {
  const e = ctx.hit?.kind === 'asset' ? useEditor.getState().entities[ctx.hit.entityId] : undefined;
  if (!e || !isAsset(e)) return null;
  const r = recOf(e), d = e.data;
  const model = String(d.model ?? '');
  let target: BlenderTarget | string, name = e.name;
  if (model.startsWith('landmark:')) {
    const l = LANDMARKS.find((x) => x.id === model.slice(9));
    if (!l) return null;
    target = { landmark: l.id }; name = l.name.split(':')[0];
  } else {
    const def = assetStore.get(model || r.asset);
    if (def?.kind !== 'gltf' || !def.url) return null;
    target = def.url.startsWith('blob:') ? 'Imported for this session only: there is no file to open' : { url: def.url };
    name = def.name;
    // (its model in the model editor: where it stands, or alone; src/editor/model/assetModel.ts)
    if (!def.url.startsWith('blob:') && /\.glb(\?|$)/i.test(def.url)) {
      const edit = (where: 'world' | 'window') => () => void import('../model/assetModel').then((m) => m.openAssetModel(def.id, where, where === 'world' ? e.id : undefined));
      return [{ id: 'asset-model', items: [
        { kind: MENU_ITEM.ACTION, id: 'asset-model-here', label: `Edit ${name} in the game`, icon: 'model.world', run: edit('world') },
        { kind: MENU_ITEM.ACTION, id: 'asset-model-alone', label: `Edit ${name} alone`, icon: 'model.window', run: edit('window') },
        blenderItem(target, name),
      ] }];
    }
  }
  return [{ id: 'asset-blender', items: [blenderItem(target, name)] }];
}

export function assetBounds(e: EntityBase, out: THREE.Box3): boolean {
  const r = recOf(e);
  if (r.model?.startsWith('landmark:')) {
    const lm = useEditor.getState().entities[`lm:${r.model.slice(9)}`];
    if (lm && moduleOf(lm)?.bounds?.(lm, out)) return true;
  }
  if (drawer?.boxNow(r, out)) return true;
  const g = baseOf(r) + r.dz;
  out.set(new THREE.Vector3(r.x - 1, g, -r.y - 1), new THREE.Vector3(r.x + 1, g + 2, -r.y + 1));
  return true;
}

piecer('assets', { is: isAsset, rec: recOf, row: (r: AssetPlace) => assetEntity(r), key: (id) => `asset:${id}`, relay: flush,
  drag: (l) => drawer?.moveAll(l as unknown as AssetPlace[]) });
/** where a piece that is no row stands, as it is drawn (a copy's outline) */
export const pieceBox = (r: AssetPlace, out: THREE.Box3): boolean => drawer?.boxNow(r, out) ?? false;

export function saveAssets(): void {
  const list = [...placements.values()];
  host().worldEdits.set('assets', list);
}

// ------------------------------------------------------------------ panel and properties

function useAssets(): readonly AssetDef[] {
  return useSyncExternalStore(assetStore.subscribe, assetStore.list, assetStore.list);
}

/** the line icon of a category (no emoji: docs/editor/08-visual-style.md) */
/** the icon of a thing with no picture yet: by what it is called, then by its category */
const NAMED: [RegExp, string][] = [
  [/umbrella|parasol/, 'g:parasol'], [/canoe|boat|dugout|paddle|jet ski/, 'g:boat'], [/fish|mackerel|sardinella|catch|rod/, 'g:fish'], [/chair|stool/, 'g:chair'], [/bench|table/, 'g:bench'],
  [/bin|refuse|skip/, 'g:bin'], [/air conditioner/, 'g:fan'], [/polytank|water tower|silo/, 'g:tank'], [/generator/, 'powerline'], [/mast|antenna|tower|pole \(/, 'g:mast'], [/billboard|lightbox/, 'g:board'],
  [/sign/, 'g:sign'], [/lamp/, 'place.streetlight'], [/canopy|tent|shed|tarpaulin/, 'g:tent'], [/crate|pallet|barrel|box/, 'g:crate'], [/rock|boulder|driftwood|log|stump/, 'g:rock'],
  [/beer|drink|bottle|glass|spirit|bitter|cooler|water|cup|mug|can|wine/, 'g:drink'], [/food|kitchen|waakye|kenkey|grill|noodle|fruit|yam|corn|chop/, 'g:food'], [/container|kiosk|shop|booth|store/, 'g:shop'], [/fence|barrier|windbreak|bollard|post/, 'g:fence'],
];
const SHAPES: Record<string, string> = { Nature: 'plant', Beach: 'g:parasol', Buildings: 'building', Groups: 'group', Props: 'g:crate', 'Accra trade': 'g:shop', 'Accra events': 'g:tent',
  'Accra utilities': 'powerline', 'Accra signs': 'g:sign', 'Accra coast': 'g:boat', 'Accra adverts': 'g:board', 'Accra markets': 'g:market', 'Accra telecom masts': 'g:mast' };
const shapeOf = (d: AssetDef): string => (d.kind === 'group' ? 'group' : NAMED.find(([r]) => r.test(d.name.toLowerCase()))?.[1] ?? SHAPES[d.category] ?? 'place.asset');

/** the library as the Assets window lists it (src/editor/frame/Browser.tsx) */
export function useLibraryItems(): BrowseItem[] {
  const all = useAssets(), armed = useTools((s) => s.assetId), tool = useEditor((s) => s.activeTool);
  return useMemo(() => all.map((d): BrowseItem => {
    const pieces = d.kind === 'group' && d.group ? groupById(d.group)?.members.length : undefined;
    return {
      id: `asset:${d.id}`, name: d.name, cat: d.category, icon: shapeOf(d), words: d.tags.join(' '), on: tool === 'place.asset' && armed === d.id,
      note: [pieces !== undefined && `${pieces} pieces, each its own row in Scene entities`, d.sizeBytes && formatBytes(d.sizeBytes), d.ephemeral && 'for this session only: import it again after a reload'].filter(Boolean).join('. '),
      place: () => { useTools.getState().set({ assetId: d.id }); return armTool('place.asset', 'Place Asset'); },
    };
  }), [all, armed, tool]);
}

/** Import, and the models made here: the buttons at the Assets window's head. `done` is told what came in, to show it */
export function LibraryActs({ done }: { done: (id: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null), accepts = useAccepts();
  const onImport = async (files: FileList | null) => {
    if (!files) return;
    let last = '';
    for (const f of Array.from(files)) {
      try {
        if (await takeFile(f)) continue;
        const id = await bringIn(f), o = exportOrigin(f.name);
        // (a piece of the city exported from here, and back: it stands where it came from)
        if (o) placeAtOrigin(id, o); else last = id;
      } catch (e) { useEditor.getState().setStatus(`${f.name} not imported: ${(e as Error).message}`); }
    }
    if (last) { useTools.getState().set({ assetId: last }); armTool('place.asset', 'Place Asset'); done(`asset:${last}`); }
  };
  const model = (run: (m: typeof import('../model/assetModel')) => void) => () => void import('../model/assetModel').then(run);
  const more = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    menuAt([{ id: 'models', items: [
      { kind: MENU_ITEM.ACTION, id: 'new', label: 'New model', icon: 'plus', run: model((m) => m.newModel('window')) },
      { kind: MENU_ITEM.ACTION, id: 'new-here', label: 'New model in the game', icon: 'model.world', run: model((m) => m.newModel('world')) },
      { kind: MENU_ITEM.ACTION, id: 'open', label: 'Open a .glb to edit…', icon: 'fr.open', run: model((m) => m.openModelFile('window')) },
    ] }], { x: r.left, y: r.bottom + 6 });
  };
  return (
    <>
      <input ref={fileRef} type="file" accept={accepts} multiple hidden onChange={(e) => { void onImport(e.target.files); e.target.value = ''; }} />
      <button type="button" className="fr-bt" title="A .glb or .gltf of your own, into the library" onClick={() => fileRef.current?.click()}>Import…</button>
      <button type="button" className="fr-bt" aria-haspopup="menu" onClick={more}>Model…</button>
    </>
  );
}
