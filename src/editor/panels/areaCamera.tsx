// What a trigger area sets of the player's camera while they are in it (src/game/kit/cameras.ts): a part of the area's Properties.
import type { EntityBase } from '@sculptor/core/types';
import type { AreaCamera } from '../../game/kit/cameras';
import { PLAIN_CAMERA } from '../../game/kit/cameras';
import { game } from '../game';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, note, row, section, slider, toggle, type Item } from '../ui/panel/items';

const LABEL = 'Camera in the area';
/** only what is not as it always is, is kept */
const lean = (c: AreaCamera): AreaCamera => Object.fromEntries(Object.entries(c).filter(([k, v]) => v !== undefined && v !== (PLAIN_CAMERA as Record<string, unknown>)[k])) as AreaCamera;

export function areaCamera(e: EntityBase): Item {
  const set = e.data.camera as AreaCamera | undefined, c = { ...PLAIN_CAMERA, ...set }, body = game().plays;
  const num = (k: keyof typeof PLAIN_CAMERA, label: string, range: [number, number, number], hint: string) => slider(label, c[k], range, (v) => setData(e.id, 'camera', lean({ ...set, [k]: v })), { history: LABEL, hint });
  const here = (): void => { const p = host().camera.position; setDataStep(e.id, 'camera', lean({ ...set, stand: [+p.x.toFixed(2), +(-p.z).toFixed(2), +p.y.toFixed(2)] }), LABEL); };
  return section('The camera in it', [
    toggle('Sets the camera', !!set, (v) => setDataStep(e.id, 'camera', v ? {} : undefined, LABEL), { hint: 'while the player is in the area; out of it, it is as it was' }),
    set && num('wide', 'Wider (degrees)', [-40, 50, 1], 'less than 0: closer, as through a lens'),
    set && num('shake', 'Shakes', [0, 1, 0.05], 'all the while, and the gamepad with it: an engine room, a bridge that gives'),
    set && num('ease', 'Takes (s)', [0, 5, 0.1], 'how long it takes to get there, and back'),
    set && body && !c.stand && num('back', 'Distance (times)', [0.3, 4, 0.05], 'how far behind the player or their vehicle it is, times what it always is'),
    set && body && !c.stand && num('up', 'Higher (m)', [-2, 20, 0.1], ''),
    set && body && !c.stand && slider('Tipped (degrees)', c.tip, [-60, 60, 1], (v) => setData(e.id, 'camera', lean({ ...set, tip: v })), { history: LABEL, hint: 'up +, down -' }),
    set && body && (c.stand ? row('Stands at', `${c.stand[0].toFixed(1)} east, ${c.stand[1].toFixed(1)} north, ${c.stand[2].toFixed(1)} m up`) : note('It follows the player. Stood somewhere, it stays there and turns after them, as in a room.', { inline: true })),
    set && body && buttons(button('Stand where I look from now', here), c.stand && button('Follow again', () => setDataStep(e.id, 'camera', lean({ ...set, stand: undefined }), LABEL))),
    set && !body && note('Here whoever plays is the camera itself, so an area can only make it see wider and shake it.', { inline: true }),
  ]);
}
