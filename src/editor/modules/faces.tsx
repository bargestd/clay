// The Faces row (under Street life in Layers): the faces of the Sketchfab people (src/npc/faces.ts), as the people
// library (src/editor/ui/PeopleLibrary.tsx, and the Assets panel's People) has changed them. Its record holds a face's
// numbers by its key (m0..m7, f0..f7) for the faces changed only; a change shows on everyone with that face at once
// (the shader reads them), an undo takes it back, and Save writes them to the world edits' settings.faces, which the
// game reads when it starts (main.ts loadFaces).
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { FACE_SLOTS, faceKey, fromArray, setFace } from '../../npc/faces';
import type { SettingValue } from '../../data/worldEdits';
import { button, custom, note, type Items } from '../ui/panel/items';
import { FaceCards, openFaces, refreshPictures } from '../ui/PeopleLibrary';

export const FACES = 'faces';
const META = new Set(['undeletable', 'icon']);

/** the record's faces into the game (every face: one missing from the record is as it comes), and the cards' pictures
 *  of those that changed drawn again */
function show(e: EntityBase): void {
  for (let s = 0; s < FACE_SLOTS; s++) setFace(s, fromArray(e.data[faceKey(s)] as number[] | undefined, s));
  refreshPictures();
}

function pane(): Items {
  return [
    note('The faces of the street\'s Sketchfab people: eight men\'s and eight women\'s. Everyone wears one of them; a change shows on all who wear it. Click one to edit it.', { inline: true }),
    custom('faces', () => <FaceCards />),
    button('Open the people library', () => openFaces(0), { title: 'The faces in a window of their own, with a large picture to turn' }),
  ];
}

export function facesModule(): AccraModule {
  return {
    id: FACES, title: 'Faces', kind: 'streetlife',
    seed() {
      const saved = host().worldEdits.data.settings[FACES] ?? {};
      return [entity({ id: FACES, name: 'Faces', kind: 'streetlife', parentId: 'life', data: { ...saved, undeletable: true, icon: 'face' } })];
    },
    apply: (e) => show(e),
    removed() { /* undeletable */ },
    save() {
      const e = useEditor.getState().entities[FACES];
      if (!e) return;
      const out: Record<string, SettingValue> = {};
      for (const [k, v] of Object.entries(e.data)) if (!META.has(k)) out[k] = v as SettingValue;
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[FACES] = out; else delete all[FACES];
    },
    panel: pane,
  };
}
