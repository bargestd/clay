// The engine's motion clips for the human body plan (crate/src/creature/human.rs): Mixamo's motion capture turned into
// what the muscles track, each joint's turn against its parent a frame, and the pelvis's path. The first are the
// get-ups (Kobina, 27 Oct 2026: "getting up"): from the back and from the front, played through the muscles by
// crate/src/creature/nerves/getup.rs.
//
// Read through the game's Mixamo loader (tools/npc/mixamo_bake.mjs loadMixamo: three's FBXLoader, 30 frames a second).
// Mixamo's terms let a game use its motion but not hand the files on: the FBX stay in tools/npc/mixamo/fbx (out of
// git), and what this writes goes to public/data (out of git too), read by the ragdoll page and the native checks.
//
//   node engine/physics/tools/clip_bake.mjs [--out=public/data/v1/engine] [--only=getUpBack]
//
// Writes clips.bin (float32, a frame CLIP_REC floats) and clips.json { version, fps, parts, rec, scale, clips: [{ name,
// use, row, len, src, and for a loop: loop 1, tx, tz }] }. A loop (a walk, a run: Kobina, 29 Oct, moving by motion
// capture) keeps one cycle without the file's closing frame (its first again), turned so it travels along +z (the way
// the body faces); tx, tz is the travel of one cycle (m, for the reference adult), which the crate adds each time
// round. A frame: the parts touching the ground (a bitmask by part, as a float), the pelvis's position (m, for the
// reference adult of 1.75 m) and turn (x y z w), then each other part's turn against its parent (x y z w).
//
// How a clip is carried over (as the game's bake does it for its rig):
//   - Rotations in world space: a part turns from its rest as Mixamo's bone turns from its T-pose. The body's rest has
//     the arms hanging and Mixamo's holds them out, so an arm is first turned from the body's rest to Mixamo's (a
//     quarter turn about forward: the palm, facing in when hanging, faces down when held out, as Mixamo's does), then by
//     Mixamo's turn. The trunk, neck, head and legs stand upright in both.
//   - The pelvis is the point between the hip joints, scaled by the hips' heights (the body's 0.53 of its stature
//     against Remy's), so a standing frame stands on the ground.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { ROOT, args } from '../../../tools/npc/gait_bake.mjs';
import { FBX, loadMixamo } from '../../../tools/npc/mixamo_bake.mjs';

// name: the engine's (getup.rs finds a clip by `use`); file: in tools/npc/mixamo/fbx; from, to: the frames kept
// (Mixamo's get-ups lie still for 1.3 to 2 s first, which the ragdoll has just done, and stand a while after); use:
// what it is for.
const CLIPS = [
  { name: 'getUpBack', file: 'getUpBack', use: 'back', from: 62, to: 182, src: 'Getting Up (Getting Up From Back), Injury Level 0' },
  { name: 'getUpFront', file: 'getUpFront', use: 'front', from: 38, to: 178, src: 'Getting Up (Getting Up From Stomach)' },
  { name: 'getUpProne', file: 'getUpProne', use: 'prone', from: 8, to: 200, src: 'Getting Up (Prone To Standing)' },
  { name: 'walk', file: 'walkRoot', use: 'walk', loop: true, src: 'Standard Walk' },
  { name: 'run', file: 'runMed', use: 'run', loop: true, src: 'Medium Run (Medium Speed Running)' },
];

// the body plan's parts in order (human.rs), the Mixamo bone each follows, and its parent
const PARTS = [
  ['pelvis', 'Hips', -1], ['abdomen', 'Spine1', 0], ['chest', 'Spine2', 1], ['neck', 'Neck', 2], ['head', 'Head', 3],
  ['upper_arm_l', 'LeftArm', 2], ['forearm_l', 'LeftForeArm', 5], ['hand_l', 'LeftHand', 6],
  ['upper_arm_r', 'RightArm', 2], ['forearm_r', 'RightForeArm', 8], ['hand_r', 'RightHand', 9],
  ['thigh_l', 'LeftUpLeg', 0], ['shin_l', 'LeftLeg', 11], ['foot_l', 'LeftFoot', 12],
  ['thigh_r', 'RightUpLeg', 0], ['shin_r', 'RightLeg', 14], ['foot_r', 'RightFoot', 15],
];
const REC = 8 + 4 * (PARTS.length - 1);
/** the body's hip joints' height for its stature (human.rs hip_y) and the reference stature */
const HIP_Y = 0.53, REF_HEIGHT = 1.75;
/** the parts touching the ground: Mixamo's joint and how near the floor it must be (cm) */
const TOUCH = [[0, 'Hips', 18], [2, 'Spine2', 16], [4, 'Head', 12], [6, 'LeftForeArm', 9], [9, 'RightForeArm', 9], [7, 'LeftHand', 9],
  [10, 'RightHand', 9], [12, 'LeftLeg', 14], [15, 'RightLeg', 14], [13, 'LeftToeBase', 6], [16, 'RightToeBase', 6], [13, 'LeftFoot', 13],
  [16, 'RightFoot', 13]];

/** a loop's toe within this of its own lowest (cm) is down too */
const TOE_NEAR = 4;

const Q = () => new THREE.Quaternion();
// the turn from the body's rest to Mixamo's for each part: a quarter turn about forward for the arms (hanging, -y, to
// held out, +x on the left)
const OFFSET = PARTS.map(([name]) => {
  if (/_l$/.test(name) && /arm|hand/.test(name)) return Q().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  if (/_r$/.test(name) && /arm|hand/.test(name)) return Q().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
  return Q();
});

