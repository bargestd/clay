// A paint layer's Properties (its module: src/editor/modules/paint.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { setDataStep } from '../ui/props';
import { group, note, row, section, select, type Items } from '../ui/panel/items';
import { ERASE, LOOK, LOOK_CLASSES, LOOK_ERASE, PAINT_CLASSES, isLook } from '../../gen/groundPaint';
import { tilesOf } from '../modules/paint';

/** a layer's pane: its class and what it paints */
export function paintPanel(e: EntityBase): Items {
  const t = tilesOf(e), keys = Object.keys(t);
  let cells = 0;
  for (const k of keys) for (const v of t[k]) if (v) cells++;
  const cls = Number(e.data.cls);
  const look = isLook(cls);
  // (a layer of the ground's look turns into another look, or its eraser; a class layer into another class)
  const options = look
    ? [...LOOK_CLASSES.map((c, i) => ({ value: String(LOOK + i), label: `${c.name}: ${c.hint}` })), ...LOOK_CLASSES.map((c, i) => ({ value: String(LOOK_ERASE + i), label: `Less ${c.name.toLowerCase()} (takes it back)` }))]
    : [...PAINT_CLASSES.map((c, i) => ({ value: String(i), label: c.name })), { value: String(ERASE), label: 'Erase (the ground as it was)' }];
  return [group(e.name, [
    section('Paint layer', [
      select(look ? 'Look' : 'Class', String(cls), options, (v) => setDataStep(e.id, 'cls', Number(v), look ? 'Paint look' : 'Paint class')),
      row('Strokes', String(e.data.strokes ?? 1)),
      row('Ground', `${cells} cells of 10 m · ${keys.length ? keys.join(' · ') : 'no block'}`),
      note(look
        ? 'The ground\'s look over the ground and the roads, as strongly as it was painted, added to the layers under it: Wet goes from damp to mud to water standing in the hollows, Leaves lie one by one close up, Dust is pale and matte, Bumps roughens the ground. The eye leaves the layer out, Delete removes it.'
        : 'A painted cell takes the class (its textures and grass) and its colour over the photograph, as strongly as it was painted. The eye leaves the layer out, Delete removes it; a later layer paints over an earlier one. Water is not painted over.'),
    ]),
  ], { tone: 'selection', key: 'layer' })];
}
