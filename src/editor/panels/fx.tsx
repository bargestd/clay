// An effect's Properties (its module: src/editor/modules/fx.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, section, select, slider, type Items } from '../ui/panel/items';
import { FX_KINDS, FX_KIND_IDS, fxColour } from '../../gen/place/fx';
import { isFx, recOf } from '../modules/fx';

const KIND_OPTIONS = FX_KIND_IDS.map((k) => ({ value: k, label: FX_KINDS[k].label }));

/** an effect's pane: what it is and how big, and how high it stands (none for the effects' group) */
export function fxPanel(e: EntityBase): Items {
  if (!isFx(e)) return [];
  const d = e.data, kind = String(d.kind ?? 'smoke');
  return [group(e.name, [
    section('Effect', [
      select('Kind', kind, KIND_OPTIONS, (v) => {
        const s = useEditor.getState(), cur = s.entities[e.id];
        s.pushHistory('Effect kind');
        // (a new kind takes its own colour, and its name if the row still had the old kind's)
        const named = cur.name === FX_KINDS[kind]?.label.split(' (')[0];
        const data = { ...cur.data, kind: v };
        delete (data as Record<string, unknown>).colour;
        s.updateEntity(e.id, { data, ...(named ? { name: FX_KINDS[v].label.split(' (')[0] } : {}) });
      }),
      slider('Strength', Number(d.strength ?? 1), [0.25, 2, 0.05], (v) => setData(e.id, 'strength', v)),
      slider('Size', Number(d.size ?? 1), [0.3, 3, 0.05], (v) => setData(e.id, 'size', v)),
      color('Colour', String(d.colour ?? fxColour(kind)), (v) => setDataStep(e.id, 'colour', v, 'Colour')),
      button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
      note("Particles moved on the graphics card: they rise, spread and drift on the wind (the Weather's), and fade in and out of range. Strength sets how many and how dense, Size how big and how high it reaches."),
    ]),
    section('Height', [
      slider('Height above the ground (m)', Number(d.lift ?? 0), [0, 60, 0.1], (v) => {
        const s = useEditor.getState(), cur = s.entities[e.id], r = recOf(cur);
        s.updateEntity(e.id, { data: { ...cur.data, lift: v }, position: [cur.position[0], host().terrain.heightAt(r.x, r.y) + v, cur.position[2]] });
      }, { history: 'Height' }),
      note('Raise one onto a roof or a chimney with its height.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'fx' })];
}
