// The Clothing row (under Street life in Layers): the colours everyone's clothes are dyed from and what the street wears
// (each outfit's share, the men's, the beach's, the Sketchfab dress's skirt length: src/npc/clothing.ts), as the people
// library's Clothing tab (src/editor/ui/PeopleLibrary.tsx) has changed them. Its record holds a palette by p_<name> (hex
// colours, comma-separated), an outfit's share by o_<outfit> (OUTFIT_KINDS), `men`, `beach` and `skirt`, those changed only;
// a change goes to the simulation for the people it dresses from then on (the skirt at once), an undo takes it back, and
// Save writes them to the world edits' settings.clothing, read when the game starts (main.ts).
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { PALETTES, clothesOf, paletteKey, parsePalette, setClothes, setPalette } from '../../npc/clothing';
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
  setClothes(...clothesOf(e.data));
  refreshPictures();
}

function pane(): Items {
  return [
    note('What the street wears (each outfit\'s share, the men\'s) and the colours everyone\'s clothes are dyed from, on the street\'s bodies (the Sketchfab people\'s and those built here). Click one to edit.', { inline: true }),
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
