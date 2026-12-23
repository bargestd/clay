// The list of the hand-built models' near parts, a file a bar (public/data/v1/landmarks/near/index.json, written by
// tools/hero/nearpack.mjs): what the game knows of a bar's fittings before it fetches them (src/render/nearKits.ts), and
// where the model editor's Save leaves a list that was written again (src/editor/model/ModelEditor.tsx).

/** a bar in the list: its bounds on the map, its box and sphere in the model's frame (metres from the anchor east, up
 *  from the model's ground, south), its file */
export interface NearKitEntry { id: string; bounds: [number, number, number, number]; box: [[number, number, number], [number, number, number]];
  sphere: [number, number, number, number]; file: string; tris: number; far: number; bytes: number; gpu: number }
/** the bars by hand-built model */
export type NearKitIndex = Record<string, NearKitEntry[]>;

let fresh: NearKitIndex | null = null;
/** the bars' files were packed again: `index` is the list as it now is, taken up at the layer's next update, everything
 *  loaded let go and fetched again */
export function nearKitsPacked(index: NearKitIndex): void { fresh = index; }
/** (the layer's) the list packed since it last asked, if any */
export function takePacked(): NearKitIndex | null { const f = fresh; fresh = null; return f; }
