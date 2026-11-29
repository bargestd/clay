import { smoothstep } from '../../math/scalar';
import { set } from '../fields';
import { cornrowRows } from '../braids';
import type { HairStyle } from '../style';

/** Reference preview 7 (Hair06): woven cornrows straight back over the top and along the sides. */
export const cornrows: HairStyle = {
  id: 'cornrows',
  name: 'Cornrows',
  description: 'Twelve woven cornrows straight back over the top and along the sides, the hair between them drawn in to each braid, with clean parts and free tails.',
  reference: 'preview 7',
  category: 'afro-men',
  seed: 701,
  length: () => 0,
  direction: (_sp, out) => set(out, 0, 0, -1),
  lift: () => 0,
  growth: { gravity: 0, follow: 0, fieldFollow: 0, volume: 0, rise: 0.2, liftHold: 0, wander: 0, wanderFreq: 0, tipFlick: 0 },
  cards: { layers: [], bend: 0.3, taper: 0, segment: 0.006 },
  braids: { rows: cornrowRows(12, 0.0168, 0.0132), layout: { count: 12, spacing: 0.0168 }, tail: 0.028, frequency: 50, thickness: 0.62 },
  // Clean parts between braids: only a faint follicle tone, and a short fuzz low on the temples.
  scalp: {
    coverage: (sp) => sp.density * 0.32,
    shellLength: (sp) => sp.density * 0.0012 * smoothstep(0.0, -0.03, sp.y) * smoothstep(-0.07, 0.03, sp.z),
  },
  color: { melanin: 0.95, redness: 0.0, grey: 0 },
  roughness: 0.4,
};
