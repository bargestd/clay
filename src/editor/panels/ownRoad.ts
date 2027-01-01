// How a project's own road is seen, in its Properties (./ownCars.tsx) and on the page it is tried on (src/playground/roads.tsx): the city's
// roads' tabs (./roadTabs.ts), with their own Surface, Paint and Sides, and what only these have: the line in the middle, the edges', the corners.
import type { PathAdded } from '../../traffic/pathEdits';
import { CENTRES, cornerOf, ownLines, ownLook, ownSides, type Centre, type RoadLines } from '../../roads/own/road';
import { section, select, slider, toggle, type Items } from '../ui/panel/items';
import { paintSection, surfaceItems, type LookModel } from './roadLook';
import { sidesTabs } from './sideItems';
import { roadTabs } from './roadTabs';

export type Seen = Pick<PathAdded, 'look' | 'sides' | 'lines' | 'corner'>;
export interface OwnRoadModel {
  road(): PathAdded;
  /** (`label`: an undo step; null: a slider's drag, which opens its own) */
  set(p: Partial<Seen>, label: string | null): void;
  name: string;
  /** what the Road tab has before the corners */
  first: Items;
  /** this preset draws the wear (Quality.roadWear) */
  worn: boolean;
}
const MIDDLE: Record<Centre, string> = { dashed: 'Dashed', solid: 'Solid', double: 'Two solid lines', none: 'None' };

export function ownRoadTabs(m: OwnRoadModel): Items {
  const r = m.road(), lines = ownLines(r);
  const look: LookModel = { look: ownLook(r), own: r.look ?? {}, shoulder: false, median: false, plain: { worn: m.worn },
    set: (p, label) => m.set({ look: { ...m.road().look, ...p } }, label), reset: { label: 'As a new road', title: 'Nothing set on this road: it looks as one just drawn', run: () => m.set({ look: undefined }, 'Road look reset') } };
  const line = (p: Partial<RoadLines>, label: string): void => m.set({ lines: { ...m.road().lines, ...p } }, label);
  return roadTabs({
    name: m.name,
    road: [...m.first, slider('Corners', cornerOf(r), [1, 20, 0.5], (v) => m.set({ corner: v }, null), { history: 'Road: corners', suffix: ' m', hint: 'How wide the kerb turns where this road meets another. The larger of the two roads\' is used.' })],
    surface: surfaceItems(look),
    markings: [section('Lines', [
      r.lb > 0 && select('Middle line', lines.centre, CENTRES.map((v) => ({ value: v, label: MIDDLE[v] })), (v) => line({ centre: v as Centre }, 'Road: middle line')),
      toggle('Edge lines', lines.edges, (v) => line({ edges: v }, 'Road: edge lines')),
    ], { key: 'lines' }), paintSection(look)],
    sides: sidesTabs({ sides: () => ownSides(m.road()), write: (sides, label) => m.set({ sides }, label) }),
  });
}
