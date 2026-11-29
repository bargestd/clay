import { mix, smoothstep } from '../../../math/scalar';
import { fromCrown, set } from '../../fields';
import type { HairStyle, Vec3 } from '../../style';
import { standardLayers } from '../common';
import { ASH_BROWN, bangs, fromPartDown, longLayers } from './common';

/**
 * The women's reference sheet ("collection 12"), numbered as on the sheet. Long styles
 * hang freely below `growth.hang` and end on blunt `cuts`; bangs are the front strands,
 * cut level above the brows.
 */

const base = { category: 'women' as const, color: ASH_BROWN, scalp: { coverage: (sp: { density: number }) => sp.density, shellLength: () => 0 } };

export const longWavySidePart: HairStyle = {
  ...base,
  id: 'long-wavy-side-part',
  name: 'Long Waves',
  description: 'Long, loose waves from a soft side part, falling past the shoulders.',
  reference: 'women 1',
  seed: 3101,
  length: (sp) => mix(0.3, 0.38, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0.025, 0.9),
  lift: (sp) => mix(0.2, 0.5, sp.top),
  growth: {
    gravity: 0.5, follow: 0.5, fieldFollow: 0.85, volume: 0.016, rise: 0.25, liftHold: 0.4, wander: 0.45, wanderFreq: 18, tipFlick: 0.004,
    hang: 0.0, cuts: [{ y: -0.27, tilt: 0.25, jitter: 0.02 }],
  },
  cards: { layers: longLayers({ texture: 'wavy' }), bend: 0.2, taper: 0.3, segment: 0.012 },
  roughness: 0.36,
};

export const curlyShagBangs: HairStyle = {
  ...base,
  id: 'curly-shag-bangs',
  name: 'Curly Shag',
  description: 'Voluminous shoulder-length curls in shaggy layers, with curly bangs over the brows.',
  reference: 'women 2',
  seed: 3201,
  length: (sp) => mix(mix(0.15, 0.2, smoothstep(-0.05, 0.08, sp.y)), 0.075, bangs(sp, 0.05)),
  direction(sp, out) {
    fromPartDown(sp, out, 0, 0.7);
    const b = bangs(sp, 0.05);
    return set(out, out[0] * (1 - b), out[1], out[2] * (1 - b) + b * 0.9);
  },
  lift: (sp) => mix(0.4, 0.9, sp.top),
  growth: {
    gravity: 0.3, follow: 0.5, fieldFollow: 0.75, volume: 0.03, rise: 0.35, liftHold: 0.7, wander: 0.65, wanderFreq: 40, tipFlick: 0.008,
    hang: -0.03, cuts: [{ y: 0.028, zMin: 0.05, jitter: 0.006 }],
  },
  cards: { layers: longLayers({ texture: 'curly', density: 0.8, width: 1.2, scatter: 1.4, flyaways: 2 }), bend: 0.3, taper: 0.2, segment: 0.009 },
  roughness: 0.44,
};

export const shortCurlyPixie: HairStyle = {
  ...base,
  id: 'short-curly-crop',
  name: 'Short Curly Crop',
  description: 'Short, tousled curls with volume on top and a soft fringe swept to one side.',
  reference: 'women 3',
  seed: 3301,
  length: (sp) => mix(0.07, mix(0.1, 0.11, sp.front), smoothstep(-0.02, 0.08, sp.y)),
  direction(sp, out) {
    fromCrown(sp, out, 0.6);
    const f = smoothstep(-0.02, 0.06, sp.z);
    return set(out, out[0] + f * 0.7, out[1] - 0.3, out[2] + f * 0.2);
  },
  lift: (sp) => mix(0.35, 0.9, sp.top),
  growth: {
    gravity: 0.2, follow: 0.45, fieldFollow: 0.75, volume: 0.032, rise: 0.4, liftHold: 0.7, wander: 0.6, wanderFreq: 45, tipFlick: 0.008,
    // The fringe ends above the eyes, a little lower on the side it sweeps to.
    cuts: [{ y: 0.02, zMin: 0.05, side: -0.12, jitter: 0.005 }, { y: -0.075, zMax: 0.05, tilt: 0.25, jitter: 0.008 }],
  },
  cards: {
    layers: standardLayers({
      density: 1.1, width: 1.1,
      strips: { base: [['base', 'curly'], ['base', 'wavy']], mid: [['curly'], ['mid', 'wavy']], top: [['top', 'curly'], ['top', 'wavy']], flyaway: [['curly']] },
      scatter: 2, twist: 1.6, flyaways: 1.8,
    }),
    bend: 0.3, taper: 0.25, segment: 0.007,
  },
  roughness: 0.42,
};

