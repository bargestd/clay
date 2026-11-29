import { hairCollisionSdf } from '../../../head/headSdf';
import type { ScalpPoint } from '../../../head/scalp';
import { mix, smoothstep } from '../../../math/scalar';
import { fromCrown, set } from '../../fields';
import type { MassBall } from '../../mass';
import type { BunParams, CardLayer, HairStyle, TailParams, Vec3 } from '../../style';
import { aboveTopLine, standardLayers } from '../common';
import { fromPartDown, longLayers } from '../women/common';
import { around, BLACK, coilLayers, HEAD_CENTRE, onHead, SOFT_BLACK, sphereHeight, straightBacks } from './common';

/**
 * Afro-textured styles. Coily hair is a volume rather than a fall: afros, puffs and
 * high-tops are layers of coil cards on the surface of a shape; twists, locs and box
 * braids are ropes; waves and fades are fur shells; cornrows are woven geometry.
 */

const men = { category: 'afro-men' as const, color: BLACK };
const women = { category: 'afro-women' as const, color: SOFT_BLACK };
const bare = { coverage: () => 1, shellLength: () => 0 };

/** Tight coil cards for short natural hair (a few centimetres), as on the curly top. */
const shortCoils = (density = 1.25) =>
  standardLayers({
    density, width: 0.8,
    strips: { base: [['base', 'curly']], mid: [['curly']], top: [['top', 'curly']], flyaway: [['curly']] },
    scatter: 5, twist: 2.5, flyaways: 2,
  });

/** An afro: a rounded mass about the head, thinner where it meets the hairline. */
function afro(o: { id: string; name: string; description: string; seed: number; radius: number; density: number; segment: number }): Omit<HairStyle, 'category' | 'color'> {
  const centre: Vec3 = [0, 0.016, -0.012];
  const height = (sp: ScalpPoint) => sphereHeight(sp, centre, o.radius, o.radius * 0.97, o.radius * 1.03) * mix(0.42, 1, smoothstep(0, 0.035, sp.aboveHairline));
  const volume = o.radius - 0.078;
  return {
    id: o.id, name: o.name, description: o.description, seed: o.seed,
    length: (sp) => height(sp) + 0.034,
    direction: (sp, out) => around(sp, out, 0.1),
    lift: (sp) => height(sp) / volume,
    growth: { gravity: 0, follow: 0.8, fieldFollow: 0.5, volume, rise: 0.6, stand: 0.9, liftHold: 1, wander: 0.5, wanderFreq: 60, tipFlick: 0.003 },
    cards: { layers: coilLayers({ density: o.density }), bend: 0.3, taper: -1.4, segment: o.segment },
    // Natural: a lumpy mass of coils. (The cards above are what it falls as once relaxed straight.)
    mass: { height, shell: 0.0095, lumps: 0.6 },
    scalp: bare,
    roughness: 0.5,
  };
}

export const afroRound: HairStyle = {
  ...men,
  ...afro({ id: 'afro', name: 'Afro', description: 'A full, round afro, picked out evenly all the way round.', seed: 5101, radius: 0.142, density: 0.8, segment: 0.009 }),
};

/** How far a flat-topped box stands off the scalp: the nearest of its top and its four walls along the outward direction. */
function boxHeight(sp: ScalpPoint, top: number, half: number, front: number, back: number): number {
  const dx = sp.x - HEAD_CENTRE[0], dy = sp.y - HEAD_CENTRE[1], dz = sp.z - HEAD_CENTRE[2];
  const l = Math.hypot(dx, dy, dz) || 1;
  const nx = dx / l, ny = dy / l, nz = dz / l;
  let h = Infinity;
  if (ny > 0.05) h = Math.min(h, (top - sp.y) / ny);
  if (Math.abs(nx) > 0.05) h = Math.min(h, (half - Math.abs(sp.x)) / Math.abs(nx));
  if (nz > 0.05) h = Math.min(h, (front - sp.z) / nz);
  if (nz < -0.05) h = Math.min(h, (back + sp.z) / -nz);
  return Math.max(0, Math.min(0.12, h));
}

/**
 * The same box for the body of the hair, which stands along the scalp's own normal
 * (not straight out from the middle of the head): measured along that, its walls and
 * top come out flat and square.
 */
function boxBody(sp: ScalpPoint, top: number, half: number, front: number, back: number): number {
  const e = 0.003;
  let nx = hairCollisionSdf(sp.x + e, sp.y, sp.z) - hairCollisionSdf(sp.x - e, sp.y, sp.z);
  let ny = hairCollisionSdf(sp.x, sp.y + e, sp.z) - hairCollisionSdf(sp.x, sp.y - e, sp.z);
  let nz = hairCollisionSdf(sp.x, sp.y, sp.z + e) - hairCollisionSdf(sp.x, sp.y, sp.z - e);
  const l = Math.hypot(nx, ny, nz);
  if (l < 1e-9) return boxHeight(sp, top, half, front, back);
  nx /= l;
  ny /= l;
  nz /= l;
  let h = Infinity;
  if (ny > 0.05) h = Math.min(h, (top - sp.y) / ny);
  if (Math.abs(nx) > 0.05) h = Math.min(h, (half - Math.abs(sp.x)) / Math.abs(nx));
  if (nz > 0.05) h = Math.min(h, (front - sp.z) / nz);
  if (nz < -0.05) h = Math.min(h, (back + sp.z) / -nz);
  return Math.max(0, Math.min(0.12, h));
}

