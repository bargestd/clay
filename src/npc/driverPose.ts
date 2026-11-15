// A driver's seated pose, made again for one car (Kobina, 21 Oct 2026: "I also want tools to re-pose the driver and
// their arms"): the pose tools/npc/cabin.py makes for every car (pose(): reclined, thighs forward, shins down to the
// pedals, the head level, the arms solved to hold the wheel at ten and two), here with a car's own numbers: how far the
// seat reclines, where the wheel is (its middle from the hips' joint, in the person's frame: X their left, Y up, Z
// forward) and where on the rim the hands hold. The same arithmetic, so a car left as it is gets the packer's pose.
// Kobina, 12 Nov 2026, the car editor's Driver: "no settings for driver overall size and height ... thigh, leg, knee,
// foot": the person's size and height, the thighs' lift, spread and length, the knees' bend, the shins' length, the feet;
// then the wrists and the feet's side angles, and the posing made general (src/npc/pose.ts), the driver's a subset of it.
// Cost: a few hundred operations a skeleton, when a car's driver is posed (at load, and as the editor's sliders move).

import { B, N_BONE, add, applyControls, noTurns, posePerson, rad, sc, type FingerTurns, type V3 } from './pose';

export { N_BONE };

/** what a pose is made from (vehicles.json driver.params, as cabin.py has them): the recline (degrees back from upright),
 *  the wheel's middle (person's frame, m), its radius, how far its face leans back (degrees), where the hands hold the
 *  rim (degrees from its top) */
export interface PoseParams { recline: number; wheel: [number, number, number]; wheelR: number; tilt: number; grip: number;
  /** the wheel turned this far (radians, clockwise as the driver sees it: a turn to the right), the hands with it */
  turn?: number;
  /** the driver's controls (DRIVER_CONTROLS, by key; missing: as packed) */
  body?: Readonly<Record<string, number>> }

/** the controls a driver is posed with: a subset of the full posing (pose.ts CONTROLS), in the order a car's driver edit
 *  keeps them (`<id>:d` from its eighth number), each with the value the packer's pose has (tools/npc/cabin.py: thighs 6°
 *  apart, knees 55°, feet 20°). The wrists turn the hands on the rim; the feet's side angles turn them on the pedals. */
export const DRIVER_CONTROLS: readonly { key: string; def: number }[] = [
  { key: 'size', def: 1 }, { key: 'height', def: 1 }, { key: 'thighUp', def: 0 }, { key: 'thighOut', def: 6 }, { key: 'thighLen', def: 1 },
  { key: 'knee', def: 55 }, { key: 'shinLen', def: 1 }, { key: 'foot', def: 20 },
  { key: 'wristBend', def: 0 }, { key: 'wristSide', def: 0 }, { key: 'wristTwist', def: 0 }, { key: 'footOut', def: 0 }, { key: 'footTilt', def: 0 },
  // (the fingers round the rim: a grip unless a car's says otherwise; the hand as modelled is 0)
  { key: 'fingersCurl', def: 60 }, { key: 'thumbCurl', def: 35 }, { key: 'fingersSpread', def: 0 },
];
/** the controls a driver's value is as it is (the fingers': from the hand as modelled), not from the packer's pose */
const ABSOLUTE = new Set(['size', 'height', 'thighLen', 'shinLen', 'fingersCurl', 'thumbCurl', 'fingersSpread']);

/** the pose on a skeleton whose rest joints are `rest` (eighteen, x y z): its skinning matrices (eighteen 3 x 4 by
 *  rows, the hips' joint at the origin) and the posed head joint */
export function driverPose(rest: ArrayLike<number>, p: PoseParams): { m: Float32Array; head: V3 } {
  // the packer's seated pose: reclined, the head level, thighs forward, shins down to the pedals
  const turns = noTurns(), recl = rad(-p.recline);
  turns[B.hips][0] = recl;
  turns[B.spine][0] = rad(2);
  turns[B.chest][0] = rad(4);
  // (the head level again: what the torso leans back, the neck and head bring forward)
  const back = -(recl + rad(6));
  turns[B.neck][0] = back * 0.5;
  turns[B.head][0] = back * 0.5;
  for (const [s, out] of [['L', 1], ['R', -1]] as const) {
    turns[B[`thigh${s}`]] = [rad(-95) - recl, 0, out * rad(6)];
    turns[B[`shin${s}`]][0] = rad(55);
    turns[B[`foot${s}`]][0] = rad(20);
  }
  // the car's own: each control from the packer's value (a turn's the difference; a size or length as it is)
  const vals: Record<string, number> = {};
  for (const c of DRIVER_CONTROLS) {
    const v = p.body?.[c.key];
    const fingers = c.key === 'fingersCurl' || c.key === 'thumbCurl' || c.key === 'fingersSpread';
    if (fingers) vals[c.key] = typeof v === 'number' ? v : c.def;
    else if (typeof v === 'number' && v !== c.def) vals[c.key] = ABSOLUTE.has(c.key) ? v : v - c.def;
  }
  const { size, height, lengths, fingers } = applyControls(vals, turns);
  // the grips: ten and two on the rim, its up and its side
  const tilt = rad(p.tilt), up: V3 = [0, Math.cos(tilt), Math.sin(tilt)], side: V3 = [1, 0, 0], a = rad(p.grip), t = p.turn ?? 0;
  const C = p.wheel as V3;
  // (turned clockwise as the driver sees it, both hands go round towards their right: X is their left)
  const rim = (b: number) => add(C, sc(add(sc(side, Math.sin(b)), sc(up, Math.cos(b))), p.wheelR));
  // the arms: from where the shoulders now are to the grips, the elbows out and down
  return posePerson(rest, { turns, size, height, lengths, fingers, reach: {
    L: { grip: rim(a - t), pole: [0.55, -1.0, -0.15], palm: 0.075 },
    R: { grip: rim(-a - t), pole: [-0.55, -1.0, -0.15], palm: 0.075 },
  } });
}

/** a driver's fingers' turns from its controls (`body`: DRIVER_CONTROLS by key; missing: the grip as by default) */
export function driverFingers(body?: Readonly<Record<string, number>>): FingerTurns {
  const vals: Record<string, number> = {};
  for (const c of DRIVER_CONTROLS) if (c.key === 'fingersCurl' || c.key === 'thumbCurl' || c.key === 'fingersSpread') vals[c.key] = body?.[c.key] ?? c.def;
  return applyControls(vals, noTurns()).fingers;
}
