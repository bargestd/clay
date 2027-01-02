// The city's pumps, chargers, workshops, train stations, airport and mall as the maps show them (src/ui/minimap.ts, src/ui/bigMap.ts; drawn by src/workers/minimap.worker.ts): all of them once, when they are read and when the editor
// changes them, and what stands under a place on the big map, by name. Nothing a frame: which signs a view has is asked in the maps' worker, in Rust (wasm/accra-map signs.rs).
import type { Company } from '../fuel/atlas';
import { COMPANY } from '../fuel/names';
import type { ServicePlaces } from './places';
import type { Sight } from './sights';

/** the signs: a pump, a charger, a workshop, a train station, the airport, the mall; +8: the nearest of its kind to the player */
export const SIGN = { fuel: 0, charge: 1, shop: 2, train: 3, airport: 4, mall: 5, nearest: 8 } as const;

let held: ServicePlaces | null = null, sights: readonly Sight[] = [];
const fns: (() => void)[] = [];
/** told when any of the places are in, and each time they change */
export function whenPlaces(f: () => void): void { fns.push(f); if (held || sights.length) f(); }
export function servicesIn(p: ServicePlaces): void { held = p; for (const f of fns) f(); }
export function sightsIn(l: readonly Sight[]): void { sights = l; for (const f of fns) f(); }

/** x, y and which, three a sign, in the order they are drawn: the pumps under the rest, the places there are few of over them */
export function signsOf(): Float32Array {
  const a = held?.all, rows: [readonly { x: number; y: number }[], number][] = a ? [[a.stations, SIGN.fuel], [a.charge, SIGN.charge], [a.workshops, SIGN.shop]] : [];
  for (const s of sights) rows.push([[s], SIGN[s.kind]]);
  const out = new Float32Array(rows.reduce((n, [l]) => n + l.length * 3, 0)); let n = 0;
  for (const [l, k] of rows) for (const s of l) { out[n++] = s.x; out[n++] = s.y; out[n++] = k; }
  return out;
}

/** before the front door of the sight whose sign stands at a place, where it has one */
export const doorOf = (x: number, y: number): Sight['door'] => sights.find((s) => s.x === x && s.y === y)?.door;

/** a station's name on a panel or a map: "BoilMax Tabora" */
export const stationName = (s: { name: string; brand: string }): string => `${COMPANY[s.brand as Company]?.name ?? 'Filling station'}${s.name ? ` ${s.name}` : ''}`;

/** the sign under a place (within `reach` m), the nearest of any kind: where it is, its name, what is done there. `dots`: the pumps are too small to pick */
export function signAt(x: number, y: number, reach: number, trades: readonly string[], dots: boolean): { x: number; y: number; name: string; what: string } | null {
  const far = (q: { x: number; y: number } | null | undefined): number => (q ? Math.hypot(q.x - x, q.y - y) : Infinity);
  let sight: Sight | null = null, e = reach; for (const s of sights) if (far(s) <= e) { e = far(s); sight = s; }
  const p = dots ? null : held, w = p?.shopNear(x, y, reach), c = p?.chargersNear(x, y, reach, 1)[0], s = p?.stationsNear(x, y, reach, 1)[0], a = far(w), b = far(c), d = far(s);
  // (they lie over the others)
  if (sight && e <= Math.min(a, b, d) + reach / 3) return { x: sight.x, y: sight.y, name: sight.name, what: sight.what };
  if (Math.min(a, b, d) === Infinity) return null;
  return a <= b && a <= d ? { x: w!.x, y: w!.y, name: w!.name, what: `${trades[w!.trade]}: repair, tyres, wash, respray` } : b <= d + 6 ? { x: c!.x, y: c!.y, name: stationName(c!.station), what: 'Fuel, and a charger' } : { x: s!.x, y: s!.y, name: stationName(s!), what: 'Fuel' };
}
