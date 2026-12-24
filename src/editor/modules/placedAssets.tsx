// Assets placed in the editor: Clay's asset browser (its procedural props and arrangements, the models dropped into its
// folder, models imported here), drawn by the game instanced (src/render/placedAssets.ts). Arm a card (or drag it into
// the view) and click the ground; move, turn and stretch it with the gizmo, lift it and swap its model in Properties.
// An arrangement places as a group of assets, each its own row, as Clay places it. A placed asset can be a placeholder:
// standing in for a hand-built model (the model stands, turns and scales with it, and the placeholder is not drawn) or
// for a custom model of the library (drawn in its place). Saved in world.json `assets`; the imported models in
// public/edits/assets (`assetFiles`); "Placed assets" in Layers holds them all.
import * as THREE from 'three';
import { useMemo, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import { MENU_HIT, MENU_ITEM, type MenuContext, type MenuHitCandidate, type MenuProbe, type MenuSection } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn } from '@sculptor/ui/controls';
import { hashString } from '@sculptor/math/prng';
import { assetStore, filterAssets, iconForCategory, type AssetDef } from '@sculptor/modules/assets/assetRegistry';
import { ASSET_GROUPS, groupById, resolveGroup, type AssetGroupDef } from '@sculptor/modules/assets/assetGroups';
import { formatBytes, parseAssetPath } from '@sculptor/modules/assets/assetPath';
import { entity, moduleOf, shown, teardown, worldOf } from '../accra';
import { blenderItem, type BlenderTarget } from '../blender';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { armTool } from '../toolAvailability';
import { Note, setData } from '../ui/props';
import { hasCompound, mastFence, refitFence } from '../mastFence';
import type { AssetFile, AssetPlace } from '../../data/worldEdits';
import type { HullHoleRec } from '../../shore/boats';
import { drawnAsset, importedDef, registerAssetFiles, type PlacedAssets } from '../../render/placedAssets';
import { floatDraft } from '../../render/assetGeo';
import { exportOrigin } from '../exportGlb';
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
export const canFloat = (e: EntityBase): boolean => floatDraft(String(e.data.assetId)) !== null;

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
      ...(r.buoyant === false ? { buoyant: false } : {}), ...(r.ad ? { ad: r.ad } : {}), ...(r.waste ? { waste: r.waste } : {}), ...(r.mast ? { mast: r.mast } : {}), ...(r.trade ? { trade: r.trade } : {}), ...(r.boat ? { boat: r.boat } : {}) },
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
    const list = [...placements.values(), ...[...zones.values()].flat()];
    const d = host().worldEdits.data;
    if (list.length) d.assets = list; else delete d.assets;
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
    // (a zone's placements are its row's)
    if (r.zone) { const l = zones.get(r.zone) ?? []; l.push(r); zones.set(r.zone, l); continue; }
    placements.set(r.id, r);
    out.push(assetEntity(r));
  }
  if (placements.size || zones.size) void drawerReady();
  return out;
}

/** a library entry placed at a point (three.js coordinates): an arrangement becomes a group of its pieces, as Clay
 *  places it (one undo takes it back) */
