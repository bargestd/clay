// accra-human's SIMD (Adam at scale, plan item 4, 14 Dec 2026). The crate's hottest loops (the bake's finish, the
// poser's three skinnings, the wardrobe's blend) have hand-written wasm SIMD twins giving the same bits as the scalar
// (wasm/accra-human/src/simd.rs). Two things are decided here:
// - which module loads: the SIMD build, or the scalar one (src/wasm/human-scalar, built without simd128) for a browser
//   whose wasm has no SIMD, told by validating a ten-instruction probe that uses it;
// - whether the SIMD paths run: `?simd=0` on the page turns them off in every worker (their scalar twins, the same
//   bits), the A/B. The page answers each worker's ask on a BroadcastChannel, and `setSimd` changes it live.

/** a module with one function, `v128` typed, splatting and counting bits: valid only where wasm has SIMD */
const PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
/** this browser's wasm has SIMD */
export const SIMD_WASM = (() => {
  try {
    return WebAssembly.validate(PROBE);
  } catch {
    return false;
  }
})();

const onPage = typeof window !== 'undefined' && typeof location !== 'undefined';
const query = onPage ? new URLSearchParams(location.search).get('simd') : null;

/** accra-human's module for this browser. (The kit compiles the SIMD build once for its workers and hands it over; where
 *  that fails, as it does without SIMD, each worker starts from this instead) */
export const HUMAN_WASM_URL = SIMD_WASM
  ? new URL('../wasm/human/accra_human_bg.wasm', import.meta.url).href
  : new URL('../wasm/human-scalar/accra_human_bg.wasm', import.meta.url).href;

const CHANNEL = 'accra-human-simd';
let pageOn = query !== '0';
let pageChannel: BroadcastChannel | null = null;
if (onPage && typeof BroadcastChannel !== 'undefined') {
  pageChannel = new BroadcastChannel(CHANNEL);
  pageChannel.onmessage = (e: MessageEvent) => {
    if (e.data?.ask) pageChannel?.postMessage({ simd: pageOn });
  };
}

/** the page's choice, sent to every worker now and to each that starts later (the live A/B) */
export function setSimd(on: boolean): void {
  pageOn = on;
  pageChannel?.postMessage({ simd: on });
}

/** in a worker: `ready` (its wasm's start) handed back, the page's choice applied by `set` once it has started and at
 *  each change after */
export function followSimd<T>(ready: Promise<T>, set: (on: boolean) => void): Promise<T> {
  if (onPage || typeof BroadcastChannel === 'undefined') return ready;
  const ch = new BroadcastChannel(CHANNEL);
  let want: boolean | null = null;
  let live = false;
  ch.onmessage = (e: MessageEvent) => {
    if (typeof e.data?.simd !== 'boolean') return;
    want = e.data.simd;
    if (live) set(e.data.simd);
  };
  ch.postMessage({ ask: true });
  return ready.then((x) => {
    live = true;
    if (want !== null) set(want);
    return x;
  });
}
