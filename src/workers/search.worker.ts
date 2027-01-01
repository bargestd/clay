// Fly-to search in a worker: it reads the names itself (src/search/places.ts), so neither the parse nor a query's ranking (wasm/accra-search) ever runs on the main thread. The
// page sends what was typed and the camera's position; the worker answers with the best matches.
import { GROUP, type SearchHit, type SearchItem } from '../search/engine';
import type { SearchIndex } from '../search/index';
import { firstItems, fuelItems, moreItems, trainStationItems, type CityEdits } from '../search/places';
import type { Bookmark, Landmark, Place } from '../data/manifest';
import type { NamesData } from '../ui/labels';

export type SearchRequest =
  | { type: 'init'; dataRoot: string; files: { places: string; bookmarks: string; landmarks: string }; areas: SearchItem[]; edits: CityEdits }
  | { type: 'areas'; areas: SearchItem[] }
  /** the fuel stations or the railway changed in the editor */
  | { type: 'edits'; edits: CityEdits }
  | { type: 'query'; id: number; q: string; x: number; y: number; limit?: number };

export type SearchResponse =
  | { type: 'ready'; size: number }
  | { type: 'result'; id: number; hits: SearchHit[]; ms: number };

let index: SearchIndex | null = null, edits: CityEdits = {}, areas: SearchItem[] = [];
let latest: Extract<SearchRequest, { type: 'query' }> | null = null;

const post = (m: SearchResponse) => (self as unknown as Worker).postMessage(m);
const get = <T>(url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(`${url}: ${r.status}`))));
const ready = (): void => { post({ type: 'ready', size: index!.size }); if (latest) answer(latest); };

async function init(m: Extract<SearchRequest, { type: 'init' }>): Promise<void> {
  edits = m.edits; areas = m.areas;
  const [wasm, own, places, bookmarks, landmarks] = await Promise.all([
    import('../wasm/search/accra_search.js'), import('../search/index'), get<Place[]>(m.dataRoot + m.files.places), get<Bookmark[]>(m.dataRoot + m.files.bookmarks), get<Landmark[]>(m.dataRoot + m.files.landmarks),
  ]);
  await wasm.default();
  const held = new own.SearchIndex();
  held.add(firstItems(places, bookmarks, landmarks, edits));
  held.add(areas);
  index = held;
  ready();
  const d = await get<NamesData>(m.dataRoot + 'names.json').catch(() => null);
  if (!d) return;
  held.add(moreItems(d, edits));
  ready();
}

function answer(m: Extract<SearchRequest, { type: 'query' }>): void {
  if (!index) return;
  const t0 = performance.now();
  const hits = index.search(m.q, m.x, m.y, m.limit);
  post({ type: 'result', id: m.id, hits, ms: performance.now() - t0 });
}

self.onmessage = (e: MessageEvent<SearchRequest>) => {
  const m = e.data;
  if (m.type === 'init') init(m).catch((err: unknown) => console.error('search', err));
  else if (m.type === 'areas') { areas = m.areas; index?.add(areas, GROUP.named); }
  else if (m.type === 'edits') { edits = m.edits; index?.add(fuelItems(edits.fuel), GROUP.fuel); index?.add(trainStationItems(edits.rail), GROUP.trainStation); }
  else if (m.type === 'query') { latest = m; answer(m); }
};
