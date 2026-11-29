import { mix, smoothstep } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Set 06: smooth bowl cut, combed out from the crown and cut in one line around the head. */
export const bowlCut: HairStyle = {
  id: 'bowl-cut',
  name: 'Bowl Cut',
  description: 'Smooth dome combed out from the crown, cut level around the head: a straight fringe at the brows, over the tops of the ears.',
  reference: 'set 06',
  seed: 2001,
  length: (sp) => mix(0.07, 0.11, smoothstep(-0.02, 0.09, sp.y)),
  direction(sp, out) {
    fromCrown(sp, out, 0);
    return set(out, out[0] * 1.3, out[1] - 0.6, out[2] * 1.2);
  },
  lift: (sp) => mix(0.3, 0.6, sp.top),
  growth: {
    gravity: 0.25, follow: 0.6, fieldFollow: 0.9, volume: 0.018, rise: 0.3, liftHold: 0.75, wander: 0.08, wanderFreq: 30, tipFlick: -0.001,
    // One level line around the head: brows at the front, the tops of the ears, the occiput.
    cuts: [
      { y: 0.03, zMin: 0.045, jitter: 0.002 },
      { y: -0.002, zMax: 0.045, tilt: 0.45, jitter: 0.002 },
    ],
  },
  cards: {
    layers: standardLayers({ density: 1.05, width: 1.15, strips: { mid: [['mid']], top: [['top']] }, scatter: 0.35, twist: 0.4, flyaways: 0.5, avoid: ['spiky', 'wavy', 'curly'] }),
    bend: 0.18, taper: 0.12, segment: 0.0075,
  },
  scalp: { coverage: (sp) => sp.density, shellLength: (sp) => sp.density * 0.0015 * smoothstep(0.0, -0.03, sp.y) },
  shellCell: 0.0007,
  color: { melanin: 0.7, redness: 0.08, grey: 0 },
  roughness: 0.3,
};
