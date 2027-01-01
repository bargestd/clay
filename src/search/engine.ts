// Fly-to search, what the page and its worker share: the kinds of places, an entry, and how a name is written for the match. The ranking is in Rust (wasm/accra-search, which
// says how a name matches), held by the worker (./index.ts, src/workers/search.worker.ts), so typing never costs the frame.

export interface SearchItem {
  name: string;
  /** index into GROUPS */
  group: number;
  /** local metres */
  x: number;
  y: number;
  /** what it was called before, or is as well: it is found by these too, and the one it was found by is told beside its name */
  also?: string[];
  /** what else finds it ("fuel station" for a filling station): not told */
  words?: string[];
  /** a bookmark's id (flies with its own view) */
  bm?: string;
  /** a fuel station's id (src/fuel: the editor selects it) */
  fuel?: string;
  /** a train's index (src/rail/city.ts: the camera flies to where it will be) */
  train?: number;
}

export const GROUPS = ['Bookmark', 'Landmark', 'Building', 'Area', 'Neighbourhood', 'Named', 'Junction', 'Street', 'Place', 'Stop', 'Fuel station', 'Train', 'Train station'];
export const GROUP = { bookmark: 0, landmark: 1, building: 2, area: 3, neighbourhood: 4, named: 5, junction: 6, street: 7, place: 8, stop: 9, fuel: 10, train: 11, trainStation: 12 } as const;

/** a place found: the tier it matched in (wasm/accra-search), and which of its other names it was found by, if one of those */
export interface SearchHit extends Omit<SearchItem, 'also' | 'words'> { tier: number; as?: string }

/** lower case, accents stripped, punctuation as spaces: "Labadí Beach" -> "labadi beach" (the accents by the browser's own Unicode) */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}
