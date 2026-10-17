// Vegetation tables shared by the worker (src/gen/vegetation.ts), the renderer (src/render/vegetation.ts) and, by
// value, the pipeline (pipeline/accra_pipeline/vegetation.py) and the selector (wasm/accra-veg). Keep them in step.

/** species: the 3-bit id of a placement */
export const VEG_SPECIES = ['street', 'park', 'elm', 'small', 'conifer', 'shrub', 'palm', 'royal'] as const;
/** the models, in the order tools/veg/bake.mjs writes them: spiderbench's five tree kinds, then the coconut palm and the
 *  royal palm (both made in tools/veg/palms.mjs) */
export const VEG_MODELS = ['street', 'park', 'elm', 'small', 'conifer', 'palm', 'royal'] as const;
/** the model each species is drawn with: the shrub is spiderbench's 'small' crown squashed low and wide, as its hedge is */
export const VEG_ARCH = [0, 1, 2, 3, 4, 3, 5, 6] as const;
/** a species' own crown shape on its model (x and z, y) */
export const VEG_SHAPE: readonly (readonly [number, number])[] = [[1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1.6, 0.68], [1, 1], [1, 1]];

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

type RGB = readonly [number, number, number];
/**
 * A species' main green, linear, [sunlit, shaded]. The model source's tones are a New York autumn; these are Accra's
 * evergreens under dust: neem's yellow-green, the mango's dark gloss, the flamboyant's light feathery green, the
 * grey-green of casuarinas, khaki scrub, the coconut palm's bright frond.
 */
const GREEN: readonly (readonly [RGB, RGB])[] = [
  [[0.125, 0.205, 0.055], [0.07, 0.125, 0.038]],      // street: young neem and ornamentals
  [[0.11, 0.185, 0.05], [0.06, 0.112, 0.034]],        // park: mature neem and other broad crowns
  [[0.15, 0.235, 0.06], [0.085, 0.142, 0.04]],        // elm: the umbrella crowns, flamboyant and rain tree
  [[0.065, 0.13, 0.04], [0.036, 0.078, 0.027]],       // small: the mango's dark dome and garden ornamentals
  [[0.09, 0.13, 0.082], [0.052, 0.077, 0.052]],       // conifer: casuarina by the sea
  [[0.14, 0.18, 0.066], [0.08, 0.107, 0.043]],        // shrub: scrub and hedge
  [[0.16, 0.26, 0.06], [0.075, 0.135, 0.035]],        // palm: coconut fronds
  [[0.11, 0.165, 0.03], [0.05, 0.085, 0.02]],         // royal: the royal palm's olive fronds (PlantCatalog's model's colour)
];
const mul = (c: RGB, k: RGB): RGB => [Math.min(1, c[0] * k[0]), Math.min(1, c[1] * k[1]), Math.min(1, c[2] * k[2])];

/**
 * Leaf tones: eight [sunlit, shaded] pairs a species, by the 3-bit tone of a placement. 0 and 1 are the main green
 * (two shades, by stand); the rest are the options the pipeline deals out by weight (vegetation.py TONES): 2 a
 * slightly lighter green, 3 yellow-green, 4 yellow, 5 pink, 6 white, 7 the flamboyant's red. The flowering tones keep
 * green as their shaded colour, so a crown in flower is colour over leaves, not a painted ball.
 */
export const VEG_TONES: readonly (readonly [RGB, RGB])[][] = GREEN.map(([a, b]) => [
  [a, b],
  [mul(a, [0.86, 0.9, 0.96]), mul(b, [0.86, 0.9, 0.96])],
  [mul(a, [1.4, 1.32, 1.2]), mul(b, [1.35, 1.28, 1.18])],
  [mul(a, [2.1, 1.5, 1.05]), mul(b, [1.9, 1.42, 1.05])],
  [[0.6, 0.46, 0.055], mul(b, [1.5, 1.25, 1])],
  [[0.6, 0.17, 0.3], mul(b, [1.15, 1.05, 1.1])],
  [[0.7, 0.69, 0.6], mul(b, [1.3, 1.3, 1.25])],
  [[0.52, 0.085, 0.03], mul(b, [1.4, 0.9, 0.9])],
]);

/** bark texture layer by species (0 plane-like smooth, 1 oak-like furrowed, 2 dark) and its tint */
export const VEG_BARK: readonly (readonly [number, number, number, number])[] = [
  [0, 0.86, 0.84, 0.8], [1, 0.9, 0.86, 0.8], [2, 1.0, 0.95, 0.9], [2, 0.95, 0.9, 0.84], [1, 1.05, 0.82, 0.68], [2, 0.9, 0.88, 0.82],
  [0, 0.82, 0.8, 0.76],                                 // palm: a grey ringed stem
  [0, 0.92, 0.92, 0.98],                                // royal: a smooth pale grey column, a little blue
];