export const highTopFade: HairStyle = {
  ...men,
  id: 'high-top-fade',
  name: 'High-Top Fade',
  description: 'A tall, flat-topped box of coils with square walls, over a high skin fade.',
  seed: 5201,
  length: (sp) => boxHeight(sp, 0.15, 0.071, 0.074, 0.1) + 0.028,
  direction: (sp, out) => around(sp, out, 0),
  lift: (sp) => boxHeight(sp, 0.15, 0.071, 0.074, 0.1) / 0.09,
  growth: {
    gravity: 0, follow: 0.85, fieldFollow: 0.5, volume: 0.09, rise: 0.6, stand: 0.92, liftHold: 1, wander: 0.3, wanderFreq: 60, tipFlick: 0,
    // Clipped square: a flat top, and (as steep planes) the two sides, the front and the back.
    cuts: [
      { y: 0.151, above: true, jitter: 0.0012 },
      { y: -74, side: 1000, jitter: 0.002 }, { y: -74, side: -1000, jitter: 0.002 },
      { y: -78, tilt: 1000, jitter: 0.002 }, { y: -103, tilt: -1000, jitter: 0.002 },
    ],
  },
  cards: { layers: coilLayers({ density: 1.15, scatter: 0.6, flyaways: 0.3 }), bend: 0.25, taper: -0.45, segment: 0.009 },
  fade: { height: 0.058, blend: 0.042, drop: 0.2, burst: 0, bottom: 0, top: 0.012, connect: 0.01, curve: 1.2 },
  // Picked out and clipped square: an even surface with crisp edges.
  mass: { height: (sp) => boxBody(sp, 0.15, 0.071, 0.074, 0.1), shell: 0.006, lumps: 0.12 },
  scalp: bare,
  roughness: 0.5,
};

export const waves360: HairStyle = {
  ...men,
  id: 'waves-360',
  name: '360 Waves',
  description: 'A short brushed crop with ripples running out from the crown all the way round, over a low taper.',
  seed: 5301,
  length: () => 0,
  direction: (sp, out) => fromCrown(sp, out, 0.15),
  lift: () => 0,
  growth: { gravity: 0, follow: 0, fieldFollow: 0, volume: 0, rise: 0.2, liftHold: 0, wander: 0, wanderFreq: 0, tipFlick: 0 },
  cards: { layers: [], bend: 0, taper: 0, segment: 0.01 },
  fade: { height: 0.012, blend: 0.032, drop: 0.6, burst: 0, bottom: 0.0005, top: 0.0042, connect: 0, curve: 0.9 },
  scalp: { coverage: () => 0.92, shellLength: () => 0.0042 },
  shell: { waves: 1, lean: 0.85 },
  texture: { curl: 0.6 },
  shellCell: 0.0007,
  roughness: 0.36,
};

export const spongeTwists: HairStyle = {
  ...men,
  id: 'sponge-twists',
  name: 'Sponge Twists',
  description: 'Short coil twists standing all over the top, as a curl sponge leaves them, with a mid skin fade.',
  seed: 5401,
  length: (sp) => mix(0.02, 0.027, sp.top),
  direction: (sp, out) => around(sp, out, 0.2),
  lift: () => 1,
  growth: { gravity: 0, follow: 0.6, fieldFollow: 0.2, volume: 0.03, rise: 0.95, stand: 0.97, liftHold: 1, wander: 0.25, wanderFreq: 70, tipFlick: 0 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 1.15, radius: 0.0031, strips: ['loc'], scatter: 0.6, taper: 0.9 },
  fade: { height: 0.038, blend: 0.04, drop: 0.35, burst: 0, bottom: 0, top: 0.008, connect: 0.008, curve: 1.2 },
  scalp: bare,
  shellCell: 0.0008,
  roughness: 0.5,
};

export const twistsFade: HairStyle = {
  ...men,
  id: 'twists-fade',
  name: 'Two-Strand Twists',
  description: 'Two-strand twists falling from the top over the brow and sides, above a faded back and sides.',
  seed: 5501,
  length: (sp) => mix(0.07, 0.1, Math.max(sp.front, sp.top * 0.5)),
  direction(sp, out) {
    fromCrown(sp, out, 0.25);
    const front = smoothstep(0.01, 0.06, sp.z);
    return set(out, out[0], out[1] + mix(0.5, 0.1, front), out[2] + 0.6 * front);
  },
  lift: () => 0.8,
  growth: { gravity: 0.5, follow: 0.25, fieldFollow: 0.5, volume: 0.03, rise: 0.4, liftHold: 0.6, wander: 0.3, wanderFreq: 25, tipFlick: 0.004 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.5, radius: 0.0036, strips: ['twist'], scatter: 0.4, taper: 0.85 },
  sections: { size: 0.017, pattern: 'brick', line: 0.0012 },
  fade: { height: 0.046, blend: 0.038, drop: 0.25, burst: 0, bottom: 0, top: 0.006, connect: 0, curve: 1.2 },
  scalp: bare,
  shellCell: 0.0008,
  roughness: 0.46,
};

