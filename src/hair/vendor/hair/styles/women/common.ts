import type { ScalpPoint } from '../../../head/scalp';
import { mix, smoothstep } from '../../../math/scalar';
import { set } from '../../fields';
import type { CardLayer, HairColor, Vec3 } from '../../style';
import { standardLayers } from '../common';

/** The reference set's ash brown. */
export const ASH_BROWN: HairColor = { melanin: 0.56, redness: 0.08, grey: 0 };

/** Layers for long hair: wider, fewer cards (each card is long), with an optional texture. */
export function longLayers(o: { texture?: 'straight' | 'wavy' | 'curly'; density?: number; width?: number; scatter?: number; flyaways?: number } = {}): CardLayer[] {
  const t = o.texture ?? 'straight';
  const strips =
    t === 'wavy'
      ? { base: [['base', 'wavy']], mid: [['mid', 'wavy'], ['mid', 'long']], top: [['top', 'wavy']], flyaway: [['flyaway']] }
      : t === 'curly'
        ? { base: [['base', 'curly']], mid: [['curly']], top: [['top', 'curly']], flyaway: [['curly']] }
        : { mid: [['mid', 'long']], top: [['top', 'long']] };
  const layers = standardLayers({
    density: o.density ?? 0.62, width: o.width ?? 1.35, strips: strips as NonNullable<Parameters<typeof standardLayers>[0]>['strips'],
    scatter: o.scatter ?? 0.6, twist: t === 'curly' ? 2 : 0.7, flyaways: o.flyaways ?? 1.2,
    avoid: t === 'straight' ? ['wavy', 'spiky', 'curly'] : ['spiky'],
  });
  // Curls repeat along long cards instead of stretching into waves.
  if (t === 'curly') for (const l of layers) l.tile = 0.05;
  return layers;
}

/** Away from a part line at x = partX and down; hair in front of the ear goes back past the face. */
export function fromPartDown(sp: ScalpPoint, out: Vec3, partX: number, down = 0.8): Vec3 {
  const side = sp.x >= partX ? 1 : -1;
  const near = smoothstep(0.0, 0.03, Math.abs(sp.x - partX));
  const f = smoothstep(-0.03, 0.07, sp.z);
  // The part only runs over the front half; behind the crown hair simply falls.
  const parted = smoothstep(-0.06, 0.0, sp.z);
  // At the front, hair heads out to the sides more than down, so it frames the face.
  return set(out, mix(sp.x * 4, side * mix(0.6, 1, near) * mix(1, 1.6, f), parted), -down * mix(1, 0.6, f), mix(-0.5, -0.2, f));
}

/** Bangs region: the front of the head above the hairline, between the temples. */
export function bangs(sp: ScalpPoint, width = 0.045): number {
  return smoothstep(0.02, 0.06, sp.z) * (1 - smoothstep(width - 0.012, width + 0.006, Math.abs(sp.x))) * smoothstep(0.055, 0.075, sp.y + 0.1 * sp.front);
}
