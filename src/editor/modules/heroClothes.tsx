// The main character's clothes row (under Street life in Layers; Kobina, 31 Oct 2026: "make the clothing for the hero
// editable"): each ring round his trousers, tee, hat and shoes as the People window has sized it (src/npc/heroRings.ts:
// its height, turn, size and place round him). Its record holds a ring's id to its nine numbers, those changed only; a
// change moves his clothes at once (the game's and the window's), an undo takes it back, and Save writes them to the
// world edits' settings.hero, read when the game starts (main.ts).
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { setRingEdits } from '../../npc/heroRings';
import type { SettingValue } from '../../data/worldEdits';
import { button, note, type Items } from '../ui/panel/items';
import { HERO_BODY, openPeople } from '../ui/HumansLibrary';

export const HERO_CLOTHES = 'heroClothes';
/** the world edits' settings key */
const KEY = 'hero';
const META = new Set(['undeletable', 'icon']);

const rings = (data: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(data).filter(([k]) => !META.has(k)));

function pane(): Items {
  return [
    note('His trousers, tee, hat and shoes, sized in the People window (Edit): each garment whole, or by the rings round it (a ring\'s height, its turn, its size and where it stands round him). Where a garment no longer covers him, his skin shows.', { inline: true }),
    button('Size his clothes', () => openPeople(HERO_BODY), { title: 'The People window on the main character, in Edit' }),
  ];
}

export function heroClothesModule(): AccraModule {
  return {
    id: HERO_CLOTHES, title: 'Main character\'s clothes', kind: 'streetlife',
    seed() {
      const saved = host().worldEdits.data.settings[KEY] ?? {};
      return [entity({ id: HERO_CLOTHES, name: 'Main character\'s clothes', kind: 'streetlife', parentId: 'life', data: { ...saved, undeletable: true, icon: 'face' } })];
    },
    apply: (e: EntityBase) => setRingEdits(rings(e.data)),
    removed() { /* undeletable */ },
    save() {
      const e = useEditor.getState().entities[HERO_CLOTHES];
      if (!e) return;
      const out: Record<string, SettingValue> = {};
      for (const [k, v] of Object.entries(rings(e.data))) out[k] = v as SettingValue;
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[KEY] = out; else delete all[KEY];
    },
    panel: pane,
  };
}
