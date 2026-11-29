import { mix, smoothstep } from '../../math/scalar';
import { set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Reference preview 5: voluminous swept-back side part over a scissor taper. */
export const sweptBackTaper: HairStyle = {
  id: 'swept-back-taper',
  name: 'Swept-Back Taper',
  description: 'Long top combed up and back from a side part with lots of lift at the front; tapered sides and a fuller nape.',
  reference: 'preview 5',
  seed: 501,
  length(sp) {
    const top = mix(0.085, 0.125, sp.front);
    const sides = mix(0.015, 0.042, smoothstep(-0.06, 0.045, sp.y));
    return mix(sides, top, smoothstep(0.035, 0.07, sp.y));
  },
  direction(sp, out) {
    const top = smoothstep(0.035, 0.07, sp.y);
    // Over the top: back, drifting towards the character's left away from a part at x = -0.032.
    const away = sp.x > -0.032 ? 0.32 : -0.5;
    // Sides comb back; at the back of the head that turns into straight down (no tail).
    const back = mix(0.15, 1, smoothstep(-0.07, 0.04, sp.z));
    return set(out, mix(sp.x * 1.2, away, top), mix(-0.35, 0.2, top), mix(-back, -1, top));
  },
  lift(sp) {
    const top = smoothstep(0.035, 0.075, sp.y);
    return mix(0.12, 0.3 + 0.7 * smoothstep(-0.03, 0.075, sp.z), top);
  },
  growth: { gravity: 0.08, follow: 0.35, fieldFollow: 0.85, volume: 0.032, rise: 0.45, liftHold: 0.7, wander: 0.07, wanderFreq: 30, tipFlick: 0.001 },
  cards: { layers: standardLayers({ avoid: ['spiky', 'wavy'], scatter: 0.35, twist: 0.5, density: 1.1 }), bend: 0.22, taper: 0.3, segment: 0.0075 },
  scalp: {
    coverage: (sp) => sp.density,
    // The taper is covered by cards; the painted scalp fills under them.
    shellLength: () => 0,
  },
  color: { melanin: 0.58, redness: 0, grey: 0 },
  roughness: 0.32,
};
