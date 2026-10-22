// A flag's Properties (its module: src/editor/modules/flags.tsx): its design, its pole (height, diameter at the foot,
// finish, plinth, how high its foot stands) and its flag's size.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { group, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { isFlag, recOf } from '../modules/flags';
import { FLAG_DESIGNS } from '../../render/flags/designs';

const DESIGNS = FLAG_DESIGNS.map((d) => ({ value: d.id, label: d.name }));
const FINISHES = [{ value: '0', label: 'Galvanised steel' }, { value: '1', label: 'Painted white' }, { value: '2', label: 'Timber' }];

export function flagPanel(e: EntityBase): Items {
  if (!isFlag(e)) return [];
  const r = recOf(e);
  return [group(e.name, [
    section('Flag', [
      select('Design', r.design, DESIGNS, (v) => setDataStep(e.id, 'design', v, 'Design')),
      slider('Length (m)', r.fly, [0.3, 6, 0.05], (v) => setData(e.id, 'fly', v), { history: 'Flag length' }),
      slider('Height (m)', r.hoist, [0.2, 4, 0.05], (v) => setData(e.id, 'hoist', v), { history: 'Flag height' }),
      note('A flag is usually two thirds as high as it is long (Ghana\'s is). It flies with the wind: the Weather\'s, under Sky.', { tone: 'tip' }),
      host().flags ? null : note('This quality draws no flags; they are on High and Ultra.'),
    ].filter(Boolean) as Items),
    section('Pole', [
      slider('Height (m)', r.height, [1, 40, 0.1], (v) => setData(e.id, 'height', v), { history: 'Pole height' }),
      slider('Diameter at the foot (m)', r.diameter, [0.02, 0.6, 0.005], (v) => setData(e.id, 'diameter', v), { history: 'Pole diameter' }),
      select('Finish', String(r.finish), FINISHES, (v) => setDataStep(e.id, 'finish', Number(v), 'Finish')),
      toggle('On a plinth', !!r.plinth, (v) => setDataStep(e.id, 'plinth', v, 'Plinth')),
      slider('Foot above the ground (m)', r.lift ?? 0, [0, 80, 0.1], (v) => {
        const s = useEditor.getState(), cur = s.entities[e.id];
        s.updateEntity(e.id, { data: { ...cur.data, lift: v }, position: [cur.position[0], host().terrain.heightAt(r.x, r.y) + v, cur.position[2]] });
      }, { history: 'Foot height' }),
      note('Raise its foot onto a roof or a wall with its height above the ground.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'flag' })];
}
