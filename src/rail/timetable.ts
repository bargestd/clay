// The trains' timetable, the page's side: routes.json handed to Rust (wasm/accra-ground timetable.rs, where all of it is since
// 29 Dec 2026: where each train is at a time, and which level crossings are shut for it). The module must be loaded first
// (src/gen/groundKernel.ts initGround): the page and the street simulation's worker both do at their start.
import { groundApi, type Timetable } from '../gen/groundKernel';

export interface RouteFile { version: number; step: number;
  routes: { id: string; name: string; gauge: number; n: number; x0: number; y0: number; dx: number[]; dy: number[]; up: [number, number[]][]; stations: [string, number][] }[] }

/** along the train from its joint (the middle bogie): the end bogies, the noses */
export const BOGIE = 16.82, NOSE = 21.87;

export type { Timetable };
/** `stops`: the editor's, a route's own in place of its file's (src/rail/crossings.ts RailMade) */
export function timetable(f: RouteFile, stops?: (number[] | null)[]): Timetable {
  return new (groundApi().Timetable)(f.step, Float64Array.from(f.routes.flatMap((r, i) => { const s = stops?.[i] ?? r.stations.map(([, s]) => s); return [r.gauge, r.n, s.length, ...s]; })));
}
