// A gate's Properties, the city's or a placed one (its module: src/editor/modules/gates.tsx): its style, size, paint,
// piers, facing, and what happens to the gap a city gate leaves.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { GATE_STYLES } from '../../data/worldEdits';
import { gateBack, gateEdited, isPlacedGate } from '../modules/gates';

const STYLES = GATE_STYLES.map((s, i) => ({ value: String(i), label: s }));
const PAINTS = [['Black', '#0e0e10'], ['Maroon', '#3e1212'], ['Navy', '#1a284a'], ['Green', '#1e3424'], ['Grey', '#6e7276'], ['Silver', '#b4b6b8'], ['White', '#e6e4de']];

export function gatesPanel(e: EntityBase): Items {
  const d = e.data, placed = isPlacedGate(e);
  const hd = ((((-e.rotation[1] * 180) / Math.PI) % 360) + 360) % 360;
  const turn = (v: number) => useEditor.getState().updateEntity(e.id, { rotation: [0, (-v * Math.PI) / 180, 0] });
  return [group(e.name, [
    section(placed ? 'Placed gate' : 'Gate', [
      select('Style', String(d.style), STYLES, (v) => setDataStep(e.id, 'style', Number(v), 'Gate style')),
      slider('Width (m)', Number(d.w), [1, 6, 0.05], (v) => setData(e.id, 'w', v), { history: 'Gate width' }),
      slider('Height (m)', Number(d.h), [1.2, 3.4, 0.05], (v) => setData(e.id, 'h', v), { history: 'Gate height' }),
      select('Paint', PAINTS.find(([, c]) => c === d.colour)?.[1] ?? '', [{ value: '', label: 'Its own colour' }, ...PAINTS.map(([l, c]) => ({ value: c, label: l }))],
        (v) => { if (v) setDataStep(e.id, 'colour', v, 'Gate paint'); }),
      color('Colour', String(d.colour || '#0e0e10'), (v) => setDataStep(e.id, 'colour', v, 'Gate paint')),
      placed && toggle('Piers', d.piers !== false, (v) => setDataStep(e.id, 'piers', v, 'Gate piers')),
      d.piers !== false && toggle('Lamps on the piers', !!d.lamps, (v) => setDataStep(e.id, 'lamps', v, 'Gate lamps')),
      slider('Facing (° from north)', +hd.toFixed(0), [0, 359, 1], turn, { history: 'Turn' }),
      button('Turn round', () => { useEditor.getState().pushHistory('Turn gate round'); turn((hd + 180) % 360); }),
      note('It faces out of its compound, the way its lock and handles show. Where it stands it cuts its opening in the wall.', { tone: 'tip' }),
    ].filter(Boolean) as Items),
    !placed && section('Its gap', [
      toggle('Wall up the gap when it is taken out or moved', d.fill !== false, (v) => setDataStep(e.id, 'fill', v, 'Gate gap')),
      note('The plots stage cut a gap in the wall for it; a gate mapped in OpenStreetMap stands in the wall nearest it.'),
      gateEdited(e) && button('Back as the city has it', () => gateBack(e)),
    ].filter(Boolean) as Items),
    host().q.gates > 0 ? null : note('This quality draws the walls\' flat gates; the gate models are on High and Ultra.'),
  ].filter(Boolean) as Items, { tone: 'selection', key: 'gate' })];
}
