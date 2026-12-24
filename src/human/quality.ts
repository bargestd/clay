// Adam's fields for Clay's Quality (Clay's src/core/quality.ts, which is Clay's file and read only here): kept
// in Adam until the integration (Phase 12) merges them into Clay's interface and presets, each with its
// measurement (docs/perf/). Named and documented as Clay's fields are.

export type Preset = 'low' | 'medium' | 'high' | 'ultra';

export interface HumanQuality {
  /** Adam's street people blink (Phase 6; src/human/streetFace.ts): one blink in each 5 s slot at a time their
   *  seed picks, the lids' move as a channel of their own on each vertex, weighed in the vertex shader. Within this
   *  many metres of the camera; 0 = none (the chunk is not compiled). Measured by tools/human/face_bench.mjs:
   *  docs/perf/2026-11-20-face-channels.json */
  faceBlinkRadius: number;
  /** their mouths as they talk (Phase 6): in about half of 4 s phrases, syllables of 0.2 s, the 'aa' viseme's move
   *  opened by a seeded amount each. Within this many metres; 0 = none. Measured with the blink (same file) */
  faceTalkRadius: number;
  /** Adam's people on the street (Phase 10, ADR-0014): how many of the crowd's archetype variants are drawn
   *  (tools/human/archetypes.mjs; src/human/archetypes.ts pickVariants), each baked once to the street levels (close
   *  23.7k, near 6.7k, middle 1.6k, far 430 triangles) and drawn as Clay's people are, a draw a variant a level in
   *  view. As many as Clay's people draw today (peopleBuilt, and two draws a peopleOwn: 6, 10, 8, 8), more only when
   *  the gate shows room; a dropped variant's people are drawn on the nearest kept one (variantOf). 0 = none: Clay's
   *  own people, and nothing of Adam's loaded. Measured by tools/human/crowd_bench.mjs: docs/perf/*-crowd.json */
  humanVariants: number;
  /** the identity row's k (ADR-0002): a person's first k body and face coefficients times their variant's basis, in the
   *  vertex stage before skinning: all k at the near level, the body's two at the middle, none at the far. 4 = 2 body
   *  and 2 face: one coefficient texel and 4 basis texels a near vertex, 1 and 2 a middle one. 0 = none (no texture,
   *  no fetch: the chunk is not compiled). Measured with humanVariants (same file); what k buys: identity-k.json */
  identityRowK: 0 | 4 | 8;
  /** the street's people dressed by the Wardrobe (Phase J6, ADR-0026): each drawn variant in one of Clay's outfit kinds,
   *  packed with its clothes by tools/human/wardrobe/street_pack.mjs (the garments drawn at the near level, painted on
   *  the body at the middle and far, within the same triangle budgets), coloured from Clay's palettes a person, the
   *  same draws. false: the variants' bodies alone, as before. Measured by tools/human/crowd_bench.mjs --dressed:
   *  docs/perf/*-crowd-dressed.json */
  humanWardrobe: boolean;
  /** Adam's pictures (fabric, garment, shoe and jewellery maps) decoded off the page and sent onto the GPU a few a
   *  frame (src/human/pictures.ts, 14 Dec 2026): at most this many ms of the GPU process's time a frame for them,
   *  counted 1.4 ms a MB into an sRGB texture and 0.2 into a linear one (one at least a frame). three's TextureLoader
   *  decoded each <img> on the page when it was first drawn (1.2 to 1.6 ms a 512 px map, 0.3 a 256 px one, measured
   *  in one page against createImageBitmap's 0.11 and 0.01: tools/human/scale/stutter.mjs's crowd minute saw up to
   *  84 maps, 26 ms of "Decode Image", land in one frame). The same texels (flipped, nothing multiplied or converted, as
   *  three sends an <img>); a map lands a frame or two later. The pace a crowd's people change level sets the cost, not
   *  the preset: the same on all four. 0: three's TextureLoader, as before */
  humanPictures: number;
}

/** per preset; the face's channels as measured on Adam's own bodies (Phase 6), the crowd's in Phase 10 */
export const HUMAN_QUALITY: Record<Preset, HumanQuality> = {
  low: { faceBlinkRadius: 8, faceTalkRadius: 0, humanVariants: 6, identityRowK: 0, humanWardrobe: true, humanPictures: 0 },
  medium: { faceBlinkRadius: 15, faceTalkRadius: 8, humanVariants: 10, identityRowK: 4, humanWardrobe: true, humanPictures: 0 },
  high: { faceBlinkRadius: 25, faceTalkRadius: 15, humanVariants: 8, identityRowK: 4, humanWardrobe: true, humanPictures: 0 },
  ultra: { faceBlinkRadius: 40, faceTalkRadius: 25, humanVariants: 8, identityRowK: 4, humanWardrobe: true, humanPictures: 0 },
};

/** Clay's people at each preset, as its quality.ts has them (read 20 Nov 2026; Clay's, not Adam's: the crowd bench
 *  draws to them): the cap, the radius, and the distances its lifeDetail gives a person's near and middle levels
 *  (0: the middle within 12 m; 1: within 30; 2: the near within 13; 3: the near within 20, the middle within 70) */
export const CLAY_PEOPLE: Record<Preset, { people: number; peopleRadius: number; lifeDetail: number; near: number; middle: number }> = {
  low: { people: 60, peopleRadius: 140, lifeDetail: 0, near: 0, middle: 12 },
  medium: { people: 150, peopleRadius: 200, lifeDetail: 1, near: 0, middle: 30 },
  high: { people: 320, peopleRadius: 280, lifeDetail: 2, near: 13, middle: 30 },
  ultra: { people: 500, peopleRadius: 340, lifeDetail: 3, near: 20, middle: 70 },
};

/** the defines a body's material compiles with, for a preset's fields */
export function faceDefines(q: HumanQuality): Record<string, string> {
  const d: Record<string, string> = {};
  if (q.faceBlinkRadius > 0) d.CHM_FACE_BLINK = '';
  if (q.faceTalkRadius > 0) d.CHM_FACE_TALK = '';
  return d;
}

/** the identity row's define for a level: CHM_ROW_K, the components applied there (none: not defined, no chunk) */
export function rowDefines(q: HumanQuality, level: 'close' | 'near' | 'middle' | 'far'): Record<string, number> {
  const k = level === 'near' ? q.identityRowK : level === 'middle' ? Math.min(q.identityRowK, 2) : 0;
  return k > 0 ? { CHM_ROW_K: k } : {};
}
