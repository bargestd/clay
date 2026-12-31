// A block's plants as the pipeline placed them, from the plants worker (src/workers/editorPlants.worker.ts), kept while
// the block is isolated: for the Layers rows and for telling which crown a click hit.
import { host } from '../../host';
import { parseKey } from '../../modules/blocks';
import { onForgetBlock } from '../../blockData';
import type { BlockPlants, PlantsRequest, PlantsResponse } from '../../../workers/editorPlants.worker';
import { VEG_Q } from '../../../veg/species';
import { choices } from './choice';

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (r: PlantsResponse) => void>();
const plants = new Map<string, Promise<BlockPlants | null>>();
const ready = new Map<string, BlockPlants | null>();

onForgetBlock((key) => { plants.delete(key); ready.delete(key); });

function ask(m: Omit<PlantsRequest, 'id'>): Promise<PlantsResponse> {
  worker ??= (() => {
    const w = new Worker(new URL('../../../workers/editorPlants.worker.ts', import.meta.url), { type: 'module', name: 'editor-plants' });
    w.onmessage = (e: MessageEvent<PlantsResponse>) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data); };
    return w;
  })();
  const id = nextId++;
  return new Promise((resolve) => { waiting.set(id, resolve); worker!.postMessage({ ...m, id } satisfies PlantsRequest); });
}

/** a block's plants as the pipeline placed them (read once while it is isolated) */
export function blockPlants(key: string): Promise<BlockPlants | null> {
  let p = plants.get(key);
  if (p) return p;
  // (a project has only what is planted in it)
  if (choices()) return Promise.resolve(null);
  const [ci, cj] = parseKey(key), h = host(), per = h.frame.chunksPerPack;
  const file = `veg/v_${Math.floor(ci / per)}_${Math.floor(cj / per)}.bin`;
  p = ask({ type: 'plants', dataRoot: h.dataRoot, file, ci, cj, centre: h.frame.chunkCentre(ci, cj), size: h.frame.chunk })
    .then((r) => (r.type === 'plants' ? r.data : null));
  p.then((d) => ready.set(key, d));
  plants.set(key, p);
  return p;
}

export const loadedPlants = (key: string): BlockPlants | null => ready.get(key) ?? null;

/** a plant's place in its chunk's grid from local metres (the inverse of the pack's quantisation) */
export function plantGrid(key: string, x: number, y: number): [number, number] {
  const [ci, cj] = parseKey(key), h = host();
  const [ox, oy] = h.frame.chunkCentre(ci, cj), step = h.frame.chunk / VEG_Q, half = h.frame.chunk / 2;
  const clamp = (v: number) => Math.max(0, Math.min(VEG_Q - 1, v));
  return [clamp(Math.floor((x - ox + half) / step)), clamp(Math.floor((y - oy + half) / step))];
}
