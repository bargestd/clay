// The page's side of Fly-to search: one worker (src/workers/search.worker.ts), started with the editor. The newest
// query wins: answers to older ones are dropped, and the newest is answered again when more names have loaded.
import { host } from '../host';
import { GROUP, type SearchHit, type SearchItem } from '../../search/engine';
import type { SearchRequest, SearchResponse } from '../../workers/search.worker';
import type { AreaEdit } from '../../roads/types';

let worker: Worker | null = null;
let nextId = 1;
let wanted = 0;
let listener: ((hits: SearchHit[]) => void) | null = null;

function areaItems(areas: AreaEdit[]): SearchItem[] {
  return areas.map((a) => {
    let x = 0, y = 0;
    for (const [px, py] of a.ring) { x += px / a.ring.length; y += py / a.ring.length; }
    return { name: a.name, group: GROUP.named, x, y };
  });
}

function start(): Worker {
  if (worker) return worker;
  const h = host();
  const w = worker = new Worker(new URL('../../workers/search.worker.ts', import.meta.url), { type: 'module', name: 'search' });
  w.onmessage = (e: MessageEvent<SearchResponse>) => {
    const m = e.data;
    if (m.type === 'result' && m.id === wanted) listener?.(m.hits);
  };
  const f = h.manifest.files;
  w.postMessage({ type: 'init', dataRoot: h.dataRoot, files: { places: f.places, bookmarks: f.bookmarks, landmarks: f.landmarks },
    areas: areaItems(h.cityEdits.data.areas) } satisfies SearchRequest);
  return w;
}

/** start the worker now (it reads its names while the player looks at the city) */
export function warmSearch(): void { start(); }

/** the named areas changed (the editor's area tool) */
export function searchAreas(areas: AreaEdit[]): void {
  start().postMessage({ type: 'areas', areas: areaItems(areas) } satisfies SearchRequest);
}

/** rank the names for `q`: `onHits` gets the answer (and a fuller one if more names arrive meanwhile) until the
 *  next query replaces it */
export function search(q: string, onHits: (hits: SearchHit[]) => void): void {
  const w = start();
  const id = wanted = nextId++;
  listener = onHits;
  const p = host().camera.position;
  w.postMessage({ type: 'query', id, q, x: p.x, y: -p.z } satisfies SearchRequest);
}
