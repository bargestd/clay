// A kerb's Properties, the city's or a drawn one (its module: src/editor/modules/kerbs.tsx): its paint, which side the
// carriageway is, its path.
import type { EntityBase } from '@sculptor/core/types';
import { setDataStep } from '../ui/props';
import { button, group, note, row, section, select, type Items } from '../ui/panel/items';
import { KERB_PAINTS, cityPaint, flipKerb, isDrawnKerb, kerbBack, kerbLength, kerbMoved, kerbParts, kerbPoints } from '../modules/kerbs';

const PAINTS = KERB_PAINTS.map((p, i) => ({ value: String(i), label: p }));

/** a kerb's pane: the kerb (its paint, its side), then its path */
export function kerbsPanel(e: EntityBase): Items {
  const d = e.data, drawn = isDrawnKerb(e), paint = Number(d.paint);
  const own = drawn ? 0 : cityPaint(String(d.block), Number(d.j));
  const options = drawn ? PAINTS : [{ value: '-1', label: `As the city has it (${KERB_PAINTS[own].toLowerCase()})` }, ...PAINTS];
  return [group(e.name, [
    section(drawn ? 'Drawn kerb' : 'Kerb', [
      select('Paint', String(drawn ? Math.max(0, paint) : paint), options, (v) => setDataStep(e.id, 'paint', Number(v), 'Kerb paint')),
      button('Turn round (carriageway on the other side)', () => flipKerb(e)),
      note(drawn ? 'Built as the city\'s kerbs are: precast kerbstones, the carriageway on the left of the way it was drawn.'
        : 'Delete or the eye takes it out (undo brings it back). Kerbs show with the street detail, near the ground.'),
    ]),
    section('Path', [
      row('Line', `${kerbLength(e).toFixed(1)} m · ${kerbPoints(e)} points${kerbParts(e) > 1 ? ` · in ${kerbParts(e)} parts` : ''}${drawn ? '' : ' · laid by the roads stage'}`),
      kerbMoved(e) && button('Back to where it was', () => kerbBack(e)),
      note('Drag a node to move a corner (Ctrl or ⌘ picks more, or draws a box round them: they move together, Delete takes them out); a double-click on the kerb adds a corner, on a node takes it out. Shift-click picks the nodes between it and the one picked before. Right-click a node: Break apart (the node made two, the kerb parted there, still one kerb), Join (two nodes either side of a gap), Break away (a part whose two end nodes are picked becomes a kerb of its own). Right-click a stretch: Delete this stretch. Move (M) and Turn (R) move the whole kerb.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'kerb' })];
}
