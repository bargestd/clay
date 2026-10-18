// The page's side of the place worker (src/workers/place.worker.ts): started the first time something placed in the
// editor needs making (a world with placed assets at load, or the editor at work), given the ground once (the terrain
// data the generation workers have, and the ground classes when they arrive), and kept in step with the editor's
// sculpting. `place` asks it for something and resolves with the answer.
import type { TerrainData } from '../gen/terrainSampler';
import type { Classes, FrameInfo } from '../workers/place.worker';

interface Init { terrain: TerrainData; classes: Classes | null; frame: FrameInfo; dataRoot: string }

let worker: Worker | null = null;
let init: (() => Init) | null = null;
let nextId = 1;
const waiting = new Map<number, { ok(v: unknown): void; err(e: Error): void }>();

/** what the worker is started with (main.ts, once the terrain is in) */
export function setPlaceInit(f: () => Init): void { init = f; }

function start(): Worker {
  if (worker) return worker;
  if (!init) throw new Error('place worker: no ground to give it yet');
  worker = new Worker(new URL('../workers/place.worker.ts', import.meta.url), { type: 'module', name: 'place' });
  worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; data?: unknown; error?: string }>) => {
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (!w) return;
    if (e.data.ok) w.ok(e.data.data); else w.err(new Error(e.data.error));
  };
  const i = init();
  worker.postMessage({ id: 0, type: 'init', ...i });
  return worker;
}

/** ask the place worker */
export function place<T>(msg: { type: string; [k: string]: unknown }, transfer: Transferable[] = []): Promise<T> {
  const w = start(), id = nextId++;
  return new Promise<T>((ok, err) => { waiting.set(id, { ok: ok as (v: unknown) => void, err }); w.postMessage({ ...msg, id }, transfer); });
}

/** the ground classes arrived (after the worker started) */
export function placeClasses(c: Classes): void { worker?.postMessage({ id: -1, type: 'classes', classes: c }); }

/** the heightmaps' rows changed (the editor's sea bed): each grid's first row and those rows' heights (if it started
 *  before; it is started with the ground as it is) */
export function placeHeights(detail: [number, Uint16Array], ring: [number, Uint16Array]): void {
  worker?.postMessage({ id: -1, type: 'heights', detail, ring }, [detail[1].buffer, ring[1].buffer]);
}

/** the editor's sculpting changed these blocks' composite tiles */
export function placeSculpt(tiles: Record<string, Float32Array | null>): void { worker?.postMessage({ id: -1, type: 'sculpt', tiles }); }
