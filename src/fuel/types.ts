// Fuel stations (Kobina, 15 Oct 2026; upgraded 1 Jan 2027, docs/research/fuel-stations/README.md): one row a station, decided offline by tools/fuel/stations.py and
// tools/fuel/plots.py from OSM and the building and road stages. What a row says is built by wasm/accra-fuel in its company's colours (wasm/accra-fuel/src/brand.rs);
// every part of it can be changed by hand in the editor (FuelEdit), and its ground is a drawn surface like any other (src/fuel/ground.ts).
import type { PaveLook } from '../data/worldEdits';
import type { Company } from './atlas';

/** what a shop can be: one walks in; lit and stocked behind its glass, its door shut; a cashier's cabin; its shutter down */
export const SHOP_KINDS = ['open', 'glass', 'kiosk', 'shut'] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];
/** a shop: its kind, its middle (x, y), the way its front looks (degrees from north), its width and depth */
export type Shop = [ShopKind, number, number, number, number, number];
/** what a station can be without (wasm/accra-fuel station.rs `part`) */
export const WITHOUT = { lights: 1, hung: 2, guards: 4, dress: 8, air: 16, name: 32 } as const;
export type Part = keyof typeof WITHOUT;
/** its forecourt: what it is made of (src/data/worldEdits.ts SURFACE_MATS), how it is paved, its outline (local metres, no point twice) */
export interface Forecourt { m: number; ring: [number, number][]; pave?: PaveLook }

/** One station, in the frame's local metres (x east, y north). */
export interface StationRow {
  /** OSM element (n123 node, w123 way, r123 relation) */
  id: string;
  /** its company */
  b: Company;
  /** the part of the city it is in: the one its own name says, else the nearest (tools/fuel/plots.py area_at) */
  n?: string;
  /** the footprint the canopy stands on (pack id as the hero specs write it): the buildings leave it to the station */
  fp?: string;
  /** other footprints left out: a second outline of the canopy, a booth under it, the building its shop stands for */
  fx?: string[];
  /** canopy centre, length along `h`, depth across it (0: no canopy, only pumps and the sign) */
  x: number; y: number; L: number; D: number;
  /** bearing of the canopy's length (degrees from north) */
  h: number;
  /** soffit height above the forecourt (m) */
  H: number;
  /** pump islands: [rows across the depth, islands along the length]; pumps an island (none: as many as it has room for, 1 or 2) */
  i?: [number, number]; p?: number;
  /** the islands stand across the canopy, not along it (none: as its company has them) */
  a?: boolean;
  /** the canopy's form (none: its company's) */
  f?: 'flat' | 'arch';
  /** the sign by the road: [x, y, facing bearing, its height (none: 6.4 to 7.4 m)] */
  t?: [number, number, number, number?];
  /** entry and exit signs by the road: [x, y, facing bearing, 0 entry or 1 exit] */
  e?: [number, number, number, number][];
  s?: Shop;
  g?: Forecourt;
  /** where the kerb by the road is lowered for its entry and exit: [x, y, the way along the kerb with the road on its left (degrees), how long, how deep the footway ramps behind it] */
  k?: [number, number, number, number, number][];
  /** how worn it is, 0 new to 1 long neglected (none: by its number) */
  w?: number;
  /** what it is without */
  no?: Part[];
  /** left out (a station closed or wrongly mapped) */
  hidden?: boolean;
}

/** A station changed by hand in the editor (src/editor/modules/fuel.tsx), saved in public/edits/world.json `fuel` by its id: only what differs from its row. `t`, `s`,
 *  `g`: null takes it away; `keep` shows again the footprints the station hid where it first stood (`fp`, `fx`: when it had been put on the wrong building). */
export type FuelEdit = Partial<Pick<StationRow, 'b' | 'x' | 'y' | 'L' | 'D' | 'h' | 'H' | 'i' | 'p' | 'a' | 'f' | 'e' | 'k' | 'w' | 'no' | 'hidden'>> & {
  t?: [number, number, number, number?] | null; s?: Shop | null; g?: Forecourt | null; keep?: boolean;
};
