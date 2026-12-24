// One of the city's own dumpsters, home bins, drum bins or refuse heaps (its module: src/editor/modules/cityBins.tsx): what a
// placed one has, and back as the city has it.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, section, slider, type Items } from '../ui/panel/items';
import { assetOf, binBack, binEdited } from '../modules/cityBins';
import { gamePropPaints } from '../../render/gameProps';
import type { WasteSet } from '../../data/worldEdits';
import { wasteItems } from './waste';

export function cityBinPanel(e: EntityBase): Items {
  const d = e.data, asset = assetOf(e), hd = ((((-e.rotation[1] * 180) / Math.PI) % 360) + 360) % 360;
  const set = (p: Partial<EntityBase>) => useEditor.getState().updateEntity(e.id, p);
  return [group(e.name, [
    ...(wasteItems(asset, Number(d.variant), d.waste as WasteSet | undefined, (w, label) => setDataStep(e.id, 'waste', w, label)) ?? []),
    section('Place and size', [
      slider('Facing (° from north)', +hd.toFixed(0), [0, 359, 1], (v) => set({ rotation: [0, (-v * Math.PI) / 180, 0] }), { history: 'Turn' }),
      slider('Scale', e.scale[0], [0.2, 5, 0.05], (v) => set({ scale: [v, v, v] }), { history: 'Scale' }),
      slider('Lift (m)', Number(d.lift ?? 0), [-3, 30, 0.05], (v) => setData(e.id, 'lift', v), { history: 'Lift' }),
      note('Move (M) moves it on the ground, the ring turns it.', { tone: 'tip' }),
      note("The city's own, laid by its rules. Delete or the eye takes it out (undo, or the eye on its row under the block's Bins and dumpsters, brings it back)."),
      binEdited(e) && button('Back as the city has it', () => binBack(e)),
    ]),
    gamePropPaints(asset) && section('Paint', [
      color('Paint', String(d.colour || '#ffffff'), (v) => setDataStep(e.id, 'colour', v, 'Paint')),
      !!d.colour && button('Its own paint', () => setDataStep(e.id, 'colour', '', 'Paint')),
    ]),
  ], { tone: 'selection', key: 'citybin' })];
}
