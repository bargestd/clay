import { mix } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Classic crew cut: short top brushed up at the front, tapered clipper sides. */
export const crewCut: HairStyle = {
  id: 'crew-cut',
  name: 'Crew Cut',
  description: 'Short top, longest at the front and brushed up and back; tightly tapered sides and back.',
  seed: 1101,
  length: (sp) => mix(0.022, 0.034, sp.front),
  direction(sp, out) {
    fromCrown(sp, out, 0.2);
    const f = sp.front;
    return set(out, out[0] * (1 - f), out[1] + f * 0.8, out[2] * (1 - f) - f * 0.6);
  },
  lift: (sp) => mix(0.45, 0.85, sp.front),
  // Short, straight hair stands in a straight line: it rises all the way to the tip instead of arching over.
  growth: { gravity: 0.02, follow: 0.55, fieldFollow: 0.6, volume: 0.016, rise: 0.95, liftHold: 1, wander: 0.08, wanderFreq: 40, tipFlick: 0 },
  cards: {
    layers: standardLayers({ density: 1.15, width: 0.8, strips: { mid: [['mid', 'short'], ['spiky', 'short']], top: [['top', 'spiky']] }, scatter: 1.2, twist: 0.8 }),
    bend: 0.18, taper: 0.45, segment: 0.006,
  },
  // Clipper taper: a #0 at the bottom up to a #2 where the scissor-cut top takes over.
  fade: { height: 0.036, blend: 0.06, drop: 0.3, burst: 0, bottom: 0.0012, top: 0.006, connect: 0.02, curve: 1.1 },
  scalp: { coverage: () => 1, shellLength: () => 0 },
  shellCell: 0.0007,
  color: { melanin: 0.5, redness: 0.1, grey: 0 },
  roughness: 0.4,
};
