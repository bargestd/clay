// A paint layer's Properties (its module: src/editor/modules/paint.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { setDataStep } from '../ui/props';
import { group, note, row, section, select, type Items } from '../ui/panel/items';
import { ERASE, PAINT_CLASSES } from '../../gen/groundPaint';
import { tilesOf } from '../modules/paint';

/** a layer's pane: its class and what it paints */
export function paintPanel(e: EntityBase): Items {
  const t = tilesOf(e), keys = Object.keys(t);
  let cells = 0;
  for (const k of keys) for (const v of t[k]) if (v) cells++;
  const cls = Number(e.data.cls);
  const options = [...PAINT_CLASSES.map((c, i) => ({ value: String(i), label: c.name })), { value: String(ERASE), label: 'Erase (the ground as it was)' }];
  return [group(e.name, [
    section('Paint layer', [
      select('Class', String(cls), options, (v) => setDataStep(e.id, 'cls', Number(v), 'Paint class')),
      row('Strokes', String(e.data.strokes ?? 1)),
      row('Ground', `${cells} cells of 10 m · ${keys.length ? keys.join(' · ') : 'no block'}`),
      note('A painted cell takes the class (its textures and grass) and its colour over the photograph, as strongly as it was painted. The eye leaves the layer out, Delete removes it; a later layer paints over an earlier one. Water is not painted over.'),
    ]),
  ], { tone: 'selection', key: 'layer' })];
}
