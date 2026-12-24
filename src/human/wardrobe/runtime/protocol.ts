// The wardrobe worker's messages (worker.ts; client.ts): the pack and the library loaded once, then outfits fitted to
// DNAs and posed as the body is. Requests run one at a time, in the order sent.
import type { GarmentDrape, GarmentRingEdit } from '../../contract';
import type { FittedGarment, SkinnedGarment } from './fitter';
import type { HeelStance } from './heel';
import type { GarmentManifest } from '../format/types';

export interface WearItem { id: string; slot: string; tucked?: boolean; rings?: Record<string, GarmentRingEdit>; /** its one-time drape */ drape?: GarmentDrape }

export type WardrobeRequest =
  /** the pack (the Human, the body, the rig, the contract) and where the garments are */
  | { id: number; type: 'load'; packUrl: string; garmentsUrl: string; /** Adam's wasm compiled once by the kit */ module?: WebAssembly.Module;
      /** `?clothes=ts`: the slot's fitting in TypeScript (fitter.ts's `ts`), as before its Rust port */ ts?: boolean;
      /** the stack's fit over the coarse levels (wasm wardrobe_set_clearance's bits: 1 the clearance from below, 2 the
       *  lines at every vertex; 3, both, when none is sent; the street's `?overclear=`, spawn.ts CLEARANCE) */ clearance?: number;
      /** false: the garments' street levels as they were before the remesh made them again (each level's `was`; the
       *  street's `?remesh=0`, spawn.ts REMESH) */ remesh?: boolean;
      /** false: a hang's skirt posed without its hold off the legs at the editor and close levels (wasm
       *  wardrobe_set_leg_hold; the street's `?leghold=0`, spawn.ts LEG_HOLD); on when none is sent */ legHold?: boolean;
      /** false: a hang's folds left as its skinning makes them at the editor and close levels (wasm
       *  wardrobe_set_untangle; the street's `?untangle=0`, spawn.ts UNTANGLE); on when none is sent */ untangle?: boolean;
      /** false: a hang's inner face posed on its own, not carried by its outer face, at the editor and close levels
       *  (wasm wardrobe_set_shell; the street's `?shell=0`, spawn.ts SHELL); on when none is sent */ shell?: boolean }
  /** a pooled person gone (Adam's pool, src/human/pool.ts): its slot's fit freed */
  | { id: number; type: 'drop' }
  /** the street's levels cut again (the body worker's 'recut'): the garments' hides are made over these from now */
  | { id: number; type: 'levels'; bytes: Uint8Array }
  /** §11's fitOutfit: the outfit on the body of `dna` (its canonical JSON text), at a garment level (0 the editor's,
   *  the default; 1 the close people's) */
  | { id: number; type: 'fit'; dna: string; items: WearItem[]; level?: number; /** the overlays' measures (the editor's, the default) */ measure?: boolean;
      /** a ring's drag: the garments' hide as made, their rings' change to it made when the drag ends (fitter.ts) */
      quickHide?: boolean;
      /** a switch of the body's level (spawn.ts refitAt, its number): this fit set aside, the one posed kept posed until
       *  a pose takes it (`take`), so the level shown goes on moving while the switch is made (Fitter.stage) */
      stage?: number }
  /** the outfit's other garment levels made ready and fitted for the fit cache alone (8 Dec 2026: the street's, ahead
   *  of a switch to them: making a level ready, its garments bound and their skin carried over, took 130 to 220 ms a
   *  level on a quiet machine and over a second with the crowd's workers busy, and the switch waited for it; fitted
   *  ahead, a switch's fit is the cache's, a few ms). The last fit, the one posed, is the next 'fit' asked */
  | { id: number; type: 'warm'; dna: string; items: WearItem[]; levels: number[]; measure?: boolean; keep?: number[] }
  /** the last fit posed: the main worker's pose request's street matrices, skin mode and the full rig's extra turns;
   *  `wrinkles` (one a garment, in the fit's order) the garments whose squeeze for their wrinkles is worked out here too
   *  (look/wrinkleField.ts; 9 Dec 2026: the page worked it out for each pose, 13 to 16 % of its time with the crowd's
   *  finest levels posed as often as their clothes come) */
  | { id: number; type: 'pose'; street: Float32Array; skin: number; extra?: Float32Array; wrinkles?: Uint8Array;
      /** the render copy, normals and wrinkles made by cloth.ts and wrinkleField.ts in TypeScript, not their Rust port
       *  (clothrender.rs, the same answer to the byte): the A/B's */ ts?: boolean;
      /** the switch's fit set aside ('fit' `stage`) made the one posed first: the switch's first pose (an error when it
       *  is not here) */
      take?: number }
  /** J5: the stance the last fit's shoes give the body (null without shoes) */
  | { id: number; type: 'stance' }
  /** the last fit's garments as skinned meshes (Fitter.skinned: `level` 2 the street skin's 18 bones at 4), for the
   *  levels skinned on the GPU (gpuSkin.ts): their street rest, bones and weights, once a fit */
  | { id: number; type: 'skinned'; level: 0 | 1 | 2 }
  /** Bespoke P3.4: a garment made in the editor (its manifest and editor level), worn by its id as a library garment
   *  is until it is dropped; `drop` the ones it replaces */
  | { id: number; type: 'put'; garment: string; manifest: GarmentManifest; lod: Uint8Array; drop?: string[] };

export type WardrobeReply =
  | { id: number; type: 'load'; ms: number }
  | { id: number; type: 'levels'; ms: number }
  | { id: number; type: 'drop' }
  | { id: number; type: 'fit'; garments: FittedGarment[]; hidden: Uint32Array; issues: string[]; ms: number;
      /** J1: the items fitted anew and those the cache gave back (indices in `items`) */
      fitted: number[]; reused: number[];
      /** G5: the worn hat's inside for the hair (fitter.ts hatVolume; hair/hat.ts readHatVolume), null without one */
      hat: Float32Array | null }
  | { id: number; type: 'pose'; garments: PosedGarment[]; ms: number }
  /** the levels made ready and fitted (those that could not be, with why) */
  | { id: number; type: 'warm'; ms: number; issues: string[] }
  | { id: number; type: 'stance'; stance: HeelStance | null; ms: number }
  | { id: number; type: 'skinned'; garments: SkinnedGarment[]; ms: number }
  | { id: number; type: 'put'; ms: number }
  | { id: number; type: 'error'; message: string };

/** a garment posed: its render positions and normals, and its squeeze for its wrinkles when asked (wrinkleField's, 3 a
 *  render vertex) with its UVs' metres a unit */
export interface PosedGarment {
  positions: Float32Array; normals: Float32Array; wrinkle?: Float32Array; wrinkleUvScale?: number;
  /** the positions' bounding sphere as three's computeBoundingSphere makes it (centre x, y, z, radius), worked out
   *  with the pose in Rust (clothrender.rs) so the page does not walk the vertices again */
  sphere?: Float64Array;
}

export type WardrobeAsk = WardrobeRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;