export function placeLibraryAsset(id: string, point: readonly number[]): void {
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
  const dz = lift > 0.05 && floatDraft(def.id) === null ? +lift.toFixed(2) : 0;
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
  // only moved (a slider dragged, the gizmo let go): its instances move now, the batches are built again once it rests
  if (drawer && was && was.asset === r.asset && was.model === r.model && !was.hidden === !r.hidden && was.fit === r.fit && was.colour === r.colour
    && JSON.stringify(was.ad) === JSON.stringify(r.ad) && JSON.stringify(was.waste) === JSON.stringify(r.waste) && JSON.stringify(was.mast) === JSON.stringify(r.mast)
    && JSON.stringify(was.trade) === JSON.stringify(r.trade) && JSON.stringify(was.boat) === JSON.stringify(r.boat)) {
    drawer.moveLive(r);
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
  return { entityId: `asset:${h.id}`, kind: 'asset', subject: null, specificity: MENU_HIT.BODY + 2, distance: h.distance };
}

/** the right-click on a placed asset with a custom model (the hand-built model it stands in for, the library model it
 *  stands in for or is): open that model in Blender. Kit and procedural models are made in code: nothing to open. */
export function assetMenu(ctx: MenuContext): MenuSection[] | null {
  const e = ctx.hit?.kind === 'asset' ? useEditor.getState().entities[ctx.hit.entityId] : undefined;
  if (!e) return null;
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

export function saveAssets(): void {
  const d = host().worldEdits.data, list = [...placements.values()];
  if (list.length) d.assets = list; else delete d.assets;
}

// ------------------------------------------------------------------ importing models

/** a model file into the library: kept with the world (public/edits/assets, through the dev server) where it can be,
 *  else for this session only (Clay's import: an object URL) */
export async function importModel(file: File): Promise<string> {
  const parsed = parseAssetPath(`imported/${file.name}`);
  try {
    const r = await fetch(`/__asset?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
    if (!r.ok) throw new Error(await r.text());
    const { file: saved, bytes } = (await r.json()) as { file: string; bytes: number };
    const f: AssetFile = { id: parsed.id, name: parsed.name, file: saved, bytes };
    const d = host().worldEdits.data;
    d.assetFiles = [...(d.assetFiles ?? []).filter((x) => x.id !== f.id), f];
    assetStore.add(importedDef(f));
    return f.id;
  } catch {
    assetStore.add({ id: parsed.id, name: parsed.name, category: 'Imported', icon: '📥', kind: 'gltf', tags: [...parsed.tags, 'imported'],
      url: URL.createObjectURL(file), sizeBytes: file.size, ephemeral: true });
    return parsed.id;
  }
}

// ------------------------------------------------------------------ panel and properties

function useAssets(): readonly AssetDef[] {
  return useSyncExternalStore(assetStore.subscribe, assetStore.list, assetStore.list);
}

function LibraryCard({ def, on }: { def: AssetDef; on: boolean }) {
  const pieces = def.kind === 'group' && def.group ? groupById(def.group)?.members.length : undefined;
  const size = def.sizeBytes ? formatBytes(def.sizeBytes) : '';
  const arm = () => { useTools.getState().set({ assetId: def.id }); armTool('place.asset', 'Place Asset'); };
  return (
    <button type="button" className={`asset-card ${def.kind === 'group' ? 'asset-card-group' : ''} ${on ? 'on' : ''}`} draggable
      title={`${def.name}${def.ephemeral ? ' — session only, re-import after a reload' : ''} · click to arm, then click the ground; or drag into the view${def.kind === 'gltf' && def.url && !def.ephemeral ? ' · double-click to edit it in the model editor' : ''}`}
      onDragStart={(e: DragEvent) => { e.dataTransfer.setData('text/plain', `asset:${def.id}`); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={arm}
      onDoubleClick={() => { if (def.kind === 'gltf' && def.url && !def.ephemeral) void import('../model/assetModel').then((m) => m.openAssetModel(def.id, 'window')); }}>
      <span className="asset-icon">{def.icon}</span>
      <span className="asset-name">{def.name}</span>
      {pieces !== undefined && <span className="asset-badge">{pieces} pieces</span>}
      {size && <span className="asset-badge">{size}</span>}
      {def.ephemeral && <span className="asset-badge asset-badge-warn">session</span>}
    </button>
  );
}

/** Clay's asset library: search, shelves, cards; Import adds a model of your own */
export function AssetLibrary() {
  const all = useAssets();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');
  const tool = useEditor((s) => s.activeTool);
  const armed = useTools((s) => s.assetId);
  const fileRef = useRef<HTMLInputElement>(null);
  const cats = useMemo(() => ['All', ...new Set(all.map((a) => a.category))], [all]);
  const filtered = useMemo(() => filterAssets(all, cat, query), [all, cat, query]);
  const n = useEditor((s) => Object.values(s.entities).filter(isAsset).length);
  const onImport = async (files: FileList | null) => {
    if (!files) return;
    let last = '';
    for (const f of Array.from(files)) {
      const id = await importModel(f), o = exportOrigin(f.name);
      // (a piece of the city exported from here, and back: it stands where it came from)
      if (o) placeAtOrigin(id, o); else last = id;
    }
    setCat('Imported');
    if (last) { useTools.getState().set({ assetId: last }); armTool('place.asset', 'Place Asset'); }
  };
  return (
    <>
      <input className="asset-search" placeholder="Search assets…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="asset-cats">
        {cats.map((c) => (
          <button key={c} type="button" className={`asset-cat ${cat === c ? 'asset-cat-active' : ''}`} onClick={() => setCat(c)}>
            {c === 'All' ? 'All' : `${iconForCategory(c)} ${c}`}
          </button>
        ))}
      </div>
      <div className="asset-grid">
        {filtered.map((a) => <LibraryCard key={a.id} def={a} on={tool === 'place.asset' && armed === a.id} />)}
      </div>
      {filtered.length === 0 && <Note>Nothing matches “{query}”.</Note>}
      <Note>{filtered.length} of {all.length} · {n} placed · a group card places a whole arrangement, each piece its own row. Models dropped into src/editor/vendor/sculptor/model-assets/&lt;Category&gt;/ join the library on the next build.</Note>
      <input ref={fileRef} type="file" accept=".glb,.gltf" multiple hidden onChange={(e) => void onImport(e.target.files)} />
      <Btn onClick={() => fileRef.current?.click()}>⤒ Import GLTF / GLB</Btn>
      {/* (the model editor: a new model, or a file opened and edited before it joins the library) */}
      <div className="asset-model-btns" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
        <Btn onClick={() => void import('../model/assetModel').then((m) => m.newModel('window'))}>New model</Btn>
        <Btn onClick={() => void import('../model/assetModel').then((m) => m.newModel('world'))}>New model in the game</Btn>
        <Btn onClick={() => void import('../model/assetModel').then((m) => m.openModelFile('window'))}>Open a .glb to edit…</Btn>
      </div>
    </>
  );
}

