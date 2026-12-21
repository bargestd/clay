// Fallen and falling leaves a plant or a planted area is given in the editor (Kobina, 18 Dec 2026: "fall(en|ing) leaves
// should be something we can apply to plants/clusters of plants when we want"): the settings' names, ranges and what
// they start at, and which leaf each of the city's trees sheds. The leaves themselves are wasm/accra-leaves', the
// playground's own (playground/leaves.html).
import type { PlantLeaves } from '../data/worldEdits';
import { VEG_TREE_GEO, VEG_TREE_KINDS, VEG_TREE_MODELS } from './eden.gen';
import { SHRUB_KINDS, SHRUB_SCALE } from './shrubs';
import { SHRUB_MODEL_INFO } from './shrubs.gen';

/** the leaves there are pictures of (wasm/accra-leaves species.rs, in its order) */
export const LEAF_KINDS = ['Neem', 'Mango', 'Indian almond', 'Mahogany', 'Mast tree', 'Flamboyant', 'Fig', 'Bougainvillea'] as const;

/** the settings in the order they are handed over (wasm/accra-veg edits.rs) */
export const LEAF_FIELDS = ['ground', 'fall', 'spread', 'pile', 'green', 'dry', 'rot', 'vary'] as const;
export type LeafField = (typeof LEAF_FIELDS)[number];
/** what a plant's leaves are when they are switched on, and what a field left out means: a street's scatter, not the
 *  playground's carpet (Kobina, 18 Dec 2026: "in the game on streets we don't need plenty leaves ... use a reasonable range
 *  to randomise for"); each plant's own amounts are up to `vary` less or more */
export const LEAF_DEFAULTS: Record<LeafField, number> = { ground: 0.1, fall: 2, spread: 1.2, pile: 0, green: 0.08, dry: 0.55, rot: 0.1, vary: 0.7 };
/** the settings' sliders: from, to, step */
export const LEAF_RANGES: Record<LeafField, [number, number, number]> = { ground: [0, 0.4, 0.01], fall: [0, 15, 0.5], spread: [0.5, 2, 0.05], pile: [0, 0.2, 0.01], green: [0, 1, 0.01], dry: [0, 1, 0.01], rot: [0, 1, 0.01], vary: [0, 1, 0.05] };
export const leavesOn = (): PlantLeaves => ({ ...LEAF_DEFAULTS });

const BY_KIND: Record<string, number> = { neem: 0, almond: 2, ceiba: 3, flamboyant: 5, raintree: 5, mango: 1, orange: 6, broadleaf: 6, colour: 7, ash: 0, aspen: 6, oak: 3, pine: 4 };

/** the crowns the leaves come from: four floats a model (radius, base, top at scale 1, its leaf), the same a shrub kind */
export function leafCrowns(): [Float32Array, Float32Array] {
  const m = Float32Array.from(VEG_TREE_MODELS.flatMap((t) => {
    const g = VEG_TREE_GEO[t.geo];
    return [(g.radii[0] + g.radii[2]) / 2, Math.max(0.2, g.centre[1] - g.radii[1]), g.centre[1] + g.radii[1], BY_KIND[VEG_TREE_KINDS[t.kind]?.id] ?? 6];
  }));
  return [m, Float32Array.from(SHRUB_KINDS.flatMap((k, i) => {
    const g = SHRUB_MODEL_INFO[i];
    return [((g.radii[0] + g.radii[2]) / 2) * SHRUB_SCALE, Math.max(0.02, g.centre[1] - g.radii[1]) * SHRUB_SCALE, (g.centre[1] + g.radii[1]) * SHRUB_SCALE, k === 'bougainvillea' ? 7 : 6];
  }))];
}
