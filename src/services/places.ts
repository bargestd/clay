// Where a vehicle is filled, mended, washed and resprayed: the pumps of the city's fuel stations, as the kit draws them, the chargers that stand at some, and the workshops
// (public/data/v1/services.json, made by tools/services/places.mjs). What is near a place is asked of a grid in Rust (wasm/accra-yard): a few cells, however many there are.
//
// Cost: 31 kB zipped and 111 kB of wasm, fetched when the game starts; 0.1 MB kept. Each question is well under a hundredth of a millisecond.
import { DATA_ROOT } from '../data/manifest';
import type { FuelEdit } from '../fuel/types';
import { servicesIn } from './map';
import { yardReady } from './model';
import { Places as Grid, solid, stands } from './wasm/accra_yard.js';

export { yardReady };

export const TRADES = ['Vulcanizer', 'Auto spraying', 'Car wash', 'Engine works'] as const;
/** 0 vulcanizer, 1 spraying, 2 car wash, 3 engine works (wasm/accra-yard yard.rs) */
export type Trade = 0 | 1 | 2 | 3;
export interface Workshop { id: string; /** its name on the sign, and the part of the city */ name: string; at: string; trade: Trade; x: number; y: number; /** the way to the road (degrees, clockwise from north) */ h: number; /** its sign in the signs' texture */ sign: number }
export interface Station { id: string; /** the part of the city it is in */ name: string; /** its company (src/fuel/atlas.ts COMPANIES) */ brand: string; x: number; y: number }
/** a place to stand at a pump: the dispenser, and a vehicle's middle at one side of it */
export interface Pump { station: Station; x: number; y: number; stands: { x: number; y: number; h: number }[] }
export interface ChargerAt { station: Station; x: number; y: number; /** over the ground there: the island's top */ up: number; h: number }
/** a workshop moved, turned, made another trade or taken away in the editor, by its id (public/edits/world.json `services`), or one added */
export type WorkshopEdit = Partial<Pick<Workshop, 'name' | 'at' | 'trade' | 'x' | 'y' | 'h' | 'sign'>> & { gone?: boolean };
export interface ServicesFile {
  v: number;
  stations: { id: string; b: string; n?: string; x: number; y: number; d: number[]; c?: [number, number, number, number]; e?: FuelEdit }[];
  workshops: { id: string; n: string; at: string; k: Trade; x: number; y: number; h: number; s: number }[];
}

const RAD = Math.PI / 180, /** from a dispenser's middle to the middle of a car beside it (m) */ BESIDE = 1.75;

export class ServicePlaces {
  workshops: Workshop[] = [];
  private stations: Station[] = [];
  /** the dispensers: x, y, the way one face looks; whose each is */
  private disp = new Float32Array(0); private of = new Uint16Array(0); private at: Float32Array = new Float32Array(0);
  private charge: ChargerAt[] = [];
  private pumps: Grid | null = null; private chargers: Grid | null = null; private shops: Grid | null = null; private sites: Grid | null = null;
  /** yards for the collision: x, y, heading, trade, how high the slab lies over the ground (wasm/accra-yard solid) */
  private yards: Float32Array = new Float32Array(0);
  /** changes with every change of what stands where */
  version = 0;

  private constructor(private readonly file: ServicesFile) {}
  /** read once. `fuel` and `mine`: the editor's changes to the stations and to the workshops */
  static async load(fuel: Record<string, FuelEdit> = {}, mine: Record<string, WorkshopEdit> = {}): Promise<ServicePlaces> {
    const [file] = await Promise.all([fetch(`${DATA_ROOT}services.json`).then((r) => { if (!r.ok) throw new Error(`services.json: ${r.status}`); return r.json() as Promise<ServicesFile>; }), yardReady]);
    return ServicePlaces.from(file, fuel, mine);
  }
  /** from a file already in hand (the playground's has one station and one workshop) */
  static async from(file: ServicesFile, fuel: Record<string, FuelEdit> = {}, mine: Record<string, WorkshopEdit> = {}): Promise<ServicePlaces> { await yardReady; const p = new ServicePlaces(file); await p.edited(fuel, mine); return p; }

