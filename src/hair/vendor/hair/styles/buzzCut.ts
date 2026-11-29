import { mix, smoothstep } from '../../math/scalar';
import { blend, fromCrown, set } from '../fields';
import type { HairStyle, Vec3 } from '../style';

const tmp: Vec3 = [0, 0, 0];

/** Reference preview 10 (Hair09): even clipper cut, strands radiating from the crown whorl. */
export const buzzCut: HairStyle = {
  id: 'buzz-cut',
  name: 'Buzz Cut',
  description: 'Even clipper cut, a few millimetres all over, with the grain radiating from the crown whorl.',
  reference: 'preview 10',
  seed: 1001,
  length: () => 0,
  direction(sp, out) {
    fromCrown(sp, out, 0.5);
    // Grain points forward over the front, down the sides and back.
    set(tmp, sp.x * 1.5, -1, 0.15);
    return blend(out, out, tmp, smoothstep(0.06, 0.02, sp.y) * (1 - sp.front));
  },
  lift: () => 0,
  growth: { gravity: 0, follow: 0, fieldFollow: 0, volume: 0, rise: 0.2, liftHold: 0, wander: 0, wanderFreq: 0, tipFlick: 0 },
  cards: { layers: [], bend: 0, taper: 0, segment: 0.01 },
  scalp: {
    // Skin shows between the strands, as in the reference.
    coverage: (sp) => sp.density * 0.6,
    shellLength: (sp) => sp.density * mix(0.0026, 0.0042, smoothstep(-0.02, 0.07, sp.y)) * smoothstep(-0.1, -0.05, sp.y),
  },
  shellCell: 0.00085,
  color: { melanin: 0.9, redness: 0.0, grey: 0 },
  roughness: 0.42,
};
