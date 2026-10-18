// A power line's Properties (its module: src/editor/modules/powerLines.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { lengthOf } from '../draw';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, row, section, select, slider, type Items } from '../ui/panel/items';
import { recOf } from '../modules/powerLines';

/** a line's pane: its poles, then its path */
export function powerLinesPanel(e: EntityBase): Items {
  const d = e.data, r = recOf(e);
  return [group(e.name, [
    section('Poles', [
      slider('Poles at most (m apart)', Number(d.interval), [10, 80, 1], (v) => setData(e.id, 'interval', v), { history: 'Interval' }),
      slider('Pole height (m)', Number(d.height), [6, 18, 0.1], (v) => setData(e.id, 'height', v), { history: 'Pole height' }),
      select('Pole', d.timber ? 'timber' : 'concrete', [{ value: 'concrete', label: 'Concrete (as most in Accra)' }, { value: 'timber', label: 'Timber' }],
        (v) => setDataStep(e.id, 'timber', v === 'timber', 'Pole')),
      note("The city's own utility pole and cables: three conductors on the cross-arm and the low-voltage line below. A pole stands on each node, the others between them."),
    ]),
    section('Path', [
      row('Length', `${lengthOf(r.pts ?? []).toFixed(0)} m · ${r.poles} poles · ${r.pts?.length ?? 2} nodes`),
      button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
      note('Drag a node to reshape the line, double-click the line to add one, a node to take it out; Move (M) and Turn (R) the whole line. It stands on the ground pole by pole.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'powerline' })];
}
