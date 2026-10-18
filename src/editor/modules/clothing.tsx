// The Clothing row (under Street life in Layers): the colours everyone's clothes are dyed from and the street's
// outfits (how common, prints, the beach's share, the Sketchfab dress's skirt length: src/npc/clothing.ts), as the people
// library's Clothing tab (src/editor/ui/PeopleLibrary.tsx) has changed them. Its record holds a palette by p_<name> (hex
// colours, comma-separated), an outfit's [how common, prints] by o_<variant>, `beach` and `skirt`, those changed only;
// a change goes to the simulation for the people it dresses from then on (the skirt at once), an undo takes it back, and
// Save writes them to the world edits' settings.clothing, read when the game starts (main.ts).
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { BEACH_DEFAULT, OUTFITS, PALETTES, SKIRT_DEFAULT, outfitKey, paletteKey, parsePalette, setOutfits, setPalette, type OutfitParams } from '../../npc/clothing';
import type { SettingValue } from '../../data/worldEdits';
import { button, custom, note, type Items } from '../ui/panel/items';
import { OutfitCards, openClothing, refreshPictures } from '../ui/PeopleLibrary';

export const CLOTHING = 'clothing';
const META = new Set(['undeletable', 'icon']);

/** what was last sent, so an unrelated change does not send every palette again */
const sent = new Map<string, string>();

function show(e: EntityBase): void {
  PALETTES.forEach((_, k) => {
    const v = String(e.data[paletteKey(k)] ?? '');
    if (sent.get(paletteKey(k)) !== v) { sent.set(paletteKey(k), v); setPalette(k, parsePalette(e.data[paletteKey(k)] as SettingValue | undefined, k)); }
  });
  const map = new Map<string, OutfitParams>();
  for (const o of OUTFITS) {
    const a = e.data[outfitKey(o.name)];
    if (Array.isArray(a)) map.set(o.name, { weight: Number(a[0] ?? 1), print: Number(a[1] ?? 1) });
  }
  setOutfits(map, Number(e.data.beach ?? BEACH_DEFAULT), Number(e.data.skirt ?? SKIRT_DEFAULT));
  refreshPictures();
}

function pane(): Items {
  return [
    note('The street\'s outfits (the Sketchfab people\'s and those of the people built here): how common each is, its prints, and the colours everyone\'s clothes are dyed from. Click one to edit it.', { inline: true }),
    custom('clothing', () => <OutfitCards />),
    button('Open the people library', () => openClothing(8), { title: 'The outfits in a window of their own, with a large picture to turn' }),
  ];
}

export function clothingModule(): AccraModule {
  return {
    id: CLOTHING, title: 'Clothing', kind: 'streetlife',
    seed() {
      const saved = host().worldEdits.data.settings[CLOTHING] ?? {};
      return [entity({ id: CLOTHING, name: 'Clothing', kind: 'streetlife', parentId: 'life', data: { ...saved, undeletable: true, icon: 'face' } })];
    },
    apply: (e) => show(e),
    removed() { /* undeletable */ },
    save() {
      const e = useEditor.getState().entities[CLOTHING];
      if (!e) return;
      const out: Record<string, SettingValue> = {};
      for (const [k, v] of Object.entries(e.data)) if (!META.has(k)) out[k] = v as SettingValue;
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[CLOTHING] = out; else delete all[CLOTHING];
    },
    panel: pane,
  };
}
