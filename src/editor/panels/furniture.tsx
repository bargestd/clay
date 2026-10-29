// A piece of the city's street furniture, one of its traffic lights or junction boards (its module:
// src/editor/modules/furniture.tsx): its facing, a street light's look as a placed one's, and back as the city has it.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { button, group, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { furnBack, furnEdited, headNote, srcOf } from '../modules/furniture';
import { PROP } from '../../render/props';

const STYLES = [{ value: 'curved', label: 'Curved arms' }, { value: 'angled', label: 'Angled straight arms' }];
const ARMS = [{ value: '1', label: 'One light' }, { value: '2', label: 'Two lights' }];
const COLOURS = [{ value: 'orange', label: 'Orange (sodium)' }, { value: 'white', label: 'White (LED)' }];

/** a street light's look changed (the four kept once one is) */
function setLook(e: EntityBase, k: string, v: unknown, label: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, [k]: v, lookSet: true } });
}

export function furniturePanel(e: EntityBase): Items {
  const d = e.data, src = srcOf(e);
  const hd = ((((-e.rotation[1] * 180) / Math.PI) % 360) + 360) % 360;
  const facing = slider('Facing (° from north)', +hd.toFixed(0), [0, 359, 1], (v) => useEditor.getState().updateEntity(e.id, { rotation: [0, (-v * Math.PI) / 180, 0] }), { history: 'Turn' });
  const lamp = src === 'road' && Number(d.type) <= PROP.streetlightSolar;
  const what = src === 'head' ? 'The city\'s traffic light (signals.json)' : src === 'board' ? 'A board this game puts up at a signalled junction'
    : 'The city\'s street furniture (laid by the roads stage)';
  return [group(e.name, [
    section(lamp ? 'Street light' : src === 'head' ? 'Traffic light' : 'Street furniture', [
      ...(lamp ? [
        select('Bracket', String(d.style), STYLES, (v) => setLook(e, 'style', v, 'Bracket')),
        select('Lights', String(d.heads), ARMS, (v) => setLook(e, 'heads', Number(v), 'Lights')),
        select('Lamps', String(d.colour), COLOURS, (v) => setLook(e, 'colour', v, 'Lamps')),
        toggle('Solar panel', !!d.solar, (v) => setLook(e, 'solar', v, 'Solar panel')),
        host().q.streetPoles > 0 ? null : note('This quality draws the low-detail lamps; the new models are on High and Ultra.'),
      ] : []),
      facing,
      note(lamp ? 'Its (first) arm reaches the way it faces: over the road.' : src === 'head' ? headNote(e) : 'Move (M) moves it on the ground, the ring turns it.', { tone: 'tip' }),
      note(`${what}. Delete or the eye takes it out (undo, or the eye on its row under the block's Street furniture, brings it back).`),
      furnEdited(e) && button('Back as the city has it', () => furnBack(e)),
    ].filter(Boolean) as Items),
  ], { tone: 'selection', key: 'furniture' })];
}