export const frohawk: HairStyle = {
  ...men,
  id: 'frohawk',
  name: 'Frohawk',
  description: 'A strip of coils from the forehead over the crown to the nape, with burst fades around the ears.',
  seed: 5601,
  length(sp) {
    const strip = smoothstep(0.052, 0.03, Math.abs(sp.x));
    return strip * (0.03 + 0.045 * Math.max(0, 1 - (sp.x / 0.05) ** 2) * mix(0.6, 1, smoothstep(0, 0.03, sp.aboveHairline)));
  },
  direction: (sp, out) => set(out, sp.x * 4, 0.1, -1),
  lift: (sp) => Math.max(0, 1 - (sp.x / 0.05) ** 2) * mix(0.5, 1, smoothstep(0, 0.03, sp.aboveHairline)),
  growth: { gravity: 0, follow: 0.8, fieldFollow: 0.5, volume: 0.045, rise: 0.6, stand: 0.9, liftHold: 1, wander: 0.5, wanderFreq: 70, tipFlick: 0.003 },
  cards: { layers: coilLayers({ density: 1.5, width: 0.9 }), bend: 0.3, taper: -0.8, segment: 0.008 },
  fade: { height: 0.03, blend: 0.045, drop: 0, burst: 1, bottom: 0, top: 0.006, connect: 0.02, curve: 1.1 },
  mass: {
    height: (sp) => smoothstep(0.056, 0.03, Math.abs(sp.x)) * (0.012 + 0.05 * Math.max(0, 1 - (sp.x / 0.05) ** 2) * mix(0.6, 1, smoothstep(0, 0.03, sp.aboveHairline))),
    shell: 0.009, lumps: 0.5,
  },
  // The sides are clipped short rather than shaved; the burst fades them out round the ears.
  scalp: { coverage: () => 1, shellLength: () => 0.0045 },
  shellCell: 0.0008,
  roughness: 0.48,
};

export const freeformLocs: HairStyle = {
  ...men,
  id: 'freeform-locs',
  name: 'Freeform Locs',
  description: 'Thick, uneven locs grown out to the shoulders, falling back and to the sides.',
  seed: 5701,
  length: (sp) => mix(0.24, 0.31, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0.012, 0.8),
  lift: (sp) => mix(0.4, 0.9, sp.top),
  growth: { gravity: 0.5, follow: 0.4, fieldFollow: 0.7, volume: 0.022, rise: 0.3, liftHold: 0.4, wander: 0.35, wanderFreq: 16, tipFlick: 0.004, hang: -0.01 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.23, radius: 0.0056, strips: ['loc'], scatter: 0.35 },
  sections: { size: 0.024, pattern: 'free', line: 0.0012 },
  // Each loc gathers the hair of its section, so the scalp between them reads as hair, not skin.
  scalp: { coverage: () => 0.9, shellLength: () => 0 },
  roughness: 0.5,
};

export const afroTaper: HairStyle = {
  ...men,
  id: 'afro-taper',
  name: 'Short Afro Taper',
  description: 'A short, even afro, tapered to the skin at the sideburns and the nape.',
  seed: 5801,
  length: (sp) => mix(0.026, 0.034, sp.top) * mix(0.5, 1, smoothstep(0, 0.016, sp.aboveHairline)),
  direction: (sp, out) => fromCrown(sp, out, 0.4),
  lift: (sp) => mix(0.7, 1, sp.top) * smoothstep(-0.004, 0.014, sp.aboveHairline),
  growth: { gravity: 0, follow: 0.7, fieldFollow: 0.3, volume: 0.022, rise: 0.6, liftHold: 1, wander: 0.6, wanderFreq: 90, tipFlick: 0.003 },
  cards: { layers: shortCoils(), bend: 0.35, taper: 0.15, segment: 0.006 },
  fade: { height: 0.004, blend: 0.034, drop: 1, burst: 0, bottom: 0, top: 0.012, connect: 0.03, curve: 0.9 },
  mass: { height: (sp) => mix(0.02, 0.028, sp.top), shell: 0.0085, lumps: 0.4 },
  scalp: bare,
  roughness: 0.5,
};

