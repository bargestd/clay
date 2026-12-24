// The shore's Rust (wasm/accra-shore) on the page itself: what the frame needs the answer of now, one or two calls each: the boats
// that take on water (src/render/shore/boats.ts), what goes into the ripples (src/render/shore/ripples.ts) and how far up the waves
// came (src/render/shore/washRibbon.ts). Loaded by the first of them there is, once; everything else of it runs in src/workers/shore.worker.ts.
import init, * as built from '../wasm/shore/accra_shore.js';

export { built };
let memory: WebAssembly.Memory | null = null, loading: Promise<void> | null = null;
export const loadShore = (): Promise<void> => (loading ??= init().then((m) => { memory = m.memory; }));
export const shoreLoaded = (): boolean => memory !== null;
/** its memory (a view of it dies when it grows: look at `buffer` again) */
export const memoryOf = (): WebAssembly.Memory => memory!;
