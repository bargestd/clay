import type { ScalpPoint } from '../../head/scalp';
import { mix, smoothstep } from '../../math/scalar';
import type { CardLayer } from '../style';

/** Base / mid / top / flyaway layers, scaled for a style. */
export function standardLayers(o: {
  density?: number;
  width?: number;
  strips?: { base?: CardLayer['strips']; mid?: CardLayer['strips']; top?: CardLayer['strips']; flyaway?: CardLayer['strips'] };
  scatter?: number;
  twist?: number;
  flyaways?: number;
  liftScale?: number;
  avoid?: CardLayer['avoid'];
} = {}): CardLayer[] {
  const d = o.density ?? 1, w = o.width ?? 1, sc = o.scatter ?? 1, tw = o.twist ?? 1, ls = o.liftScale ?? 1;
  const layers: CardLayer[] = [
    {
      name: 'base', density: 0.75 * d, width: 0.015 * w, rootHeight: 0.0008, lengthScale: 0.9, lengthJitter: 0.08,
      strips: o.strips?.base ?? [['base']], scatter: 0.04 * sc, twist: 0.06 * tw, liftScale: 0.75 * ls, maxLod: 3,
    },
    {
      name: 'mid', density: 0.95 * d, width: 0.011 * w, rootHeight: 0.0026, lengthScale: 1, lengthJitter: 0.1,
      strips: o.strips?.mid ?? [['mid']], scatter: 0.07 * sc, twist: 0.15 * tw, liftScale: 1 * ls, maxLod: 3,
    },
    {
      name: 'top', density: 0.55 * d, width: 0.0085 * w, rootHeight: 0.0042, lengthScale: 1.03, lengthJitter: 0.12,
      strips: o.strips?.top ?? [['top']], scatter: 0.16 * sc, twist: 0.35 * tw, liftScale: 1.08 * ls, maxLod: 2,
    },
    {
      name: 'flyaway', density: 0.07 * d * (o.flyaways ?? 1), width: 0.005 * w, rootHeight: 0.005, lengthScale: 1, lengthJitter: 0.2,
      strips: o.strips?.flyaway ?? [['flyaway']], scatter: 0.45 * sc, twist: 0.9 * tw, liftScale: 1.15 * ls, maxLod: 1,
    },
  ];
  if (o.avoid) for (const l of layers) l.avoid = o.avoid;
  return layers;
}

/**
 * Height (y) of the line between the long top and the clipped sides, by position
 * around the head: `side` over the ears, `back` at the occiput. Fades and undercuts
 * are drawn relative to it.
 */
export function topLine(sp: ScalpPoint, side: number, back: number): number {
  return mix(side, back, smoothstep(-0.02, -0.08, sp.z));
}

/** 0 below the top line, 1 above it, with a soft band of `soft` metres. */
export function aboveTopLine(sp: ScalpPoint, side: number, back: number, soft = 0.008): number {
  return smoothstep(-soft, soft, sp.y - topLine(sp, side, back));
}

/** A fade from full length at the top line down to nothing `depth` metres below it. */
export function fade(sp: ScalpPoint, side: number, back: number, depth: number, curve = 1.4): number {
  const t = smoothstep(-depth, 0, sp.y - topLine(sp, side, back));
  return Math.pow(t, curve);
}
