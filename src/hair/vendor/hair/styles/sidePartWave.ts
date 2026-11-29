import { mix, smoothstep } from '../../math/scalar';
import { set } from '../fields';
import type { HairStyle } from '../style';
import { standardLayers } from './common';

const PART = -0.03;

/** Reference preview 11: deep side part, the top swept across in a big wave that curls down at the far temple. */
export const sidePartWave: HairStyle = {
  id: 'side-part-wave',
  name: 'Side-Part Wave',
  description: 'Deep side part with the top swept across in one big wave that falls at the far temple; layered sides and nape.',
  reference: 'preview 11',
  seed: 1101,
  length(sp) {
    const top = smoothstep(0.03, 0.07, sp.y);
    // Longest on the swept side of the front, where the wave falls past the temple.
    const sweep = smoothstep(PART - 0.01, 0.06, sp.x);
    const front = mix(0.11, 0.15, sweep * sp.front);
    const sides = mix(0.05, 0.075, smoothstep(-0.07, 0.03, sp.y)) * mix(1, 1.15, sp.back);
    return mix(sides, front, top);
  },
  direction(sp, out) {
    const top = smoothstep(0.03, 0.075, sp.y);
    // The part runs over the front half of the head only.
    const away = mix(sp.x * 3, sp.x > PART ? 1 : -0.6, smoothstep(-0.06, 0.0, sp.z));
    // Over the top: across from the part and a little back; at the far front edge, down.
    const fall = smoothstep(0.03, 0.07, sp.x) * smoothstep(0.0, 0.06, sp.z);
    const sideBack = mix(0.2, 0.9, smoothstep(-0.07, 0.03, sp.z));
    return set(out, mix(sp.x * 1.4, away * 1.3, top), mix(-0.7, 0.12 - fall * 0.9, top), mix(-sideBack, -0.25 + 0.25 * fall, top));
  },
  lift(sp) {
    const top = smoothstep(0.035, 0.08, sp.y);
    const nearPart = 1 - smoothstep(0.0, 0.08, Math.abs(sp.x - PART));
    return mix(0.15, 0.55 + 0.45 * Math.max(nearPart, 0.6) * smoothstep(-0.04, 0.06, sp.z), top);
  },
  growth: { gravity: 0.18, follow: 0.4, fieldFollow: 0.85, volume: 0.042, rise: 0.45, liftHold: 0.65, wander: 0.32, wanderFreq: 28, tipFlick: 0.004 },
  cards: {
    layers: standardLayers({
      density: 1.05,
      strips: { base: [['base', 'wavy'], ['base']], mid: [['mid', 'wavy'], ['mid']], top: [['top', 'wavy']], flyaway: [['flyaway']] },
      scatter: 0.7, twist: 0.8, flyaways: 1.4, avoid: ['spiky'],
    }),
    bend: 0.24, taper: 0.3, segment: 0.0075,
  },
  scalp: { coverage: (sp) => sp.density, shellLength: () => 0 },
  color: { melanin: 0.46, redness: 0.12, grey: 0 },
  roughness: 0.34,
};
