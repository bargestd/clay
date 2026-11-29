import { mix, smoothstep } from '../../math/scalar';
import { fromCrown, set } from '../fields';
import type { HairStyle } from '../style';

/** Reference preview 9 (Hair08): short locs standing up and falling forward, over a dense drop fade. */
export const locsTopFade: HairStyle = {
  id: 'locs-top-fade',
  name: 'Locs Top Fade',
  description: 'Short twisted locs standing up and flopping forward over the brow; dense coily sides with a drop fade.',
  reference: 'preview 9',
  category: 'afro-men',
  seed: 901,
  length: (sp) => mix(0.085, 0.12, Math.max(sp.front, sp.top * 0.6)),
  direction(sp, out) {
    fromCrown(sp, out, 0.3);
    // A fountain: up and out from the crown, while the front locs tip forward over the brow.
    const front = smoothstep(0.02, 0.07, sp.z);
    return set(out, out[0] * 0.9, out[1] + mix(0.9, 0.25, front), out[2] * 0.8 + 0.9 * front);
  },
  lift: () => 1,
  growth: { gravity: 0.42, follow: 0.2, fieldFollow: 0.45, volume: 0.05, rise: 0.45, liftHold: 0.9, wander: 0.3, wanderFreq: 25, tipFlick: 0.008 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.2, radius: 0.0064, strips: ['loc'], scatter: 0.4 },
  // The locs stop at a hard line; below it the sides are clipped to dense 3 mm coils that fade out low round the ears and nape.
  fade: { height: 0.043, blend: 0.075, drop: 0.15, burst: 0, bottom: 0, top: 0.0036, connect: 0, curve: 0.45 },
  scalp: { coverage: () => 1, shellLength: () => 0 },
  shellCell: 0.0008,
  color: { melanin: 0.95, redness: 0.02, grey: 0 },
  roughness: 0.48,
};
