// The yard tanks' stands (Kobina, 11 Dec 2026: "only tanks not on roofs stand on a platform"), as the building detail
// job places them (src/gen/buildingDetail.ts yardTanks) and the props draw them (src/render/props.ts standModel). A
// stand record's variant: its kind (bits 0 and 1), its height step (bits 2 to 5), its paint (bits 6 to 8).

/** the kinds: a welded angle-iron stand, sandcrete block piers under a cast slab, a braced steel tower (two storeys and
 *  up), a concrete pad on the ground */
export const STAND = { steel: 0, block: 1, tower: 2, plinth: 3 } as const;
/** a stand's deck height (m) by kind, at its middle height step (estimates until his pictures say otherwise) */
export const STAND_H = [2.0, 1.4, 4.8, 0.2];
/** a stand's height over STAND_H from its variant: 0.85 to 1.15 */
export const standScale = (variant: number): number => 0.85 + ((variant >> 2) & 15) * 0.02;
/** where a double stand's two tanks stand, along its length either side of its middle (m) */
export const STAND_PAIR = 0.7;
/** a stand's deck (m): across, along its length; a double holds two tanks side by side along its length */
export const DECK = { single: [1.4, 1.4], double: [1.4, 2.8] } as const;
