// The pedestrians' walks, runs, starts, stops and turns from Mixamo's motion capture (Kobina, 23 Oct 2026: "mixamo ...
// they have proper mo-cap animations all free to download ... let's get them use those for our human movement
// animations: walking (start, stop, turn, texting walking, female walking, old man etc), running (at different
// speeds)"). Mixamo's files (FBX, on its Remy, without skin, 30 frames a second, their forward motion kept) are in
// tools/npc/mixamo/fbx: Mixamo's terms let a game use them but not hand the files on, so they are kept out of git and
// out of public/ (tools/npc/mixamo/.gitignore). What reaches the game is this file's output, packed with the other
// clips by tools/npc/pack_models.py.
//
//   node tools/npc/mixamo_bake.mjs [--out=public/data/v1/npc/src] [--only=walk,jog] [--dry]
//
// Writes mixamo.bin and mixamo.json beside gait.bin and gait.json, in their layout (tools/npc/gait_bake.mjs): float32,
// a frame 18 bones x 12 floats, a bone's 3 x 4 skinning matrix by rows, World_posed x inverse(World_rest), model space,
// in place. mixamo.json { "nb", "clips": [{ "name", "row", "len", "stride", "speed", "kind", "src", ... }] }.
//
// How a clip is carried over (the CLIPS table says which file each is and what kind):
//   - Rotations in world space: a bone of the rig turns from its rest as Mixamo's bone turns from its T-pose. The rig's
//     rest has the arms hanging and Mixamo's holds them out, so an arm is first turned from the rig's rest to Mixamo's
//     (the shortest turn between the two bones' directions: the palm, facing in when hanging, faces down when held out,
//     as Mixamo's does), then by Mixamo's turn. The torso, neck, head and hips stand upright in both: no first turn.
//   - The legs by two-bone IK to where Mixamo's ankles go, scaled by the hips' heights (the rig's 0.936 m against
//     Remy's), the knee in the plane Mixamo's knee bends in: a planted foot stays planted although the legs' proportions
//     differ. The foot turns as Mixamo's ankle-to-toe-tip line does, so at toe-off a foot that is one rigid piece (the
//     rig has no toe joint) rises with its tip on the ground rather than tipping it under.
//   - In place: the body's travel is taken out of every frame and measured instead. A loop's is its steady speed (its
//     stride: metres a cycle, the number the simulation plays it by); a start's or a stop's is its speed from or to
//     standing; a turn's is also the way it ends up facing, taken out the same way, which the simulation turns the
//     person by over the clip.
//   - The head is drawn 6 % larger about its joint, as in every other clip (the bone scales of the old clips); the
//     phone (the rig's prop bone) shows only in the texting walks, in the hand that holds it, and is folded away
//     (a zero matrix) in all others.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, loadRig, xf } from './gait_bake.mjs';

// (the FBX loader asks for an image element for a model's textures; the files with skin have them)
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} }) };
const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));
const { FBXLoader } = await import(path.join(ROOT, 'node_modules/three/examples/jsm/loaders/FBXLoader.js'));

export const FBX = path.join(ROOT, 'tools/npc/mixamo/fbx');
const FPS = 30;

