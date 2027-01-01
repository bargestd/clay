// The settings of a road, the same for every road (Kobina, 18 Dec 2026: "roads should be fully customisable with the same
// settings everywhere ... why does one road have more ways to customise it than the other. unify all the settings for the
// roads tools. organising them ... everything has to be there and well organised ... use [the compact tabs] to reorganise
// the settings for the roads"): one of the city's (./cityRoad.tsx), one drawn (./roads.tsx), a bridge's (./bridgePath.tsx).
// Each fills the same compact tabs, in the same order, with the same sections in them, so what is learnt on one is where
// it was on the next, and the tab open stays open from road to road:
//   Node (when one is picked) · Road · Surface · Markings · Sides (Both, Left, Right) · Furniture
// then what only that road has: a bridge its Bridge, Rails, Piers, Walls and Concrete, a city road its Edits.
import { group, tab, tabs, type Item, type Items } from '../ui/panel/items';

/** the tabs' key: one for every road, so the tab open is the tab open */
export const ROAD_TABS = 'road';
export const SIDE_TABS = 'roadside';

export interface RoadTabsOf {
  /** the road's name: the Road tab's band */
  name: string;
  node?: Item | false | null;
  road: Items;
  surface: Items;
  markings: Items;
  sides: { both: Items; l: Items; r: Items; note?: Items };
  /** (a project's own road has none) */
  furniture?: Items;
  /** what only this kind of road has, each a tab of its own */
  more?: (ReturnType<typeof tab> | false | null)[];
  /** the bands' colour (a bridge's road, set apart from the bridge's own) */
  hue?: string;
}

/** a road's pane */
export function roadTabs(t: RoadTabsOf): Items {
  const band = (title: string, items: Items, key: string): Items => [group(title, items, { tone: 'selection', key, ...(t.hue ? { hue: t.hue } : {}) })];
  const side = (id: string, label: string, title: string, items: Items) => tab(id, label, band(title, items, `side:${id}`), { title: `The road's ${title.toLowerCase()}: kerb, footway${t.furniture ? ', drain' : ''}` });
  return [tabs(ROAD_TABS, [
    t.node && tab('node', 'Node', [t.node], { title: 'The node picked' }),
    tab('road', 'Road', band(t.name, t.road, 'road'), { title: 'What road it is: its class, lanes and width' }),
    tab('surface', 'Surface', band('Surface', t.surface, 'surface'), { title: 'What it is made of and how it has aged: material, wear, dust, details, the median' }),
    tab('markings', 'Markings', band('Markings', t.markings, 'markings'), { title: 'Its painted lines and their paint' }),
    tab('sides', 'Sides', [
      ...(t.sides.note ?? []),
      tabs(SIDE_TABS, [side('both', 'Both', 'Both sides', t.sides.both), side('l', 'Left', 'Left side', t.sides.l), side('r', 'Right', 'Right side', t.sides.r)]),
    ], { title: `Its kerbs${t.furniture ? ', footways and drains' : ' and footways'}, both sides at once or one` }),
    t.furniture && tab('furniture', 'Furniture', band('Street furniture', t.furniture, 'furniture'), { title: 'Street lights, trees, bus stops, speed ramps' }),
    ...(t.more ?? []),
  ])];
}
