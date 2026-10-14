// A block's edits reach the game: the workers get the edits (protocol GenEdits) and the block's chunks of the layers
// they change are generated again, shown in place of the old ones when ready (Streaming.refresh: no hole). Edits that
// come in a burst (a slider drag) are sent together, a few times a second at most.
import { host } from './host';
import { blockBounds } from './modules/blocks';
import type { LayerKind } from '../workers/protocol';

const due = new Map<string, Set<LayerKind>>();
let timer = 0;

function flush(): void {
  timer = 0;
  const h = host();
  h.pool.setEdits({ type: 'edits', blocks: h.worldEdits.data.blocks });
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
