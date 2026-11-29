import { mix, smoothstep } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';
import { aboveTopLine, fade, standardLayers } from './common';

/** Set 06 preview 14: messy, piecey top pushed up and forward over a short taper. */
export const messyTexturedCrop: HairStyle = {
  id: 'messy-textured-crop',
  name: 'Messy Textured Crop',
  description: 'Piecey, messy top pushed up and forward in every direction; short tapered sides and back.',
  reference: 'set 06 · 14',
  seed: 1701,
  length(sp) {
    const top = aboveTopLine(sp, 0.035, 0.0, 0.01);
    return top * mix(0.055, 0.066, sp.front);
  },
  direction(sp, out) {
    fromCrown(sp, out, 0.5);
    // Tossed forward over the front, up off the top.
    const f = smoothstep(-0.02, 0.06, sp.z);
    return set(out, out[0] * 1.2, out[1] + 0.55, out[2] + f * 0.35);
  },
  lift: (sp) => mix(0.2, 1, sp.top),
  growth: { gravity: 0.02, follow: 0.35, fieldFollow: 0.6, volume: 0.03, rise: 0.5, liftHold: 0.8, wander: 0.55, wanderFreq: 55, tipFlick: 0.007 },
  cards: {
    layers: standardLayers({
      density: 1.2,
      strips: { mid: [['mid', 'spiky'], ['mid']], top: [['top', 'spiky'], ['top']], flyaway: [['flyaway']] },
      scatter: 2.6, twist: 1.8, flyaways: 1.6, avoid: ['wavy', 'curly'],
    }),
    bend: 0.25, taper: 0.45, segment: 0.0065,
  },
  scalp: {
    coverage: (sp) => sp.density * mix(0.7, 1, fade(sp, 0.035, 0.0, 0.05)),
    shellLength: (sp) => sp.density * 0.0028 * mix(0.5, 1, fade(sp, 0.035, 0.0, 0.05)),
  },
  shellCell: 0.0008,
  color: { melanin: 0.6, redness: 0.08, grey: 0 },
  roughness: 0.38,
};
