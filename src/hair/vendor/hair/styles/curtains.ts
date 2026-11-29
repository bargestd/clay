import { mix, smoothstep } from '../../math/scalar';
import { set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Curtains: centre part, long top falling to each side and framing the forehead. */
export const curtains: HairStyle = {
  id: 'curtains',
  name: 'Curtains',
  description: 'Centre part with long, slightly wavy top falling to both sides of the forehead; medium sides over the ears.',
  seed: 1401,
  length(sp) {
    const top = smoothstep(0.03, 0.07, sp.y);
    // Long enough to frame the forehead and end near the cheekbones.
    return mix(mix(0.04, 0.058, smoothstep(-0.06, 0.03, sp.y)), mix(0.092, 0.074, sp.front), top);
  },
  direction(sp, out) {
    const side = sp.x >= 0 ? 1 : -1;
    const f = smoothstep(-0.03, 0.06, sp.z);
    // Away from the centre part, forward-and-out at the front, down the back.
    return set(out, side * mix(0.5, 0.9, f) + sp.x * 2, -0.6, mix(-0.7, 0.35, f));
  },
  lift: (sp) => mix(0.15, 0.45, sp.top),
  growth: { gravity: 0.35, follow: 0.55, fieldFollow: 0.8, volume: 0.014, rise: 0.25, liftHold: 0.35, wander: 0.2, wanderFreq: 35, tipFlick: 0.0015 },
  cards: {
    layers: standardLayers({ strips: { base: [['base', 'wavy'], ['base']], mid: [['mid', 'wavy'], ['mid']], top: [['top', 'wavy']] }, scatter: 0.8, twist: 0.8 }),
    bend: 0.2, taper: 0.3, segment: 0.0075,
  },
  scalp: { coverage: (sp) => sp.density, shellLength: () => 0 },
  color: { melanin: 0.5, redness: 0.14, grey: 0 },
  roughness: 0.34,
};
