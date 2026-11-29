import type { ScalpPoint } from '../head/scalp';
import { CROWN } from '../head/scalp';
import { smoothstep } from '../math/scalar';
import type { Vec3 } from './style';

/**
 * Building blocks for direction fields. Directions need not be tangent to the head:
 * the guide grower projects them onto the scalp, so "backwards" naturally turns
 * into "down" over the back of the skull.
 */

export function set(out: Vec3, x: number, y: number, z: number): Vec3 {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

/** Linear blend of two directions (written into out). */
export function blend(out: Vec3, a: Vec3, b: Vec3, t: number): Vec3 {
  return set(out, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}

/** Radially away from the crown whorl, with an optional swirl (radians) around it. */
export function fromCrown(sp: ScalpPoint, out: Vec3, swirl = 0): Vec3 {
  const dx = sp.x - CROWN[0], dy = sp.y - CROWN[1], dz = sp.z - CROWN[2];
  const l = Math.hypot(dx, dy, dz) || 1;
  // Rotating about the local up axis approximates a whorl on top of the head.
  const c = Math.cos(swirl), s = Math.sin(swirl);
  return set(out, (dx * c + dz * s) / l, dy / l - 0.15, (-dx * s + dz * c) / l);
}

/** Down the sides and back, as gravity would comb it. */
export function downBack(sp: ScalpPoint, out: Vec3, back = 0.6): Vec3 {
  return set(out, sp.x * 2, -1, -back + sp.z * 1.5);
}

/** Swept towards +x/-x from a part line at x = partX; the far side crosses over the top. */
export function fromPart(sp: ScalpPoint, out: Vec3, partX: number, backward = 0.6): Vec3 {
  const side = sp.x >= partX ? 1 : -1;
  const near = smoothstep(0.0, 0.02, Math.abs(sp.x - partX));
  return set(out, side * (0.4 + 0.6 * near), -0.15, -backward);
}

/** Smooth blend weight for "how much of the top of the head is this", by height. */
export function topWeight(sp: ScalpPoint, y0 = 0.035, y1 = 0.075): number {
  return smoothstep(y0, y1, sp.y);
}