// ---- the clips
//
// name: the game's clip (pack_models.py CLIPS; the simulation's C_* in wasm/accra-sim/src/ped.rs). file: in FBX.
// src: Mixamo's name and description for it. kind: loop (a cycle, played round), start (from standing to the walk),
// stop (from the walk to standing), turn (a walking turn: `turn` degrees, left positive), once, fixed (a one-off whose
// travel stays in it: the hips go from where they start, facing +z, to where Mixamo's go). phone: a texting walk
// (the phone shows in the hand Mixamo carries higher). from, to: the frames kept, where a file has more than the change
// it is for (Mixamo's start stands for 0.4 s first and walks on for 1.5 s after; its stop walks for 1.1 s first).
// cycles: of a loop's several, the first so many (the clips' texture is a row a frame, and WebGL2 promises 2048 rows).
// Mixamo's own settings where not its defaults: the Speed and Stride of its walks.
export const CLIPS = [
  { name: 'walk', file: 'walkRoot', kind: 'loop', src: 'Standard Walk' },
  { name: 'walkF', file: 'walkF', kind: 'loop', src: 'Female Walk (Female Normal Walk)' },
  { name: 'walkBrisk', file: 'walkMBrisk', kind: 'loop', src: 'Walking (Male Standard Walk), Speed 80, Stride 80' },
  { name: 'walkStroll', file: 'walkM', kind: 'loop', src: 'Walking (Male Standard Walk)' },
  { name: 'walkOld', file: 'walkOldLong', kind: 'loop', src: 'Old Man Walk (Slow Old Man Shuffle Walk), Stride 100' },
  { name: 'walkPhone', file: 'walkPhone', kind: 'loop', src: 'Walking While Texting (Male Walking While Texting On A Smartphone)', phone: true, cycles: 1 },
  { name: 'run', file: 'runMed', kind: 'loop', src: 'Medium Run (Medium Speed Running)' },
  { name: 'jog', file: 'runSlow', kind: 'loop', src: 'Slow Run (Slow Run Forward)' },
  { name: 'walkStart', file: 'walkStart', kind: 'start', src: 'Start Walking (Walking From Standing)', from: 6, to: 45 },
  { name: 'walkStop', file: 'walkStop', kind: 'stop', src: 'Stop Walking (Walking To Standing Idle)', from: 27, to: 75 },
  { name: 'walkStartF', file: 'walkStartF', kind: 'start', src: 'Female Start Walking', from: 6, to: 38 },
  { name: 'walkStopF', file: 'walkStopF', kind: 'stop', src: 'Female Stop Walking', from: 21 },
  { name: 'walkTurn180', file: 'walkTurn180', kind: 'turn', src: 'Walking Turn 180 (Turning 180 Degrees While Walking)' },
  { name: 'walkTurnL', file: 'walkTurnL', kind: 'turn', src: 'Walking Left Turn (Turning Left While Walking)' },
  { name: 'walkTurnR', file: 'walkTurnR', kind: 'turn', src: 'Walking Left Turn, Mirror' },
  { name: 'walkPhoneF', file: 'walkPhoneF', kind: 'loop', src: 'Texting And Walking (Female Walking And Texting On Phone)', phone: true, cycles: 1 },
  { name: 'walkFQuick', file: 'walkFOld', kind: 'loop', src: 'Female Walk, Speed 65, Stride 30' },
  { name: 'walkFBrisk', file: 'walkFBrisk', kind: 'loop', src: 'Female Walk, Speed 75, Stride 65' },
  { name: 'runFast', file: 'runFast', kind: 'loop', src: 'Fast Run (Running Fast)' },
  { name: 'sprint', file: 'sprint', kind: 'loop', src: 'Running (Running Forward Quickly)' },
  { name: 'runF', file: 'runF', kind: 'loop', src: 'Run Forward (Female Run Forward)' },
  { name: 'runPlay', file: 'runHappy', kind: 'loop', src: 'Run Forward (Happy Run Forward)' },
  // (quick short steps: the long-legged Sketchfab men stepped 93 a minute in the Standard Walk at 1.36 m/s)
  { name: 'walkHurry', file: 'walkBrisk', kind: 'loop', src: 'Walking (Male Hurried Walk)' },
  // (Kobina, 7 Nov 2026, the street's manners: stepping back from a vehicle facing it, startled by one, cowering before
  // a hit. back: a loop that goes backwards, the body facing away from its travel; downloaded on CH01, his Mixamo
  // character that day, not Remy: the bake scales by each file's own hips)
  { name: 'walkBack', file: 'walkBack', kind: 'loop', back: true, cycles: 1, src: 'Walk Backwards (Slowly Backing Away In Fear)' },
  { name: 'react', file: 'reacting', kind: 'once', src: 'Reacting (Being Surprised And Looking Right)', from: 20, to: 75 },
  { name: 'reactL', file: 'reactingL', kind: 'once', src: 'Reacting, Mirror', from: 20, to: 75 },
  { name: 'cower', file: 'terrified', kind: 'once', src: 'Terrified (Being Terrified While Standing)', to: 54 },
];

// the rig's bones and the Mixamo bones they follow (prop rides on a hand)
const FOLLOW = {
  hips: 'Hips', spine: 'Spine1', chest: 'Spine2', neck: 'Neck', head: 'Head',
  upperArmL: 'LeftArm', forearmL: 'LeftForeArm', handL: 'LeftHand', upperArmR: 'RightArm', forearmR: 'RightForeArm', handR: 'RightHand',
  thighL: 'LeftUpLeg', shinL: 'LeftLeg', footL: 'LeftFoot', thighR: 'RightUpLeg', shinR: 'RightLeg', footR: 'RightFoot',
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** An FBX of Mixamo's: its bones (by name without the prefix), its rest pose (the bones as the file leaves them: the
 *  T-pose), and its clip, sampled a frame at a time. */
