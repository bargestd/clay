// What an isolated block holds, from the editor's worker (src/workers/editor.worker.ts), kept while it is isolated:
// its buildings' outlines, for the Layers rows and for telling which one a click hit. (Its plants: the plants
// extension, src/editor/ext/plants/data.ts.)
import { host } from './host';
import { parseKey } from './modules/blocks';
import type { BlockBuildings, BlockRoadBits, BlockWalls, EditorRequest, EditorResponse } from '../workers/editor.worker';

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (r: EditorResponse) => void>();
const buildings = new Map<string, Promise<BlockBuildings | null>>();
/** answers that have arrived, for the synchronous paths (a click's hit test) */
const readyB = new Map<string, BlockBuildings | null>();
const forgetters: ((key: string) => void)[] = [];

type Ask = EditorRequest extends infer T ? (T extends unknown ? Omit<T, 'id'> : never) : never;

function ask(m: Ask): Promise<EditorResponse> {
  worker ??= (() => {
    const w = new Worker(new URL('../workers/editor.worker.ts', import.meta.url), { type: 'module', name: 'editor' });
    w.onmessage = (e: MessageEvent<EditorResponse>) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data); };
    return w;
  })();
  const id = nextId++;
  return new Promise((resolve) => { waiting.set(id, resolve); worker!.postMessage({ ...m, id } as EditorRequest); });
}

function packFile(ci: number, cj: number): string | null {
  const h = host(), per = h.frame.chunksPerPack;
  return h.manifest.packs.find((p) => p.i === Math.floor(ci / per) && p.j === Math.floor(cj / per))?.file ?? null;
}

/** a block's buildings (read once while it is isolated) */
export function blockBuildings(key: string): Promise<BlockBuildings | null> {
  let p = buildings.get(key);
  if (p) return p;
  const [ci, cj] = parseKey(key), h = host();
  const file = packFile(ci, cj);
  p = file
    ? ask({ type: 'buildings', dataRoot: h.dataRoot, file, ci, cj, centre: h.frame.chunkCentre(ci, cj) })
      .then((r) => (r.type === 'buildings' ? r.data : (console.error('block buildings', r), null)))
    : Promise.resolve(null);
  p.then((d) => readyB.set(key, d));
  buildings.set(key, p);
  return p;
}

export const loadedBuildings = (key: string): BlockBuildings | null => readyB.get(key) ?? null;

const walls = new Map<string, Promise<BlockWalls | null>>();
const readyW = new Map<string, BlockWalls | null>();
/** how many times a bake swapped the wall packs (as roadsSwapped below) */
let wallsSwapped = 0;

/** a block's compound walls (read once while it is isolated; none on presets without them, or in packs that have none) */
export function blockWalls(key: string): Promise<BlockWalls | null> {
  let p = walls.get(key);
  if (p) return p;
  const [ci, cj] = parseKey(key), h = host(), per = h.frame.chunksPerPack;
  const file = h.manifest.packs.find((x) => x.i === Math.floor(ci / per) && x.j === Math.floor(cj / per))?.walls ?? null;
  p = file
    ? ask({ type: 'walls', dataRoot: h.dataRoot, file: wallsSwapped ? `${file}?v=${wallsSwapped}` : file, ci, cj, centre: h.frame.chunkCentre(ci, cj) })
      .then((r) => (r.type === 'walls' ? r.data : (console.error('block walls', r), null)))
    : Promise.resolve(null);
  p.then((d) => { if (walls.get(key) === p) readyW.set(key, d); });
  walls.set(key, p);
  return p;
}

export const loadedWalls = (key: string): BlockWalls | null => readyW.get(key) ?? null;

/** the wall packs were swapped (a bake): the isolated blocks' walls are read again from them, now */
export function forgetWalls(): Promise<unknown> {
  const keys = [...walls.keys()];
  walls.clear(); readyW.clear(); wallsSwapped++;
  return Promise.all(keys.map(blockWalls));
}

const roadBits = new Map<string, Promise<BlockRoadBits | null>>();
const readyR = new Map<string, BlockRoadBits | null>();
/** how many times a bake swapped the road packs (src/editor/reloadCanvas.tsx reloadPacks): the packs are asked for under
 *  a name of their own each time, so the editor worker's copies of the old ones are passed by */
let roadsSwapped = 0;

/** a block's kerbs and street furniture (read once a session: the kerbs and furniture modules pick from them in any
 *  block near the camera, isolated or not) */
export function blockRoadBits(key: string): Promise<BlockRoadBits | null> {
  let p = roadBits.get(key);
  if (p) { roadBits.delete(key); roadBits.set(key, p); return p; }
  const [ci, cj] = parseKey(key), h = host(), per = h.frame.chunksPerPack;
  const file = h.manifest.packs.find((x) => x.i === Math.floor(ci / per) && x.j === Math.floor(cj / per))?.roads ?? null;
  p = file
    ? ask({ type: 'roadbits', dataRoot: h.dataRoot, file: roadsSwapped ? `${file}?v=${roadsSwapped}` : file, ci, cj, centre: h.frame.chunkCentre(ci, cj) })
      .then((r) => (r.type === 'roadbits' ? r.data : (console.error('block road bits', r), null)))
    : Promise.resolve(null);
  p.then((d) => { if (roadBits.get(key) === p) readyR.set(key, d); });
  roadBits.set(key, p);
  // (the blocks read longest ago go: a few dozen are kept)
  while (roadBits.size > 48) { const old = roadBits.keys().next().value as string; roadBits.delete(old); readyR.delete(old); }
  return p;
}

export const loadedRoadBits = (key: string): BlockRoadBits | null => readyR.get(key) ?? null;
/** whether a block's road bits have been read (a block of no roads reads as none) */
export const roadBitsRead = (key: string): boolean => readyR.has(key);

/** the road packs were swapped (a bake): every block's kerbs and furniture are read again from them when next asked */
export function forgetRoadBits(): void { roadBits.clear(); readyR.clear(); roadsSwapped++; }

/** the Blocks panel's map: 25 m a pixel over the grid, painted once a session in the worker */
export const MAP_WIDTH = 1280;
let map: Promise<ImageBitmap | null> | null = null;
export function cityMap(): Promise<ImageBitmap | null> {
  const h = host(), f = h.frame;
  map ??= ask({ type: 'map', dataRoot: h.dataRoot, ground: h.manifest.files.ground, overview: h.manifest.files.overview, width: MAP_WIDTH, detail: f.detail })
    .then((r) => {
      if (r.type !== 'map') { console.error('city map', r); return null; }
      console.info(`editor: city map in ${r.ms.toFixed(0)} ms`);
      return r.image;
    });
  return map;
}

/** a block's buildings read for a pick outside isolation let go (src/editor/modules/buildings.tsx keeps a few) */
export function forgetBuildings(key: string): void { buildings.delete(key); readyB.delete(key); }

/** a block left isolation: its data goes (and what extensions keep of it) */
export function forgetBlock(key: string): void {
  buildings.delete(key); readyB.delete(key); walls.delete(key); readyW.delete(key);
  for (const f of forgetters) f(key);
}

/** an extension that keeps data per block lets it go with the block */
export function onForgetBlock(f: (key: string) => void): void { forgetters.push(f); }
