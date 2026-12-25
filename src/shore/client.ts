// The page's side of the shore's worker (src/workers/shore.worker.ts): one worker, made the first time it is asked.
import { setClock, shoreNow, type Clock } from './clock';
export type ShoreRequest =
  /** the sand patches' outlines (x, z world m; where each begins and the end; each node's sharpness; each one's slot);
   *  `half` over 0: a line, a wrack's, that much either side of it */
  | { type: 'sandset'; pts: Float32Array; start: Uint32Array; sharp: Float32Array; slots: Uint8Array; half: Float32Array }
  /** the wrack lines' rubbish (src/shore/lines.ts strewnSet), and what of it lies near a place (lines.rs `near`) */
  | { type: 'wracks'; pts: Float32Array; start: Uint32Array; lines: Float32Array; weights: Float32Array }
  | { type: 'strewn'; id: number; x: number; z: number; reach: number; most: number }
  /** the tracks laid by hand (src/shore/lines.ts tracksSet); answered with how many marks they are */
  | { type: 'tracks'; id: number; pts: Float32Array; start: Uint32Array; sets: Float32Array }
  /** a window of the patches' map (wasm/accra-grass turf.rs draw) */
  | { type: 'sand'; id: number; x0: number; z0: number; s: number; n: number; band: number }
  /** a writer of marks on the ground, its end of the line (src/shore/touch.ts) */
  | { type: 'toucher'; port: MessagePort }
  /** prints kept from now on (wasm/accra-shore prints.rs `prints`): how many, for how long (s), the pictures' squares, the shapes */
  | { type: 'prints'; most: number; life: number; squares: Float32Array; shapes: Float32Array }
  /** the prints that reach into strips of the sand's window (x0, z0, x1, z1 each, m about (ox, oz)); `layer`, `gen` come back */
  | { type: 'strips'; layer: number; gen: number; ox: number; oz: number; strips: Float32Array }
  /** the sea block (docs/research/sea-shore/CONTRACT.md): what its water runs over goes; the buffer comes back */
  | { type: 'sea'; data: ArrayBuffer; n: number; deeps?: DeepsAsk }
  /** splashes told from now on (splash.rs): how many groups of drops one may have, and whether the big ones have a crown, whether what is dropped is drawn by the page (plunge.ts), whether the sand stirred up is wanted; the
   *  Splash points (six numbers each: src/shore/splash.ts); those near a place whose time has come; something gone in */
  | { type: 'splashing'; most: number; crowns: boolean; fine: boolean; stirs: boolean }
  /** a test page's clock, held or slowed (clock.ts) */
  | { type: 'clock'; clock: Clock }
  | { type: 'points'; list: Float64Array }
  | { type: 'spout'; x: number; z: number; near: number }
  | { type: 'dropped'; x: number; z: number; mass: number; speed: number; wide: number }
  /** a buffer of prints done with; every print made in play forgotten, or those inside an outline (x, z world m) */
  | { type: 'spare'; data: ArrayBuffer } | { type: 'forget'; ring?: Float32Array }
  /** the marks from number `from` on (wasm/accra-shore touches.rs since), for the shore playground and the checks */
  | { type: 'touched'; id: number; from: number };
export type ShoreReply = { id: number; data: Uint8Array | Uint32Array | Float32Array | null; error?: string;
  /** (touched) how many so far, how many were lost, how many of each kind from each writer; and the worker's clock (s) */
  told?: Uint32Array; now?: number };

/** prints for the sand's window (wasm/accra-shore prints.rs INST floats each, about (ox, oz)): those just made (layer -1), or
 *  those that reach into the strips asked for, the first `still` of them the tracks' laid by hand */
export interface PrintSheet { type: 'sheet'; layer: number; gen: number; n: number; still: number; ox: number; oz: number; data: ArrayBuffer }

/** water thrown up (wasm/accra-shore splash.rs INST floats each, about (ox, oz)): how many groups of drops, crowns, rings, dark spots, clouds of sand, one after another;
 *  their times are by the worker's clock, which began at `zero` (ms, performance.timeOrigin), and are put on the page's here */
export interface SplashSheet { type: 'splash'; zero: number; n: [number, number, number, number, number]; ox: number; oz: number; data: ArrayBuffer }

/** the sea block's buffer back, and how many prints its water took (or half took) */
interface Washed { type: 'washed'; n: number; data: ArrayBuffer }
/** how deep the water of a block is over a square of `side` x `side` places (src/render/shore/ripples.ts), asked with it: its corner (world x, z), m between two */
export interface DeepsAsk { x: number; z: number; cell: number; side: number }
export interface Deeps extends DeepsAsk { type: 'deeps'; data: Float32Array }

