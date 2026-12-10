// A kerb's Properties, the city's or a drawn one (its module: src/editor/modules/kerbs.tsx): its paint, which side the
// carriageway is, its path.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setDataStep } from '../ui/props';
import { button, buttons, group, note, row, section, select, type Items } from '../ui/panel/items';
import { KERB_PAINTS, cityPaint, inletsOf, isDrawnKerb, kerbPath, kerbPts, setInlets } from '../modules/kerbs';
import { pickedNodes, picksVersion, subscribePicks } from '../draw';

const PAINTS = KERB_PAINTS.map((p, i) => ({ value: String(i), label: p }));

/** a kerb's pane: the kerb (its paint, its side), then its path */
export function kerbsPanel(e: EntityBase): Items {
  // (the picked nodes: the kerb picked alone)
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((st) => st.selectedIds);
  const n = kerbPts(e).length, which = sel.length === 1 && sel[0] === e.id ? pickedNodes().filter((i) => i < n) : [];
  const ins = inletsOf(e), on = which.filter((k) => ins.includes(k)).length;
  const d = e.data, drawn = isDrawnKerb(e), paint = Number(d.paint);
  const own = drawn ? 0 : cityPaint(String(d.block), Number(d.j));
  const options = drawn ? PAINTS : [{ value: '-1', label: `As the city has it (${KERB_PAINTS[own].toLowerCase()})` }, ...PAINTS];
  return [group(e.name, [
    section(drawn ? 'Drawn kerb' : 'Kerb', [
      select('Paint', String(drawn ? Math.max(0, paint) : paint), options, (v) => setDataStep(e.id, 'paint', Number(v), 'Kerb paint')),
      note(drawn ? 'Built as the city\'s kerbs are: precast kerbstones, the carriageway on the left of the way it was drawn.'
        : 'Delete or the eye takes it out (undo brings it back). Kerbs show with the street detail, near the ground.'),
    ]),
    // (Kobina, 10 Dec 2026: kerbs "have drain holes for water to flow down into away from the roads at selected points.
    // let's add support for that using our path points")
    section('Drain inlets', [
      row('Inlets', ins.length ? `${ins.length}, at node${ins.length === 1 ? '' : 's'} ${ins.slice(0, 8).map((k) => k + 1).join(', ')}${ins.length > 8 ? '…' : ''}` : 'none'),
      which.length ? buttons(
        on < which.length && button(which.length === 1 ? 'Inlet at this node' : `Inlets at the ${which.length} nodes`, () => setInlets(e, which, true),
          { title: 'a 75 cm opening through the kerb at each picked node, 10 cm high under the kerb\'s top, into the drain behind' }),
        on > 0 && button(on === 1 ? 'Take its inlet out' : `Take ${on} inlets out`, () => setInlets(e, which, false)),
      ) : note('Pick nodes (Ctrl/⌘-click adds, Shift-click a run) to put an inlet through the kerb at each: an opening 75 cm wide and 10 cm high for the road\'s water, into the drain behind. A double-click on the kerb adds a node where one is wanted.', { inline: true }),
    ], { key: 'kerb-inlets' }),
    ...kerbPath.panel(e),
  ], { tone: 'selection', key: 'kerb' })];
}
