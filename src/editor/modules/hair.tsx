// The Hair row (under Street life in Layers): the street's sixteen hairstyle slots, each one of Kobina's hair project's
// styles (src/hair; ~/WebstormProjects/web-3D-hair-PoC) with his settings and grooming on it and how common it is, and
// everyone's four hair colours (src/hair/slots.ts). Its record holds a slot by s0..s15 (its JSON: style, weight,
// settings, edits, hairline) and a colour by c0..c3 ([melanin, redness, grey]), those changed only. A weight or a colour
// shows at once (the simulation's weights for the people dressed from then on; the shader's colours); a style, its
// settings or its grooming once the street's hair is baked again. The slots are edited in the People window's Hair tab,
// his editor in it (src/editor/ui/hairTab.tsx). Save writes them to the world edits' settings.hair, read when the game
// starts (main.ts) and by the bake (tools/hair/bake.ts).
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { loadHairLibrary } from '../../hair/library';
import type { SettingValue } from '../../data/worldEdits';
import { button, custom, note, type Items } from '../ui/panel/items';
import { openHair } from '../ui/PeopleLibrary';
import { HAIR, HairCards, hairBakedFrom } from '../ui/hairTab';

const META = new Set(['undeletable', 'icon']);

function pane(): Items {
  return [
    note('The street\'s sixteen hairstyles (eight men\'s, eight women\'s): his hair project\'s styles, groomed in his editor, how common each is, and the four hair colours everyone\'s hair is drawn in. Click one to edit it.', { inline: true }),
    custom('hair', () => <HairCards open={openHair} />),
    button('Open the hair editor', () => openHair(0), { title: 'The slots in the People window, his hair editor beside them' }),
  ];
}

export function hairModule(): AccraModule {
  return {
    id: HAIR, title: 'Hair', kind: 'streetlife',
    seed() {
      const saved = host().worldEdits.data.settings[HAIR] ?? {};
      // (the street's hair as the game loaded it was baked from these)
      hairBakedFrom(saved as Record<string, unknown>);
      return [entity({ id: HAIR, name: 'Hair', kind: 'streetlife', parentId: 'life', data: { ...saved, undeletable: true, icon: 'face' } })];
    },
    apply: (e: EntityBase) => loadHairLibrary(e.data as Record<string, unknown>),
    removed() { /* undeletable */ },
    save() {
      const e = useEditor.getState().entities[HAIR];
      if (!e) return;
      const out: Record<string, SettingValue> = {};
      for (const [k, v] of Object.entries(e.data)) if (!META.has(k)) out[k] = v as SettingValue;
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[HAIR] = out; else delete all[HAIR];
    },
    panel: pane,
  };
}
