// The road drains' concrete (Kobina, 10 Dec 2026: "a cleaner default concrete texture for all of them with moderate
// wear"), one look for their walls, lips and covers (src/gen/roads.ts channel and coveredDrain; src/render/drainCover.ts):
// the concrete library's cast in formwork (src/surface), about ten to fifteen years old, the kind's own tone, algae
// only at the foot of the walls; each drain a little older or younger, lighter or darker, by its own number.
import { hash32, rand01 } from '../core/hash';
import { aged, type ConcreteLook } from '../surface/look';

/** the drains' age (0 new .. 1 forty years) about which each drain's own is drawn, and how far either way */
export const DRAIN_AGE = 0.3, DRAIN_AGE_SPREAD = 0.08;
/** their tone (lighter +) about which each drain's own is drawn, and how far either way */
export const DRAIN_TONE = 0, DRAIN_TONE_SPREAD = 0.08;

/** a drain's look at an age and tone */
export function drainLookAt(age: number, tone: number): ConcreteLook {
  const base = aged(age);
  // (cast in formwork: the precast panel's bugholes read as dirt over a drain's whole length, the smooth precast's
  // scratches as scratches)
  return { kind: 'formwork', tone, growthKind: 'algae', growFrom: 'base', joints: 0, ...base,
    grime: base.grime * 0.7, growth: base.growth * 0.6, reach: 0.25, splash: 0.08, spalls: 0 };
}

/** drain number `k`'s look */
export function drainLook(k: number): ConcreteLook {
  const h = hash32(k >>> 0);
  return drainLookAt(DRAIN_AGE + (rand01(h, 3) * 2 - 1) * DRAIN_AGE_SPREAD, DRAIN_TONE + (rand01(h, 5) * 2 - 1) * DRAIN_TONE_SPREAD);
}