export const braidedFade: HairStyle = {
  ...men,
  id: 'braided-fade',
  name: 'Braided Top Fade',
  description: 'Five cornrows straight back over the top, ending at the crown, above a high fade.',
  seed: 5901,
  length: () => 0,
  direction: (_sp, out) => set(out, 0, 0, -1),
  lift: () => 0,
  growth: { gravity: 0, follow: 0, fieldFollow: 0, volume: 0, rise: 0.2, liftHold: 0, wander: 0, wanderFreq: 0, tipFlick: 0 },
  cards: { layers: [], bend: 0.3, taper: 0, segment: 0.006 },
  braids: { rows: straightBacks([[0, 0, 0], [0.021, 0.024, 0.02], [0.041, 0.046, 0.038]], 0.0145, { thetaEnd: 2.5 }), tail: 0.014, frequency: 46, thickness: 0.62 },
  fade: { height: 0.05, blend: 0.045, drop: 0.25, burst: 0, bottom: 0, top: 0.0045, connect: 0, curve: 1.15 },
  scalp: {
    // Clean parts between the braids on top; clipped hair below them for the fade to work on.
    coverage: (sp) => mix(1, 0.32, aboveTopLine(sp, 0.062, 0.05, 0.006)),
    shellLength: (sp) => 0.0045 * (1 - aboveTopLine(sp, 0.062, 0.05, 0.006)),
  },
  shellCell: 0.0008,
  roughness: 0.4,
};

// ----- women

export const twa: HairStyle = {
  ...women,
  id: 'twa',
  name: 'TWA',
  description: 'A teeny weeny afro: close-cropped natural coils all over, softly tapered at the nape.',
  seed: 6101,
  length: (sp) => mix(0.02, 0.027, sp.top) * mix(0.55, 1, smoothstep(0, 0.014, sp.aboveHairline)),
  direction: (sp, out) => fromCrown(sp, out, 0.4),
  lift: (sp) => mix(0.7, 1, sp.top) * smoothstep(-0.004, 0.012, sp.aboveHairline),
  growth: { gravity: 0, follow: 0.7, fieldFollow: 0.3, volume: 0.016, rise: 0.6, liftHold: 1, wander: 0.6, wanderFreq: 90, tipFlick: 0.003 },
  cards: { layers: shortCoils(1.3), bend: 0.35, taper: 0.15, segment: 0.006 },
  fade: { height: -0.004, blend: 0.03, drop: 1, burst: 0, bottom: 0.002, top: 0.012, connect: 0.03, curve: 0.85 },
  mass: { height: (sp) => mix(0.014, 0.02, sp.top), shell: 0.008, lumps: 0.35 },
  scalp: bare,
  roughness: 0.5,
};

export const afroBig: HairStyle = {
  ...women,
  ...afro({ id: 'afro-big', name: 'Big Afro', description: 'A large, round afro standing well clear of the head.', seed: 6201, radius: 0.168, density: 0.72, segment: 0.011 }),
};

/** Where a puff or bun is tied: on the head, in a direction from its centre. */
const TIE_TOP = onHead([0, 0.86, -0.5]);

/** Sleek hair drawn from the hairline to tie points; returns the nearest tie and its distance. */
function towards(ties: Vec3[], sp: ScalpPoint): { tie: Vec3; d: number; d2: number } {
  let best = ties[0], d = Infinity, d2 = Infinity;
  for (const t of ties) {
    const l = Math.hypot(sp.x - t[0], sp.y - t[1], sp.z - t[2]);
    if (l < d) {
      d2 = d;
      d = l;
      best = t;
    } else if (l < d2) d2 = l;
  }
  return { tie: best, d, d2 };
}

const sleekTo = (ties: Vec3[]) => ({
  length: (sp: ScalpPoint) => towards(ties, sp).d * 1.22 + 0.012,
  direction: (sp: ScalpPoint, out: Vec3) => {
    const { tie, d } = towards(ties, sp);
    return set(out, (tie[0] - sp.x) / (d || 1), (tie[1] - sp.y) / (d || 1) + 0.15, (tie[2] - sp.z) / (d || 1));
  },
  lift: () => 0.15,
  growth: { gravity: 0.02, follow: 0.9, fieldFollow: 0.95, volume: 0.006, rise: 0.3, liftHold: 0.5, wander: 0.05, wanderFreq: 35, tipFlick: 0 },
});

/** Layers for sleeked-back hair, plus one layer (the last) that only buns, knots or puffs use. */
function sleekLayers(extra: CardLayer['strips'], width: number, density = 0.75): CardLayer[] {
  const layers = standardLayers({ density, width: 1.1, scatter: 0.3, twist: 0.4, flyaways: 0.5, avoid: ['spiky', 'curly', 'wavy'] });
  layers.push({ name: 'knot', density: 0, width, rootHeight: 0, lengthScale: 1, lengthJitter: 0, strips: extra, scatter: 0, twist: 0.5, liftScale: 1, maxLod: 3 });
  return layers;
}

/** A puff: a ball of coils. */
const puff = (centre: Vec3, r: number): MassBall => ({ centre, radius: [r, r * 0.9, r], shell: 0.0095, lumps: 0.55 });