const BUN: Vec3 = [0, 0.112, -0.058];

export const bunWithBangs: HairStyle = {
  ...base,
  id: 'high-bun-bangs',
  name: 'High Bun & Bangs',
  description: 'Hair pulled up into a high bun at the crown, with blunt bangs and loose wisps at the temples.',
  reference: 'women 4',
  seed: 3401,
  length(sp) {
    const b = bangs(sp, 0.05);
    // Wisps: the hair in front of the ears hangs free.
    const wisp = smoothstep(0.045, 0.06, Math.abs(sp.x)) * smoothstep(0.0, 0.02, sp.z) * smoothstep(0.03, 0.0, sp.aboveHairline);
    // Everything else reaches the bun.
    const toBun = Math.hypot(sp.x - BUN[0], sp.y - BUN[1], sp.z - BUN[2]) * 1.25;
    return mix(mix(toBun, 0.075, b), 0.13, wisp);
  },
  direction(sp, out) {
    const b = bangs(sp, 0.05);
    const wisp = smoothstep(0.045, 0.06, Math.abs(sp.x)) * smoothstep(0.0, 0.02, sp.z) * smoothstep(0.03, 0.0, sp.aboveHairline);
    const dx = BUN[0] - sp.x, dy = BUN[1] - sp.y, dz = BUN[2] - sp.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    set(out, dx / l, dy / l + 0.2, dz / l);
    const k = Math.max(b, wisp);
    return set(out, out[0] * (1 - k) + wisp * Math.sign(sp.x) * 0.2, out[1] * (1 - k) - k, out[2] * (1 - k) + b * 0.9 + wisp * 0.2);
  },
  lift: (sp) => 0.25 * bangs(sp, 0.05),
  growth: {
    gravity: 0.05, follow: 0.85, fieldFollow: 0.95, volume: 0.01, rise: 0.3, liftHold: 0.5, wander: 0.08, wanderFreq: 35, tipFlick: 0,
    cuts: [{ y: 0.03, zMin: 0.055, jitter: 0.002 }],
  },
  cards: { layers: standardLayers({ density: 1, width: 1.1, scatter: 0.3, twist: 0.4, flyaways: 0.8, avoid: ['spiky', 'curly', 'wavy'] }), bend: 0.15, taper: 0.2, segment: 0.0075 },
  bun: { centre: BUN, radius: [0.036, 0.026, 0.034], cards: 70, layer: 1 },
  roughness: 0.34,
};

export const longStraightCentre: HairStyle = {
  ...base,
  id: 'long-straight-centre',
  name: 'Long & Straight',
  description: 'Sleek, very long straight hair from a centre part, hanging past the shoulders.',
  reference: 'women 5',
  seed: 3501,
  length: (sp) => mix(0.34, 0.4, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0, 1),
  lift: (sp) => mix(0.1, 0.3, sp.top),
  growth: {
    gravity: 0.55, follow: 0.7, fieldFollow: 0.9, volume: 0.01, rise: 0.2, liftHold: 0.3, wander: 0.06, wanderFreq: 20, tipFlick: 0,
    hang: 0.0, cuts: [{ y: -0.29, tilt: 0.2, jitter: 0.01 }],
  },
  cards: { layers: longLayers(), bend: 0.15, taper: 0.2, segment: 0.012 },
  color: { melanin: 0.6, redness: 0.06, grey: 0 },
  roughness: 0.3,
};

