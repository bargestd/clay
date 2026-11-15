// Registry of authored streets and districts (docs/ARCHITECTURE.md §7.5.1). Each area's specs load lazily in the
// generation workers the first time a chunk overlaps its bounds (local metres).
import { LANDMARKS } from './landmarks.gen';
import type { HeroArea, HeroSpec } from './types';

interface AreaEntry {
  id: string;
  bounds: [number, number, number, number];
  load: () => Promise<HeroArea>;
  /** one of the route streets (Quality.heroRoutes) */
  route?: boolean;
}

export const HERO_AREAS: AreaEntry[] = [
  { id: 'airport-city', bounds: [3870, -1550, 5770, 120], load: () => import('./areas/airportCity').then((m) => m.default) },
  { id: 'airport-north', bounds: [4357, -639, 5418, 2046], load: () => import('./areas/airportNorth').then((m) => m.default) },
  { id: 'independence-ave', bounds: [1450, -6750, 4450, -2050], load: () => import('./areas/independenceAve').then((m) => m.default) },
  { id: 'n4-legon', bounds: [3000, 1300, 5100, 5500], load: () => import('./areas/n4Legon').then((m) => m.default) },
  { id: 'n1', bounds: [-7700, -4900, 4600, 1500], load: () => import('./areas/n1').then((m) => m.default) },
  { id: 'legon-hill', bounds: [2400, 4100, 3250, 4800], load: () => import('./areas/legonHill').then((m) => m.default) },
  { id: 'ug-south', bounds: [3300, 2100, 4550, 3500], load: () => import('./areas/ugSouth').then((m) => m.default) },
  { id: 'ug-campus', bounds: [2400, 3300, 4350, 5400], load: () => import('./areas/ugCampus').then((m) => m.default) },
  { id: 'oxford-st', bounds: [3800, -6550, 4500, -4630], load: () => import('./areas/oxfordSt').then((m) => m.default) },
  { id: 'ring-road', bounds: [-1450, -8800, 6050, -3800], load: () => import('./areas/ringRoad').then((m) => m.default) },
  { id: 'ministries', bounds: [2300, -6400, 3500, -5600], load: () => import('./areas/ministries').then((m) => m.default) },
  { id: 'cbd', bounds: [500, -8200, 2350, -5950], load: () => import('./areas/cbd').then((m) => m.default) },
  { id: 'cantonments', bounds: [4400, -4650, 7800, -1400], load: () => import('./areas/cantonments').then((m) => m.default) },
  { id: 'east-legon', bounds: [4650, 1430, 9980, 5100], load: () => import('./areas/eastLegon').then((m) => m.default) },
  { id: 'circle', bounds: [-560, -5980, 2500, -3420], load: () => import('./areas/circle').then((m) => m.default) },
  { id: 'la-labadi', bounds: [5540, -6640, 9640, -3750], load: () => import('./areas/laLabadi').then((m) => m.default) },
  { id: 'airport-residential', bounds: [1550, -1660, 4440, 560], load: () => import('./areas/airportResidential').then((m) => m.default) },
  { id: 'osu-labone', bounds: [3320, -6860, 6650, -4200], load: () => import('./areas/osuLabone').then((m) => m.default) },
  { id: 'korle-bu', bounds: [-2000, -9070, 230, -7070], load: () => import('./areas/korleBu').then((m) => m.default) },
  { id: 'kaneshie', bounds: [-3550, -5750, -550, -3310], load: () => import('./areas/kaneshie').then((m) => m.default) },
  { id: 'achimota', bounds: [200, 1440, 1500, 2470], load: () => import('./areas/achimota').then((m) => m.default) },
  { id: 'accra-academy', bounds: [-2990, -4480, -2240, -3920], load: () => import('./areas/accraAcademy').then((m) => m.default) },
  { id: 'achimota-mall', bounds: [-2500, 2950, -2150, 3320], load: () => import('./areas/achimotaMall').then((m) => m.default) },
  // the route streets (15 Oct 2026)
  { id: 'kn-avenue', bounds: [300, -7400, 1400, -4300], load: () => import('./areas/knAvenue').then((m) => m.default), route: true },
  { id: 'graphic-road', bounds: [-1150, -6300, 1050, -5250], load: () => import('./areas/graphicRoad').then((m) => m.default), route: true },
  { id: 'korle-bu-rrw', bounds: [-2250, -8550, 200, -5350], load: () => import('./areas/korleBuRrw').then((m) => m.default), route: true },
  { id: 'winneba-road', bounds: [-14150, -7300, -7000, -4200], load: () => import('./areas/winnebaRoad').then((m) => m.default), route: true },
  { id: 'busia-hwy', bounds: [-6850, -5600, -900, -3050], load: () => import('./areas/busiaHwy').then((m) => m.default), route: true },
  { id: 'nsawam-road', bounds: [-2950, -4550, 700, 3650], load: () => import('./areas/nsawamRoad').then((m) => m.default), route: true },
  // the N1's frontage, Tetteh Quarshie to Mallam (15 Nov 2026)
  { id: 'n1-route', bounds: [-7600, -4750, 4520, 1440], load: () => import('./areas/n1Route').then((m) => m.default), route: true },
  // hand-built landmark models (src/render/landmarks.ts draws them): their shipped footprints are left out
  ...LANDMARKS.map((l): AreaEntry => ({
    id: `landmark:${l.id}`, bounds: l.bounds,
    load: async () => ({ id: l.id, name: l.name, bounds: l.bounds, specs: l.replace.map((id) => ({ id, name: `replaced by ${l.id}`, skip: true, floors: 1, skin: [] })) }),
  })),
];

const loaded = new Map<string, Promise<HeroArea>>();
let routes = true;
/** the route streets' areas on or off (Quality.heroRoutes, from the worker's init) */
export function setHeroRoutes(on: boolean): void { routes = on; }

/** Specs of every area overlapping the box, by pack id (w123, r123, p123, ob123). */
export async function heroSpecsIn(x0: number, y0: number, x1: number, y1: number): Promise<Map<string, HeroSpec> | null> {
  let out: Map<string, HeroSpec> | null = null;
  for (const a of HERO_AREAS) {
    if (a.route && !routes) continue;
    const [ax0, ay0, ax1, ay1] = a.bounds;
    if (ax1 < x0 || ax0 > x1 || ay1 < y0 || ay0 > y1) continue;
    let p = loaded.get(a.id);
    if (!p) { p = a.load(); loaded.set(a.id, p); }
    const area = await p;
    out ??= new Map();
    for (const s of area.specs) out.set(s.id, s);
  }
  return out;
}
