// An Adam pose (ADR-0013): Clay's PoseData (the controls, each street bone's own turn, the hips' move), so a pose
// made here is a pose of Clay's People window and the game's, and what the full rig adds:
// - **IK goals** per limb, the FK/IK switch: a limb with its goal on is solved to it (ik.ts); off, its turns are the
//   pose's own. Switching matches: on, the goal is taken where the limb is (goalOf); off, the solved turns stay;
// - **a look-at** (look.ts) for the head and the eyes;
// - **extra turns** of the full rig's bones the street has none of (the toes, the palm's metacarpals), in the rest's
//   axes (degrees about the body's left, up, forward; the left's, mirrored for the right), carried down their chains
//   in the worker (pose.rs);
// - **the face's joints** (the jaw, the gaze, the tongue) as the ARKit channels that move them (the expressions'
//   shapes: jawOpen, jawLeft and jawRight, jawForward, the eye looks, tongueOut), so a pose's face is the face's own.
import { B, type V3 } from '../../npc/pose';
import type { PoseData } from '../../editor/rig/skeleton';
import { clampPose, eulerQ, plantFoot, solveLimb, type IkGoal, type Limb } from './ik';
import { LIMITED, type Limits } from './limits';

export interface HumanPose extends PoseData {
  ik?: Partial<Record<Limb, IkGoal>>;
  look?: { at: V3; eyesOnly?: boolean } | null;
  /** full-rig bone name → turn (degrees, X Y Z in the rest's axes) */
  extra?: Record<string, V3>;
  /** the face's joints as ARKit weights */
  face?: Record<string, number>;
}

/** the extra turns offered (the full rig's names, left; the right's are mirrored): the toes' curl, the big toe's, the
 *  palm's cup */
export const EXTRA_GROUPS: { key: string; label: string; bones: string[]; axis: 0 | 1 | 2; range: [number, number]; hint: string }[] = [
  { key: 'toesCurl', label: 'Toes curl (°)', bones: ['toe2-1', 'toe3-1', 'toe4-1', 'toe5-1', 'toe2-2', 'toe3-2', 'toe4-2', 'toe5-2'], axis: 0, range: [-40, 40], hint: 'The four small toes curled down (+) or up' },
  { key: 'bigToe', label: 'Big toe (°)', bones: ['toe1-1', 'toe1-2'], axis: 0, range: [-45, 30], hint: 'The big toe down (+) or raised' },
  { key: 'palmCup', label: 'Palm cup (°)', bones: ['metacarpal2', 'metacarpal3', 'metacarpal4'], axis: 2, range: [0, 15], hint: 'The palm hollowed, the outer fingers\' bones turned in' },
];
/** the face's joints: label, ARKit channel(s) by the sign of the value, range */
export const FACE_JOINTS: { key: string; label: string; neg?: string; pos: string; range: [number, number]; hint: string }[] = [
  { key: 'jaw', label: 'Jaw open', pos: 'jawOpen', range: [0, 1], hint: 'The jaw dropped' },
  { key: 'jawSide', label: 'Jaw aside', neg: 'jawRight', pos: 'jawLeft', range: [-1, 1], hint: 'The jaw to their left (+) or right' },
  { key: 'jawForward', label: 'Jaw forward', pos: 'jawForward', range: [0, 1], hint: 'The jaw thrust forward' },
  { key: 'tongue', label: 'Tongue out', pos: 'tongueOut', range: [0, 1], hint: 'The tongue out past the teeth' },
];

/** the gaze's reach (degrees: the look shapes' at 1, the manifest's): aside, up, down */
export const GAZE = { aside: 30, up: 25, down: 30 };

/** the face joints' values (by key; `gazeYaw`, `gazePitch` the eyes' turn in degrees, to their left + and up +) as
 *  ARKit weights */
export function faceWeights(v: Record<string, number>): Record<string, number> {
  const w: Record<string, number> = {};
  for (const j of FACE_JOINTS) {
    const x = v[j.key] ?? 0;
    if (x > 0) w[j.pos] = x; else if (x < 0 && j.neg) w[j.neg] = -x;
  }
  const yaw = v.gazeYaw ?? 0, pitch = v.gazePitch ?? 0;
  for (const side of ['Left', 'Right'] as const) {
    if (yaw) w[`eyeLook${yaw > 0 ? (side === 'Left' ? 'Out' : 'In') : side === 'Left' ? 'In' : 'Out'}${side}`] = Math.min(1, Math.abs(yaw) / GAZE.aside);
    if (pitch) w[`eyeLook${pitch > 0 ? 'Up' : 'Down'}${side}`] = Math.min(1, Math.abs(pitch) / (pitch > 0 ? GAZE.up : GAZE.down));
  }
  return w;
}

/** a group's value (degrees) as each of its bones' extra turns, both sides */
export function extraOf(groups: Record<string, number>): Record<string, V3> {
  const out: Record<string, V3> = {};
  for (const g of EXTRA_GROUPS) {
    for (const side of ['L', 'R'] as const) {
      const x = groups[`${g.key}${side}`] ?? groups[g.key] ?? 0;
      if (!x) continue;
      for (const b of g.bones) {
        const t: V3 = [0, 0, 0];
        // (the right's turns about Y and Z are the other way)
        t[g.axis] = g.axis === 0 || side === 'L' ? x : -x;
        out[`${b}.${side}`] = t;
      }
    }
  }
  return out;
}

/** extra turns as the worker takes them: 4 a full bone (x y z w), `bones` the full rig's names; empty when none */
export function extraQuats(extra: Record<string, V3> | undefined, bones: readonly string[]): Float32Array {
  if (!extra || !Object.keys(extra).length) return new Float32Array(0);
  const out = new Float32Array(bones.length * 4);
  for (let b = 0; b < bones.length; b++) out[b * 4 + 3] = 1;
  for (const [name, t] of Object.entries(extra)) {
    const b = bones.indexOf(name);
    if (b < 0) continue;
    out.set(eulerQ([(t[0] * Math.PI) / 180, (t[1] * Math.PI) / 180, (t[2] * Math.PI) / 180]), b * 4);
  }
  return out;
}

/**
 * a pose made whole on a body (its street joints `rest`): its turns within the limits (when given), then each limb
 * with its goal on solved to it (a foot with a ground normal planted on it)
 */
export function solvePose(p: HumanPose, rest: ArrayLike<number>, limits: Limits | null = null): PoseData {
  let out: PoseData = limits ? clampPose(p, limits, LIMITED, rest) : p;
  for (const [limb, g] of Object.entries(p.ik ?? {}) as [Limb, IkGoal][]) {
    if (!g?.on) continue;
    if (g.ground && (limb === 'footL' || limb === 'footR')) {
      const h = rest[3 * B[limb] + 1];
      // (the goal is the ankle; the ground point under it, down its normal by the ankle's rest height)
      const n = g.ground, l = Math.hypot(n[0], n[1], n[2]) || 1;
      const ground: V3 = [g.at[0] - (n[0] / l) * h, g.at[1] - (n[1] / l) * h, g.at[2] - (n[2] / l) * h];
      out = plantFoot(out, rest, limb, ground, g.ground, { pole: g.pole, weight: g.weight, limits });
    } else out = solveLimb(out, rest, limb, g, limits);
  }
  return out;
}
