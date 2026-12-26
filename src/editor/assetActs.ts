// What can be done with an asset from the preview of the Assets window, besides putting its tool in hand (Kobina, 26 Dec
// 2026: "the preview pane should have action buttons for useful actions"): set it down where the view looks, find those
// already placed, put it in place of what is picked, open its model.
import type { EntityBase } from '@sculptor/core/types';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { useEditor } from '@sculptor/state/store';
import { flyToEntities } from './actions';
import type { Act } from './frame/browse';
import { closeModal, placedNow } from './frame/prefs';
import { assetEntity, isAsset, recOf } from './modules/placedAssets';
import { isPlaced } from './modules/placedBuildings';
import { viewPoint } from './pick';
import { toolBlocked } from './toolAvailability';

const TOOL: Record<string, string> = { asset: 'place.asset', building: 'place.building', plant: 'place.plant', footbridge: 'place.structure' };

/** whether a row of Entities is one of these: placed by hand, not the city's own */
function isOne(e: EntityBase, kind: string, arg: string): boolean {
  switch (kind) {
    case 'asset': return isAsset(e) ? e.data.assetId === arg : e.kind === 'group' && !!e.data.groupAsset && `group/${String(e.data.groupAsset)}` === arg;
    case 'building': return isPlaced(e) && e.data.category === arg;
    case 'plant': return e.kind === 'plant' && e.parentId === 'g:placed-plants' && e.data.sp === Number(arg);
    case 'footbridge': return e.data.type === 'footbridge' && !!e.data.site && e.data.style === arg;
    default: return false;
  }
}

/** the buttons for an item of the window (`id`: what a drag into the view carries), as things stand now */
export function assetActs(id: string, name: string, place: (id: string, at: readonly number[]) => void): Act[] {
  const s = useEditor.getState(), cut = id.indexOf(':'), kind = id.slice(0, cut), arg = id.slice(cut + 1);
  if (!TOOL[kind]) return [];
  const all = Object.values(s.entities), here = all.filter((e) => isOne(e, kind, arg)).map((e) => e.id);
  const def = kind === 'asset' ? assetStore.get(arg) : undefined;
  const acts: Act[] = [
    { label: 'Put it where the view looks', icon: 'fr.frame', title: 'On the ground in the middle of the view, picked and ready to move', off: toolBlocked(TOOL[kind]),
      run: () => { place(id, viewPoint()); placedNow(id); closeModal(); } },
    { label: here.length ? `Show the ${here.length === 1 ? 'one' : here.length} placed` : 'None placed yet', icon: 'fly', title: 'Pick them and fly there', off: !here.length && `No ${name} has been placed in the city`,
      run: () => { useEditor.getState().select(here); flyToEntities(here); closeModal(); } },
  ];
  if (kind === 'asset' && def?.kind !== 'group') {
    const old = s.selectedIds.map((i) => s.entities[i]).filter((e): e is EntityBase => !!e && isAsset(e) && e.data.assetId !== arg);
    acts.push({ label: old.length > 1 ? `Swap the ${old.length} picked for this` : 'Swap the picked one for this', icon: 'fr.swap', title: 'It takes their places, turns and sizes; one undo takes it back',
      off: !old.length && 'Pick a placed asset in the city first', run: () => { swap(old.map((e) => e.id), arg); placedNow(id); closeModal(); } });
  }
  if (def?.kind === 'gltf' && def.url && !def.ephemeral) {
    const url = def.url;
    acts.push({ label: 'Edit its model', icon: 'fr.open', run: () => void import('./model/assetModel').then((m) => m.openAssetModel(arg, 'window')) },
      { label: 'Open in Blender', icon: 'load', off: !import.meta.env.DEV && 'Needs the dev server, which starts Blender', run: () => void import('./blender').then((m) => m.openInBlender({ url }, name)) });
  }
  return acts;
}

/** these placed assets become another of the library's, where they stand */
export function swap(ids: readonly string[], asset: string): void {
  const s = useEditor.getState(), to = assetStore.get(asset);
  if (!to) return;
  s.pushHistory(`Swap for ${to.name}`);
  for (const id of ids) {
    const e = useEditor.getState().entities[id];
    if (!e) continue;
    // (what was set of the old one's own, its goods, its pictures, its paint, goes with it)
    const { id: rid, x, y, dz, turn, scale, hidden } = recOf(e), was = assetStore.get(String(e.data.assetId));
    s.updateEntity(id, { data: assetEntity({ id: rid, asset, x, y, dz, turn, scale, ...(hidden ? { hidden } : {}) }).data, ...(e.name === was?.name ? { name: to.name } : {}) });
  }
}
