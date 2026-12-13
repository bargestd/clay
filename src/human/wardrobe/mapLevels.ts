// Whether people draw their maps' small copies by level (tools/human/wardrobe/mapLevels.mjs makes them; 13 Dec 2026,
// Adam at scale: the plan's "texture levels by distance"): their fabrics from L2 (256 px) and L3 (128 px), their shoes
// from shoe level 1 (256 px) and 2 (128 px), their jewellery from L1 (256 px). On, nothing on the screen changes by
// more than a few pixels a person (the lodcheck in mapLevels.mjs's header) and the GPU holds the copies only; off,
// every map as made. One switch for the kit, set before the first person is made (the game's Quality.humanMapLevels,
// the playground's ?maplevels=0|1): a person made after a change draws by the new one, those before by the old.
export const MAP_LEVELS = { on: true };