export const lobSidePart: HairStyle = {
  ...base,
  id: 'lob-side-part',
  name: 'Long Bob',
  description: 'Collarbone-length bob from a deep side part, slightly longer at the front, with soft bends.',
  reference: 'women 6',
  seed: 3601,
  length: (sp) => mix(0.18, 0.26, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, -0.035, 0.85),
  lift: (sp) => mix(0.2, 0.5, sp.top),
  growth: {
    gravity: 0.45, follow: 0.6, fieldFollow: 0.85, volume: 0.015, rise: 0.25, liftHold: 0.4, wander: 0.2, wanderFreq: 22, tipFlick: 0.003,
    hang: -0.01, cuts: [{ y: -0.17, tilt: 0.15, jitter: 0.006 }],
  },
  cards: { layers: longLayers({ texture: 'wavy', density: 0.7 }), bend: 0.18, taper: 0.2, segment: 0.01 },
  roughness: 0.34,
};

export const longCurly: HairStyle = {
  ...base,
  id: 'long-curly',
  name: 'Long Curls',
  description: 'Big, loose ringlet curls from a soft side part, down to the shoulders.',
  reference: 'women 7',
  seed: 3701,
  length: (sp) => mix(0.22, 0.28, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0.02, 0.7),
  lift: (sp) => mix(0.4, 0.8, sp.top),
  growth: {
    gravity: 0.35, follow: 0.5, fieldFollow: 0.75, volume: 0.028, rise: 0.3, liftHold: 0.6, wander: 0.7, wanderFreq: 38, tipFlick: 0.008,
    hang: -0.02, cuts: [{ y: -0.2, tilt: 0.2, jitter: 0.02 }],
  },
  cards: { layers: longLayers({ texture: 'curly', density: 0.75, width: 1.3, scatter: 1.5, flyaways: 2 }), bend: 0.3, taper: 0.2, segment: 0.01 },
  roughness: 0.44,
};

export const bluntBob: HairStyle = {
  ...base,
  id: 'blunt-bob',
  name: 'Blunt Bob',
  description: 'Sleek chin-length bob from a centre part, cut in one blunt line.',
  reference: 'women 8',
  seed: 3801,
  length: (sp) => mix(0.15, 0.2, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0, 1),
  lift: (sp) => mix(0.15, 0.35, sp.top),
  growth: {
    gravity: 0.5, follow: 0.7, fieldFollow: 0.9, volume: 0.012, rise: 0.2, liftHold: 0.35, wander: 0.04, wanderFreq: 20, tipFlick: -0.002,
    hang: -0.025, cuts: [{ y: -0.112, tilt: 0.1, jitter: 0.0015 }],
  },
  cards: { layers: longLayers({ density: 0.85, width: 1.25 }), bend: 0.15, taper: 0.05, segment: 0.009 },
  color: { melanin: 0.62, redness: 0.06, grey: 0 },
  roughness: 0.3,
};

export const longWithBangs: HairStyle = {
  ...base,
  id: 'long-wispy-bangs',
  name: 'Long with Wispy Bangs',
  description: 'Long straight layers with light, wispy bangs and face-framing pieces.',
  reference: 'women 9',
  seed: 3901,
  length: (sp) => mix(mix(0.3, 0.37, smoothstep(-0.05, 0.08, sp.y)), 0.075, bangs(sp, 0.052)),
  direction(sp, out) {
    fromPartDown(sp, out, 0, 0.95);
    const b = bangs(sp, 0.052);
    return set(out, out[0] * (1 - b), out[1], out[2] * (1 - b) + b * 1.1);
  },
  lift: (sp) => mix(0.15, 0.4, sp.top),
  growth: {
    gravity: 0.5, follow: 0.6, fieldFollow: 0.88, volume: 0.012, rise: 0.25, liftHold: 0.35, wander: 0.12, wanderFreq: 25, tipFlick: 0.002,
    hang: 0.0, cuts: [{ y: 0.022, zMin: 0.05, jitter: 0.006 }, { y: -0.27, tilt: 0.2, jitter: 0.02 }],
  },
  cards: { layers: longLayers({ flyaways: 1.6 }), bend: 0.16, taper: 0.35, segment: 0.012 },
  roughness: 0.34,
};

