import { mix, smoothstep } from '../../math/scalar';
import { set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Set 06: middle part, wavy hair flowing to both sides over the ears and down to the jaw. */
export const middlePartFlow: HairStyle = {
  id: 'middle-part-flow',
  name: 'Middle-Part Flow',
  description: 'Centre part with wavy hair flowing out to both sides, covering the ears and ending at the jaw.',
  reference: 'set 06',
  seed: 2101,
  length: (sp) => mix(0.1, 0.165, smoothstep(-0.04, 0.08, sp.y)),
  direction(sp, out) {
    const side = sp.x >= 0 ? 1 : -1;
    const f = smoothstep(-0.03, 0.06, sp.z);
    // The part runs over the front half; behind it hair falls straight down the back.
    const parted = smoothstep(-0.06, 0.0, sp.z);
    return set(out, mix(sp.x * 4, side * mix(0.5, 0.9, f) + sp.x * 2, parted), -0.75, mix(-0.6, 0.15, f));
  },
  lift: (sp) => mix(0.2, 0.55, sp.top),
  growth: {
    gravity: 0.35, follow: 0.5, fieldFollow: 0.85, volume: 0.026, rise: 0.3, liftHold: 0.6, wander: 0.4, wanderFreq: 26, tipFlick: 0.005,
    hang: -0.035,
  },
  cards: {
    layers: standardLayers({
      density: 1.05, width: 1.3,
      strips: { base: [['base', 'wavy']], mid: [['mid', 'wavy'], ['mid']], top: [['top', 'wavy']], flyaway: [['flyaway']] },
      scatter: 0.8, twist: 0.9, flyaways: 1.3,
    }),
    bend: 0.22, taper: 0.2, segment: 0.0085,
  },
  scalp: { coverage: (sp) => sp.density, shellLength: () => 0 },
  color: { melanin: 0.5, redness: 0.12, grey: 0 },
  roughness: 0.36,
};
