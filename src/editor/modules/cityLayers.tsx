// The city's own layers as rows in Layers, under "City" (Kobina, 18 Oct 2026: "when I turn everything off (hide) I
// don't expect to see anything on canvas but I see all building and trees and roads. powerlines. These should have
// their own entities and togglable"): Buildings, Roads, Street detail, Trees and plants, Walls, Power lines, Traffic
// signals. Each row's eye is a view, as the Ground's is: it hides that part of the city while editing, nothing is
// saved, and play shows everything again. The City group's eye hides them all, each row keeping its own. The game
// does the hiding (src/stream/cityLayers.ts: a click's work, nothing a frame), and what streams in later comes in
// hidden. While a layer is hidden its things are not picked in the view either (`cityShown`, which the modules that
// pick buildings, walls, plants and roads ask).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import type { CityLayer } from '../../stream/cityLayers';

export const CITY_GROUP = 'city';

export interface CityRow {
  id: string;
  layer: CityLayer;
  name: string;
  icon: string;
  /** what it is, a line for its Properties */
  what: string;
  /** what its chunks hold, by their own count (none: its props are the count) */
  things?: string;
}

export const CITY_ROWS: readonly CityRow[] = [
  { id: 'city:buildings', layer: 'buildings', name: 'Buildings', icon: 'building', things: 'Buildings',
    what: 'Every building, its roof and facade detail' },
  { id: 'city:roads', layer: 'roads', name: 'Roads', icon: 'road', what: 'Road surfaces and markings' },
  { id: 'city:detail', layer: 'detail', name: 'Street detail', icon: 'city.detail',
    what: 'Kerbs, drains, rails, street furniture' },
  { id: 'city:trees', layer: 'trees', name: 'Trees and plants', icon: 'plant', things: 'Plants', what: 'Trees, plants, grass blades, palms' },
  { id: 'city:walls', layer: 'walls', name: 'Walls', icon: 'wall', things: 'Walls', what: 'Compound walls and gates' },
  { id: 'city:power', layer: 'power', name: 'Power lines', icon: 'powerline', what: 'Utility poles and overhead cables' },
  { id: 'city:signals', layer: 'signals', name: 'Traffic signals', icon: 'city.signals', things: 'Signal heads in range',
    what: 'Signal heads and traffic lights' },
];

/** what the game was last told, per layer (none: shown) */
const applied = new Map<CityLayer, boolean>();

/** this part of the city is in the view (its things can be picked) */
export function cityShown(layer: CityLayer): boolean { return applied.get(layer) !== false; }

/** shown: always in play; while editing, when its row's eye and the City group's are both open */
function wanted(r: CityRow): boolean {
  const s = useEditor.getState();
  if (!s.editing) return true;
  return s.entities[CITY_GROUP]?.visible !== false && s.entities[r.id]?.visible !== false;
}

/** tell the game what changed (idempotent: a call that changes nothing does nothing) */
function sync(): void {
  for (const r of CITY_ROWS) {
    const on = wanted(r);
    if ((applied.get(r.layer) ?? true) === on) continue;
    applied.set(r.layer, on);
    host().cityLayer(r.layer, on);
  }
}

export function cityLayersModule(): AccraModule {
  return {
    id: 'city',
    title: 'City',
    // (one of Clay's kinds no other module claims: not deleted, merged or copied, as these rows must not be)
    kind: 'worldpart',
    seed() {
      // (the rows backwards: the scene's record is filled from the end, src/editor/seed.ts, and Layers lists it from the
      // start, so Buildings comes first)
      return [
        entity({ id: CITY_GROUP, name: 'City', kind: 'group', data: { undeletable: true, view: 'city', icon: 'buildings' } }),
        ...[...CITY_ROWS].reverse().map((r) => entity({ id: r.id, name: r.name, kind: 'worldpart', parentId: CITY_GROUP, data: { undeletable: true, layer: r.layer, icon: r.icon } })),
      ];
    },
    removed() { /* undeletable */ },
    viewHide() { sync(); },
    // the eye is the editor's view: play shows everything, and the editor its view again
    editing() { sync(); },
    gizmo: () => null,
    duplicable: () => false,
    // (the rows stay in the City group, and it at the top)
    canReparent: (e: EntityBase, parent: EntityBase | null) => (e.id === CITY_GROUP ? parent === null : parent?.id === CITY_GROUP),
  };
}
