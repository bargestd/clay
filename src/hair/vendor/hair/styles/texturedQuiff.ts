import { mix, smoothstep } from '../../math/scalar';
import { set } from '../fields';
import type { HairStyle } from '../style';
import { fade, standardLayers } from './common';

/** Reference previews 15/16 (wireframes): lifted, swept-back textured quiff with short choppy sides. */
export const texturedQuiff: HairStyle = {
  id: 'textured-quiff',
  name: 'Textured Quiff',
  description: 'Front pushed up and back into a tousled quiff; short, choppy, scattered cards on the sides and back.',
  reference: 'previews 15–16',
  seed: 1501,
  length(sp) {
    const top = smoothstep(0.04, 0.07, sp.y);
    const sides = mix(0.018, 0.032, smoothstep(-0.05, 0.04, sp.y));
    return mix(sides, mix(0.075, 0.105, sp.front), top);
  },
  direction(sp, out) {
    const top = smoothstep(0.04, 0.07, sp.y);
    const back = mix(0.2, 1, smoothstep(-0.07, 0.04, sp.z));
    return set(out, mix(sp.x * 2.5, sp.x * 0.6, top), mix(-0.8, 0.35, top), mix(-back, -1, top));
  },
  lift: (sp) => mix(0.15, 0.35 + 0.65 * smoothstep(0.0, 0.08, sp.z), smoothstep(0.04, 0.07, sp.y)),
  growth: { gravity: 0.08, follow: 0.35, fieldFollow: 0.8, volume: 0.036, rise: 0.45, liftHold: 0.7, wander: 0.25, wanderFreq: 45, tipFlick: 0.004 },
  cards: {
    layers: standardLayers({
      strips: { mid: [['mid'], ['mid', 'spiky']], top: [['top', 'spiky'], ['top']] },
      scatter: 1.4, twist: 1.2, flyaways: 1.2, avoid: ['wavy'], density: 1.1,
    }),
    bend: 0.24, taper: 0.35, segment: 0.007,
  },
  scalp: {
    coverage: (sp) => sp.density,
    shellLength: (sp) => sp.density * 0.0025 * (1 - fade(sp, 0.03, 0.0, 0.01)),
  },
  color: { melanin: 0.78, redness: 0.04, grey: 0 },
  roughness: 0.36,
};
