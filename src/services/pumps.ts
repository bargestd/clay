// Where a vehicle stands to be filled at a station, and where its charger goes: asked of the layout that the stations themselves are drawn from (wasm/accra-fuel, through
// wasm/accra-yard `forecourts`), so a pump is where its pump is drawn whatever the row, the company or the editor says. Used by tools/services/places.mjs for every station, and by the page
// for one the editor has changed since (src/services/places.ts). No loop over the city here.
import { stationRows } from '../fuel/row';
import type { StationRow } from '../fuel/types';
import { charger_place, forecourts } from './wasm/accra_yard.js';

/** a pump: its middle (the city's metres), and the way one of its two faces looks (degrees, clockwise from north); the other looks away from it */
export interface Dispenser { x: number; y: number; h: number }
/** a charger's place on an island: its middle, how high the island is there, and the way along the island */
export interface Charger { x: number; y: number; up: number; h: number }
export interface StationPlaces { dispensers: Dispenser[]; charger: Charger | null }
/** numbers a place (wasm/accra-yard PLACE): which station, what (0 a pump), its company, x, y, the way it faces, how high, how worn */
const PLACE = 8;

/** (the module has to be in: src/services/model.ts yardReady) */
export function placesOf(s: StationRow): StationPlaces {
  const row = stationRows([s]), p = forecourts(row), dispensers: Dispenser[] = []; for (let k = 0; k < p.length; k += PLACE) if (p[k + 1] === 0) dispensers.push({ x: p[k + 3], y: p[k + 4], h: p[k + 5] });
  const c = charger_place(row); return { dispensers, charger: c.length ? { x: c[0], y: c[1], up: c[3], h: c[2] } : null };
}