export const afroPuff: HairStyle = {
  ...women,
  id: 'afro-puff',
  name: 'Afro Puff',
  description: 'Hair smoothed up and back into a single high puff of coils at the crown.',
  seed: 6301,
  ...sleekTo([TIE_TOP]),
  cards: { layers: sleekLayers([['curly']], 0.02), bend: 0.2, taper: 0.2, segment: 0.0075 },
  balls: [puff([TIE_TOP[0], TIE_TOP[1] + 0.04, TIE_TOP[2] - 0.022], 0.062)],
  // The base is sleeked flat; the puff keeps its coil.
  shell: { curl: 1, lean: 0.25 },
  softness: 0.6,
  shellCell: 0.0011,
  scalp: bare,
  roughness: 0.4,
};

/** A ponytail: the hair that is sleeked to a tie hangs from it as one bundle (the last card layer is the tail's). */
const tail = (tie: Vec3, out: Vec3, o: { length: number; girth: number; cards: number; carry: number }): TailParams => ({ tie, out, ...o, layer: 4 });
/** Ties at the back of the head: low, for a short tail; high on the back of the crown, for a long one. */
const TIE_LOW = onHead([0, 0.2, -0.98], 0.007), TIE_HIGH = onHead([0, 0.62, -0.78], 0.007);

export const shortPonytail: HairStyle = {
  ...women,
  id: 'short-ponytail',
  name: 'Short Ponytail',
  description: 'Hair sleeked back and tied low at the back of the head; a short tail that ends above the shoulders. Lower Relaxed to let the curl return.',
  seed: 7501,
  ...sleekTo([TIE_LOW]),
  cards: { layers: sleekLayers([['mid'], ['top']], 0.017), bend: 0.16, taper: 0.3, segment: 0.0075 },
  tails: [tail(TIE_LOW, [0, 0.1, -1], { length: 0.115, girth: 0.021, cards: 90, carry: 0.02 })],
  texture: { curl: 0.9, curlSize: 0.008, relax: 1 },
  scalp: bare,
  roughness: 0.36,
};

export const longPonytail: HairStyle = {
  ...women,
  id: 'long-ponytail',
  name: 'Long Ponytail',
  description: 'Hair sleeked up and back to a high tie; a long, full tail that swings down past the shoulders. Lower Relaxed to let the curl return.',
  seed: 7601,
  ...sleekTo([TIE_HIGH]),
  cards: { layers: sleekLayers([['mid'], ['top']], 0.019), bend: 0.16, taper: 0.3, segment: 0.0085 },
  tails: [tail(TIE_HIGH, [0, 0.55, -0.85], { length: 0.44, girth: 0.027, cards: 150, carry: 0.05 })],
  texture: { curl: 0.9, curlSize: 0.008, relax: 1 },
  scalp: bare,
  roughness: 0.34,
};

const TIE_LEFT = onHead([0.5, 0.8, -0.2]), TIE_RIGHT = onHead([-0.5, 0.8, -0.2]);

export const twoPuffs: HairStyle = {
  ...women,
  id: 'two-puffs',
  name: 'Two Puffs',
  description: 'A centre part with the hair smoothed into two puffs high on either side.',
  seed: 6401,
  ...sleekTo([TIE_LEFT, TIE_RIGHT]),
  cards: { layers: sleekLayers([['curly']], 0.018), bend: 0.2, taper: 0.2, segment: 0.0075 },
  balls: [TIE_LEFT, TIE_RIGHT].map((t) => puff([t[0] * 1.5, t[1] + 0.028, t[2] - 0.012], 0.047)),
  // The base is sleeked flat; the puff keeps its coil.
  shell: { curl: 1, lean: 0.25 },
  softness: 0.6,
  shellCell: 0.0011,
  part: { x: 0, angle: 0, length: 0.19, width: 0.002, comb: 0 },
  scalp: bare,
  roughness: 0.4,
};

/** Bantu knots: one per section, in rows from the front hairline back to the nape. */
const KNOT_DIRS: Vec3[] = [
  [0.32, 0.72, 0.6], [-0.32, 0.72, 0.6],
  [0, 1, 0.12], [0.72, 0.62, 0.12], [-0.72, 0.62, 0.12],
  [0.38, 0.8, -0.48], [-0.38, 0.8, -0.48],
  [0, 0.42, -0.92], [0.78, 0.2, -0.56], [-0.78, 0.2, -0.56],
  [0.36, -0.22, -0.92], [-0.36, -0.22, -0.92],
];
const KNOTS = KNOT_DIRS.map((d) => onHead(d));

