import { mix, smoothstep } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Messy medium length: tousled, wavy, over the ears and down to the nape. */
export const messyMedium: HairStyle = {
  id: 'messy-medium',
  name: 'Messy Medium',
  description: 'Tousled medium-length cut with loose waves, lots of breakup, over the ears and down to the nape.',
  seed: 1601,
  length: (sp) => mix(0.065, 0.11, smoothstep(-0.06, 0.07, sp.y)) * (1 - 0.5 * sp.front),
  direction(sp, out) {
    fromCrown(sp, out, 0.35);
    // Tousled up and to the sides rather than down over the eyes.
    return set(out, out[0] + sp.x * 3, out[1] - 0.1, out[2] * 0.35 - 0.2 * sp.front);
  },
  lift: (sp) => mix(0.2, 0.55, sp.top),
  growth: { gravity: 0.45, follow: 0.45, fieldFollow: 0.75, volume: 0.022, rise: 0.3, liftHold: 0.45, wander: 0.45, wanderFreq: 30, tipFlick: 0.004 },
  cards: {
    layers: standardLayers({
      strips: { base: [['base', 'wavy'], ['base']], mid: [['mid', 'wavy'], ['mid']], top: [['top', 'wavy'], ['top']], flyaway: [['flyaway']] },
      scatter: 2, twist: 1.5, flyaways: 2,
    }),
    bend: 0.22, taper: 0.3, segment: 0.0075,
  },
  scalp: { coverage: (sp) => sp.density, shellLength: () => 0 },
  color: { melanin: 0.42, redness: 0.18, grey: 0 },
  roughness: 0.38,
};