export function loadMixamo(file) {
  const buf = fs.readFileSync(file);
  const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  const bones = {};
  obj.traverse((o) => { if (o.isBone) bones[o.name.replace(/^mixamorig\d*:?/, '')] = o; });
  obj.updateMatrixWorld(true);
  const world = () => {
    const out = {};
    for (const [n, b] of Object.entries(bones)) out[n] = { p: b.getWorldPosition(V()), q: b.getWorldQuaternion(new THREE.Quaternion()) };
    return out;
  };
  const rest = world();
  // (a file with skin carries an empty take beside the real one)
  const clip = obj.animations.reduce((a, b) => (b.tracks.length > (a?.tracks.length ?? -1) ? b : a), null);
  const n = Math.round(clip.duration * FPS) + 1;
  const mixer = new THREE.AnimationMixer(obj);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const frames = [];
  for (let f = 0; f < n; f++) {
    mixer.setTime(Math.min(f / FPS, clip.duration));
    obj.updateMatrixWorld(true);
    frames.push(world());
  }
  return { rest, frames, n };
}

/** an orthonormal frame with y along `dir` and x across `dir` and `hint` (as a rotation matrix) */
export function frame(dir, hint) {
  const y = dir.clone().normalize();
  let x = V().crossVectors(y, hint);
  if (x.lengthSq() < 1e-10) x = V().crossVectors(y, V(0, 0, 1));
  x.normalize();
  const z = V().crossVectors(x, y);
  return new THREE.Matrix4().makeBasis(x, y, z);
}
export const turnBetween = (fromM, toM) => new THREE.Quaternion().setFromRotationMatrix(toM.clone().multiply(fromM.clone().transpose()));

