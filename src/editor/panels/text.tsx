// A text's Properties (its module: src/editor/modules/text.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, color, custom, group, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { isText } from '../modules/text';

/** a text's pane: its words, their look, where it shows (none for the texts' group) */
export function textPanel(e: EntityBase): Items {
  if (!isText(e)) return [];
  const d = e.data;
  return [group(e.name, [
    section('Text', [
      // (a box of two lines; its words name the row too)
      custom('words', () => (
        <textarea className="asset-search" rows={2} value={String(d.text ?? '')}
          onChange={(ev) => { const s = useEditor.getState(); s.updateEntity(e.id, { name: ev.target.value.slice(0, 40) || 'Text', data: { ...e.data, text: ev.target.value } }); }} />
      )),
      button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
    ]),
    section('Look', [
      select('Size', String(d.size ?? 1), [{ value: '0', label: 'Small' }, { value: '1', label: 'Sign' }, { value: '2', label: 'Large' }],
        (v) => setDataStep(e.id, 'size', Number(v), 'Text size')),
      color('Colour', String(d.colour || '#ffffff'), (v) => setDataStep(e.id, 'colour', v, 'Text colour')),
      toggle('Plate', !!d.plate, (v) => setDataStep(e.id, 'plate', v, 'Text plate')),
    ]),
    section('Where it shows', [
      slider('Height (m)', Number(d.h ?? 6), [0, 200, 0.5], (v) => setData(e.id, 'h', v), { history: 'Text height' }),
      slider('Seen within (m)', Number(d.range ?? 1500), [100, 8000, 50], (v) => setData(e.id, 'range', v), { history: 'Text range' }),
      note(`Shown as the game shows its place names (the labels' switch, L, and the Debug drop-up's "Text placed in the editor"); above the ground by its height, within its range.`),
    ]),
  ], { tone: 'selection', key: 'text' })];
}
