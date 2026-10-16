// Assets placed in the editor: Clay's asset browser (its procedural props and arrangements, the models dropped into its
// folder, models imported here), drawn by the game instanced (src/render/placedAssets.ts). Arm a card (or drag it into
// the view) and click the ground; move, turn and stretch it with the gizmo, lift it and swap its model in Properties.
// An arrangement places as a group of assets, each its own row, as Clay places it. A placed asset can be a placeholder:
// standing in for a hand-built model (the model stands, turns and scales with it, and the placeholder is not drawn) or
// for a custom model of the library (drawn in its place). Saved in world.json `assets`; the imported models in
// public/edits/assets (`assetFiles`); "Placed assets" in Layers holds them all.
import * as THREE from 'three';
import { useMemo, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import { MENU_HIT, type MenuContext, type MenuHitCandidate, type MenuProbe, type MenuSection } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Color, Section, Select, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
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
import { setData, setDataStep, Note, Row } from '../ui/props';
import type { AssetFile, AssetPlace } from '../../data/worldEdits';
import { drawnAsset, importedDef, registerAssetFiles, type PlacedAssets } from '../../render/placedAssets';
import { exportOrigin } from '../exportGlb';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { KIT_DEFS, isKit } from '../../render/kit/models';

// the props kit's Accra models, in the library with Clay's own, and arrangements of them as Clay's groups are (one
// card, a group of pieces)
const ACCRA_GROUPS: AssetGroupDef[] = [
  { id: 'accra-roadside', name: 'Roadside trade', icon: '🏪', description: 'A container shop, kiosks, a table-top seller under an umbrella, chairs and a bin', members: [
    { assetId: 'accra/container-shop#4', count: [1, 1], radius: [0, 2] },
    { assetId: 'accra/kiosk#7', count: [1, 2], radius: [7, 10], spacing: 4 },
    { assetId: 'accra/table-stall', count: [1, 2], radius: [6, 11], spacing: 4 },
    { assetId: 'accra/monobloc', count: [2, 4], radius: [4, 8], spacing: 1.2 },
    { assetId: 'accra/wheelie-bin', count: [1, 1], radius: [5, 9] },
  ] },
  { id: 'accra-beach', name: 'Fishing beach', icon: '🛶', description: 'Canoes drawn up on the sand, their nets, fish smokers behind them', members: [
    { assetId: 'accra/canoe#18', count: [1, 2], radius: [6, 16], arc: [0.15, 0.35], spacing: 4 },
    { assetId: 'accra/canoe#19', count: [1, 2], radius: [6, 16], arc: [0.15, 0.35], spacing: 4 },
    { assetId: 'accra/canoe#21', count: [1, 1], radius: [6, 16], arc: [0.15, 0.35], spacing: 4 },
    { assetId: 'accra/fish-smoker', count: [2, 3], radius: [8, 14], arc: [0.6, 0.9], spacing: 4 },
    { assetId: 'accra/umbrella#0', count: [1, 2], radius: [4, 10], spacing: 4 },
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
const drawerReady = (): Promise<PlacedAssets> => host().placedAssets().then((d) => (drawer = d));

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
  if (d.model) r.model = String(d.model);
  if (d.colour) r.colour = String(d.colour);
  if (!shown(e)) r.hidden = true;
  return r;
}

/** an asset's entity (filed under `parentId`: its position is then the world's, which the caller makes local) */
function assetEntity(r: AssetPlace, parentId: string = ASSETS): EntityBase {
  const g = r.abs ?? host().terrain.heightAt(r.x, r.y);
  return entity({
    id: `asset:${r.id}`, name: r.name ?? assetStore.get(r.asset)?.name ?? r.asset, kind: 'asset', parentId,
    position: [r.x, g + r.dz, -r.y], rotation: [0, r.turn, 0], scale: [r.scale[0], r.scale[1], r.scale[2]], visible: !r.hidden,
    data: { assetId: r.asset, dz: r.dz, fit: r.fit !== false, model: r.model ?? '', colour: r.colour ?? '', ...(r.abs !== undefined ? { abs: r.abs } : {}) },
  });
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
    if (list.length || drawer) void drawerReady().then((a) => a.set(list));
  });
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
  // it stands where it was clicked: on the ground, or on the roof the click met
  const lift = point[1] - host().terrain.heightAt(point[0], -point[2]);
  const dz = lift > 0.05 ? +lift.toFixed(2) : 0;
  s.addEntities([assetEntity({ id: pid, asset: def.id, x: point[0], y: -point[2], dz, turn, scale: [1, 1, 1] })], [`asset:${pid}`], `Add ${def.name}`);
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

export function applyAsset(e: EntityBase, _prev: EntityBase | undefined): void {
  const r = recOf(e);
  // its height: the ground under it and its lift (a move on the ground leaves the height where it was)
  const want = (r.abs ?? host().terrain.heightAt(r.x, r.y)) + r.dz, w = worldOf(e);
  if (Math.abs(w.y - want) > 0.01) queueMicrotask(() => {
    const cur = useEditor.getState().entities[e.id];
    if (cur) useEditor.getState().updateEntity(e.id, { position: [cur.position[0], cur.position[1] + want - w.y, cur.position[2]] });
  });
  linkModel(e, r);
  const was = placements.get(r.id);
  if (was && JSON.stringify(was) === JSON.stringify(r)) return;
  placements.set(r.id, r);
  // only moved (a slider dragged, the gizmo let go): its instances move now, the batches are built again once it rests
  if (drawer && was && was.asset === r.asset && was.model === r.model && !was.hidden === !r.hidden && was.fit === r.fit && was.colour === r.colour) {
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
  const g = (r.abs ?? host().terrain.heightAt(r.x, r.y)) + r.dz;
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
      title={`${def.name}${def.ephemeral ? ' — session only, re-import after a reload' : ''} · click to arm, then click the ground; or drag into the view`}
      onDragStart={(e: DragEvent) => { e.dataTransfer.setData('text/plain', `asset:${def.id}`); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={arm}>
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
    </>
  );
}

export function AssetProps({ entity: e }: { entity: EntityBase }) {
  const all = useAssets();
  const d = e.data, r = recOf(e), def = assetStore.get(r.asset);
  const models = useMemo(() => all.filter((a) => a.kind !== 'group').map((a) => ({ value: a.id, label: `${a.category}: ${a.name}` })), [all]);
  const stands = useMemo(() => [
    { value: '', label: 'nothing: it is the model' },
    ...LANDMARKS.map((l) => ({ value: `landmark:${l.id}`, label: `Hand-built: ${l.name.split(':')[0]}` })),
    ...all.filter((a) => a.kind === 'gltf' && a.id !== r.asset).map((a) => ({ value: a.id, label: `${a.category}: ${a.name}` })),
  ], [all, r.asset]);
  return (
    <>
      <Section title="Placed asset">
        <Row label="Model">{def ? `${def.icon} ${def.name}` : r.asset}{def?.ephemeral ? ' (session only)' : ''}</Row>
        <Select label="Swap model" value={r.asset} options={models}
          onChange={(v) => { const st = useEditor.getState(); st.pushHistory('Swap model'); st.updateEntity(e.id, { name: assetStore.get(v)?.name ?? e.name, data: { ...d, assetId: v } }); }} />
        <HistorySlider label="Scale" history="Scale" value={e.scale[0]} min={0.05} max={20} step={0.05}
          onChange={(v) => useEditor.getState().updateEntity(e.id, { scale: [v, v, v] })} />
        <HistorySlider label="Lift (m)" history="Lift" value={Number(d.dz ?? 0)} min={-20} max={120} step={0.1} onChange={(v) => setData(e.id, 'dz', v)} />
        {def?.kind === 'gltf' && <Toggle label="Fit to world scale" value={d.fit !== false} onChange={(v) => setDataStep(e.id, 'fit', v, 'Fit')} />}
        {(isKit(r.asset) || def?.kind === 'procedural') && (
          <>
            <Color label="Paint" value={String(d.colour || '#ffffff')} onChange={(v) => setDataStep(e.id, 'colour', v, 'Paint')} />
            {d.colour ? <Btn onClick={() => setDataStep(e.id, 'colour', '', 'Paint')}>Its own paint</Btn> : null}
          </>
        )}
      </Section>
      <Section title="Stands in for">
        <Select label="Custom model" value={String(d.model ?? '')} options={stands} onChange={(v) => {
          // (linked, the model is taken at its own size: a hand-built one at the scale it has now, a library one at 1;
          // from then on the placeholder's stretch is the model's)
          const st = useEditor.getState(), lm = v.startsWith('landmark:') ? st.entities[`lm:${v.slice(9)}`] : undefined;
          const scale: [number, number, number] = lm ? [lm.scale[0], lm.scale[1], lm.scale[2]] : v ? [1, 1, 1] : [e.scale[0], e.scale[1], e.scale[2]];
          st.pushHistory('Stands in for');
          st.updateEntity(e.id, { scale, data: { ...d, model: v } });
        }} />
      </Section>
      <Note>Move (M) and Turn (R) place it on the ground; Stretch (S) scales it along its own axes. As a placeholder, a hand-built model stands, turns and scales with it (written into the model's own row, which saves it) and the placeholder is not drawn; a custom model of the library is drawn where it is.</Note>
      <div className="btn-row">
        <Btn onClick={() => useEditor.getState().duplicateEntities([e.id])}>Duplicate</Btn>
      </div>
    </>
  );
}
