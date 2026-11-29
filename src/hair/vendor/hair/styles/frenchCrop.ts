import { mix, smoothstep } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Textured French crop: short forward-combed top with a blunt fringe, mid skin fade. */
export const frenchCrop: HairStyle = {
  id: 'french-crop',
  name: 'French Crop',
  description: 'Choppy top combed forward from the crown to a short blunt fringe; mid skin fade.',
  seed: 1201,
  length: (sp) => mix(0.038, 0.05, sp.front),
  direction(sp, out) {
    fromCrown(sp, out, 0.15);
    const f = smoothstep(-0.05, 0.03, sp.z);
    return set(out, out[0] * (1 - 0.5 * f), out[1] - 0.2, out[2] + f * 0.9);
  },
  lift: (sp) => mix(0.3, 0.5, sp.top),
  growth: { gravity: 0.25, follow: 0.55, fieldFollow: 0.9, volume: 0.01, rise: 0.4, liftHold: 0.5, wander: 0.15, wanderFreq: 45, tipFlick: 0.0025 },
  cards: {
    layers: standardLayers({ density: 1.1, width: 0.85, strips: { mid: [['mid', 'short'], ['spiky', 'short']], top: [['top', 'spiky']] }, scatter: 1.6, twist: 1.4 }),
    bend: 0.22, taper: 0.3, segment: 0.006,
  },
  fade: { height: 0.033, blend: 0.042, drop: 0.28, burst: 0, bottom: 0, top: 0.008, connect: 0.016, curve: 1.2 },
  scalp: { coverage: () => 1, shellLength: () => 0 },
  shellCell: 0.0007,
  color: { melanin: 0.6, redness: 0.06, grey: 0 },
  roughness: 0.4,
};