export const bantuKnots: HairStyle = {
  ...women,
  id: 'bantu-knots',
  name: 'Bantu Knots',
  description: 'The hair parted into sections, each twisted and wound into a small knot standing off the scalp.',
  seed: 6501,
  ...sleekTo(KNOTS),
  cards: { layers: sleekLayers([['braid']], 0.008, 1.05), bend: 0.2, taper: 0.2, segment: 0.006 },
  buns: KNOT_DIRS.map((d): BunParams => ({ centre: onHead(d, 0.011), radius: [0.0125, 0.0145, 0.0125], cards: 20, layer: 4 })),
  scalp: {
    // Parts: bare skin along the lines between neighbouring sections.
    coverage: (sp) => {
      const { d, d2 } = towards(KNOTS, sp);
      return mix(0.12, 1, smoothstep(0.001, 0.006, d2 - d));
    },
    shellLength: () => 0,
  },
  roughness: 0.4,
};

export const boxBraids: HairStyle = {
  ...women,
  id: 'box-braids',
  name: 'Box Braids',
  description: 'Long, slim braids from parted sections all over the head, hanging past the shoulders.',
  seed: 6601,
  length: (sp) => mix(0.36, 0.43, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0, 0.9),
  lift: (sp) => mix(0.3, 0.7, sp.top),
  growth: { gravity: 0.6, follow: 0.5, fieldFollow: 0.85, volume: 0.012, rise: 0.25, liftHold: 0.4, wander: 0.15, wanderFreq: 14, tipFlick: 0.002, hang: 0.0 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.2, radius: 0.0033, strips: ['plait'], scatter: 0.12, taper: 0.92 },
  // Square parts, one braid from the middle of each box.
  sections: { size: 0.022, pattern: 'box', line: 0.0016 },
  scalp: { coverage: () => 0.96, shellLength: () => 0 },
  roughness: 0.42,
};

export const longLocs: HairStyle = {
  ...women,
  id: 'long-locs',
  name: 'Long Locs',
  description: 'Slim, even locs from a side part, falling well past the shoulders.',
  seed: 6701,
  length: (sp) => mix(0.34, 0.42, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, -0.025, 0.85),
  lift: (sp) => mix(0.3, 0.8, sp.top),
  growth: { gravity: 0.55, follow: 0.45, fieldFollow: 0.8, volume: 0.016, rise: 0.25, liftHold: 0.4, wander: 0.22, wanderFreq: 14, tipFlick: 0.003, hang: -0.005 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.2, radius: 0.0041, strips: ['loc'], scatter: 0.2 },
  sections: { size: 0.025, pattern: 'brick', line: 0.0013 },
  scalp: { coverage: () => 0.96, shellLength: () => 0 },
  roughness: 0.5,
};

export const twistOut: HairStyle = {
  ...women,
  id: 'twist-out',
  name: 'Twist-Out',
  description: 'Shoulder-length natural hair set in twists and taken down: defined, springy ringlets with lots of volume.',
  seed: 6801,
  length: (sp) => mix(0.15, 0.19, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0.02, 0.6),
  lift: (sp) => mix(0.55, 1, sp.top),
  growth: {
    gravity: 0.22, follow: 0.5, fieldFollow: 0.75, volume: 0.04, rise: 0.35, liftHold: 0.8, wander: 0.5, wanderFreq: 40, tipFlick: 0.006,
    hang: -0.04, cuts: [{ y: -0.13, tilt: 0.2, jitter: 0.02 }],
  },
  cards: { layers: longLayers({ texture: 'curly', density: 0.5, width: 1.35, scatter: 1.3, flyaways: 1.4 }), bend: 0.3, taper: 0.2, segment: 0.009 },
  texture: { curl: 0.74, curlSize: 0.017, clump: 0.7 },
  scalp: bare,
  roughness: 0.46,
};

export const silkPress: HairStyle = {
  ...women,
  id: 'silk-press',
  name: 'Silk Press',
  description: 'Coily hair pressed straight and glossy to the collarbone, from a side part. Lower Relaxed to let the curl return.',
  seed: 6901,
  length: (sp) => mix(0.2, 0.26, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, -0.03, 0.9),
  lift: (sp) => mix(0.2, 0.5, sp.top),
  growth: {
    gravity: 0.5, follow: 0.65, fieldFollow: 0.88, volume: 0.016, rise: 0.25, liftHold: 0.4, wander: 0.1, wanderFreq: 22, tipFlick: -0.002,
    hang: -0.01, cuts: [{ y: -0.175, tilt: 0.15, jitter: 0.006 }],
  },
  cards: { layers: longLayers({ density: 0.72, width: 1.3 }), bend: 0.16, taper: 0.15, segment: 0.01 },
  texture: { curl: 0.9, curlSize: 0.008, relax: 1 },
  scalp: bare,
  roughness: 0.42,
};

