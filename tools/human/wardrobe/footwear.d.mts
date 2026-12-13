// footwear.mjs's types, for the editor's importer (src/editor/human/wardrobe/importer/worker.ts), which loads it in the
// browser: a shoe model put in the fit's flat frame on a reference body (its base vertices and landmarks).
export declare const EASE: number;
export declare const BACK: number;
export declare const BREAK: number;
export interface ShoeBody { pos: ArrayLike<number>; landmarks: Record<string, ArrayLike<number>> }
export declare function alignShoes(model: { pos: Float32Array; tri: Uint32Array }, b: ShoeBody, o?: { room?: number; asMade?: boolean }): {
  pos: Float32Array; tri: Uint32Array; srcTri: Uint32Array; swapped: Uint8Array; side: Int8Array; group: Uint8Array; report: unknown;
};
