import { mix, smoothstep } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Reference preview 6: long textured top swept forward into a side fringe, over a high skin fade. */
export const fringeSkinFade: HairStyle = {
  id: 'fringe-skin-fade',
  name: 'Fringe Skin Fade',
  description: 'Long, choppy top radiating from the crown and swept forward into a side fringe; high skin fade.',
  reference: 'preview 6',
  seed: 601,
  length(sp) {
    // The fringe is longest on the side it sweeps towards (character's left, +x).
    const sweep = mix(0.8, 1.12, smoothstep(-0.05, 0.05, sp.x));
    // Shorter at the back so it ends above the occiput, as in the reference.
    return mix(0.085, 0.105 * sweep, sp.front) * mix(1, 0.62, sp.back);
  },
  direction(sp, out) {
    fromCrown(sp, out, 0.6);
    // In front of the crown, sweep forward and across to the character's left.
    const f = smoothstep(-0.03, 0.04, sp.z);
    return set(out, out[0] + f * 1.05, out[1] - 0.05, out[2] + f * 0.45);
  },
  lift: (sp) => mix(0.35, 0.7, sp.top) * (1 - 0.4 * sp.front),
  growth: { gravity: 0.1, follow: 0.4, fieldFollow: 0.9, volume: 0.034, rise: 0.35, liftHold: 0.65, wander: 0.25, wanderFreq: 50, tipFlick: 0.006 },
  cards: {
    layers: standardLayers({
      density: 1.45, width: 1.2,
      strips: { mid: [['mid']], top: [['top', 'spiky'], ['mid', 'spiky']], flyaway: [['flyaway']] },
      scatter: 1.0, twist: 1.1, flyaways: 1.2,
    }),
    bend: 0.2, taper: 0.4, segment: 0.0075,
  },
  // A tight, high skin fade under a disconnected top.
  fade: { height: 0.05, blend: 0.034, drop: 0.33, burst: 0, bottom: 0, top: 0.007, connect: 0.008, curve: 1.3 },
  scalp: { coverage: () => 1, shellLength: () => 0 },
  color: { melanin: 0.68, redness: 0.02, grey: 0 },
  roughness: 0.38,
};
