import { mix, smoothstep } from '../../math/scalar';
import { fromCrown } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/**
 * Reference preview 8 (Hair07): dense coily top over a skin fade. The reference wears
 * it with a lineup: pick one of the "Barbered" hairlines to get the squared edge.
 */
export const curlyTopFade: HairStyle = {
  id: 'curly-top-fade',
  name: 'Curly Top Fade',
  description: 'Springy coils on top, faded down to skin at the sides and nape. Pair it with a lineup hairline.',
  reference: 'preview 8',
  category: 'afro-men',
  seed: 801,
  // Short at the very edge, full inside it, so the hairline stays crisp instead of hanging.
  length: (sp) => mix(0.012, mix(0.03, 0.04, sp.top), smoothstep(0.0, 0.016, sp.aboveHairline)),
  direction: (sp, out) => fromCrown(sp, out, 0.4),
  lift: (sp) => mix(0.6, 1, sp.top) * smoothstep(-0.004, 0.014, sp.aboveHairline),
  growth: { gravity: 0.0, follow: 0.7, fieldFollow: 0.3, volume: 0.026, rise: 0.6, liftHold: 1, wander: 0.6, wanderFreq: 90, tipFlick: 0.003 },
  cards: {
    layers: standardLayers({
      density: 1.25, width: 0.8,
      strips: { base: [['base', 'curly']], mid: [['curly']], top: [['top', 'curly']], flyaway: [['curly']] },
      scatter: 5, twist: 2.5, flyaways: 2,
    }),
    bend: 0.35, taper: 0.15, segment: 0.006,
  },
  // A wide fade: dense under the curls, thinning to skin by the ear tops and the nape.
  fade: { height: 0.036, blend: 0.05, drop: 0.3, burst: 0, bottom: 0, top: 0.011, connect: 0.024, curve: 1.15 },
  mass: { height: (sp) => mix(0.024, 0.032, sp.top), shell: 0.0095, lumps: 0.55 },
  // Defined curls: the coils gather into clumps.
  texture: { curl: 0.9, curlSize: 0.0085, clump: 0.7 },
  scalp: { coverage: () => 1, shellLength: () => 0 },
  shellCell: 0.0008,
  color: { melanin: 0.96, redness: 0.0, grey: 0 },
  roughness: 0.45,
};
