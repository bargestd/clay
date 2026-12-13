// J5: the heel solver in the main character's rig (PROMPT §7.10, §11; ADR-0026). The fit measures the stance the worn
// shoes give this body (Fitter.stance: G3's rocker over the shoe as it stands in the street rest, each foot's pitch θ,
// and the hips' lift that stands the balls' contacts on the floor); the rig then poses every frame with it: each
// foot turned by its θ about its own lateral axis (plantar flexion, the Pose mode's "Feet" control's +x), after the
// pose's own turn of it, and the hips raised by the lift. The legs keep their shape, so the knees are as they were.
// A flat shoe's θ is near 0 and its lift its sole; a barefoot body has no stance. The shoes' toe box is bent at the
// ball for θ (the street rest's bend, Fitter.stance), so on the full rig the toes in it bend back by θ too (heelToes):
// unbent, the bent shoe is 2.3 % into them. The street rig has no toes; there the foot is hidden in the shoe.
//
// The street's people get the same numbers per variant (the heel heights in its records, J6) and apply the pitch and
// the lift in the clip as the simulation handles kerb heights (ped.rs, at integration).
import type { PoseData } from '../../../editor/rig/skeleton';
import { eulerQ, qEuler, type Q } from '../../rig/ik';

export interface HeelStance {
  /** each foot's pitch (radians, plantar flexion: toes down), the left's and the right's */
  pitch: [number, number];
  /** the hips' lift (m) */
  lift: number;
  /** §7.10's h_heel and s_b on each side (m), as measured on this body (null where the foot was not found) */
  heelHeight: [number | null, number | null];
  ballSole: [number | null, number | null];
  /** the shoes' garment id */
  shoe: string;
  /** a placed shoe's (shoes/shoe.ts stanceOf): the body stands in it at rest too, not only in a pose */
  placed?: boolean;
}

type V3 = [number, number, number];

const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const RAD = Math.PI / 180;

/** `p` standing in its shoes: each foot pitched after its own turn, the hips lifted. `s` null: `p` as it is */
export function withHeel(p: PoseData, s: HeelStance | null): PoseData {
  if (!s) return p;
  const t = { ...p.t };
  (['footL', 'footR'] as const).forEach((b, k) => {
    const was = t[b] ?? [0, 0, 0];
    const q = qmul(eulerQ([was[0] * RAD, was[1] * RAD, was[2] * RAD]), [Math.sin(s.pitch[k] / 2), 0, 0, Math.cos(s.pitch[k] / 2)]);
    const e = qEuler(q);
    t[b] = [e[0] / RAD, e[1] / RAD, e[2] / RAD];
  });
  return { ...p, t, at: [p.at[0], p.at[1] + s.lift, p.at[2]] };
}

/** the full rig's extra turns (degrees, by bone) with the toes bent back by each foot's pitch at the ball (each
 *  toeN-1's lateral axis, + = down, as the Pose mode's toes: so added to theirs). `s` null: `extra` as it is */
export function heelToes(extra: Record<string, V3>, s: HeelStance | null): Record<string, V3> {
  if (!s || (!s.pitch[0] && !s.pitch[1])) return extra;
  const out = { ...extra };
  (['L', 'R'] as const).forEach((side, k) => {
    for (let t = 1; t <= 5; t++) {
      const b = `toe${t}-1.${side}`, was = out[b] ?? [0, 0, 0];
      out[b] = [was[0] - s.pitch[k] / RAD, was[1], was[2]];
    }
  });
  return out;
}

/** a foot's size at the ball (m), for a shoe worn as one shell (WardrobeGarment.shape_shell): the side's skin within
 *  12 mm of the ball's depth and below 6 cm over it; its width across x, and its height from its lowest point to the
 *  top of the foot there. `side` +1 the left foot (ball.L), −1 the right; null where it isn't found */
export function footAtBall(pos: ArrayLike<number>, lm: Record<string, ArrayLike<number> | null | undefined>, side: number): { width: number; height: number } | null {
  const ball = lm[side > 0 ? 'ball.L' : 'ball.R'];
  if (!ball) return null;
  let lo = Infinity, hi = -Infinity, floor = Infinity, top = -Infinity;
  for (let v = 0; v + 2 < pos.length; v += 3) {
    if (Math.sign(pos[v]) !== Math.sign(ball[0]) || Math.abs(pos[v + 2] - ball[2]) > 0.012 || pos[v + 1] > ball[1] + 0.06) continue;
    lo = Math.min(lo, pos[v]);
    hi = Math.max(hi, pos[v]);
    floor = Math.min(floor, pos[v + 1]);
    top = Math.max(top, pos[v + 1]);
  }
  return hi > lo && top > floor ? { width: hi - lo, height: top - floor } : null;
}

/** a shell's scales on a target foot, across and upright: its width and height at the ball over the reference's, never
 *  under 1 (a rigid shoe made narrower or lower for a smaller foot only pushes its lining into it: K1 found the women's
 *  feet 5.5 % inside such a shell against 4.0 % as made; a smaller foot wears it a little loose). 1 where either isn't
 *  found */
export function shellScales(refPos: ArrayLike<number>, refLm: Record<string, ArrayLike<number> | null | undefined>, pos: ArrayLike<number>, lm: Record<string, ArrayLike<number> | null | undefined>, side: number): { across: number; up: number } {
  const r = footAtBall(refPos, refLm, side), t = footAtBall(pos, lm, side);
  return r && t ? { across: Math.max(1, t.width / r.width), up: Math.max(1, t.height / r.height) } : { across: 1, up: 1 };
}
