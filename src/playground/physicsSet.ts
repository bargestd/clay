// The materials playground's yard (src/playground/physics.tsx): a concrete floor with the things on it, seven other grounds to walk,
// skid and drop on, a tank of water, and a plain piece of every material. Map axes (east, north, up); the kinds are the engine's own.
import type { SavedMatter, ThingDoc } from '../matter/doc';
import type { Lists } from '../matter/protocol';

/** material, west, south, east, north */
export const GROUND: [string, number, number, number, number][] = [
  ['concrete', -20, -18, 20, 22], ['asphalt', -260, -240, -20, 240], ['asphalt', -20, -240, 20, -18], ['asphalt', -20, 22, 20, 240], ['asphalt', 34, -240, 260, 240], ['asphalt', 20, -240, 34, -14], ['asphalt', 20, 14, 34, 240],
  ['ground', 20, 10, 34, 14], ['sand', 20, 6, 34, 10], ['grass', 20, 2, 34, 6], ['mud', 20, -2, 34, 2], ['gravel', 20, -6, 34, -2], ['ceramic', 20, -10, 34, -6], ['terrazzo', 20, -14, 34, -10],
];
/** west, south, east, north, how deep */
export const TANK = [-31, -1.5, -24, 4.5, 1.7] as const;

type Row = [kind: string, east: number, north: number, turn?: number, up?: number];
// (their fronts are to the south, where the page looks from)
const ROWS: Row[] = [
  ['container_shop', -16, 17, 180], ['wood_kiosk', -10.6, 17, 180], ['booth', -7.4, 17, 180], ['shop_glass', -3.4, 17, 180], ['window', 0, 17, 180], ['block_wall', 4, 17, 180], ['gate', 9.6, 17, 180], ['fence', 14.4, 17, 180],
  ['polytank', -17.4, 4], ['windscreen', -14.4, 4, 180], ['road_sign', -12.2, 4, 180], ['bollard', -10.4, 4], ['drum', -8.8, 4], ['gas', -7.6, 4], ['table', -5, 4], ['chair', -3.2, 3.8, 200], ['chair', -2.3, 4.1, 150], ['tarpaulin', 2, 4.3], ['mattress', 6.4, 4.1], ['rice', 8.6, 4], ['rice', 9.7, 4.2, 20], ['tyre', 11.6, 4], ['rock', 13.4, 4], ['kerb', 15.2, 4],
  ['bottle', -5.3, 3.95, 0, 0.75], ['pot', -4.8, 4.05, 0, 0.75], ['bottle', -5.12, 3.8, 0, 0.75],
  ['block', -17, -8, 12], ['brick', -16.2, -8, -20], ['brick', -15.85, -8.15, 40], ['tile', -15, -8, 8], ['stone', -14.2, -8], ['manhole', -13.2, -8], ['roof_sheet', -11.6, -8, 5], ['plank', -9.2, -7.9, 6], ['odum_plank', -9.2, -8.4, -4], ['bamboo', -6.4, -8, 3], ['jerrycan', -4.4, -8, 20], ['water_bottle', -3.7, -8], ['carton', -2.9, -8, 15], ['carton', -2.86, -8.02, 32, 0.301], ['yam', -2, -8, 30], ['yam', -1.95, -8.22, 22],
  ['tomatoes', -1.3, -8], ['tomatoes', -1.22, -7.98], ['tomatoes', -1.26, -8.07], ['tomatoes', -1.19, -8.07], ['coconut', -0.5, -8], ['coconut', -0.28, -8.1], ['bottle', 0.4, -8],
  ['car', -17.5, -28, 90], ['car', -12.5, -28], ['dummy', -8.6, -28, 180], ['goat', -6.9, -28, 30], ['cow', -4, -28], ['lamp_post', -0.6, -28, 180], ['concrete_pole', 3, -28], ['guard_rail', 9, -28, 180],
];
export function start(lists: Lists): SavedMatter {
  const things: ThingDoc[] = [], put = (kind: string, e: number, n: number, turn = 0, up = 0): void => { things.push({ id: `${kind.replace('sample:', '')}-${things.length}`, n: things.length, kind, at_m: [e, n, up], turn_deg: turn, set: {} }); };
  for (const r of ROWS) put(...r);
  lists.kinds.filter((k) => k.group === 'Samples').forEach((k, i) => put(k.id, 2.4 + (i % 14) * 1.2, -8.2 - Math.floor(i / 14) * 1.6, 0));
  return { version: 1, things, kinds: {}, materials: {} };
}