export const feedInCornrows: HairStyle = {
  ...women,
  id: 'feed-in-cornrows',
  name: 'Feed-In Cornrows',
  description: 'Eight cornrows straight back from the hairline, each carrying on as a long braid down the back.',
  seed: 7001,
  length: () => 0,
  direction: (_sp, out) => set(out, 0, 0, -1),
  lift: () => 0,
  growth: { gravity: 0, follow: 0, fieldFollow: 0, volume: 0, rise: 0.2, liftHold: 0, wander: 0, wanderFreq: 0, tipFlick: 0 },
  cards: { layers: [], bend: 0.3, taper: 0, segment: 0.006 },
  braids: {
    rows: straightBacks([[0.011, 0.012, 0.008], [0.032, 0.035, 0.024], [0.05, 0.055, 0.04], [0.064, 0.068, 0.054]], 0.0152),
    tail: 0.2, frequency: 44, thickness: 0.62,
  },
  scalp: { coverage: () => 0.32, shellLength: () => 0 },
  roughness: 0.4,
};

export const taperedNatural: HairStyle = {
  ...women,
  id: 'tapered-natural',
  name: 'Tapered Natural',
  description: 'A sculpted natural cut: full, rounded coils on top and at the front, tapered close at the sides and nape.',
  seed: 7101,
  length(sp) {
    const h = sphereHeight(sp, [0, 0.03, 0.006], 0.128, 0.124, 0.132) * mix(0.45, 1, smoothstep(0, 0.03, sp.aboveHairline));
    return h + 0.03;
  },
  direction: (sp, out) => around(sp, out, 0.1),
  lift: (sp) => (sphereHeight(sp, [0, 0.03, 0.006], 0.128, 0.124, 0.132) * mix(0.45, 1, smoothstep(0, 0.03, sp.aboveHairline))) / 0.05,
  growth: { gravity: 0, follow: 0.8, fieldFollow: 0.5, volume: 0.05, rise: 0.6, stand: 0.9, liftHold: 1, wander: 0.5, wanderFreq: 60, tipFlick: 0.003 },
  cards: { layers: coilLayers({ density: 0.95 }), bend: 0.3, taper: -1.1, segment: 0.009 },
  fade: { height: 0.03, blend: 0.055, drop: 0.6, burst: 0, bottom: 0.003, top: 0.014, connect: 0.03, curve: 0.9 },
  mass: {
    height: (sp) => sphereHeight(sp, [0, 0.03, 0.006], 0.128, 0.124, 0.132) * mix(0.45, 1, smoothstep(0, 0.03, sp.aboveHairline)),
    shell: 0.009, lumps: 0.5,
  },
  scalp: bare,
  roughness: 0.5,
};

// ----- more looks, after the kinds of style Black hair is most often worn in

export const afroFade: HairStyle = {
  ...men,
  ...afro({ id: 'afro-fade', name: 'Afro Fade', description: 'A full, picked-out afro on top, faded to the skin around the sides and back.', seed: 5111, radius: 0.132, density: 0.8, segment: 0.009 }),
  fade: { height: 0.04, blend: 0.045, drop: 0.35, burst: 0, bottom: 0, top: 0.012, connect: 0.03, curve: 1.15 },
};

export const curlyAfro: HairStyle = {
  ...women,
  ...afro({ id: 'curly-afro', name: 'Curly Afro', description: 'A rounded afro of looser, defined curls, each one its own ringlet.', seed: 6211, radius: 0.15, density: 0.8, segment: 0.01 }),
  texture: { curl: 0.8, curlSize: 0.011, clump: 0.75, frizz: 0.5 },
};

export const curlyHighTop: HairStyle = {
  ...highTopFade,
  id: 'curly-high-top',
  name: 'Curly High-Top',
  description: 'A high-top left in its curls: tall on top with a loose, defined texture, over a high fade.',
  seed: 5211,
  mass: { height: (sp) => boxBody(sp, 0.142, 0.074, 0.078, 0.1), shell: 0.009, lumps: 0.5 },
  texture: { curl: 0.85, curlSize: 0.0095, clump: 0.7 },
};

const cornrowBase = {
  length: () => 0,
  direction: (_sp: ScalpPoint, out: Vec3) => set(out, 0, 0, -1),
  lift: () => 0,
  growth: { gravity: 0, follow: 0, fieldFollow: 0, volume: 0, rise: 0.2, liftHold: 0, wander: 0, wanderFreq: 0, tipFlick: 0 },
  cards: { layers: [], bend: 0.3, taper: 0, segment: 0.006 },
  roughness: 0.4,
};

export const twoBraids: HairStyle = {
  ...men,
  ...cornrowBase,
  id: 'two-braids-fade',
  name: 'Two Braids Fade',
  description: 'Two thick cornrows straight back from the hairline, their tails hanging at the nape, over a taper fade.',
  seed: 5911,
  braids: { rows: straightBacks([[0.026, 0.03, 0.022]], 0.03), tail: 0.09, frequency: 30, thickness: 0.6 },
  fade: { height: 0.03, blend: 0.045, drop: 0.5, burst: 0, bottom: 0, top: 0.0045, connect: 0, curve: 1.1 },
  scalp: {
    coverage: (sp) => mix(1, 0.45, aboveTopLine(sp, 0.05, 0.02, 0.006)),
    shellLength: (sp) => 0.0045 * (1 - aboveTopLine(sp, 0.05, 0.02, 0.006)),
  },
  shellCell: 0.0008,
};