/** the yaw of a quaternion's forward (+z) */
const yawOf = (q) => { const f = V(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };

/** a centred moving average of `xs` (numbers) over `w` frames, the ends held */
function smooth(xs, w) {
  const h = Math.floor(w / 2);
  return xs.map((_, i) => { let s = 0; for (let k = -h; k <= h; k++) s += xs[Math.min(xs.length - 1, Math.max(0, i + k))]; return s / (2 * h + 1); });
}

/** the old clips' scale of each bone (the head 6 % larger), so a person's head is the same size in every clip */
export function boneScales(rig) {
  const m = rig.old('walk', 0);
  const det = (o) => Math.cbrt(Math.abs(m[o] * (m[o + 5] * m[o + 10] - m[o + 6] * m[o + 9]) - m[o + 1] * (m[o + 4] * m[o + 10] - m[o + 6] * m[o + 8])
    + m[o + 2] * (m[o + 4] * m[o + 9] - m[o + 5] * m[o + 8])));
  return rig.bones.map((b, i) => (b.name === 'prop' ? 1 : Math.round(det(i * 12) * 1e4) / 1e4));
}

/** One clip retargeted onto the rig. Returns the frames (n x nb x 12 floats) and what was measured. `source`: the clip as
 *  loadMixamo gives one, from somewhere else (tools/npc/mocap/load.mjs); else Mixamo's file. */
export function bakeClip(c, rig, scales, source = null) {
  const mx = source ?? loadMixamo(path.join(FBX, `${c.file}.fbx`));
  if (c.from !== undefined || c.to !== undefined) {
    mx.frames = mx.frames.slice(c.from ?? 0, (c.to ?? mx.n - 1) + 1);
    mx.n = mx.frames.length;
  }
  const I = rig.index, nb = rig.nb, H = (n) => V(...rig.bones[I[n]].head);
  const s = rig.bones[I.hips].head[1] / mx.rest.Hips.p.y;          // metres a Mixamo unit, by the hips' heights
  // a loop's last frame is its first again: a cycle is one frame shorter than the file
  let n = mx.n;
  if (c.kind === 'loop') {
    let d = 0;
    for (const k of Object.keys(FOLLOW)) d = Math.max(d, 1 - Math.abs(mx.frames[0][FOLLOW[k]].q.dot(mx.frames[n - 1][FOLLOW[k]].q)));
    if (d < 1e-4) n -= 1;
  }
  // (the first `cycles` of a loop's several: the left ankle's path n / k frames on is the same path)
  if (c.kind === 'loop' && c.cycles) {
    const y = mx.frames.slice(0, n).map((f) => f.LeftFoot.p.y), z = mx.frames.slice(0, n).map((f, k) => f.LeftFoot.p.z - (mx.frames[n].Hips.p.z - mx.frames[0].Hips.p.z) * k / n);
    const my = y.reduce((a, b) => a + b, 0) / n, mz = z.reduce((a, b) => a + b, 0) / n;
    const at = (xs, m, t) => { const i = Math.floor(t), u = t - i; return (xs[i % n] * (1 - u) + xs[(i + 1) % n] * u) - m; };
    const corr = (lag) => { let ab = 0, aa = 0; for (let f = 0; f < n; f++) { ab += (y[f] - my) * at(y, my, f + lag) + (z[f] - mz) * at(z, mz, f + lag); aa += (y[f] - my) ** 2 + (z[f] - mz) ** 2; } return ab / aa; };
    let total = 1;
    for (let k = 2; k <= 6; k++) if (n / k >= 12 && corr(n / k) > 0.85) total = k;
    if (total > c.cycles) {
      const keep = Math.round(n * c.cycles / total);
      mx.frames = mx.frames.slice(0, keep + 1);
      mx.n = keep + 1;
      n = keep;
    }
  }
  // ---- the travel to take out: where the body is (the hips over the ground) and the way it faces, per frame
  const hx = mx.frames.slice(0, mx.n).map((f) => f.Hips.p.x), hz = mx.frames.slice(0, mx.n).map((f) => f.Hips.p.z);
  let px, pz, yaw;
  if (c.kind === 'loop') {
    // steady: a straight line through the cycle, and the hips' sway about it with no lean on average
    const dx = (hx[n] ?? hx[n - 1]) - hx[0], dz = (hz[n] ?? hz[n - 1]) - hz[0];
    const rx = hx.slice(0, n).map((x, f) => x - dx * f / n), rz = hz.slice(0, n).map((z, f) => z - dz * f / n);
    const mxr = rx.reduce((a, b) => a + b, 0) / n, mzr = rz.reduce((a, b) => a + b, 0) / n;
    px = hx.map((_, f) => mxr + dx * f / n);
    pz = hz.map((_, f) => mzr + dz * f / n);
    // (one that goes backwards faces away from its travel)
    yaw = hx.map(() => Math.atan2(dx, dz) + (c.back ? Math.PI : 0));
  } else {
    // a step's worth of smoothing takes the sway out of the path and the swing of the hips out of the facing
    const w = 15;
    px = smooth(hx, w); pz = smooth(hz, w);
    const raw = mx.frames.map((f) => yawOf(f.Hips.q.clone().multiply(mx.rest.Hips.q.clone().invert())));
    for (let f = 1; f < raw.length; f++) raw[f] = raw[f - 1] + Math.atan2(Math.sin(raw[f] - raw[f - 1]), Math.cos(raw[f] - raw[f - 1]));
    yaw = smooth(raw, w);
    // (a start or a stop faces the way it goes, as the simulation moves the person: Mixamo's start begins a little
    // turned from it)
    if (c.kind === 'start' || c.kind === 'stop') { const y0 = Math.atan2(px[mx.n - 1] - px[0], pz[mx.n - 1] - pz[0]); yaw = yaw.map(() => y0); }
    // (a one-off keeps the way it faced at its start: a jump back goes backwards, and a gesture in place goes nowhere,
    // so the way it went would turn it any way at all)
    else if (c.kind === 'once') { const y0 = yaw[0]; yaw = yaw.map(() => y0); }
    // (a fixed one keeps its travel too: the hips go where Mixamo's go from where they start, as getting into a car
    // goes from the kerb into its seat, which the game places by the car's own seat)
    else if (c.kind === 'fixed') { const y0 = yaw[0]; yaw = yaw.map(() => y0); px = hx.map(() => hx[0]); pz = hz.map(() => hz[0]); }
    // (a fighter stands side on: facing as the capture's own front has it, or the blows would land beside whom they are for)
    if (c.front) yaw = yaw.map(() => 0);
  }
  // the hand that holds the phone: the one Mixamo carries higher
  let phoneHand = null;
  if (c.phone) {
    let up = 0;
    for (let f = 0; f < n; f++) up += mx.frames[f].LeftHand.p.y - mx.frames[f].RightHand.p.y;
    phoneHand = up > 0 ? 'L' : 'R';
  }
  // ---- each frame: Mixamo's bones in place (travel and turn out, scaled to metres), then the rig's pose from them
  const restMix = (k) => mx.rest[k];
  const dRest = {};
  for (const k of Object.values(FOLLOW)) dRest[k] = restMix(k).q.clone().invert();
  // the arms' first turn: the rig's rest bone onto Mixamo's
  const align = {};
  for (const S of ['L', 'R']) {
    const side = S === 'L' ? 'Left' : 'Right';
    const ua = H('forearm' + S).sub(H('upperArm' + S)).normalize(), fa = H('hand' + S).sub(H('forearm' + S)).normalize();
    const mua = restMix(side + 'ForeArm').p.clone().sub(restMix(side + 'Arm').p).normalize();
    const mfa = restMix(side + 'Hand').p.clone().sub(restMix(side + 'ForeArm').p).normalize();
    align['upperArm' + S] = new THREE.Quaternion().setFromUnitVectors(ua, mua);
    align['forearm' + S] = new THREE.Quaternion().setFromUnitVectors(fa, mfa);
    align['hand' + S] = align['forearm' + S];
  }
  const restHips = mx.rest.Hips.p.clone().multiplyScalar(s);
  const data = new Float32Array(n * nb * 12);
  const feet = { L: [], R: [] }, hipsY = [], knees = [];
  const legLen = { L: H('shinL').distanceTo(H('thighL')) + H('footL').distanceTo(H('shinL')), R: H('shinR').distanceTo(H('thighR')) + H('footR').distanceTo(H('shinR')) };
  let reachMax = 0;
  // which way each knee bends as its own thigh has it, frame by frame: the frames about it by how far each is bent
  const bends = {};
  for (const S of ['L', 'R']) {
    const side = S === 'L' ? 'Left' : 'Right', own = mx.frames.slice(0, n).map((fr) => {
      const u = fr[side + 'Foot'].p.clone().sub(fr[side + 'UpLeg'].p).normalize(), v = fr[side + 'Leg'].p.clone().sub(fr[side + 'UpLeg'].p);
      v.addScaledVector(u, -v.dot(u)).multiplyScalar(s);
      const by = Math.min(1, v.length() / 0.06);
      return v.normalize().multiplyScalar(by ** 3).applyQuaternion(fr[side + 'UpLeg'].q.clone().multiply(dRest[side + 'UpLeg']).invert());
    });
    bends[S] = own.map((_, f) => {
      const t = V(0, 0, 0.004);
      for (let k = -12; k <= 12; k++) { const g = f + k; if (c.kind === 'loop' || (g >= 0 && g < n)) t.addScaledVector(own[((g % n) + n) % n], Math.exp(-(k * k) / 30)); }
      return t.normalize();
    });
  }
  for (let f = 0; f < n; f++) {
    const fr = mx.frames[f];
    // (in place the body faces +z, as Mixamo's T-pose does)
    const turnOut = new THREE.Quaternion().setFromAxisAngle(UP, -yaw[f]);
    const at = (k) => {                                            // a Mixamo joint in place, in metres
      const p = fr[k].p.clone();
      p.x -= px[f]; p.z -= pz[f];
      p.applyQuaternion(turnOut).multiplyScalar(s);
      return p;
    };
    const D = (k) => turnOut.clone().multiply(fr[k].q).multiply(dRest[k]);    // its turn from its T-pose
    const R = {}, P = {};
    // the hips where Mixamo's are (the rest's offset between the two taken off), the torso and arms down the tree
    P.hips = at('Hips').add(V(H('hips').x, H('hips').y - restHips.y, H('hips').z));
    R.hips = D('Hips');
    const down = (child, parent) => { P[child] = P[parent].clone().add(H(child).sub(H(parent)).applyQuaternion(R[parent])); };
    for (const k of ['spine', 'chest', 'neck', 'head']) { R[k] = D(FOLLOW[k]); down(k, { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' }[k]); }
    for (const S of ['L', 'R']) {
      R['upperArm' + S] = D(FOLLOW['upperArm' + S]).multiply(align['upperArm' + S]); down('upperArm' + S, 'chest');
      R['forearm' + S] = D(FOLLOW['forearm' + S]).multiply(align['forearm' + S]); down('forearm' + S, 'upperArm' + S);
      R['hand' + S] = D(FOLLOW['hand' + S]).multiply(align['hand' + S]); down('hand' + S, 'forearm' + S);
      // the leg: the ankle to where Mixamo's goes (the two rests' ankle heights and stance widths apart taken off)
      const side = S === 'L' ? 'Left' : 'Right';
      down('thigh' + S, 'hips');
      const hip = P['thigh' + S];
      const target = at(side + 'Foot').add(H('foot' + S).sub(restMix(side + 'Foot').p.clone().multiplyScalar(s)));
      // the foot: as Mixamo's ankle-to-toe-tip line turns, its own up the roll about that line
      const tip = side + 'Toe_End';
      const fRest = frame(restMix(tip).p.clone().sub(restMix(side + 'Foot').p), UP);
      R['foot' + S] = turnBetween(fRest, frame(at(tip).sub(at(side + 'Foot')), UP.clone().applyQuaternion(D(side + 'Foot'))));
      // the sole (the heel and the toe tip of the rig's foot, as tools/npc/gait_bake.mjs footPoints has them) never
      // under the ground: the rig's foot reaches further from the ankle than Remy's does to his toe tip, and on the
      // same line at toe-off its tip went under. The ankle rises instead, the foot rolling on its tip
      const h0 = H('foot' + S).y;
      const HEEL = V(0, -h0, -0.055).applyQuaternion(R['foot' + S]), TOE = V(0, -h0, 0.19).applyQuaternion(R['foot' + S]);
      target.y += Math.max(0, -(target.y + Math.min(HEEL.y, TOE.y)));
      const mh = at(side + 'UpLeg'), mk = at(side + 'Leg'), ma = at(side + 'Foot');
      const axis = ma.clone().sub(mh), u = axis.clone().normalize();
      let pole = mk.clone().sub(mh); pole.sub(u.clone().multiplyScalar(pole.dot(u)));
      const bend = pole.length();
      if (bend < 0.05) {
        // (a leg all but straight: which way it bends is not the few millimetres its knee is off the line, or a capture's
        // knee a little behind it turns the whole leg about for a frame; it is the way it bends just before and after)
        const sure = Math.max(0, (bend - 0.015) / 0.035), on = bends[S][f].clone().applyQuaternion(D(side + 'UpLeg'));
        on.addScaledVector(u, -on.dot(u)).normalize();
        pole = bend < 1e-4 ? on : pole.divideScalar(bend).multiplyScalar(sure).addScaledVector(on, 1 - sure);
      }
      pole.normalize();
      const l1 = H('shin' + S).distanceTo(H('thigh' + S)), l2 = H('foot' + S).distanceTo(H('shin' + S));
      const toT = target.clone().sub(hip);
      const want = toT.length();
      reachMax = Math.max(reachMax, want / (l1 + l2));
      const d = Math.min(Math.max(want, Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995);
      const dir = toT.normalize();
      const p2 = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const knee = hip.clone().add(dir.clone().multiplyScalar(a)).add(p2.clone().multiplyScalar(hgt));
      // (bone frames: along the bone, across the plane the knee bends in; at rest the knee points forward)
      const restT = frame(H('shin' + S).sub(H('thigh' + S)), V(0, 0, 1)), restS = frame(H('foot' + S).sub(H('shin' + S)), V(0, 0, 1));
      R['thigh' + S] = turnBetween(restT, frame(knee.clone().sub(hip), p2));
      P['shin' + S] = knee;
      const ankle = knee.clone().add(H('foot' + S).sub(H('shin' + S)).applyQuaternion(turnBetween(restS, frame(target.clone().sub(knee), p2))));
      R['shin' + S] = turnBetween(restS, frame(ankle.clone().sub(knee), p2));
      P['foot' + S] = ankle;
      feet[S].push({ heel: ankle.clone().add(HEEL), toe: ankle.clone().add(TOE), ankle });
      // the knee's bend, forward of the line from hip to ankle as the hips face
      const off = knee.clone().sub(hip); off.sub(dir.clone().multiplyScalar(off.dot(dir)));
      knees.push(off.dot(V(0, 0, 1).applyQuaternion(R.hips)));
    }
    hipsY.push(P.hips.y);
    // the phone: in the hand that holds it (its rest is the right hand's), else folded away
    rig.bones.forEach((b, i) => {
      const o = (f * nb + i) * 12;
      let q, p, rest = V(...b.head), sc = scales[i];
      if (b.name === 'prop') {
        if (!phoneHand) { data.fill(0, o, o + 12); return; }
        q = R['hand' + phoneHand]; p = P['hand' + phoneHand]; sc = 1;
      } else { q = R[b.name]; p = P[b.name]; }
      const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;      // column-major
      for (let r = 0; r < 3; r++) {
        const a = m[r] * sc, bb = m[4 + r] * sc, cc = m[8 + r] * sc;
        data[o + r * 4] = a; data[o + r * 4 + 1] = bb; data[o + r * 4 + 2] = cc;
        data[o + r * 4 + 3] = p.getComponent(r) - (a * rest.x + bb * rest.y + cc * rest.z);
      }
    });
  }
  // ---- what it measures: its speed (a loop's stride is the metres a cycle carries it), from or to what, the turn
  // (a fixed clip's travel is the hips' own)
  const [tx, tz] = c.kind === 'fixed' ? [hx, hz] : [px, pz];
  const dist = (a, b) => Math.hypot(tx[b] - tx[a], tz[b] - tz[a]) * s;
  const out = { name: c.name, src: c.src, kind: c.kind, n, s, reach: reachMax, phoneHand };
  if (c.kind === 'loop') {
    const dx = (hx[n] ?? hx[n - 1]) - hx[0], dz = (hz[n] ?? hz[n - 1]) - hz[0];
    out.stride = Math.hypot(dx, dz) * s;
    out.speed = out.stride * FPS / n;
  } else {
    const q = Math.max(2, Math.round(n / 8));
    out.v0 = dist(0, q) * FPS / q; out.v1 = dist(n - 1 - q, n - 1) * FPS / q;
    out.dist = dist(0, n - 1);
    out.turn = (yaw[n - 1] - yaw[0]) * 180 / Math.PI;
    // (a one-off clip's stride is the metres it carries the body, which the simulation moves the person by over it)
    out.stride = out.dist;
    out.speed = Math.max(out.v0, out.v1);
    if (c.kind === 'once') {
      // (and where it carries the body, at nine points through it, in the frame it faced at its start: x its left, z
      // ahead, metres)
      const c0 = Math.cos(yaw[0]), s0 = Math.sin(yaw[0]);
      out.path = [];
      for (let i = 0; i <= 8; i++) {
        const f = Math.round((i * (n - 1)) / 8), dx = (px[f] - px[0]) * s, dz = (pz[f] - pz[0]) * s;
        out.path.push(+(dx * c0 - dz * s0).toFixed(3), +(dx * s0 + dz * c0).toFixed(3));
      }
    }
  }
  // planted feet: low and not moving up or down; in place they go back at the clip's speed (a loop) and stay on the
  // ground; a sole is never under it
  out.sunk = 0; out.ground = 0; out.slide = 0; out.planted = 0;
  const slides = [];
  for (const S of ['L', 'R']) {
    const F = feet[S];
    for (let f = 0; f < n; f++) {
      const lo = Math.min(F[f].heel.y, F[f].toe.y);
      out.sunk = Math.min(out.sunk, lo);
      const g = (f + 1) % n;
      if (c.kind !== 'loop' && g === 0) continue;
      // (low in both frames, and not swinging forward past the ground)
      const pt = F[f].heel.y < F[f].toe.y ? 'heel' : 'toe';
      const vz = (F[g][pt].z - F[f][pt].z) * FPS;
      const planted = Math.max(Math.min(F[f].heel.y, F[f].toe.y), Math.min(F[g].heel.y, F[g].toe.y)) < 0.02 && vz < 0.3 * Math.max(out.speed, 0.3);
      if (!planted) continue;
      out.planted++;
      out.ground = Math.max(out.ground, Math.abs(lo));
      if (c.kind === 'loop') slides.push(Math.abs(vz + out.speed) / Math.max(out.speed, 0.1));
    }
  }
  slides.sort((a, b) => a - b);
  out.slide = slides.length ? slides[Math.floor(slides.length * 0.5)] : 0;
  out.slide90 = slides.length ? slides[Math.floor(slides.length * 0.9)] : 0;
  out.kneeMin = Math.min(...knees);
  // cycles in a loop: the most k for which the left ankle's path n / k frames on is still the same path (half a cycle
  // on, it is the other foot's: unlike)
  if (c.kind === 'loop') {
    const y = feet.L.map((p) => p.ankle.y), z = feet.L.map((p) => p.ankle.z);
    const my = y.reduce((a, b) => a + b, 0) / n, mz = z.reduce((a, b) => a + b, 0) / n;
    const at = (xs, m, t) => { const i = Math.floor(t), u = t - i; return (xs[i % n] * (1 - u) + xs[(i + 1) % n] * u) - m; };
    const corr = (lag) => {
      let ab = 0, aa = 0;
      for (let f = 0; f < n; f++) { ab += (y[f] - my) * at(y, my, f + lag) + (z[f] - mz) * at(z, mz, f + lag); aa += (y[f] - my) ** 2 + (z[f] - mz) ** 2; }
      return ab / aa;
    };
    out.cycles = 1;
    for (let k = 2; k <= 6; k++) if (n / k >= 12 && corr(n / k) > 0.85) out.cycles = k;
  }
  out.hipsMin = Math.min(...hipsY); out.hipsMax = Math.max(...hipsY);
  const fail = [];
  for (let i = 0; i < data.length; i++) if (!Number.isFinite(data[i])) { fail.push(`not a number at float ${i}`); break; }
  if (c.kind === 'loop') {
    const step = (a, b) => { let d = 0; for (let i = 0; i < nb * 12; i++) d = Math.max(d, Math.abs(data[a * nb * 12 + i] - data[b * nb * 12 + i])); return d; };
    let inner = 0;
    for (let f = 0; f + 1 < n; f++) inner = Math.max(inner, step(f, f + 1));
    out.loop = step(n - 1, 0) / inner;
    if (out.loop > 1.5) fail.push(`loop: the wrap moves ${out.loop.toFixed(2)} times the largest step inside the clip`);
  }
  if (out.sunk < -0.015) fail.push(`a sole is ${(-out.sunk * 1000).toFixed(0)} mm under the ground`);
  if (out.kneeMin < -0.01) fail.push(`a knee bends backwards (${(out.kneeMin * 100).toFixed(1)} cm behind the line)`);
  if (out.reach > 1.02) fail.push(`a leg is asked to reach ${out.reach.toFixed(3)} of its length`);
  return { data, out, fail };
}

async function main() {
  const a = args();
  const outDir = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src');
  const only = a.only ? new Set(a.only.split(',')) : null;
  const rig = loadRig();
  const scales = boneScales(rig);
  const parts = [], clips = [], rows = [];
  let row = 0, failed = 0;
  for (const c of CLIPS) {
    if (only && !only.has(c.name)) continue;
    const { data, out, fail } = bakeClip(c, rig, scales);
    parts.push(data);
    clips.push({ name: c.name, row, len: out.n, stride: +out.stride.toFixed(4), speed: +out.speed.toFixed(3), kind: c.kind, src: c.src,
      ...(c.kind === 'loop' ? { cycles: out.cycles } : { v0: +out.v0.toFixed(3), v1: +out.v1.toFixed(3), dist: +out.dist.toFixed(3), turn: +out.turn.toFixed(1) }) });
    row += out.n;
    const steps = c.kind === 'loop' ? (2 * out.cycles * FPS * 60 / out.n).toFixed(0) : '';
    rows.push([c.name, c.kind, out.n, out.speed.toFixed(2), out.stride.toFixed(3), steps,
      c.kind === 'loop' ? '' : `${out.v0.toFixed(2)} -> ${out.v1.toFixed(2)} m/s, ${out.dist.toFixed(2)} m, ${out.turn.toFixed(0)} deg`,
      `${(out.slide * 100).toFixed(0)} / ${(out.slide90 * 100).toFixed(0)} %`, `${(out.ground * 1000).toFixed(0)} mm`, `${(-out.sunk * 1000).toFixed(0)} mm`,
      out.reach.toFixed(3), `${out.hipsMin.toFixed(3)}..${out.hipsMax.toFixed(3)}`, out.loop !== undefined ? out.loop.toFixed(2) : '', fail.join('; ')]);
    if (fail.length) failed++;
  }
  const head = ['clip', 'kind', 'frames', 'm/s', 'stride m', 'steps/min', 'start, stop, turn', 'slide p50/p90', 'planted', 'sole under', 'reach', 'hips y', 'loop', 'failed'];
  const w = head.map((h, k) => Math.max(h.length, ...rows.map((r) => String(r[k]).length)));
  console.log(head.map((h, k) => h.padEnd(w[k])).join('  '));
  for (const r of rows) console.log(r.map((v, k) => String(v).padEnd(w[k])).join('  '));
  const total = parts.reduce((s, p) => s + p.length, 0);
  const buf = Buffer.alloc(total * 4);
  let o = 0;
  for (const p of parts) for (let i = 0; i < p.length; i++, o += 4) buf.writeFloatLE(p[i], o);
  if (a.dry) { console.log(`\ndry run: nothing written (${row} frames, ${(buf.length / 1024).toFixed(0)} kB)`); return; }
  if (failed) { console.log(`\n${failed} clip(s) failed: nothing written`); process.exitCode = 1; return; }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'mixamo.bin'), buf);
  fs.writeFileSync(path.join(outDir, 'mixamo.json'), JSON.stringify({ nb: rig.nb, clips }) + '\n');
  console.log(`\nwrote ${path.relative(ROOT, path.join(outDir, 'mixamo.bin'))} (${row} frames, ${(buf.length / 1024).toFixed(0)} kB) and mixamo.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) await main();
