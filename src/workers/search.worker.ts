// Fly-to search in a worker (src/editor/search/engine.ts): it reads the names itself (bookmarks, landmarks, places,
// the authored buildings, names.json), so neither the parse nor a query's ranking ever runs on the main thread. The
// page sends what was typed and the camera's position; the worker answers with the best matches.
import { GROUP, SearchIndex, type SearchItem } from '../editor/search/engine';
import { HERO_NAMES } from '../hero/names.gen';
import { STATIONS } from '../fuel/stations.gen';
import { stationName, type PlacePt } from '../fuel/names';
import type { Bookmark, Landmark, Place } from '../data/manifest';
import type { NamesData } from '../ui/labels';

export type SearchRequest =
  | { type: 'init'; dataRoot: string; files: { places: string; bookmarks: string; landmarks: string }; areas: SearchItem[] }
  | { type: 'areas'; areas: SearchItem[] }
  | { type: 'query'; id: number; q: string; x: number; y: number; limit?: number };

export type SearchResponse =
  | { type: 'ready'; size: number }
  | { type: 'result'; id: number; hits: ReturnType<SearchIndex['search']>; ms: number };

const index = new SearchIndex();
let latest: Extract<SearchRequest, { type: 'query' }> | null = null;

const post = (m: SearchResponse) => (self as unknown as Worker).postMessage(m);
const get = <T>(url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(`${url}: ${r.status}`))));

async function init(m: Extract<SearchRequest, { type: 'init' }>): Promise<void> {
  const [places, bookmarks, landmarks] = await Promise.all([
    get<Place[]>(m.dataRoot + m.files.places), get<Bookmark[]>(m.dataRoot + m.files.bookmarks), get<Landmark[]>(m.dataRoot + m.files.landmarks),
  ]);
  const items: SearchItem[] = [];
  for (const b of bookmarks) items.push({ name: b.name, group: GROUP.bookmark, x: b.x, y: b.y, bm: b.id });
  for (const l of landmarks) if (l.x !== null && l.y !== null) items.push({ name: l.name, group: GROUP.landmark, x: l.x, y: l.y });
  for (const p of places) {
    if (p.t === 3) items.push({ name: p.n, group: GROUP.landmark, x: p.x, y: p.y });
    else if (p.t === 0) items.push({ name: p.n, group: GROUP.area, x: p.x, y: p.y });
    else if (p.t === 1 || p.t === 2) items.push({ name: p.n, group: GROUP.neighbourhood, x: p.x, y: p.y });
  }
  // (a fuel station's name is in the authored buildings' list too: it is listed once, as a fuel station)
  const fuelNamed = new Map<string, [number, number][]>();
  for (const s of STATIONS) if (s.n) fuelNamed.set(s.n, [...(fuelNamed.get(s.n) ?? []), [s.x, s.y]]);
  for (const h of HERO_NAMES) {
    if (!h.n || fuelNamed.get(h.n)?.some(([x, y]) => Math.hypot(x - h.x, y - h.y) < 60)) continue;
    items.push({ name: h.n, group: GROUP.building, x: h.x, y: h.y });
  }
  // (the stations by brand and the area they stand in: "Goil filling station Tabora")
  items.push(...fuelItems(places.map((p) => ({ n: p.n, x: p.x, y: p.y, t: p.t }))));
  // the passenger trains (src/rail/trains.ts), one entry a route, at its middle: picked, the camera flies to the train
  const rail = await get<{ routes: { name: string; gauge: number; n: number; x0: number; y0: number; dx: number[]; dy: number[] }[] }>(m.dataRoot + 'rail/routes.json').catch(() => null);
  rail?.routes.forEach((r, k) => {
    let x = r.x0, y = r.y0, sx = 0, sy = 0;
    for (let i = 0; i < r.n; i++) {
      if (i > 0) { x += r.dx[i - 1] / 10; y += r.dy[i - 1] / 10; }
      sx += x; sy += y;
    }
    // (named from "train", so typing it finds them first: "Train, Tema Harbour - Afienya (Pesa Link 002)")
    items.push({ name: `Train, ${r.name} (Pesa Link${r.gauge === 1435 ? ' 002' : ''})`, group: GROUP.train, x: sx / r.n, y: sy / r.n, train: k });
  });
  index.add(items);
  index.add(m.areas, GROUP.named);
  post({ type: 'ready', size: index.size });
  if (latest) answer(latest);
  // the detailed names (pipeline names.py): junctions, stops, public places, localities and estates, every named road
  const d = await get<NamesData>(m.dataRoot + 'names.json').catch(() => null);
  if (!d) return;
  const more: SearchItem[] = [];
  for (const [n, c, x, y] of d.pts) {
    const cat = d.cats[c];
    const group = cat === 'junction' ? GROUP.junction : cat === 'stop' ? GROUP.stop
      : cat === 'locality' || cat === 'estate' || cat === 'district' ? GROUP.neighbourhood : GROUP.place;
    more.push({ name: n, group, x, y });
  }
  for (const r of d.roads) {
    const a = r.a, l = r.l[0];
    more.push({ name: r.n, group: GROUP.street, x: a.length ? a[0] : l[0], y: a.length ? a[1] : l[1] });
  }
  index.add(more);
  post({ type: 'ready', size: index.size });
  if (latest) answer(latest);
}

/** every fuel station, one entry each (the editor selects the one chosen) */
function fuelItems(places: PlacePt[]): SearchItem[] {
  return STATIONS.map((s) => ({ name: stationName(s, places), group: GROUP.fuel, x: s.x, y: s.y, fuel: s.id }));
}

function answer(m: Extract<SearchRequest, { type: 'query' }>): void {
  const t0 = performance.now();
  const hits = index.search(m.q, m.x, m.y, m.limit);
  post({ type: 'result', id: m.id, hits, ms: performance.now() - t0 });
}

self.onmessage = (e: MessageEvent<SearchRequest>) => {
  const m = e.data;
  if (m.type === 'init') init(m).catch((err: unknown) => console.error('search', err));
  else if (m.type === 'areas') index.add(m.areas, GROUP.named);
  else if (m.type === 'query') { latest = m; answer(m); }
};
