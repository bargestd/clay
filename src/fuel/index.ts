// The fuel stations a chunk holds (generation workers): the rows of stations.gen.ts with the hand overrides merged,
// in a grid of 500 m cells made once, so a chunk's stations are a lookup. Quality.fuel switches them (from the
// workers' init); off, no station is built and their canopy footprints stay with the buildings.
import type { HeroSpec } from '../hero/types';
import { OVERRIDES } from './overrides';
import { STATIONS } from './stations.gen';
import type { FuelEdit, StationRow } from './types';

const CELL = 500;
let on = false;
let grid: Map<number, StationRow[]> | null = null;
/** the editor's changes (public/edits/world.json `fuel`), by station id */
let edits: Record<string, FuelEdit> = {};
const key = (x: number, y: number) => (Math.floor(x / CELL) + 32768) * 65536 + (Math.floor(y / CELL) + 32768);

export function setFuel(v: boolean): void { on = v; }

/** the editor's changes to the stations (from the page's edits message): the grid is made again with them */
export function setFuelEdits(e: Record<string, FuelEdit>): void { edits = e; grid = null; }

/** a station as it stands: its row, the hand overrides (src/fuel/overrides.ts), then the editor's changes */
export function stationAsIs(s0: StationRow, ed: FuelEdit | undefined): StationRow {
  const o = OVERRIDES[s0.id];
  if (!o && !ed) return s0;
  const s: StationRow = { ...s0, ...o };
  if (ed) {
    const { t, s: shop, g, ...rest } = ed;
    Object.assign(s, rest);
    if (t === null) delete s.t; else if (t) s.t = t;
    if (shop === null) delete s.s; else if (shop) s.s = shop;
    if (g === null) delete s.g; else if (g) s.g = g;
  }
  return s;
}

function build(): Map<number, StationRow[]> {
  const g = new Map<number, StationRow[]>();
  for (const s0 of STATIONS) {
    const s = stationAsIs(s0, edits[s0.id]);
    if (s.hidden) continue;
    const k = key(s.x, s.y);
    let a = g.get(k);
    if (!a) g.set(k, (a = []));
    a.push(s);
  }
  return g;
}

/** every station that stands, as it stands now */
export function stationsNow(): StationRow[] { grid ??= build(); return [...grid.values()].flat(); }

/** Stations whose canopy centre lies in the box (a chunk: each station belongs to one). `always`: whatever the preset draws
 *  (the game's collision is the same on all of them: src/gen/solids.ts) */
export function stationsIn(x0: number, y0: number, x1: number, y1: number, always = false): StationRow[] {
  if (!on && !always) return [];
  grid ??= build();
  const out: StationRow[] = [];
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor((x1 - 1e-6) / CELL); cx++) {
    for (let cy = Math.floor(y0 / CELL); cy <= Math.floor((y1 - 1e-6) / CELL); cy++) {
      const a = grid.get((cx + 32768) * 65536 + (cy + 32768));
      if (a) for (const s of a) if (s.x >= x0 && s.x < x1 && s.y >= y0 && s.y < y1) out.push(s);
    }
  }
  return out;
}

/** The footprints under the stations' canopies, as skip specs: the buildings leave them to the kit. Every station
 *  whose canopy footprint could be in the box (canopies reach at most ~40 m from their centre). */
export function fuelSkips(x0: number, y0: number, x1: number, y1: number, always = false): HeroSpec[] {
  const out: HeroSpec[] = [];
  for (const s of stationsIn(x0 - 60, y0 - 60, x1 + 60, y1 + 60, always)) {
    // (unless the editor kept them: the station had been put on the wrong building)
    if (edits[s.id]?.keep) continue;
    for (const id of s.fp ? [s.fp, ...(s.fx ?? [])] : s.fx ?? []) out.push({ id, name: 'a fuel station stands here (src/fuel)', skip: true, floors: 1, skin: [] });
  }
  return out;
}

/** Where a station's forecourt is clear, for what keeps off it (the compound walls, src/gen/walls.ts, and the rule-placed
 *  billboards, src/gen/roads.ts): within 6 m of the canopy, along the frontage from the canopy to the totem by the road,
 *  and within 3 m of the entry and exit signs (the plots' compound walls otherwise closed the forecourts off, and the
 *  roadside kiosks stood on the totems). Tested in wasm/accra-gen forecourts.rs: a station its middle, its axes, half its
 *  sides, the way to its totem, how many signs and their ends (null: none near, most chunks). The ground laid for it and its shop are outlines
 *  after it: half a side of -1, how far it reaches, its corners for the signs. `always`: as stationsIn has it */
export function fuelCutRows(x0: number, y0: number, x1: number, y1: number, always = false): Float64Array | null {
  const near = stationsIn(x0 - 90, y0 - 90, x1 + 90, y1 + 90, always);
  return near.length ? Float64Array.from(near.flatMap((s) => { const c = forecourtOf(s); return [c.x, c.y, c.ux, c.uy, c.hu, c.hv, c.ax, c.ay, c.e.length, ...c.e.flatMap((g) => [g[0], g[1]]), ...outline(s.g?.ring), ...outline(shopOf(s))]; })) : null;
}
const outline = (r: readonly (readonly [number, number])[] | undefined): number[] => (r && r.length > 2 ? [r[0][0], r[0][1], 0, 1, -1, Math.max(...r.map((p) => Math.hypot(p[0] - r[0][0], p[1] - r[0][1]))), 0, 0, r.length, ...r.flat()] : []);
/** the corners a metre round its shop */
function shopOf(s: StationRow): [number, number][] | undefined {
  if (!s.s) return undefined; const [, x, y, h, w, d] = s.s, a = (h * Math.PI) / 180, [u, v] = [w / 2 + 1, d / 2 + 1];
  return ([[-u, -v], [u, -v], [u, v], [-u, v]] as const).map(([p, q]) => [x + Math.cos(a) * p + Math.sin(a) * q, y - Math.sin(a) * p + Math.cos(a) * q]);
}
function forecourtOf(s: StationRow) {
  const t = (s.h * Math.PI) / 180;
  return { x: s.x, y: s.y, ux: Math.sin(t), uy: Math.cos(t), hu: Math.max(s.L, 8) / 2 + 6, hv: Math.max(s.D, 6) / 2 + 6,
    ax: s.t ? s.t[0] - s.x : 0, ay: s.t ? s.t[1] - s.y : 0, e: s.e ?? [] };
}
