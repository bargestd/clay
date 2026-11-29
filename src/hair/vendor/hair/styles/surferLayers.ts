import { mix, smoothstep } from '../../math/scalar';
import { fromPart, set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Set 06: shoulder-length, loosely layered hair from an off-centre part, hanging past the jaw. */
export const surferLayers: HairStyle = {
  id: 'surfer-layers',
  name: 'Surfer Layers',
  description: 'Shoulder-length loose layers from an off-centre part, tucked back over the ears and hanging past the jaw.',
  reference: 'set 06',
  seed: 1901,
  length: (sp) => mix(0.13, 0.2, smoothstep(-0.06, 0.08, sp.y)) * (1 - 0.25 * sp.front),
  direction(sp, out) {
    fromPart(sp, out, 0.015, 0.8);
    return set(out, out[0], out[1] - 0.5, out[2] - 0.2 * (1 - sp.front));
  },
  lift: (sp) => mix(0.15, 0.4, sp.top),
  growth: {
    gravity: 0.4, follow: 0.5, fieldFollow: 0.8, volume: 0.016, rise: 0.25, liftHold: 0.4, wander: 0.35, wanderFreq: 22, tipFlick: 0.004,
    hang: -0.02,
  },
  cards: {
    layers: standardLayers({
      density: 0.85, width: 1.25,
      strips: { base: [['base', 'wavy'], ['base']], mid: [['mid', 'wavy'], ['mid']], top: [['top', 'wavy'], ['top']], flyaway: [['flyaway']] },
      scatter: 0.9, twist: 1, flyaways: 1.5,
    }),
    bend: 0.2, taper: 0.3, segment: 0.009,
  },
  scalp: { coverage: (sp) => sp.density, shellLength: () => 0 },
  color: { melanin: 0.36, redness: 0.2, grey: 0 },
  roughness: 0.4,
};
