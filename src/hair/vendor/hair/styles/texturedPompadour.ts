import { mix, smoothstep } from '../../math/scalar';
import { set } from '../fields';
import type { HairStyle } from '../style';
import { aboveTopLine, fade, standardLayers } from './common';

/** Set 06: tall textured pompadour, swept up and back from the front, over a high taper. */
export const texturedPompadour: HairStyle = {
  id: 'textured-pompadour',
  name: 'Textured Pompadour',
  description: 'Tall front swept up and back into a textured pompadour; tight high taper on the sides and back.',
  reference: 'set 06',
  seed: 1801,
  length(sp) {
    const top = aboveTopLine(sp, 0.05, 0.025, 0.008);
    return top * mix(0.08, 0.13, sp.front);
  },
  direction(sp, out) {
    // Up first, then back: the field turns from "up" at the front to "back" over the crown.
    const f = smoothstep(0.0, 0.08, sp.z);
    return set(out, sp.x * mix(3, 0.5, f), mix(-0.2, 0.7, f), -1);
  },
  lift: (sp) => mix(0.3, 1, smoothstep(-0.04, 0.08, sp.z)) * aboveTopLine(sp, 0.05, 0.025, 0.008),
  growth: { gravity: 0.05, follow: 0.45, fieldFollow: 0.8, volume: 0.058, rise: 0.4, liftHold: 0.7, wander: 0.2, wanderFreq: 40, tipFlick: 0.003,
    // The back of the top ends level with the taper instead of running down to a point.
    cuts: [{ y: 0.012, zMax: -0.04, tilt: 0.2, jitter: 0.004 }],
  },
  cards: {
    layers: standardLayers({
      density: 1.3, width: 0.95,
      strips: { mid: [['mid']], top: [['top'], ['top', 'spiky']] },
      scatter: 0.6, twist: 0.6, avoid: ['wavy', 'curly'],
    }),
    bend: 0.24, taper: 0.35, segment: 0.007,
  },
  scalp: {
    coverage: (sp) => sp.density * fade(sp, 0.05, 0.025, 0.06, 0.9),
    shellLength: (sp) => sp.density * 0.0022 * fade(sp, 0.05, 0.025, 0.05, 1.2),
  },
  shellCell: 0.0007,
  color: { melanin: 0.82, redness: 0.04, grey: 0 },
  roughness: 0.3,
};
