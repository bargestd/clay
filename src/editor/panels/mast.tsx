// A telecom mast's section of its Properties (a placed asset's pane: src/editor/panels/asset.tsx; the masts:
// src/render/masts.ts, wasm/accra-masts): its paint, its age, its guy wires, its fenced compound and its red lamp.
import type { EntityBase } from '@sculptor/core/types';
import { setData, setDataStep } from '../ui/props';
import { button, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { useEditor } from '@sculptor/state/store';
import { recOf } from '../modules/placedAssets';
import { mastOf, MAST_AGE } from '../../render/gameProps';
import type { MastSet } from '../../data/worldEdits';
import { addFence, fencesOf, setCompound } from '../mastFence';

/** the mast's section, or null when it is not one */
export function mastItems(e: EntityBase): Items | null {
  const r = recOf(e), k = mastOf(r.asset);
  if (!k) return null;
  const m: MastSet = r.mast ?? {};
  const put = (c: MastSet, label: string) => setDataStep(e.id, 'mast', { ...m, ...c }, label);
  const paint = m.paint ?? 'model', fence = fencesOf(e.id)[0];
  return [section('Mast', [
    row('Height', `${(k.h * r.scale[0]).toFixed(1)} m`),
    select('Paint', paint, [{ value: 'model', label: 'As the model' }, { value: 'bands', label: 'Aviation red and white' }, { value: 'colour', label: 'One colour' }],
      (v) => put({ paint: v === 'model' ? undefined : (v as MastSet['paint']) }, 'Mast paint')),
    paint === 'colour' && note('The colour is the one under Paint. It covers the mast\'s own steel; the antennas and cables keep theirs.'),
    slider('Age', m.age ?? MAST_AGE, [0, 1, 0.05], (v) => setData(e.id, 'mast', { ...m, age: v }), { history: 'Mast age' }),
    toggle('Red lamp at night', m.lamp !== false, (on) => put({ lamp: on ? undefined : false }, 'Mast lamp')),
    k.guys && toggle('Guy wires', m.guys !== false, (on) => put({ guys: on ? undefined : false }, 'Guy wires')),
    k.yard && toggle('Fenced compound', m.yard !== false, (on) => setCompound(e, { ...m }, on), { hint: 'Its slab, cabinets and fence' }),
    // (its fence is one of the game's own: its Properties are the fence's)
    k.yard && m.yard !== false && (fence ? button('Select its fence', () => useEditor.getState().select([fence.id])) : button('Add its fence', () => addFence(e))),
    !k.yard && note('A rooftop mast: to stand it on a roof, raise it with Lift.'),
  ])];
}
