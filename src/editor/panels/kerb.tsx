// A kerb's Properties, the city's or a drawn one (its module: src/editor/modules/kerbs.tsx): its paint, which side the
// carriageway is, its path.
import type { EntityBase } from '@sculptor/core/types';
import { setDataStep } from '../ui/props';
import { group, note, section, select, type Items } from '../ui/panel/items';
import { KERB_PAINTS, cityPaint, isDrawnKerb, kerbPath } from '../modules/kerbs';

const PAINTS = KERB_PAINTS.map((p, i) => ({ value: String(i), label: p }));

/** a kerb's pane: the kerb (its paint, its side), then its path */
export function kerbsPanel(e: EntityBase): Items {
  const d = e.data, drawn = isDrawnKerb(e), paint = Number(d.paint);
  const own = drawn ? 0 : cityPaint(String(d.block), Number(d.j));
  const options = drawn ? PAINTS : [{ value: '-1', label: `As the city has it (${KERB_PAINTS[own].toLowerCase()})` }, ...PAINTS];
  return [group(e.name, [
    section(drawn ? 'Drawn kerb' : 'Kerb', [
      select('Paint', String(drawn ? Math.max(0, paint) : paint), options, (v) => setDataStep(e.id, 'paint', Number(v), 'Kerb paint')),
      note(drawn ? 'Built as the city\'s kerbs are: precast kerbstones, the carriageway on the left of the way it was drawn.'
        : 'Delete or the eye takes it out (undo brings it back). Kerbs show with the street detail, near the ground.'),
    ]),
    ...kerbPath.panel(e),
  ], { tone: 'selection', key: 'kerb' })];
}
