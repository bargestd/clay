// Where a chain rests round the neck, found off the main thread (jewel.ts chainRest: a second and a half a chain
// a body in TypeScript, too long to hold the window still for). Told the body's skin once a bake, then each chain's
// points, its place's frame and how it is worn; answers its rest (placed.ts asks). Found by the Rust port
// (wasm/accra-jewel through jewelWasm.ts, the same rest to the bit; 13 Dec 2026); a message with `ts` (the
// playground's ?jewel=ts) by jewel.ts's own, for the A/B. A body told with its clothes (the outfit's garments at rest:
// placed.ts setClothes) has its chains rest on them (jewel.ts dressedSkin, both ways; 14 Dec 2026).
import * as J from './jewel';
import { chainDrapeWasm, chainRestWasm, chainSkinWasm, jewelWasmReady, type JewelChainSkinWasm } from './jewelWasm';

export type RestAsk =
  | { type: 'skin'; key: string; pos: Float32Array; tri: Uint32Array; labels: Uint8Array; regions: string[]; o: J.V3; nrm?: Float32Array; clothes?: { pos: Float32Array; tri: Uint32Array; push?: number }[]; ts?: boolean }
  | { type: 'rest'; id: number; key: string; pts: Float32Array; f: J.PlaceFrame; m: J.PieceOf; w: Pick<J.WornJewel, 'size' | 'turn'>; ts?: boolean; drape?: boolean };
/** its rest, and the worker's ms on it (the skin's indexing, when this rest made it, included) */
export type RestAnswer = { id: number; rest: J.ChainRest; ms: number } | { id: number; error: string };

/** the body's skin as told, and its index made the way the rests ask (each made once a bake) */
let told: Extract<RestAsk, { type: 'skin' }> | null = null;
let skinTs: ReturnType<typeof J.chainSkin> | null = null;
let skinWasm: JewelChainSkinWasm | null = null;

async function answer(m: RestAsk): Promise<void> {
  if (m.type === 'skin') {
    told = m;
    skinTs = null;
    skinWasm?.free();
    skinWasm = null;
    return;
  }
  try {
    if (!told || told.key !== m.key) throw new Error('the chain rest: no skin for this body');
    // (the module set up first, once a worker: not a rest's time)
    if (!m.ts || m.drape) await jewelWasmReady();
    const t = told, t0 = performance.now();
    let rest: J.ChainRest;
    if (m.ts) {
      if (!skinTs) {
        const keep = J.DRESS_REGIONS.map((r) => t.regions.indexOf(r));
        const pos = t.nrm && t.clothes?.length ? J.dressedSkin(t.pos, t.nrm, t.labels, keep, t.clothes, t.o[1]) : t.pos;
        const b = { regions: t.regions, skin: { pos, tri: t.tri } } as unknown as J.JewelBody;
        skinTs = J.chainSkin(b, (v) => t.labels[v], t.o);
      }
      const s = skinTs;
      rest = J.chainRest(s.index, s.tri, s.pos, m.pts, (r) => J.placement(m.f, m.m, m.w, 'neck', r), m.f);
    } else {
      skinWasm ??= chainSkinWasm(t.pos, t.tri, t.labels, t.regions, t.o, t.nrm, t.clothes);
      rest = chainRestWasm(skinWasm, m.pts, m.f, m.m, m.w);
    }
    // (draped over what it rests on, part by part, in the Rust whichever found the rest: placed.ts JEWEL_DRAPE)
    if (m.drape) {
      skinWasm ??= chainSkinWasm(t.pos, t.tri, t.labels, t.regions, t.o, t.nrm, t.clothes);
      rest = { ...rest, drape: chainDrapeWasm(skinWasm, m.pts, m.f, m.m, m.w, rest).move };
    }
    (self as unknown as Worker).postMessage({ id: m.id, rest, ms: performance.now() - t0 } satisfies RestAnswer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: m.id, error: err instanceof Error ? err.message : String(err) } satisfies RestAnswer);
  }
}

// (one at a time, in the order asked: the module's set-up is awaited once, and a skin told is the one the rests after
// it are found on)
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<RestAsk>) => { queue = queue.then(() => answer(e.data)); };