export const fourBraids: HairStyle = {
  ...men,
  ...cornrowBase,
  id: 'four-braids',
  name: 'Four Braids',
  description: 'Four broad cornrows straight back over the top with long tails, the sides faded.',
  seed: 5921,
  braids: { rows: straightBacks([[0.016, 0.018, 0.013], [0.046, 0.05, 0.036]], 0.024), tail: 0.12, frequency: 34, thickness: 0.6 },
  fade: { height: 0.036, blend: 0.04, drop: 0.4, burst: 0, bottom: 0, top: 0.0045, connect: 0, curve: 1.1 },
  scalp: {
    coverage: (sp) => mix(1, 0.4, aboveTopLine(sp, 0.052, 0.03, 0.006)),
    shellLength: (sp) => 0.0045 * (1 - aboveTopLine(sp, 0.052, 0.03, 0.006)),
  },
  shellCell: 0.0008,
};

export const shortLocsFade: HairStyle = {
  ...men,
  id: 'short-locs-fade',
  name: 'Short Locs Fade',
  description: 'Short starter locs standing and falling every way over the top, with a high fade.',
  seed: 5931,
  length: (sp) => mix(0.045, 0.062, Math.max(sp.front, sp.top * 0.5)),
  direction(sp, out) {
    fromCrown(sp, out, 0.3);
    return set(out, out[0], out[1] + 0.55, out[2] + 0.35 * smoothstep(0.01, 0.06, sp.z));
  },
  lift: () => 1,
  growth: { gravity: 0.35, follow: 0.25, fieldFollow: 0.4, volume: 0.035, rise: 0.5, liftHold: 0.85, wander: 0.4, wanderFreq: 30, tipFlick: 0.006 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.45, radius: 0.0042, strips: ['loc'], scatter: 0.55, taper: 0.9 },
  sections: { size: 0.017, pattern: 'brick', line: 0.0012 },
  fade: { height: 0.05, blend: 0.04, drop: 0.25, burst: 0, bottom: 0, top: 0.006, connect: 0, curve: 1.2 },
  scalp: { coverage: () => 0.96, shellLength: () => 0 },
  shellCell: 0.0008,
  roughness: 0.5,
};

export const locBob: HairStyle = {
  ...women,
  id: 'loc-bob',
  name: 'Loc Bob',
  description: 'Locs cut to one length at the jaw, from a side part: a bob that swings.',
  seed: 6711,
  length: (sp) => mix(0.13, 0.19, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, -0.028, 0.85),
  lift: (sp) => mix(0.4, 0.9, sp.top),
  growth: {
    gravity: 0.5, follow: 0.45, fieldFollow: 0.8, volume: 0.02, rise: 0.25, liftHold: 0.5, wander: 0.2, wanderFreq: 16, tipFlick: 0.002,
    hang: -0.005, cuts: [{ y: -0.105, tilt: 0.12, jitter: 0.004 }],
  },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.24, radius: 0.0044, strips: ['loc'], scatter: 0.2, taper: 0.95 },
  sections: { size: 0.02, pattern: 'brick', line: 0.0013 },
  scalp: { coverage: () => 0.96, shellLength: () => 0 },
  roughness: 0.5,
};

export const passionTwists: HairStyle = {
  ...women,
  id: 'long-twists',
  name: 'Long Twists',
  description: 'Two-strand twists from neat parts, falling past the shoulders.',
  seed: 6621,
  length: (sp) => mix(0.34, 0.41, smoothstep(-0.05, 0.08, sp.y)),
  direction: (sp, out) => fromPartDown(sp, out, 0.02, 0.9),
  lift: (sp) => mix(0.3, 0.7, sp.top),
  growth: { gravity: 0.6, follow: 0.5, fieldFollow: 0.85, volume: 0.013, rise: 0.25, liftHold: 0.4, wander: 0.18, wanderFreq: 14, tipFlick: 0.002, hang: 0.0 },
  cards: { layers: [], bend: 0.2, taper: 0, segment: 0.008 },
  locs: { density: 0.2, radius: 0.0038, strips: ['twist'], scatter: 0.14, taper: 0.9 },
  sections: { size: 0.023, pattern: 'brick', line: 0.0014 },
  scalp: { coverage: () => 0.96, shellLength: () => 0 },
  roughness: 0.44,
};

export const AFRO_MEN_STYLES: HairStyle[] = [afroRound, afroFade, highTopFade, curlyHighTop, afroTaper, waves360, spongeTwists, twistsFade, shortLocsFade, frohawk, braidedFade, twoBraids, fourBraids, freeformLocs];
export const AFRO_WOMEN_STYLES: HairStyle[] = [twa, afroBig, curlyAfro, taperedNatural, shortPonytail, longPonytail, afroPuff, twoPuffs, bantuKnots, twistOut, silkPress, boxBraids, passionTwists, longLocs, locBob, feedInCornrows];
