// The Hair row (under Street life in Layers): the sixteen hairstyles' shapes on the Sketchfab people and how common
// each is, and everyone's four hair colours (src/npc/hair.ts), as the people library (src/editor/ui/PeopleLibrary.tsx)
// has changed them. Its record holds a style's numbers by s0..s15, a colour by c0..c3, the men's hairline by `line` and
// a style's pieces by k0..k15, those changed only; a change
// shows at once (the shader's shapes and colours; the simulation's weights for the people dressed from then on), an
// undo takes it back, and Save writes them to the world edits' settings.hair, read when the game starts (main.ts).
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { COLOUR_DEFAULTS, HAIR_SLOTS, LINE_DEFAULT, LINE_KEY, colourKey, fromArray, hairKey, pieceKey, piecesFrom, setHair, setHairColour, setHairLine, setPieces } from '../../npc/hair';
import type { SettingValue } from '../../data/worldEdits';
import { button, custom, note, type Items } from '../ui/panel/items';
import { HairCards, openHair, refreshPictures } from '../ui/PeopleLibrary';

export const HAIR = 'hair';
const META = new Set(['undeletable', 'icon']);

function show(e: EntityBase): void {
  for (let s = 0; s < HAIR_SLOTS; s++) {
    setHair(s, fromArray(e.data[hairKey(s)] as number[] | undefined, s));
    setPieces(s, piecesFrom(e.data[pieceKey(s)] as number[] | undefined));
  }
  for (let k = 0; k < 4; k++) setHairColour(k, String(e.data[colourKey(k)] ?? COLOUR_DEFAULTS[k]));
  setHairLine((e.data[LINE_KEY] as number[] | undefined) ?? LINE_DEFAULT);
  refreshPictures();
}

function pane(): Items {
  return [
    note('The street\'s sixteen hairstyles (eight men\'s, eight women\'s): their shape on the Sketchfab people, how common each is, and the four hair colours everyone\'s hair is drawn in. Click one to edit it.', { inline: true }),
    custom('hair', () => <HairCards />),
    button('Open the people library', () => openHair(0), { title: 'The hairstyles in a window of their own, with a large picture to turn' }),
  ];
}

export function hairModule(): AccraModule {
  return {
    id: HAIR, title: 'Hair', kind: 'streetlife',
    seed() {
      const saved = host().worldEdits.data.settings[HAIR] ?? {};
      return [entity({ id: HAIR, name: 'Hair', kind: 'streetlife', parentId: 'life', data: { ...saved, undeletable: true, icon: 'face' } })];
    },
    apply: (e) => show(e),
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
