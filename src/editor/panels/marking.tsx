// A road marking's Properties, the city's or a drawn one (its module: src/editor/modules/markings.tsx): its paint (style,
// colour, width, wear, its dashes, an arrow's type), which way it runs, its path.
import type { EntityBase } from '@sculptor/core/types';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, section, select, slider, type Items } from '../ui/panel/items';
import { isDrawnMarking, lookNow, markCityLook, markClosed, markPath, markRepainted, setMarkStyle } from '../modules/markings';
import { ARROW_TYPES, MARK_COLOURS, MARK_STYLES } from '../../gen/markings';
import type { MarkStyle } from '../../data/worldEdits';
import { PAINT_FIELDS } from '../../surface/look';

const WEAR = PAINT_FIELDS[0];
const COLOURS = MARK_COLOURS.map((c, i) => ({ value: String(i), label: c }));
const ARROWS = ARROW_TYPES.map((t, i) => ({ value: String(i + 1), label: t }));

/** the width slider's range for a style (m) */
function widthRange(s: MarkStyle): [number, number, number] {
  switch (s) {
    case 'double': case 'dashSolid': case 'solidDash': return [0.15, 1.2, 0.01];
    case 'stop': return [0.1, 1, 0.05];
    case 'zebra': return [1, 8, 0.1];
    case 'giveWay': return [0.2, 1.5, 0.05];
    case 'hatch': return [0.05, 1.5, 0.05];
    case 'arrow': return [0.4, 4, 0.05];
    default: return [0.05, 0.5, 0.01];
  }
}
const WIDTH_HINT: Partial<Record<MarkStyle, string>> = {
  double: 'Both lines and the gap between them (each line a third of it)', dashSolid: 'Both lines and the gap between them (each a third of it)',
  solidDash: 'Both lines and the gap between them (each a third of it)', zebra: 'How deep the crossing is along the road (its bars run across it)',
  giveWay: 'How deep the row of triangles is', hatch: 'How wide each stripe is (they are three times that apart)', arrow: 'How wide the arrow is across',
};

/** a marking's pane: its paint, then its path */
export function markingsPanel(e: EntityBase): Items {
  const drawn = isDrawnMarking(e), l = lookNow(e), closed = markClosed(e), n = markPath.nodes(e);
  // (a hatched area is a closed outline: a city line, or a drawn line of two points, cannot be one)
  const styles = MARK_STYLES.filter((s) => s.id !== 'hatch' || (drawn && (closed || n >= 3))).map((s) => ({ value: s.id, label: s.label }));
  const range = widthRange(l.style);
  return [group(e.name, [
    section(drawn ? 'Drawn marking' : 'Marking', [
      select('Style', l.style, styles, (v) => setMarkStyle(e, v as MarkStyle), { hint: MARK_STYLES.find((s) => s.id === l.style)?.hint }),
      l.style === 'arrow'
        ? select('Arrow', String(l.arrow), ARROWS, (v) => setDataStep(e.id, 'arrow', Number(v), 'Arrow'), { hint: 'Where the arrow points: ahead, a turn, or both' })
        : select('Colour', String(l.colour), COLOURS, (v) => setDataStep(e.id, 'colour', Number(v), 'Marking colour'), { hint: 'White, or yellow (a no-parking edge, a box junction, a bus lane)' }),
      slider(l.style === 'hatch' ? 'Stripes' : 'Width', +l.width.toFixed(2), range, (v) => setData(e.id, 'width', v), { history: 'Marking width', suffix: 'm',
        hint: WIDTH_HINT[l.style] ?? 'How wide the line of paint is' }),
      // (paint's Wear as the look's own field list has it, src/surface/look.ts PAINT_FIELDS: the words and range every pane
      // that sets a paint's wear shows, the look panel's Age tab too)
      slider(WEAR.label, +l.wear.toFixed(2), [WEAR.min, WEAR.max, WEAR.step], (v) => setData(e.id, 'wear', v), { history: 'Marking wear', hint: WEAR.hint }),
      l.style === 'customDash' && slider('Dash', l.dash, [0.25, 15.75, 0.25], (v) => setData(e.id, 'dash', v), { history: 'Dash length', suffix: 'm', hint: 'How long each dash is' }),
      l.style === 'customDash' && slider('Gap', l.gap, [0.25, 60, 0.25], (v) => setData(e.id, 'gap', v), { history: 'Gap length', suffix: 'm', hint: 'How long each gap between dashes is' }),
      markRepainted(e) && button(`Paint as the city has it (${MARK_STYLES.find((s) => s.id === l.own)?.label.toLowerCase() ?? 'its own'})`, () => markCityLook(e)),
      note(drawn ? 'Drawn as the city\'s markings are: paint on the road, worn as you set it.'
        : 'Delete or the eye takes it out (undo brings it back). Markings show with the City\'s Roads.'),
    ]),
    ...markPath.panel(e),
  ], { tone: 'selection', key: 'marking' })];
}
