// What can be done with an asset from the foot of the Assets window, besides Place, each there only where it can be used:
// put it in place of what is picked in the city, open its model. (Setting it down where the view looks and finding those
// placed were here for a day; Kobina, 26 Dec 2026: "they're useless".)
import type { EntityBase } from '@sculptor/core/types';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { useEditor } from '@sculptor/state/store';
import type { Act } from './frame/browse';
import { closeModal, placedNow } from './frame/prefs';
import { assetEntity, isAsset, recOf } from './modules/placedAssets';
import { SERVED } from '../core/served';

/** the buttons for an item of the window (`id`: what a drag into the view carries), as things stand now */
export function assetActs(id: string, name: string): Act[] {
  const s = useEditor.getState(), cut = id.indexOf(':'), kind = id.slice(0, cut), arg = id.slice(cut + 1);
  const def = kind === 'asset' ? assetStore.get(arg) : undefined;
  const acts: Act[] = [];
  if (kind === 'asset' && def?.kind !== 'group') {
    const old = s.selectedIds.map((i) => s.entities[i]).filter((e): e is EntityBase => !!e && isAsset(e) && e.data.assetId !== arg);
    if (old.length) acts.push({ label: old.length > 1 ? `Swap the ${old.length} picked for this` : 'Swap the picked one for this', icon: 'fr.swap', title: 'It takes their places, turns and sizes; one undo takes it back',
      run: () => { swap(old.map((e) => e.id), arg); placedNow(id); closeModal(); } });
  }
  if (def?.kind === 'gltf' && def.url && !def.ephemeral) {
    const url = def.url;
    acts.push({ label: 'Edit its model', icon: 'fr.open', run: () => void import('./model/assetModel').then((m) => m.openAssetModel(arg, 'window')) },
      { label: 'Open in Blender', icon: 'load', off: !SERVED && 'Needs the dev server, which starts Blender', run: () => void import('./blender').then((m) => m.openInBlender({ url }, name)) });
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
