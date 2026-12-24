// The roads' looks (src/roads/cityLook.ts) to the road workers, and the chunks along a stretch whose look changed made
// again. Told at load and as the editor changes them; nothing runs when no look does.
import type { EditStore } from './edits';
import { liveLooks, type LiveLooks } from './cityLook';
import type { LayerKind } from '../workers/protocol';

interface To {
  set(looks: LiveLooks): void;
  /** the chunks of these layers that touch the box (m) made again */
  again(kinds: LayerKind[], x0: number, y0: number, x1: number, y1: number): void;
}
/** how long a run of a line one box takes in (m), and how far beside it its kerbs and footways reach */
const RUN = 250, REACH = 14;
/** a slider's drag tells the workers this often (ms) */
const EVERY = 120;

export function sendRoadLooks(edits: EditStore, loaded: Promise<unknown>, to: To): void {
  /** each look the workers have, as JSON with its line -> its line (what is made again when it goes) */
  let sent = new Map<string, Float64Array>();
  let timer = 0;
  const send = (): void => {
    timer = 0;
    const L = liveLooks(edits.data.roads), next = new Map<string, Float64Array>();
    L.looks.forEach((look, i) => {
      const line = L.lines.slice(2 * L.starts[i], 2 * L.starts[i + 1]);
      next.set(JSON.stringify([look, L.hw[i], Array.from(line)]), line);
    });
    const changed = [...[...sent].filter(([k]) => !next.has(k)), ...[...next].filter(([k]) => !sent.has(k))];
    if (!changed.length) return;
    sent = next;
    to.set(L);
    for (const [, p] of changed) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
      const done = (): void => { if (x1 > x0 || y1 > y0) to.again(['roads', 'detail'], x0 - REACH, y0 - REACH, x1 + REACH, y1 + REACH); };
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
        if (i) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
        if (len < RUN) continue;
        done();
        x0 = x1 = p[i]; y0 = y1 = p[i + 1]; len = 0;
      }
      done();
    }
  };
  loaded.then(send).catch(() => {});
  edits.onChange(() => { if (!timer) timer = window.setTimeout(send, EVERY); });
}
