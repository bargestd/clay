// The people's rig and poses row (under Street life in Layers; Kobina, 18 Nov 2026: "let's build a character rigging
// and posing tools for the full character editing modal"): what the People window's Rig and Pose modes have made
// (src/editor/ui/HumansLibrary.tsx, src/editor/rig). Its record holds the pose being made and the poses saved by name
// (as text), and the main character's painted skin weights (a patch a level of his model: src/npc/heroRig.ts). A
// change moves him at once (the window's and the game's), an undo takes it back, and Save writes them to the world
// edits' settings.rig, read when the game starts (main.ts).
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { retainHeroWeights, setHeroWeights } from '../../npc/heroRig';
import type { SettingValue } from '../../data/worldEdits';
import { button, note, type Items } from '../ui/panel/items';
import { HERO_BODY, openPeople } from '../ui/HumansLibrary';
import { RIG_ROW } from '../rig/poseRow';

/** the world edits' settings key */
const KEY = 'rig';
const META = new Set(['undeletable', 'icon']);

const kept = (data: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(data).filter(([k]) => !META.has(k)));

function pane(): Items {
  return [
    note('The People window\'s Rig and Pose modes keep their work here: the pose being made, the poses saved by name, and the main character\'s painted weights (which bones move each part of him).', { inline: true }),
    button('Open the People window', () => openPeople(HERO_BODY, 'pose'), { title: 'The People window on the main character, in Pose' }),
  ];
}

export function characterRigModule(): AccraModule {
  // (the editor paints his weights and undoes them: each level drawn is kept as packed: src/npc/heroRig.ts)
  retainHeroWeights();
  return {
    id: RIG_ROW, title: 'Rig and poses', kind: 'streetlife',
    seed() {
      const saved = host().worldEdits.data.settings[KEY] ?? {};
      return [entity({ id: RIG_ROW, name: 'Rig and poses', kind: 'streetlife', parentId: 'life', data: { ...saved, undeletable: true, icon: 'face' } })];
    },
    apply: (e: EntityBase) => setHeroWeights(kept(e.data)),
    removed() { /* undeletable */ },
    save() {
      const e = useEditor.getState().entities[RIG_ROW];
      if (!e) return;
      const out: Record<string, SettingValue> = {};
      for (const [k, v] of Object.entries(kept(e.data))) if (typeof v === 'string' && v) out[k] = v;
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[KEY] = out; else delete all[KEY];
    },
    panel: pane,
  };
}
