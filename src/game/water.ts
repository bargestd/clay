// What the game knows of a person in the water (wasm/accra-phys src/character/swim.rs): the clips by their names in clips.game.json, in the physics' own
// order (swim.rs CRAWL ..), and what Swim::state says. A name the pack has not is a pose the physics makes itself.
export const WATER_CLIPS = ['swimCrawl', 'swimBreast', 'swimUnder', 'tread', 'standUnder', 'floatIdle', 'holdSide', 'climbOut', 'wade', 'diveIn', 'diveRun', 'jumpIn'] as const;
/** S.mode while the water has the player */
export const IN_WATER = 6;
/** Swim::state, by its number (-1: seated, down or getting up) */
export const SWIM_STATES = ['dry', 'wading', 'at the surface', 'under water', 'standing on the bed', 'diving in', 'holding on', 'climbing out'] as const;