  /** what the editor changed: a station moved or given other pumps is read off the kit again, one at a time */
  async edited(fuel: Record<string, FuelEdit>, mine: Record<string, WorkshopEdit> = {}): Promise<void> {
    const rows = [...this.file.stations], stale = Object.keys(fuel).filter((id) => JSON.stringify(fuel[id]) !== JSON.stringify(rows.find((s) => s.id === id)?.e));
    for (const s of rows) if (s.e && !fuel[s.id]) stale.push(s.id);
    if (stale.length) {
      const [{ placesOf }, { STATIONS }, { stationAsIs }] = await Promise.all([import('./pumps'), import('../fuel/stations.gen'), import('../fuel')]);
      for (const id of stale) {
        const k = rows.findIndex((s) => s.id === id), row = STATIONS.find((s) => s.id === id); if (k >= 0) rows.splice(k, 1); if (!row) continue;
        const s = stationAsIs(row, fuel[id]); if (s.hidden) continue;
        const p = placesOf(s), was = this.file.stations.find((o) => o.id === id), had = was?.c && p.charger;
        rows.push({ id, b: s.b, n: was?.n ?? s.n, x: s.x, y: s.y, d: p.dispensers.flatMap((d) => [(d.x - s.x) * 100, (d.y - s.y) * 100, d.h * 10]), ...(had ? { c: [(had.x - s.x) * 100, (had.y - s.y) * 100, had.up * 100, had.h * 10] as [number, number, number, number] } : {}) });
      }
    }
    const n = rows.reduce((a, s) => a + s.d.length / 3, 0); this.disp = new Float32Array(n * 3); this.of = new Uint16Array(n); this.stations = []; this.charge = [];
    let k = 0;
    for (const s of rows) {
      const station: Station = { id: s.id, name: s.n ?? '', brand: s.b, x: s.x, y: s.y }, i = this.stations.push(station) - 1;
      for (let j = 0; j < s.d.length; j += 3, k++) { this.disp[k * 3] = s.x + s.d[j] / 100; this.disp[k * 3 + 1] = s.y + s.d[j + 1] / 100; this.disp[k * 3 + 2] = (s.d[j + 2] / 10) * RAD; this.of[k] = i; }
      if (s.c) this.charge.push({ station, x: s.x + s.c[0] / 100, y: s.y + s.c[1] / 100, up: s.c[2] / 100, h: s.c[3] / 10 });
    }
    this.at = stands(this.disp, BESIDE);
    this.workshops = this.file.workshops.map((w) => ({ id: w.id, name: w.n, at: w.at, trade: w.k, x: w.x, y: w.y, h: w.h, sign: w.s }));
    for (const [id, e] of Object.entries(mine)) {
      const i = this.workshops.findIndex((w) => w.id === id), was = this.workshops[i] ?? { id, name: 'Workshop', at: '', trade: 0 as Trade, x: NaN, y: NaN, h: 0, sign: 0 }, { gone, ...rest } = e, now = { ...was, ...rest };
      if (gone || !Number.isFinite(now.x + now.y)) { if (i >= 0) this.workshops.splice(i, 1); } else if (i >= 0) this.workshops[i] = now; else this.workshops.push(now);
    }
    const xy = (l: readonly { x: number; y: number }[]): Float32Array => Float32Array.from(l.flatMap((p) => [p.x, p.y]));
    for (const g of [this.pumps, this.chargers, this.shops, this.sites]) g?.free();
    this.pumps = new Grid(Float32Array.from({ length: n * 2 }, (_, i) => this.disp[(i >> 1) * 3 + (i & 1)])); this.chargers = new Grid(xy(this.charge)); this.shops = new Grid(xy(this.workshops)); this.sites = new Grid(xy(this.stations));
    this.yards = Float32Array.from(this.workshops.flatMap((w) => [w.x, w.y, w.h * RAD, w.trade, 0.03])); this.version++; servicesIn(this);
  }

  /** the dispenser nearest to a place, within `reach` m: its number, or -1 */
  pumpNear(x: number, y: number, reach: number): number { return this.pumps?.near(x, y, reach) ?? -1; }
  /** the charger nearest to a place, within `reach` m */
  chargerNear(x: number, y: number, reach: number): number { return this.chargers?.near(x, y, reach) ?? -1; }
  /** the workshop nearest to a place, within `reach` m */
  shopNear(x: number, y: number, reach: number): Workshop | null { const i = this.shops?.near(x, y, reach) ?? -1; return i < 0 ? null : this.workshops[i]; }
  chargerAt(i: number): ChargerAt { return this.charge[i]; }
  pumpX(i: number): number { return this.disp[i * 3]; }
  pumpY(i: number): number { return this.disp[i * 3 + 1]; }
  stationOf(i: number): Station { return this.stations[this.of[i]]; }
  /** all of one dispenser (for a tool, a test: the game asks the numbers above) */
  pump(i: number): Pump { return { station: this.stationOf(i), x: this.pumpX(i), y: this.pumpY(i), stands: [0, 1].map((s) => ({ x: this.at[i * 6 + s * 3], y: this.at[i * 6 + s * 3 + 1], h: this.at[i * 6 + s * 3 + 2] })) }; }
  get pumpCount(): number { return this.of.length; }
  get chargerCount(): number { return this.charge.length; }
  /** everything there is, for the maps' signs (a station with no pump drawn is not one) */
  get all(): { stations: readonly Station[]; charge: readonly ChargerAt[]; workshops: readonly Workshop[] } { return { stations: [...new Set(this.of)].map((i) => this.stations[i]), charge: this.charge, workshops: this.workshops }; }

  /** the nearest of each from anywhere, for the map: a station with fuel, one with a charger, a workshop */
  nearest(x: number, y: number): { fuel: Station | null; charge: ChargerAt | null; shop: Workshop | null } {
    const f = this.pumps?.nearest(x, y) ?? -1, c = this.chargers?.nearest(x, y) ?? -1, w = this.shops?.nearest(x, y) ?? -1;
    return { fuel: f < 0 ? null : this.stationOf(f), charge: c < 0 ? null : this.charge[c], shop: w < 0 ? null : this.workshops[w] };
  }
  /** all of a kind within `reach` m, nearest first, for a map's signs */
  stationsNear(x: number, y: number, reach: number, cap: number): Station[] { return [...(this.sites?.within(x, y, reach, cap) ?? [])].map((i) => this.stations[i]); }
  chargersNear(x: number, y: number, reach: number, cap: number): ChargerAt[] { return [...(this.chargers?.within(x, y, reach, cap) ?? [])].map((i) => this.charge[i]); }
  shopsNear(x: number, y: number, reach: number, cap: number): Workshop[] { return [...(this.shops?.within(x, y, reach, cap) ?? [])].map((i) => this.workshops[i]); }
  /** what stands solid of the workshops in a square of the city, in the market stands' records (wasm/accra-trade `citySolid`): the collision's worker lays them on the ground */
  solid(x0: number, y0: number, x1: number, y1: number): Float32Array { return solid(this.yards, x0, y0, x1, y1); }
}
