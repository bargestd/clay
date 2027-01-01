// What Fly-to can find, as entries: the files' names (bookmarks, landmarks, places, names.json), the authored buildings, and what the city has its own names for: its fuel
// stations, trains, train stations, airport and mall, as the editor left them. Pure; called once in the worker (src/workers/search.worker.ts) and by tools/search/searchcheck.mjs.
import type { Bookmark, Landmark, Place } from '../data/manifest';
import { stationAsIs } from '../fuel';
import { stationName, stationWords } from '../fuel/names';
import { STATIONS } from '../fuel/stations.gen';
import type { FuelEdit } from '../fuel/types';
import { HERO_NAMES } from '../hero/names.gen';
import type { SavedRail } from '../rail/book';
import { renamed, sightsOf, type Sight } from '../services/sights';
import { TRAIN_LINES } from '../services/sights.gen';
import type { NamesData } from '../ui/labels';
import { GROUP, norm, type SearchItem } from './engine';

/** what the editor changed of the fuel stations and the railway (public/edits/world.json) */
export interface CityEdits { fuel?: Record<string, FuelEdit>; rail?: SavedRail | null }

/** a name of the map data that is one of the signed places' own entries, where that stands: it is there once, by the sign's */
function isSight(name: string, x: number, y: number, sights: readonly Sight[]): boolean {
  const n = norm(name);
  return sights.some((s) => Math.hypot(s.x - x, s.y - y) < 700 && [s.name, ...s.also, ...(s.kind === 'train' ? [s.name.replace(/ train station$/, '')] : [])].some((o) => norm(o) === n));
}
/** an entry by the city's own names (the mall, the airport), and by the ones the map data has */
const entry = (name: string, group: number, x: number, y: number): SearchItem => ({ ...renamed(name, group === GROUP.landmark || group === GROUP.building || group === GROUP.place), group, x, y });

/** every fuel station, one entry each (the editor selects the one chosen) */
export function fuelItems(edits: CityEdits['fuel'] = {}): SearchItem[] {
  return STATIONS.map((s) => stationAsIs(s, edits[s.id])).filter((s) => !s.hidden).map((s) => ({ name: stationName(s), words: stationWords(s), group: GROUP.fuel, x: s.x, y: s.y, fuel: s.id }));
}
export function trainStationItems(rail: CityEdits['rail']): SearchItem[] {
  return sightsOf(rail).filter((s) => s.kind === 'train').map(({ name, words, x, y }) => ({ name, words, group: GROUP.trainStation, x, y }));
}

/** the first names, there as soon as the worker is up */
export function firstItems(places: readonly Place[], bookmarks: readonly Bookmark[], landmarks: readonly Landmark[], edits: CityEdits): SearchItem[] {
  const sights = sightsOf(edits.rail), out: SearchItem[] = [];
  const put = (name: string, group: number, x: number, y: number): void => { if (!isSight(name, x, y, sights)) out.push(entry(name, group, x, y)); };
  for (const b of bookmarks) out.push({ name: b.name, group: GROUP.bookmark, x: b.x, y: b.y, bm: b.id });
  for (const { kind, name, also, words, x, y } of sights) if (kind !== 'train') out.push({ name, also, words, group: GROUP.landmark, x, y });
  for (const l of landmarks) if (l.x !== null && l.y !== null) put(l.name, GROUP.landmark, l.x, l.y);
  for (const p of places) put(p.n, p.t === 3 ? GROUP.landmark : p.t === 0 ? GROUP.area : GROUP.neighbourhood, p.x, p.y);
  for (const h of HERO_NAMES) if (h.n) put(h.n, GROUP.building, h.x, h.y);
  out.push(...fuelItems(edits.fuel), ...trainStationItems(edits.rail));
  // the passenger trains (src/rail/city.ts), one entry a line, at its middle: picked, the camera flies to the train. (Named from "train", so typing it finds them: "Train, Tema
  // Harbour - Afienya (Pesa Link 002)")
  TRAIN_LINES.forEach((l, k) => out.push({ name: `Train, ${l.n} (Pesa Link${l.g === 1435 ? ' 002' : ''})`, group: GROUP.train, x: l.x, y: l.y, train: k }));
  return out;
}

/** the detailed names (pipeline names.py): junctions, stops, public places, localities and estates, every named road */
export function moreItems(d: NamesData, edits: CityEdits): SearchItem[] {
  const sights = sightsOf(edits.rail), out: SearchItem[] = [];
  for (const [n, c, x, y] of d.pts) {
    const cat = d.cats[c];
    const group = cat === 'junction' ? GROUP.junction : cat === 'stop' ? GROUP.stop : cat === 'locality' || cat === 'estate' || cat === 'district' ? GROUP.neighbourhood : GROUP.place;
    if (group !== GROUP.place || !isSight(n, x, y, sights)) out.push(entry(n, group, x, y));
  }
  for (const r of d.roads) { const a = r.a, l = r.l[0]; out.push({ name: r.n, group: GROUP.street, x: a.length ? a[0] : l[0], y: a.length ? a[1] : l[1] }); }
  return out;
}
