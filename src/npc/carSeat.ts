// Somebody from Adam's kit seated in a vehicle: at the wheel (hands on the rim, turning with it, feet on the pedals), or beside. The pose is Adam's own
// (src/human/rig: PoseData, solvePose with its limits), asked for with the vehicle's numbers: the hip, the wheel, the floor and the pedals its inside is made to
// (src/npc/cabin.ts). Nothing of the person is made here: only where they sit and what they hold.
// The torso's, neck's and legs' turns are those of the game's driver so far (driverPose.ts, from tools/npc/cabin.py), the limbs then solved to what they touch.
// Cost: a few hundred operations when somebody sits down or the wheel turns; none a frame.
import { B, FINGER_NAMES, add, app, cross, dot, len, mul, rad, rx, sc, sub, tr, unit, type M3, type V3 } from './pose';
import { jointOf, poseMatrices, rotOf, type PoseData } from '../rig/skeleton';
import { solvePose, type HumanPose } from '../human/rig/full';
import type { Limb } from '../human/rig/ik';
import type { Limits } from '../human/rig/limits';

/** a place to sit, in the vehicle's frame (x ahead, y up, z to its right) */
export interface Seat {
  hip: V3; floor: number; /** how far the back leans from upright (degrees) */ lean: number;
  /** the steering wheel: its middle, the way its face looks, its radius; how far it is turned (radians, clockwise as its driver sees it); where the hands hold it (degrees from its top) */
  wheel?: readonly number[]; turn?: number; grip?: number;
  /** the pedals: how far ahead, the middle of the pads' height, the accelerator's z, where the left foot rests */
  pedals?: { x: number; y: number; right: number; left: number };
}
/** what is asked of the person's body: its 48 street joints at rest (RigInfo.street), its age's limits, the stance its shoes give it (Human.heel) */
export interface Sitter { rest: ArrayLike<number>; limits: Limits | null; heel?: { pitch: [number, number]; lift: number } | null }
/** the person's place in the vehicle (their object's; it faces ahead: a quarter turn from its own +Z to +X), and the pose */
export interface Seated { at: V3; pose: PoseData; /** how curled the fingers and the thumb are round the rim (degrees), or none */ grip: { fingers: number; thumb: number } | null; /** how far each hand's grip ends from the rim, and each ankle from where it was asked (mm) */ off: number[] }

/** how a hand holds a rim: the grip's middle from the wrist (shares of the palm's length: along it, out of it), the fingers' and the thumb's curl (degrees) */
export const HOLD = { along: 0.85, out: 0.1, fingers: 46, thumb: 20 };

const joint = (rest: ArrayLike<number>, b: number): V3 => [rest[b * 3], rest[b * 3 + 1], rest[b * 3 + 2]];
const knuckle = (side: number, f: (typeof FINGER_NAMES)[number]): number => 18 + side * 15 + FINGER_NAMES.indexOf(f) * 3;
const columns = (x: V3, y: V3, z: V3): M3 => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];

/** a hand at rest as a thing is held in it (the same frame as src/human/held.ts): along the hand, across the knuckles to the index, out of the palm; the grip's middle from the wrist */
function handOf(rest: ArrayLike<number>, side: 0 | 1): { x: V3; y: V3; z: V3; mirrored: boolean; mid: V3 } {
  const wrist = joint(rest, side ? B.handR : B.handL), middle = joint(rest, knuckle(side, 'middle')), across = sub(joint(rest, knuckle(side, 'index')), joint(rest, knuckle(side, 'pinky')));
  const x = unit(sub(middle, wrist)), y = unit(sub(across, sc(x, dot(across, x))));
  let z = cross(x, y);
  const mirrored = dot(z, sub(joint(rest, knuckle(side, 'thumb')), wrist)) < 0;
  if (mirrored) z = sc(z, -1);
  const span = len(sub(middle, wrist));
  return { x, y, z, mirrored, mid: add(sc(x, span * HOLD.along), sc(z, span * HOLD.out)) };
}

