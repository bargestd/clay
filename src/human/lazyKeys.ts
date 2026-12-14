// The body's correctives made when first read (Adam at scale, 14 Dec 2026). prepare_pose made the full rig and its
// 34 corrective keys' shapes (every vertex skinned twice a key: about 14 of its 14.6 ms) at every prepare of the body
// worker: each street rest, rig, far fit, GPU bones' rig and pose after a DNA or level change. Only the `corrected`
// skin reads the shapes, which the ladder poses at L0 and L1 alone (none on Low, 2 people on Medium, 7 on High, 10 on
// Ultra). Now the worker prepares the rig alone (Human.prepare_rig) and the first corrected pose makes the shapes,
// the same to the bit as made eagerly (they depend only on the rest and the rig, and a bake drops the poser).
//
// `?lazykeys=0` on the page makes them eagerly again in every body worker, for the A/B; the page answers each worker's
// ask on a BroadcastChannel (as simdPick.ts does for `?simd`; the page side is loaded with client.ts), and
// `setLazyKeys` changes it live. On by default, with
// no Quality field: the output is the same either way, so there is nothing for a preset to trade.

const onPage = typeof window !== 'undefined' && typeof location !== 'undefined';
const CHANNEL = 'accra-human-lazykeys';

let pageOn = !onPage || new URLSearchParams(location.search).get('lazykeys') !== '0';
let pageChannel: BroadcastChannel | null = null;
if (onPage && typeof BroadcastChannel !== 'undefined') {
  pageChannel = new BroadcastChannel(CHANNEL);
  pageChannel.onmessage = (e: MessageEvent) => {
    if (e.data?.ask) pageChannel?.postMessage({ lazyKeys: pageOn });
  };
}

/** the page's choice, sent to every body worker now and to each that starts later */
export function setLazyKeys(on: boolean): void {
  pageOn = on;
  pageChannel?.postMessage({ lazyKeys: on });
}

/** in a body worker: whether to prepare the rig alone. On until the page says otherwise: asked when this module loads
 *  (the worker's start), answered long before its first prepare, which waits for the pack */
let workerOn = true;
if (!onPage && typeof BroadcastChannel !== 'undefined') {
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e: MessageEvent) => {
    if (typeof e.data?.lazyKeys === 'boolean') workerOn = e.data.lazyKeys;
  };
  ch.postMessage({ ask: true });
}
export function lazyKeysOn(): boolean {
  return onPage ? pageOn : workerOn;
}
