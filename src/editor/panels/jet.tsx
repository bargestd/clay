// A jet's Properties, and the jets' together (their module: src/editor/modules/jets.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { AIRLINES } from '../../airport/livery';
import { host } from '../host';
import { group, note, row, section, select, type Items } from '../ui/panel/items';
import { setDataStep } from '../ui/props';
import { isJet, keyOf } from '../modules/jets';

const LINES = AIRLINES.map((a) => ({ value: a.id, label: a.name }));
export function jetPanel(e: EntityBase): Items {
  const near = host().jets()?.stats().shown === true;
  if (!isJet(e)) return [group(e.name, [section('Here', [row('Aircraft', '4'), note('Click one to pick it, then move it, turn it or give it another airline. In the game, F at the foot of a regional jet’s stairs boards it.')])], { tone: 'selection', key: 'jets' })];
  const big = keyOf(e) === 'jumbo';
  return [group(e.name, [
    section('Aircraft', [
      select('Airline', String(e.data.airline), LINES, (v) => setDataStep(e.id, 'airline', v, 'Airline')),
      note(big ? 'It cannot be boarded or flown. Its stairs truck goes with it, to its door.' : 'It can be boarded and flown from here. Keep 15 m clear round it, so its wings pass.', { tone: 'tip' }),
      near ? null : note('The jets are drawn once you are near the airport.'),
    ].filter(Boolean) as Items),
  ], { tone: 'selection', key: 'jet' })];
}