export function seated(who: Sitter, seat: Seat): Seated {
  const { rest, limits } = who, lift = who.heel?.lift ?? 0, hips = joint(rest, B.hips);
  // (the vehicle's frame to the body's own: their left is the vehicle's left, their ahead its ahead)
  const here = (p: V3): V3 => add(hips, [-(p[2] - seat.hip[2]), p[1] - seat.hip[1], p[0] - seat.hip[0]]), way = (d: V3): V3 => [-d[2], d[1], d[0]];
  const back = seat.lean, level = (back + 2 - 6) * 0.5;
  const pose: HumanPose = { v: {}, at: [0, 0, 0], ik: {}, t: { hips: [-back, 0, 0], spine: [4, 0, 0], chest: [6, 0, 0], neck: [level, 0, 0], head: [level, 0, 0],
    thighL: [back - 92, 0, 5], thighR: [back - 92, 0, -5], shinL: [55, 0, 0], shinR: [55, 0, 0] } };
  // the feet: the ball of the foot on the pedal and the heel on the floor; with no pedals, flat before the seat
  for (const side of [0, 1] as const) {
    const limb = side ? 'footR' : 'footL', ankle = joint(rest, B[limb]), ped = seat.pedals, onPedal = !!ped && side === 1;
    const up = rad(ped ? (onPedal ? 44 : 32) : 4), turn = rx(-up), high = ankle[1] + lift;
    const ball = app(turn, [0, -high, 0.135]), heel = app(turn, [0, -high, -0.045]);
    // (the heel stands on the floor; along it, the ball where the pad is)
    const x = ped ? (onPedal ? ped.x : ped.x - 0.05) - ball[2] : seat.hip[0] + 0.44, z = ped ? (onPedal ? ped.right : ped.left) : seat.hip[2] + (side ? 0.1 : -0.1);
    const at = here([x, seat.floor + 0.012 - heel[1], z]);
    pose.ik![limb] = { on: true, at, turn: mul(turn, rx(-(who.heel?.pitch[side] ?? 0))), pole: add(at, [side ? -0.06 : 0.06, 1.2, 0.4]) };
  }
  let grip: Seated['grip'] = null, made: PoseData;
  const off: number[] = [];
  if (!seat.wheel) {
    Object.assign(pose.t, { upperArmL: [-28, 0, -62], upperArmR: [-28, 0, 62], forearmL: [-52, 0, 0], forearmR: [-52, 0, 0] });
    made = solvePose(pose, rest, limits);
  } else {
    const w = seat.wheel, mid = here([w[0], w[1], w[2]]), face = unit(way([w[3], w[4], w[5]])), left = unit(sub([1, 0, 0], sc(face, face[0]))), up = unit(cross(face, left)), top = up[1] < 0 ? sc(up, -1) : up;
    const held = rad(seat.grip ?? 68), t = seat.turn ?? 0;
    const hands = ([0, 1] as const).map((side) => {
      // (from the top towards the hand's own side; the wheel's turn takes both round clockwise as they see it, to their right)
      const a = (side ? -1 : 1) * held - t, out = add(sc(top, Math.cos(a)), sc(left, Math.sin(a))), along = sc(add(sc(top, -Math.sin(a)), sc(left, Math.cos(a))), side ? 1 : -1);
      const h = handOf(rest, side), limb: Limb = side ? 'handR' : 'handL', at = add(mid, sc(out, w[6]));
      // the rim runs across the palm, the index towards the wheel's top; the hand comes to it from behind and a little from its own side
      const ahead = unit(add(sc(face, -0.86), sc(out, -0.3))), x = unit(sub(ahead, sc(along, dot(ahead, along)))), z = sc(cross(x, along), h.mirrored ? -1 : 1);
      return { limb, at, h, turn: mul(columns(x, along, z), tr(columns(h.x, h.y, h.z))) };
    });
    made = pose;
    // (a wrist turns only so far: what it is held to is read back, and the hand moved so its grip still closes on the rim)
    for (let k = 0; k < 4; k++) {
      for (const { limb, at, h, turn } of hands) pose.ik![limb] = { on: true, at: sub(at, app(turn, h.mid)), turn, pole: add(hips, [limb === 'handR' ? -0.62 : 0.62, 0.02, 0.05]) };
      made = solvePose(pose, rest, limits);
      const m = poseMatrices(rest, made);
      hands.forEach((o, i) => { o.turn = rotOf(m, B[o.limb]); off[i] = Math.round(1000 * len(sub(add(jointOf(m, rest, B[o.limb]), app(o.turn, o.h.mid)), o.at))); });
    }
    grip = { fingers: HOLD.fingers, thumb: HOLD.thumb };
  }
  const m = poseMatrices(rest, made);
  for (const limb of ['footL', 'footR'] as const) off.push(Math.round(1000 * len(sub(jointOf(m, rest, B[limb]), pose.ik![limb]!.at))));
  // (the shoes raise the hips by their soles once the pose is stood in them: down by as much, for the seat holds the hips)
  return { at: [seat.hip[0] - hips[2], seat.hip[1] - hips[1], seat.hip[2] + hips[0]], pose: { v: made.v, t: made.t, at: [made.at[0], made.at[1] - lift, made.at[2]] }, grip, off };
}
