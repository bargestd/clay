// The Cars row (under Street life in Layers): the traffic's cars as the vehicles' viewer (src/editor/ui/VehiclesLibrary.tsx)
// has changed them (src/npc/carEdits.ts): per car what its triangles are, its wheels and how common it is, those changed
// only. How common shows in the traffic at once (the vehicles that appear from then on); the parts and the wheels are
// the packer's, and reach the game when the cars are packed again (src/editor/carPack.ts) and the game reloaded. An undo
// takes a change back; Save writes them to the world edits' settings.cars.
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { CARS, loadCarEdits } from '../../npc/carEdits';
import type { SettingValue } from '../../data/worldEdits';
import { button, custom, note, type Items } from '../ui/panel/items';
import { PackStatus, VehicleCards, openVehicles } from '../ui/VehiclesLibrary';
import { packBlocked, packCars, usePack } from '../carPack';

const META = new Set(['undeletable', 'icon']);

/** a record's edits, without the row's own keys */
export function carRecord(e: EntityBase | undefined): Record<string, SettingValue> {
  const out: Record<string, SettingValue> = {};
  for (const [k, v] of Object.entries(e?.data ?? {})) if (!META.has(k)) out[k] = v as SettingValue;
  return out;
}

function pane(): Items {
  const n = new Set(Object.keys(carRecord(useEditor.getState().entities[CARS])).map((k) => k.replace(/:[a-z]$/, ''))).size;
  return [
    note(`The traffic's cars: what their parts are, their wheels and how common each is${n ? ` (${n} changed)` : ''}. Click one to view and edit it.`, { inline: true }),
    custom('cars', () => <VehicleCards />),
    button('Open the vehicles\' viewer', () => openVehicles(8), { title: 'The cars in a window of their own, large, with the edit tools' }),
    button(usePack.getState().running ? 'Packing…' : 'Save and pack the cars', () => void packCars(), {
      title: packBlocked() || 'Parts and wheels reach the game when the cars are packed again (about 12 s); a reload then shows them' }),
    custom('pack', () => <PackStatus />),
  ];
}

export function carEditsModule(): AccraModule {
  return {
    id: CARS, title: 'Cars', kind: 'streetlife',
    seed() {
      const saved = host().worldEdits.data.settings[CARS] ?? {};
      return [entity({ id: CARS, name: 'Cars', kind: 'streetlife', parentId: 'life', data: { ...saved, undeletable: true, icon: 'streetlife' } })];
    },
    // (how common each is, into the simulation at once; the viewer reads the parts and the wheels from the record)
    apply: (e) => loadCarEdits(carRecord(e)),
    removed() { /* undeletable */ },
    save() {
      const out = carRecord(useEditor.getState().entities[CARS]);
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[CARS] = out; else delete all[CARS];
    },
    panel: pane,
  };
}
