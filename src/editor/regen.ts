// A block's edits reach the game: the workers get the edits (protocol GenEdits) and the block's chunks of the layers
// they change are generated again, shown in place of the old ones when ready (Streaming.refresh: no hole). Edits that
// come in a burst (a slider drag) are sent together, a few times a second at most.
import { host } from './host';
import { blockBounds } from './modules/blocks';
import type { LayerKind } from '../workers/protocol';

const due = new Map<string, Set<LayerKind>>();
let timer = 0;
/** the plants' layer (src/veg/layer.ts; a build without it ignores the name) */
const PLANT_LAYER = 'veg' as string as LayerKind;
/** the isolated blocks, whose plants alone are made while they are isolated */
let only: string[] | null = null;

function flush(): void {
  timer = 0;
  const h = host();
  h.pool.setEdits({ type: 'edits', blocks: h.worldEdits.data.blocks, only });
  for (const [key, kinds] of due) {
    const [x0, y0, x1, y1] = blockBounds(key);
    // (a metre inside, so the neighbours that only touch the block are left alone)
    h.streaming.refresh([...kinds], x0 + 1, y0 + 1, x1 - 1, y1 - 1);
  }
  due.clear();
}

/** have the block's chunks of these layers built again with the edits as they are now */
export function regenBlock(key: string, kinds: LayerKind[]): void {
  let k = due.get(key);
  if (!k) due.set(key, (k = new Set()));
  for (const x of kinds) k.add(x);
  if (!timer) timer = window.setTimeout(flush, 120);
}

/** blocks isolated (or none): the plants outside them go while they are, and come back after (every loaded chunk of
 *  plants is made again, in the workers, the old shown until the new is in) */
export function isolatePlants(keys: string[]): void {
  const next = keys.length ? [...keys] : null;
  if (JSON.stringify(next) === JSON.stringify(only)) return;
  only = next;
  const h = host(), d = h.frame.detail;
  h.pool.setEdits({ type: 'edits', blocks: h.worldEdits.data.blocks, only });
  h.streaming.refresh([PLANT_LAYER], d[0], d[1], d[2], d[3]);
}
