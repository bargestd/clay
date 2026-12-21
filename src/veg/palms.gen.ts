// Written by the plant playground's Save (tools/veg/palmserve.ts) from the palms' presets (tools/veg/plants/palms/*.json):
// the palms' settings that are the game shader's, not their shape (src/render/vegetation.ts reads them into its model
// table). Do not edit: change them in the playground (tools/veg/plants.html?subject=palm:coconut).
/** by the game's model name: the fronds' swing in the wind (x the steady turn, x the beat, x how fast it beats, how much
 *  the gusts come and go: tools/veg/palmopts.ts WIND as tuned), the bark's tint (linear), the share of its trees in its
 *  second bark, its leaves' roughness, its neck (the share of its stem at the top a placement's lean curves back up) */
export const PALM_LOOK: Record<string, { swing: readonly [number, number, number, number]; barkTint: readonly [number, number, number];
  bark2?: number; gloss?: number; neck?: number }> = {
  palm: { swing: [1, 1, 1, 0.4], barkTint: [1, 1, 1], bark2: 0.5, gloss: 0.55, neck: 0.45 },
  royal: { swing: [1, 1, 1, 0.4], barkTint: [1, 1, 1], bark2: 0.5, gloss: 0.55, neck: 0.3 },
};
