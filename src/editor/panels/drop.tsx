// A dropped kerb's Properties (its module: src/editor/modules/drops.tsx): how long it is flush, its tapers, how far
// back the pavement ramps down or whether all of it comes down, which ends taper, its blister paving.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { flipDrop, snapDrop } from '../modules/drops';

const ENDS = [{ value: '0', label: 'Both ends' }, { value: '1', label: 'Only the end behind it (square ahead)' }, { value: '2', label: 'Only the end ahead (square behind)' }];
const TACTILE = [{ value: '0', label: 'None' }, { value: '1', label: 'Buff (an uncontrolled crossing)' }, { value: '2', label: 'Red (a controlled crossing)' }];

export function dropsPanel(e: EntityBase): Items {
  const d = e.data, level = !!d.level;
  const hd = ((((-e.rotation[1] * 180) / Math.PI) % 360) + 360) % 360;
  const turn = (v: number) => useEditor.getState().updateEntity(e.id, { rotation: [0, (-v * Math.PI) / 180, 0] });
  return [group(e.name, [
    section('Dropped kerb', [
      slider('Flush for (m)', Number(d.len), [0.6, 8, 0.1], (v) => setData(e.id, 'len', v), { history: 'Dropped kerb length', hint: 'How long the kerb lies flush with the road (its middle is where it stands)' }),
      slider('Tapers (m)', Number(d.slope), [0.3, 3, 0.1], (v) => setData(e.id, 'slope', v), { history: 'Dropped kerb tapers', hint: 'How far along the kerb it takes to come back up to its full height, each end' }),
      select('Tapers at', String(Number(d.ends) || 0), ENDS, (v) => setDataStep(e.id, 'ends', Number(v), 'Dropped kerb ends'),
        { hint: 'A square end ends the lowered part at once: stand it at the end of a pavement, its square end past it' }),
      toggle('The whole pavement down (both sides)', level, (v) => setDataStep(e.id, 'level', v, 'Dropped kerb'),
        { hint: 'On: the pavement is at the road\'s level right across, as deep as below, both its kerbs dropped (a crossing through a median or a narrow pavement). Off: it ramps up from the kerb to the pavement\'s level' }),
      slider(level ? 'Across (m)' : 'Ramp back (m)', Number(d.depth), [0.5, 8, 0.1], (v) => setData(e.id, 'depth', v), { history: 'Dropped kerb depth',
        hint: level ? 'How far across the pavement is lowered (a median\'s width, to its far kerb)' : 'How far back from the kerb the ramp reaches the pavement\'s level (1:12 for a 15 cm kerb is 1.8 m; 1:20 is 3 m)' }),
    ]),
    section('Blister paving', [
      select('Paving', String(d.tactile ?? 1), TACTILE, (v) => setDataStep(e.id, 'tactile', Number(v), 'Blister paving'),
        { hint: 'The raised domes blind people feel underfoot where the kerb is dropped' }),
      Number(d.tactile ?? 1) > 0 && slider('Deep (m)', Number(d.tw), [0.4, 1.6, 0.05], (v) => setData(e.id, 'tw', v), { history: 'Blister paving depth' }),
    ]),
    section('Where it stands', [
      slider('Facing (° from north)', +hd.toFixed(0), [0, 359, 1], turn, { history: 'Turn', hint: 'Along the kerb, the road on its left' }),
      button('Turn round (the road on its other side)', () => flipDrop(e)),
      button('Onto the kerb nearest it', () => snapDrop(e)),
      note('Whatever kerb and pavement it stands on come down with it: the city\'s, the ones drawn in the editor, and a painted road\'s. Move (M) slides it; its arrow points along the kerb with the road on its left.', { tone: 'tip' }),
    ]),
  ].filter(Boolean) as Items, { tone: 'selection', key: 'drop' })];
}
