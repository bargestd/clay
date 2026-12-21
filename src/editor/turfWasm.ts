// The editor's grass picks in Rust (wasm/accra-turf, Kobina 17 Dec 2026: "if anything can be rust/wasm it must become
// rust/wasm"): the loops behind a click on road or site grass (src/editor/grassPatches.ts, src/editor/modules/grass.tsx),
// value for value with the TypeScript they replaced (removed 21 Dec 2026 after the A/B, tools/editor/turfcheck.mjs). Loaded
// once, by the editor only (the game never loads it), as the editor opens; a pick before it is in finds nothing. What stays here is the hand-over:
// a mesh's typed arrays as they are (an index of 16 bits widened), an outline flattened, a matrix as doubles.
import type * as Turf from '../wasm/turf/accra_turf.js';

type TurfModule = typeof Turf;
// (the switch and the module are the page's, not this file's: a file the dev server serves again after an edit is a
//  second copy of it, and its objects must still meet the module they were made by)
const flags = globalThis as { __turfMod?: TurfModule; __turfLoading?: Promise<void> };

/** the module, loaded once */
export function turfReady(): Promise<void> {
  return (flags.__turfLoading ??= import('../wasm/turf/accra_turf.js').then(async (m) => { await m.default(); flags.__turfMod = m; }).catch((e) => { console.error('accra-turf', e); }));
}
/** the module when it is in, for what runs in it alone (the walls' and fences' picks: wasm/accra-turf walls.rs) */
export const pickRs = (): TurfModule | null => flags.__turfMod ?? null;
/** the module when it is in (null: not yet) */
export const turfRs = (): TurfModule | null => flags.__turfMod ?? null;

const EMPTY = new Uint32Array(0);
/** a mesh's index as 32-bit (none: an empty one, the triangles in order) */
export const idx32 = (a: ArrayLike<number> | undefined): Uint32Array => (!a ? EMPTY : a instanceof Uint32Array ? a : Uint32Array.from(a));
export const f32 = (a: ArrayLike<number>): Float32Array => (a instanceof Float32Array ? a : Float32Array.from(a));
export const u8 = (a: ArrayLike<number>): Uint8Array => (a instanceof Uint8Array ? a : Uint8Array.from(a));
/** an outline's points as x, y pairs */
export function flat(ring: readonly (readonly [number, number])[]): Float64Array {
  const o = new Float64Array(ring.length * 2);
  for (let i = 0; i < ring.length; i++) { o[i * 2] = ring[i][0]; o[i * 2 + 1] = ring[i][1]; }
  return o;
}
/** what frees a surface's copy in wasm once nothing holds the function that reads it */
export const freeing = typeof FinalizationRegistry !== 'undefined' ? new FinalizationRegistry<{ free(): void }>((s) => s.free()) : null;
