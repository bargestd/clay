// The hairline in the DNA (protocol.ts HairlineDna) as his shape (his head/scalp.ts HairlineShape): one of his presets
// or the character's own saved one ("Custom"), his sliders over it, and its points where they were moved on the head
// (hairlineNodes.ts). The worker grows from it (grow.ts applyScalp); the Hairline tab draws it, edits it and saves it.
import { DEFAULT_SIDEBURNS, HAIRLINE_PRESETS, cloneHairline, cloneScalpConfig, normalizeScalpConfig, type HairlineKnot, type HairlineShape, type ScalpConfig } from '../../hair/vendor/head/scalp';
import type { HairScalp, HairlineDna, HairlineOwn } from './protocol';

/** his sliders over a hairline */
export const HAIRLINE_SLIDERS = ['forehead', 'temples', 'peak', 'nape', 'softness', 'irregular'] as const;
/** the preset id the character's own saved hairline is picked by */
export const OWN_HAIRLINE = 'custom';
const NATURAL = HAIRLINE_PRESETS.natural.shape;

const cloneKnots = (k: readonly HairlineKnot[]): HairlineKnot[] => k.map((p) => p.slice() as HairlineKnot);

/** the own saved one as his shape (what it leaves out, the natural's) */
export function ownShape(o: HairlineOwn): HairlineShape {
  const h: HairlineShape = { ...NATURAL, knots: cloneKnots(o.knots) };
  for (const k of HAIRLINE_SLIDERS) if (typeof o[k] === 'number') h[k] = o[k];
  if (o.left?.length) h.left = cloneKnots(o.left);
  return h;
}

/** what a hairline starts from: its preset's shape, or the own saved one's; an unknown preset or none, the natural */
export function hairlineBase(h: HairlineDna | undefined): { id: string; name: string; shape: HairlineShape } {
  if (h?.preset === OWN_HAIRLINE && h.custom?.knots?.length) return { id: OWN_HAIRLINE, name: 'Custom', shape: ownShape(h.custom) };
  const id = h?.preset && HAIRLINE_PRESETS[h.preset] ? h.preset : 'natural';
  return { id, name: HAIRLINE_PRESETS[id].name, shape: HAIRLINE_PRESETS[id].shape };
}

/** the hairline as his shape: its base, its sliders over it, its points where they were moved (`left` with them: the
 *  two sides apart, or mirrored without it) */
export function hairlineShape(h: HairlineDna | undefined): HairlineShape {
  const out = cloneHairline(hairlineBase(h).shape);
  if (!h) return out;
  for (const k of HAIRLINE_SLIDERS) if (typeof h[k] === 'number') out[k] = h[k];
  if (h.knots?.length) {
    out.knots = cloneKnots(h.knots);
    if (h.left?.length) out.left = cloneKnots(h.left); else delete out.left;
  }
  return out;
}

/** two lists of points the same (to a hundredth of a millimetre) */
export function sameKnots(a: readonly HairlineKnot[] | undefined, b: readonly HairlineKnot[] | undefined): boolean {
  if (!a || !b) return !a === !b;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i][0] - b[i][0]) > 1e-4 || Math.abs(a[i][1] - b[i][1]) > 1e-5 || (a[i][2] ?? 0) !== (b[i][2] ?? 0)) return false;
  }
  return true;
}

/** whether the points of a hairline are not its base's (moved, added, taken out, a corner made, the sides parted) */
export function pointsMoved(h: HairlineDna | undefined): boolean {
  if (!h?.knots?.length) return false;
  const base = hairlineBase(h).shape;
  return !sameKnots(h.knots, base.knots) || !sameKnots(h.left, base.left);
}

/** whether a hairline is not its base as it comes: a slider moved or a point */
export function hairlineMoved(h: HairlineDna | undefined): boolean {
  if (!h) return false;
  const base = hairlineBase(h).shape;
  return HAIRLINE_SLIDERS.some((k) => typeof h[k] === 'number' && Math.abs(h[k]! - (base[k] ?? 0)) > 1e-6) || pointsMoved(h);
}

/** points as the DNA keeps them: an azimuth to a ten-thousandth of a radian, a height to a hundredth of a millimetre */
export function keptKnots(k: readonly HairlineKnot[]): HairlineKnot[] {
  return k.map((p) => {
    const az = Math.round(p[0] * 1e4) / 1e4, y = Math.round(p[1] * 1e5) / 1e5;
    return p[2] === 1 ? [az, y, 1] : [az, y];
  });
}

/** a shape's points into a hairline in the DNA (its preset and sliders kept; `left` only when the sides are apart;
 *  none when they are back to its base's) */
export function withPoints(h: HairlineDna | undefined, shape: Pick<HairlineShape, 'knots' | 'left'>): HairlineDna {
  const { knots: _k, left: _l, ...rest } = h ?? {};
  const knots = keptKnots(shape.knots), left = shape.left ? keptKnots(shape.left) : undefined;
  const base = hairlineBase(rest).shape;
  if (sameKnots(knots, base.knots) && sameKnots(left, base.left)) return rest;
  return { ...rest, knots, ...(left ? { left } : {}) };
}

/** the hairline as it is now, saved as the character's own and picked: its points and its sliders, baked in */
export function savedOwn(h: HairlineDna | undefined): HairlineDna {
  const s = hairlineShape(h);
  const own: HairlineOwn = { knots: keptKnots(s.knots), ...(s.left ? { left: keptKnots(s.left) } : {}) };
  for (const k of HAIRLINE_SLIDERS) if (typeof s[k] === 'number') own[k] = s[k];
  return { preset: OWN_HAIRLINE, custom: own };
}

/** a character's scalp over his on this head (`base`: his, the ears' zone at hm08's ears): the hairline, the ears' zone
 *  moved and sized, the sideburns (the worker's, grow.ts applyScalp, and the points' on the head, hairlineNodes.ts) */
export function scalpConfigOf(base: ScalpConfig, own: HairScalp | undefined): ScalpConfig {
  const sc = cloneScalpConfig(base);
  // (a preset of his or the character's own saved one, his sliders over it, its points where they were moved)
  if (own?.hairline) sc.hairline = hairlineShape(own.hairline);
  const e = own?.ears;
  if (e) {
    const { dy = 0, dz = 0, ...size } = e;
    sc.ears = { ...sc.ears, ...size, y: sc.ears.y + dy, z: sc.ears.z + dz };
  }
  if (own?.sideburns) sc.sideburns = { ...DEFAULT_SIDEBURNS, ...own.sideburns };
  return normalizeScalpConfig(sc);
}
