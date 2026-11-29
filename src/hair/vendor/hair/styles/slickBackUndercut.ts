import { mix, smoothstep } from '../../math/scalar';
import { set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

/** Disconnected undercut: long top slicked straight back with product, shaved sides. */
export const slickBackUndercut: HairStyle = {
  id: 'slick-back-undercut',
  name: 'Slick-Back Undercut',
  description: 'Long top combed flat and straight back with a wet-look shine; sides and back clipped short, disconnected.',
  seed: 1301,
  length: (sp) => mix(0.12, 0.15, sp.front),
  direction: (sp, out) => set(out, sp.x * 0.8, mix(-0.4, 0.15, sp.top), -1),
  lift: (sp) => mix(0.2, 0.5, smoothstep(0.0, 0.08, sp.z)),
  growth: { gravity: 0.3, follow: 0.75, fieldFollow: 0.9, volume: 0.012, rise: 0.25, liftHold: 0.3, wander: 0.08, wanderFreq: 30, tipFlick: -0.001 },
  cards: {
    layers: standardLayers({ density: 1.05, width: 1.1, strips: { mid: [['mid', 'long']], top: [['top', 'long']] }, scatter: 0.5, twist: 0.5, flyaways: 0.6, avoid: ['wavy', 'spiky'] }),
    bend: 0.15, taper: 0.25, segment: 0.008,
  },
  // Disconnected: one clipper length below a hard line, the long top above it.
  fade: { height: 0.043, blend: 0.003, drop: 0.2, burst: 0, bottom: 0.0016, top: 0.0016, connect: 0, curve: 1 },
  scalp: { coverage: () => 1, shellLength: () => 0 },
  shellCell: 0.0007,
  color: { melanin: 0.9, redness: 0.02, grey: 0 },
  roughness: 0.22,
};
