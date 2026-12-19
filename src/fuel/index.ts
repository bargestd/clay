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
    const { t, ...rest } = ed;
    Object.assign(s, rest);
    if (t === null) delete s.t; else if (t) s.t = t;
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

/** Stations whose canopy centre lies in the box (a chunk: each station belongs to one). */
export function stationsIn(x0: number, y0: number, x1: number, y1: number): StationRow[] {
  if (!on) return [];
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
export function fuelSkips(x0: number, y0: number, x1: number, y1: number): HeroSpec[] {
  const out: HeroSpec[] = [];
  for (const s of stationsIn(x0 - 60, y0 - 60, x1 + 60, y1 + 60)) {
    // (unless the editor kept them: the station had been put on the wrong building)
    if (edits[s.id]?.keep) continue;
    for (const id of s.fp ? [s.fp, ...(s.fx ?? [])] : s.fx ?? []) out.push({ id, name: 'under a fuel station canopy (src/gen/fuel/kit.ts)', skip: true, floors: 1, skin: [] });
  }
  return out;
}

/** Where a station's forecourt is clear (fuelWallCutIn, below) for the walls' kernel, which tests it itself (wasm/accra-gen forecourts.rs): a station its middle, its axes,
 *  half its sides, the way to its totem, how many signs and their ends (null: none near) */
export function fuelCutRows(x0: number, y0: number, x1: number, y1: number): Float64Array | null {
  const near = stationsIn(x0 - 90, y0 - 90, x1 + 90, y1 + 90);
  return near.length ? Float64Array.from(near.flatMap((s) => { const c = forecourtOf(s); return [c.x, c.y, c.ux, c.uy, c.hu, c.hv, c.ax, c.ay, c.e.length, ...c.e.flatMap((g) => [g[0], g[1]])]; })) : null;
}
function forecourtOf(s: StationRow) {
  const t = (s.h * Math.PI) / 180;
  return { x: s.x, y: s.y, ux: Math.sin(t), uy: Math.cos(t), hu: Math.max(s.L, 8) / 2 + 6, hv: Math.max(s.D, 6) / 2 + 6,
    ax: s.t ? s.t[0] - s.x : 0, ay: s.t ? s.t[1] - s.y : 0, e: s.e ?? [] };
}

/** Where a station's forecourt is clear (src/gen/walls.ts `cut`, and the rule-placed kiosks, stalls and billboards in
 *  src/gen/roads.ts): within 6 m of the canopy, along the frontage from the canopy to the totem by the road, and within
 *  3 m of the entry and exit signs (the plots' compound walls otherwise closed the forecourts off, and the roadside
 *  kiosks stood on the totems). Decided per chunk: null where no station is near (most chunks: no test at all), else a
 *  test over the few that are. */
export function fuelWallCutIn(x0: number, y0: number, x1: number, y1: number): ((x: number, y: number) => boolean) | null {
  const near = stationsIn(x0 - 90, y0 - 90, x1 + 90, y1 + 90);
  if (!near.length) return null;
  const st = near.map(forecourtOf);
  return (x, y) => {
    for (const s of st) {
      const dx = x - s.x, dy = y - s.y;
      if (Math.abs(dx * s.ux + dy * s.uy) <= s.hu && Math.abs(dx * s.uy - dy * s.ux) <= s.hv) return true;
      const l2 = s.ax * s.ax + s.ay * s.ay;
      if (l2 > 0) {
        const k = Math.max(0, Math.min(1, (dx * s.ax + dy * s.ay) / l2));
        const ex = dx - s.ax * k, ey = dy - s.ay * k;
        if (ex * ex + ey * ey <= 64) return true;
      }
      for (const g of s.e) if ((x - g[0]) ** 2 + (y - g[1]) ** 2 <= 9) return true;
    }
    return false;
  };
}
