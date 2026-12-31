// The share of a road's street lights that work, set by an agent (`__accra.lights.setRoad`): the same edit as the road's Properties make.
import { patchScope, roadIndex, wholeOf } from './roadEdit';

/** null when it was set, else why not */
export function roadLampShare(way: number, share: number): string | null {
  if (!roadIndex.byId.get(way)?.length) return `no road ${way}: its number is its OpenStreetMap way`;
  patchScope(wholeOf(way), (b) => ({ ...b, look: { ...b.look, lamps: share } }), 'Working street lights');
  return null;
}