export const shortCurlyBob: HairStyle = {
  ...base,
  id: 'curly-bob',
  name: 'Curly Bob',
  description: 'Chin-length bob of springy curls, full at the sides, from a side part.',
  reference: 'women 10',
  seed: 4001,
  length: (sp) => mix(0.12, 0.16, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, -0.025, 0.6),
  lift: (sp) => mix(0.5, 0.9, sp.top),
  growth: {
    gravity: 0.25, follow: 0.5, fieldFollow: 0.75, volume: 0.032, rise: 0.35, liftHold: 0.75, wander: 0.7, wanderFreq: 45, tipFlick: 0.008,
    hang: -0.04, cuts: [{ y: -0.095, tilt: 0.15, jitter: 0.012 }],
  },
  cards: { layers: longLayers({ texture: 'curly', density: 0.95, width: 1.15, scatter: 1.6, flyaways: 2 }), bend: 0.3, taper: 0.2, segment: 0.008 },
  roughness: 0.44,
};

/** Where the top section is gathered at the back of the head. */
const TIE: Vec3 = [0, 0.03, -0.105];

export const halfUpSlick: HairStyle = {
  ...base,
  id: 'half-up-slick',
  name: 'Half-Up, Slicked',
  description: 'Long hair with the top section slicked straight back and gathered behind; the rest hangs loose.',
  reference: 'women 11',
  seed: 4101,
  length: (sp) => mix(0.3, 0.36, smoothstep(-0.05, 0.08, sp.y)),
  direction(sp, out) {
    const top = smoothstep(0.02, 0.05, sp.y);
    const dx = TIE[0] - sp.x, dy = TIE[1] - sp.y, dz = TIE[2] - sp.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    // The top section runs to the tie; below it, hair falls straight down the back.
    return set(out, mix(sp.x * 1.5, dx / l, top), mix(-1, dy / l, top), mix(-0.6, dz / l, top));
  },
  lift: (sp) => mix(0.15, 0.2, sp.top),
  growth: {
    gravity: 0.3, follow: 0.85, fieldFollow: 0.9, volume: 0.008, rise: 0.2, liftHold: 0.3, wander: 0.1, wanderFreq: 25, tipFlick: 0,
    hang: 0.0, cuts: [{ y: -0.27, tilt: 0.15, jitter: 0.015 }],
  },
  cards: { layers: longLayers({ density: 0.68 }), bend: 0.14, taper: 0.25, segment: 0.012 },
  roughness: 0.26,
};

export const wavyShoulderMessy: HairStyle = {
  ...base,
  id: 'messy-waves',
  name: 'Messy Shoulder Waves',
  description: 'Shoulder-length, tousled waves swept back from the face, with plenty of flyaways.',
  reference: 'women 12',
  seed: 4201,
  length: (sp) => mix(0.17, 0.23, smoothstep(-0.05, 0.08, sp.y)),
  direction(sp, out) {
    fromPartDown(sp, out, -0.02, 0.55);
    // Pushed back off the face.
    return set(out, out[0] * 1.2, out[1], out[2] - 0.45 * sp.front);
  },
  lift: (sp) => mix(0.35, 0.75, sp.top),
  growth: {
    gravity: 0.35, follow: 0.45, fieldFollow: 0.75, volume: 0.025, rise: 0.3, liftHold: 0.55, wander: 0.55, wanderFreq: 24, tipFlick: 0.008,
    hang: -0.02, cuts: [{ y: -0.16, tilt: 0.2, jitter: 0.02 }],
  },
  cards: { layers: longLayers({ texture: 'wavy', density: 0.75, scatter: 1.4, flyaways: 2.4 }), bend: 0.24, taper: 0.35, segment: 0.01 },
  roughness: 0.42,
};

export const WOMEN_STYLES: HairStyle[] = [
  longWavySidePart, curlyShagBangs, shortCurlyPixie, bunWithBangs, longStraightCentre, lobSidePart,
  longCurly, bluntBob, longWithBangs, shortCurlyBob, halfUpSlick, wavyShoulderMessy,
];
