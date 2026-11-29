import { mix, smoothstep } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Reference preview 12: choppy layers from the crown, a long fringe swept across the forehead. */
export const layeredSideFringe: HairStyle = {
  id: 'layered-side-fringe',
  name: 'Layered Side Fringe',
  description: 'Choppy layers falling from the crown; a long fringe swept across the forehead to one side; ends at the nape.',
  reference: 'preview 12',
  seed: 1201,
  length(sp) {
    const sides = mix(0.05, 0.075, smoothstep(-0.06, 0.04, sp.y));
    const top = mix(0.085, 0.12, sp.front);
    return mix(sides, top, smoothstep(0.03, 0.07, sp.y)) * mix(1, 1.1, sp.back);
  },
  direction(sp, out) {
    fromCrown(sp, out, -0.2);
    // In front of the crown: forward and across to the character's right (−x).
    const f = smoothstep(-0.02, 0.05, sp.z) * smoothstep(0.02, 0.06, sp.y);
    return set(out, out[0] - f * 0.9, out[1] - 0.25, out[2] + f * 0.3);
  },
  lift: (sp) => mix(0.12, 0.5, sp.top) * (1 - 0.5 * sp.front),
  growth: {
    gravity: 0.32, follow: 0.5, fieldFollow: 0.85, volume: 0.022, rise: 0.3, liftHold: 0.45, wander: 0.22, wanderFreq: 40, tipFlick: 0.004,
    // The back ends in a straight line at the nape.
    // The fringe ends at the brows, lower on the side it sweeps to.
    cuts: [{ y: -0.092, zMax: -0.03, jitter: 0.004 }, { y: 0.012, zMin: 0.06, side: 0.25, jitter: 0.004 }],
  },
  cards: {
    layers: standardLayers({
      density: 1.1, width: 1.1,
      strips: { mid: [['mid'], ['mid', 'spiky']], top: [['top', 'spiky'], ['top']], flyaway: [['flyaway']] },
      scatter: 1.1, twist: 1.1, flyaways: 1.3, avoid: ['wavy'],
    }),
    bend: 0.22, taper: 0.4, segment: 0.0075,
  },
  scalp: { coverage: (sp) => sp.density, shellLength: () => 0 },
  color: { melanin: 0.44, redness: 0.14, grey: 0 },
  roughness: 0.36,
};