function bake(c) {
  const m = loadMixamo(path.join(FBX, `${c.file}.fbx`));
  const hipsRest = (m.rest.LeftUpLeg.p.y + m.rest.RightUpLeg.p.y) / 2;
  const scale = (HIP_Y * REF_HEIGHT) / hipsRest;
  const inv = PARTS.map(([, bone]) => m.rest[bone].q.clone().invert());
  const from = c.from ?? 0;
  let to = Math.min(c.to ?? m.n - 1, m.n - 1);
  // a loop: its travel over the cycle, and its closing frame dropped when it is the first again
  let travel = null, turn = Q();
  if (c.loop) {
    const hip = (f) => new THREE.Vector3().addVectors(m.frames[f].LeftUpLeg.p, m.frames[f].RightUpLeg.p).multiplyScalar(0.5);
    const d = hip(to).sub(hip(from));
    let same = 0;
    for (const [, bone] of PARTS) same = Math.max(same, 1 - Math.abs(m.frames[from][bone].q.dot(m.frames[to][bone].q)));
    if (same > 1e-3) throw new Error(`${c.name}: frames ${from} and ${to} are not one pose (${same.toExponential(1)}); not a loop`);
    // (turned about the vertical so it travels along +z)
    turn = Q().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(d.x, d.z));
    travel = d.applyQuaternion(turn).multiplyScalar(scale);
    to -= 1;
  }
  const len = to - from + 1;
  const out = new Float32Array(len * REC);
  const world = PARTS.map(() => Q());
  const local = Q();
  // (a loop's toe is also down within TOE_NEAR of its own lowest in the loop: Mixamo's Medium Run carries the left toe
  // 6.5 cm up through its stance against the right's 4, over TOUCH's 6, and had it down for 2 frames of a 6-frame stance)
  const lowest = {};
  if (c.loop) {
    for (const [, bone] of TOUCH) {
      if (!/ToeBase$/.test(bone)) continue;
      lowest[bone] = Infinity;
      for (let f = from; f <= to; f++) lowest[bone] = Math.min(lowest[bone], m.frames[f][bone].p.y);
    }
  }
  let touchSum = 0;
  for (let f = 0; f < len; f++) {
    const fr = m.frames[from + f];
    const o = f * REC;
    let touch = 0;
    for (const [part, bone, cm] of TOUCH) if (fr[bone].p.y < cm || fr[bone].p.y < (lowest[bone] ?? -Infinity) + TOE_NEAR) touch |= 1 << part;
    touchSum += touch ? 1 : 0;
    out[o] = touch;
    const hp = new THREE.Vector3().addVectors(fr.LeftUpLeg.p, fr.RightUpLeg.p).multiplyScalar(0.5).applyQuaternion(turn);
    out[o + 1] = hp.x * scale;
    out[o + 2] = hp.y * scale;
    out[o + 3] = hp.z * scale;
    // each part's turn in the world: Mixamo's bone's turn from its rest, after the turn from the body's rest to Mixamo's
    // (and a loop's turn onto +z before it)
    PARTS.forEach(([, bone], i) => world[i].copy(turn).multiply(fr[bone].q).multiply(inv[i]).multiply(OFFSET[i]));
    const w = world[0];
    out.set([w.x, w.y, w.z, w.w], o + 4);
    for (let i = 1; i < PARTS.length; i++) {
      local.copy(world[PARTS[i][2]]).invert().multiply(world[i]);
      if (local.w < 0) local.set(-local.x, -local.y, -local.z, -local.w);
      out.set([local.x, local.y, local.z, local.w], o + 8 + (i - 1) * 4);
    }
  }
  return { out, len, scale, touchSum, travel };
}

function main() {
  const a = args();
  const outDir = path.resolve(ROOT, a.out ?? 'public/data/v1/engine');
  const only = a.only ? new Set(a.only.split(',')) : null;
  const clips = [];
  const parts = [];
  let row = 0, scale = 0;
  for (const c of CLIPS) {
    if (only && !only.has(c.name)) continue;
    const b = bake(c);
    parts.push(b.out);
    clips.push({ name: c.name, use: c.use, row, len: b.len, src: c.src, ...(b.travel ? { loop: 1, tx: +b.travel.x.toFixed(4), tz: +b.travel.z.toFixed(4) } : {}) });
    scale = b.scale;
    row += b.len;
    const loop = b.travel ? `  loop: ${b.travel.z.toFixed(3)} m a cycle (${(b.travel.z / (b.len / 30)).toFixed(2)} m/s), across ${b.travel.x.toFixed(3)}, up ${b.travel.y.toFixed(3)}` : '';
    console.log(`${c.name.padEnd(12)} ${String(b.len).padStart(4)} frames  ${(b.len / 30).toFixed(2)} s  scale ${b.scale.toFixed(5)}  touching in ${b.touchSum} frames${loop}`);
  }
  const buf = new Float32Array(row * REC);
  let at = 0;
  for (const p of parts) {
    buf.set(p, at);
    at += p.length;
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'clips.bin'), Buffer.from(buf.buffer));
  fs.writeFileSync(path.join(outDir, 'clips.json'), JSON.stringify({ version: 1, fps: 30, parts: PARTS.length, rec: REC, scale, clips }) + '\n');
  console.log(`\nwrote ${path.relative(ROOT, path.join(outDir, 'clips.bin'))} (${row} frames, ${(buf.byteLength / 1024).toFixed(0)} kB) and clips.json`);
}

main();
