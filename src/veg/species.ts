// Vegetation tables shared by the worker (src/gen/vegetation.ts), the renderer (src/render/vegetation.ts) and, by
// value, the pipeline (pipeline/accra_pipeline/vegetation.py) and the selector (wasm/accra-veg). Keep them in step.

/** species: the 3-bit id of a placement */
export const VEG_SPECIES = ['street', 'park', 'elm', 'small', 'conifer', 'shrub', 'palm', 'royal'] as const;
/** (a tree's model, its kind at a size in a look, is dealt by src/veg/dealt.ts from src/veg/eden.gen.ts: Eden Tree's, 11
 *  Dec 2026. The species says which pool it is dealt from, its tone which looks, and the shrub species is the shrubs') */

/** a stem's radius as a share of the plant's height, for the impostor's trunk strip (the palms are thin, tall stems) */
export const VEG_STEM = [0.028, 0.028, 0.028, 0.028, 0.024, 0.028, 0.013, 0.017] as const;

/** a plant's trunk bend (Kobina, 17 Oct 2026: "a trunk bend setting"): 0 to 15 steps of this many degrees, the trunk
 *  an arc turning that far over its length, towards the plant's own facing (its yaw), its crown riding on its end */
export const VEG_BEND_STEP = 4, VEG_BEND_MAX = 15;
/**
 * The bend a plant has unless one is set (from `h`, a hash of where it stands): coconut palms lean, most a little and a
 * few a long way (by the sea they lean out over the sand); royal palms stand straight; the other trees as they are.
 */
export function vegBendOf(sp: number, h: number): number {
  const u = ((h >>> 9) & 1023) / 1023;
  if (sp === 6) return 1 + Math.floor(u * u * 9);
  if (sp === 7) return u > 0.8 ? 1 : 0;
  return 0;
}

/** size class k (0..31) -> scale */
export const VEG_S0 = 0.15, VEG_SSTEP = 1.1;
/** crown width class (0..7) and height class (0..3) -> factor */
export const VEG_WD0 = 0.8, VEG_WDSTEP = 0.5 / 7;
export const VEG_HT = [0.86, 1.0, 1.14, 1.3] as const;
/** position steps across a chunk, and culling cells a chunk side */
export const VEG_Q = 4096, VEG_CELLS = 4;