let worker: Worker | null = null, seq = 0, sheets: ((s: PrintSheet) => void) | null = null, thrown: ((s: SplashSheet) => void) | null = null, deepTo: ((d: Deeps) => void) | null = null;
const waiting = new Map<number, (r: ShoreReply) => void>();
function w(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/shore.worker.ts', import.meta.url), { type: 'module', name: 'shore' });
    worker.onmessage = (e: MessageEvent<ShoreReply | PrintSheet | SplashSheet | Washed | Deeps>) => {
      if ('type' in e.data) { if (e.data.type === 'sheet') sheets?.(e.data); else if (e.data.type === 'deeps') deepTo?.(e.data); else if (e.data.type === 'splash') { const a = new Float32Array(e.data.data), by = (e.data.zero - performance.timeOrigin) / 1000; for (let k = 3; k < a.length; k += 12) a[k] += by; thrown?.(e.data); } else { seaBuf = e.data.data; washedTo?.(e.data.n); } return; }
      if (e.data.error) console.warn('shore worker:', e.data.error);
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  }
  return worker;
}
const ask = (r: (id: number) => ShoreRequest): Promise<ShoreReply> => new Promise((ok) => { const id = ++seq; waiting.set(id, ok); w().postMessage(r(id)); });
export const sandSet = (pts: Float32Array, start: Uint32Array, sharp: Float32Array, slots: Uint8Array, half: Float32Array): void =>
  w().postMessage({ type: 'sandset', pts, start, sharp, slots, half } satisfies ShoreRequest);
export const wracksSet = (s: { pts: Float32Array; start: Uint32Array; lines: Float32Array; weights: Float32Array }): void => w().postMessage({ type: 'wracks', ...s } satisfies ShoreRequest);
export const strewnNear = (x: number, z: number, reach: number, most: number): Promise<Float32Array | null> => ask((id) => ({ type: 'strewn', id, x, z, reach, most })).then((r) => r.data as Float32Array | null);
export const tracksLay = (s: { pts: Float32Array; start: Uint32Array; sets: Float32Array }): Promise<number> => ask((id) => ({ type: 'tracks', id, ...s })).then((r) => r.now ?? 0);
export const sandWindow = (x0: number, z0: number, s: number, n: number, band: number): Promise<Uint8Array | null> =>
  ask((id) => ({ type: 'sand', id, x0, z0, s, n, band })).then((r) => r.data as Uint8Array | null);
/** a writer of marks joined to the shore's worker (Touchers' `take`) */
export const toucher = (port: MessagePort): void => w().postMessage({ type: 'toucher', port } satisfies ShoreRequest, [port]);
export const touched = (from: number): Promise<ShoreReply> =>
  ask((id) => ({ type: 'touched', id, from }));
/** the sand's window (src/render/shore/sandWindow.ts), or Low's prints on the ground: each sheet of prints as it comes */
export const onSheets = (f: (s: PrintSheet) => void): void => { sheets = f; };
export const printsKeep = (most: number, life: number, squares: Float32Array, shapes: Float32Array): void => w().postMessage({ type: 'prints', most, life, squares, shapes } satisfies ShoreRequest);
export const printsIn = (layer: number, gen: number, ox: number, oz: number, strips: Float32Array): void => w().postMessage({ type: 'strips', layer, gen, ox, oz, strips } satisfies ShoreRequest);
let seaBuf: ArrayBuffer | null = new ArrayBuffer(0), washedTo: ((n: number) => void) | null = null;
export const onWashed = (f: (n: number) => void): void => { washedTo = f; };
/** the sea as it is now, copied and sent; false while the last one is still away */
export const onDeeps = (f: ((d: Deeps) => void) | null): void => { deepTo = f; };
export function washTell(block: Float32Array, deeps?: DeepsAsk): boolean {
  if (!seaBuf) return false;
  const b = seaBuf.byteLength === block.byteLength ? seaBuf : new ArrayBuffer(block.byteLength);
  seaBuf = null;
  new Float32Array(b).set(block);
  w().postMessage({ type: 'sea', data: b, n: block.length, deeps } satisfies ShoreRequest, [b]);
  return true;
}
export const sheetBack = (data: ArrayBuffer): void => w().postMessage({ type: 'spare', data } satisfies ShoreRequest, [data]);
export const printsForget = (ring?: Float32Array): void => w().postMessage({ type: 'forget', ring } satisfies ShoreRequest);
/** the shore's clock on at `rate` from here (clock.ts), on the page and in the worker: a test page's slow motion and pause */
export const clockAt = (rate: number): void => { const clock: Clock = { at: shoreNow(), real: performance.timeOrigin + performance.now(), rate, zero: performance.timeOrigin }; setClock(clock); w().postMessage({ type: 'clock', clock } satisfies ShoreRequest); };
/** the splashes (src/render/shore/splash.ts), each lot as it is thrown */
export const onSplash = (most: number, crowns: boolean, fine: boolean, stirs: boolean, f: (s: SplashSheet) => void): void => { thrown = f; w().postMessage({ type: 'splashing', most, crowns, fine, stirs } satisfies ShoreRequest); };
export const splashPoints = (list: Float64Array): void => w().postMessage({ type: 'points', list } satisfies ShoreRequest);
export const spout = (x: number, z: number, near: number): void => w().postMessage({ type: 'spout', x, z, near } satisfies ShoreRequest);
/** something of `mass` kg, `wide` m across, gone into the water at world (x, z) at `speed` m/s */
export const droppedIn = (x: number, z: number, mass: number, speed: number, wide: number): void => w().postMessage({ type: 'dropped', x, z, mass, speed, wide } satisfies ShoreRequest);
