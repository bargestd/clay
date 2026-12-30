// A block's edits reach the game: the workers get the edits (protocol GenEdits) and the block's chunks of the layers
// they change are generated again, shown in place of the old ones when ready (Streaming.refresh: no hole). Edits that
// come in a burst (a slider drag) are sent together, a few times a second at most.
import { host } from './host';
import { blockBounds } from './modules/blocks';
import type { LayerKind } from '../workers/protocol';
import type { LinesData } from '../gen/lines';
import type { RailMade } from '../rail/crossings';

const due = new Map<string, Set<LayerKind>>();
let timer = 0;
/** the plants' layer (src/veg/layer.ts; a build without it ignores the name) */
const PLANT_LAYER = 'veg' as string as LayerKind;
/** the isolated blocks, whose plants alone are made while they are isolated */
let only: string[] | null = null;

/** areas (local metres) whose chunks of these layers are made again, not whole blocks (a fuel station's reach) */
const rects: { kinds: LayerKind[]; r: [number, number, number, number] }[] = [];
/** the drains and hedges as they now are, when they changed since the workers last had them */
let lines: LinesData | null = null, rail: RailMade | null = null;

function flush(): void {
  timer = 0;
  const h = host();
  h.pool.setEdits({ type: 'edits', blocks: h.worldEdits.data.blocks, only, fuel: h.worldEdits.data.fuel ?? {}, ...(lines ? { lines } : {}), ...(rail ? { rail } : {}) });
  lines = null; rail = null;
  for (const [key, kinds] of due) {
    const [x0, y0, x1, y1] = blockBounds(key);
    // (a metre inside, so the neighbours that only touch the block are left alone)
    h.streaming.refresh([...kinds], x0 + 1, y0 + 1, x1 - 1, y1 - 1);
  }
  due.clear();
  for (const { kinds, r } of rects) h.streaming.refresh(kinds, r[0], r[1], r[2], r[3]);
  rects.length = 0;
}

/** what is due sent now, not in a moment: the workers have the edits as they are before the next chunk is made */
export function regenNow(): void {
  if (timer) clearTimeout(timer);
  flush();
}

/** have the chunks of these layers that meet the area (local metres) built again with the edits as they are now */
export function regenRect(kinds: LayerKind[], x0: number, y0: number, x1: number, y1: number): void {
  rects.push({ kinds, r: [x0, y0, x1, y1] });
  if (!timer) timer = window.setTimeout(flush, 120);
}

/** the drains and hedges changed (src/editor/lines.ts): the workers get them, and the chunks under `rects` (local
 *  metres) are built again */
export function regenLines(data: LinesData, areas: [number, number, number, number][]): void {
  lines = data;
  for (const r of areas) rects.push({ kinds: ['lines'], r });
  if (!timer) timer = window.setTimeout(flush, 120);
}

/** the railway changed (src/editor/modules/rail.tsx): the workers get it as they read it (the tracks and their ballast, the crossings' tables and roads, where its stations keep
 *  the plants and walls off), and what lies under `areas` is built again */
export function regenRail(made: RailMade, areas: [number, number, number, number][]): void {
  rail = made;
  for (const r of areas) rects.push({ kinds: ['roads', 'detail', 'walls', 'collide', PLANT_LAYER], r });
  if (!timer) timer = window.setTimeout(flush, 120);
}

/** have the block's chunks of these layers built again with the edits as they are now */
export function regenBlock(key: string, kinds: LayerKind[]): void {
  let k = due.get(key);
  if (!k) due.set(key, (k = new Set()));
  for (const x of kinds) k.add(x);
  if (!timer) timer = window.setTimeout(flush, 120);
}

/** blocks whose plants are hidden from the view (the Layers eye on a block's Plants) */
const plantsHidden = new Set<string>();
let isolatedNow: string[] = [];

/** blocks isolated (or none): the plants outside them go while they are, and come back after (every loaded chunk of
 *  plants is made again, in the workers, the old shown until the new is in) */
export function isolatePlants(keys: string[]): void {
  isolatedNow = keys;
  for (const k of [...plantsHidden]) if (!keys.includes(k)) plantsHidden.delete(k);
  const want = keys.filter((k) => !plantsHidden.has(k));
  const next = keys.length ? want : null;
  if (JSON.stringify(next) === JSON.stringify(only)) return;
  only = next;
  const h = host(), d = h.frame.detail;
  h.pool.setEdits({ type: 'edits', blocks: h.worldEdits.data.blocks, only });
  h.streaming.refresh([PLANT_LAYER], d[0], d[1], d[2], d[3]);
}

/** a block's plants hidden from the view, or shown again (while it is isolated) */
export function hidePlants(key: string, hidden: boolean): void {
  if (hidden) plantsHidden.add(key); else plantsHidden.delete(key);
  isolatePlants(isolatedNow);
}
