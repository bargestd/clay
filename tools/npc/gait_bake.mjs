// The pedestrians' walking, jogging and running, baked from the gait Kobina wrote for Spider-Man in spiderbench
// (src/player/anim: gait.js, builder.js, rigdata.js, skeleton.js). His modules are imported from his checkout and run
// as they are on the pedestrians' 18-bone rig; nothing of his is copied or retyped here. What this file adds is the
// rig, the numbers that make a superhero's gait an ordinary person's (the CLIPS table, each change with its reason),
// the sampling over one cycle and the checks.
//
//   node tools/npc/gait_bake.mjs [--spiderbench=/path/to/spiderbench] [--out=public/data/v1/npc/src]
//                                [--toe-pivot=tip|ball] [--prop=his|hand] [--only=walk,jog] [--dry]
//
// Writes, for tools/npc/pack_models.py to pick up:
//   gait.bin   float32 little-endian, the clips one after another; a frame is 18 bones x 12 floats, a bone's 3 x 4
//              skinning matrix by rows (m00 m01 m02 tx, m10 m11 m12 ty, m20 m21 m22 tz), the same matrix as the
//              `anim` block of spiderbench's people.bin: World_posed x inverse(World_rest), model space, in place.
//   gait.json  { "nb": 18, "clips": [{ "name", "row", "len", "stride", "speed" }] }: `row` the clip's first frame,
//              `len` its frames (30 a second at `speed` m/s), `stride` the metres one cycle travels.
// It fails (exit 1, nothing written) when a clip does not loop, slides a planted foot, over-reaches a leg, bends a
// knee backwards, is not the same on both sides or holds a NaN. Look at the result with tools/npc/gait_sheet.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SPIDERBENCH = path.join(ROOT, 'tools/spiderbench');   // the spiderbench files the tools read (its README)
export const FPS = 30;
const TAU = Math.PI * 2;

export function args() {
  return Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, ...v] = a.slice(2).split('=');
    return [k, v.length ? v.join('=') : '1'];
  }));
}

// ---- the rig, from spiderbench's people.json (the pedestrians' own skeleton: every rest orientation is identity)

/** The 18 bones, the old clips and a reader for the old clips' matrices. */
export function loadRig(sb = SPIDERBENCH) {
  const dir = path.join(sb, 'public/assets/city/npc');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'people.json'), 'utf8'));
  const bin = fs.readFileSync(path.join(dir, 'people.bin'));
  const nb = meta.nb;
  const anim = new Float32Array(meta.frames * nb * 12);
  for (let i = 0; i < anim.length; i++) anim[i] = bin.readFloatLE(meta.anim + i * 4);
  const index = Object.fromEntries(meta.bones.map((b, i) => [b.name, i]));
  return {
    bones: meta.bones, nb, index, clips: meta.clips,
    /** Frame `f` of the old clip `name`: nb x 12 floats. */
    old: (name, f) => { const c = meta.clips[name]; return anim.subarray((c.row + f) * nb * 12, (c.row + f + 1) * nb * 12); },
  };
}

/** The foot the models have, at rest, relative to the ankle bone: the sole is on y = 0. */
export function footPoints(rig) {
  const h = rig.bones[rig.index.footL].head[1];
  return { ankleH: h, heel: [0, -h, -0.055], ball: [0, -0.07, 0.115], toe: [0, -h, 0.19] };
}

/** A 3 x 4 row matrix applied to a point. */
export function xf(m, o, p) {
  return [m[o] * p[0] + m[o + 1] * p[1] + m[o + 2] * p[2] + m[o + 3], m[o + 4] * p[0] + m[o + 5] * p[1] + m[o + 6] * p[2] + m[o + 7],
    m[o + 8] * p[0] + m[o + 9] * p[1] + m[o + 10] * p[2] + m[o + 11]];
}

// ---- the clips
//
// Each clip is his gait at one speed, sampled over one cycle. What is changed from Spider-Man's numbers is all in
// this table and is applied to his gait object after his advance() and before his build():
//
//   v, hz    the speed walked and the cadence wanted (cycles a second; the frame count is the nearest even number
//            of frames at 30 a second, and the cadence becomes exactly 30 / frames). His table holds the cadence
//            near 0.95 to 1 Hz from 0 to 1.7 m/s and lets the stance grow, which over-reaches these legs (0.83 m hip
//            to ankle) from about 1.3 m/s; people raise their cadence with speed.
//   like     the speed whose row of his table gives the shape. His rows are idle 0, walk 1.7, jog 4.5, run 8.5 and
//            sprint 15 m/s, a superhero's: a person's jog at 2.9 m/s takes his jog row, a person's run at 4.8 a
//            point between his jog and run.
//   mul, set his parameters scaled, or replaced.
//     wid     his feet land 10 cm either side of the line (a hero's stance); people's land 5 to 7 cm either side.
//     roll    negative: his pelvis rolls down on the side of the standing leg and takes the chest and head over the
//             standing foot (a swagger; the head swayed 8 cm). A person's pelvis drops on the side of the swinging
//             leg, and with the sign turned his own spine and chest terms keep the upper body over the middle.
//     toeOff  how far the heel has risen when the foot leaves. These feet are one rigid piece turning about the toe
//             tip, which lifts the ankle nearly twice as far for the same angle as his foot turning about the ball,
//             so a walk uses 0.85 of his; a jog and a run use more of it, to reach the ground behind them.
//     pYaw, cYaw, lean, lift, kick, arm, abd, bob   toned where a person does less than Spider-Man (or, for the
//             arms at a walk, a little more: his swing at 1.3 m/s is 12 degrees each way), clip by clip below.
//   pace     see shape(): the speed his build() times the heel's rise by, held at 2 m/s for the jog and the run.
//   early    see poseAt(): metres of rise added a quarter of a bob ahead of his.
//   sway     metres of side-to-side added to his (his is a fixed 2.2 cm in build(), not a parameter).
//   elbows   see poseAt(): how much the forearm folds on the forward swing and opens on the back swing.
//   reach    how near straight the legs may come, ahead of and behind the hips, as a fraction of their length.
//            `drop` (his) and the body's `lead` over the feet are not in the table: fitHips() solves them.
//   steady, hold, phone   the head held level for a head load, the right hand on the load, spiderbench's walkPhone
//            clip laid over the arms, neck and head.
const WALK = { wid: 0.65, pYaw: 0.8, roll: -1, toeOff: 0.85, arm: 1.25 };
// the same walk under a head load: short even steps, the hips level (0.3 of his bob, so the knees stay soft), no
// lean, the chest hardly turning, less sway, the arms swinging a little. Self-chosen speed with a heavy head load 0.83
// to 0.88 m/s (Lloyd et al. 2010), in shorter, quicker steps than at the same speed without (Charteris et al. 1986):
// 112 steps a minute, 0.53 m steps
const CARRY = { v: 1.0, hz: 0.94, mul: { ...WALK, wid: 0.6, bob: 0.3, pYaw: 0.7, cYaw: 0.3, arm: 0.5 }, set: { lean: 0.008 }, sway: -0.005, steady: 1,
  elbows: 1.0, reach: [0.985, 0.98] };
export const CLIPS = [
  // an ordinary walk, a man's: 106 steps a minute, 0.77 m steps at 1.36 m/s. Measured: 1.36 m/s for men of 20 to 29
  // (Bohannon & Andrews 2011), 103 to 111 steps a minute in steps of 0.74 to 0.80 m (Mobbs et al. 2025). (It was 120
  // steps of 0.65 m at 1.3 m/s: quick and short, the steps of someone shorter)
  { name: 'walk', v: 1.36, hz: 0.9, mul: { ...WALK }, early: 0.006, elbows: 1.2, reach: [0.995, 0.992] },
  // a woman's: the feet nearer the line, the pelvis rolling and swaying a little more, the arms held closer in. 112
  // steps a minute, 0.67 m steps at 1.26 m/s (measured: 110 to 119 steps of 0.58 to 0.71 m)
  { name: 'walkF', v: 1.26, hz: 0.95, mul: { ...WALK, wid: 0.5, roll: -1.5, abd: 0.75, arm: 1.1, cYaw: 0.9 }, sway: 0.006, early: 0.006, elbows: 1.2,
    reach: [0.995, 0.992] },
  { ...CARRY, name: 'walkCarry' },
  // in a hurry: 129 steps a minute, 0.79 m steps, more arm (cadence and step length both rise with speed: Fukuchi et
  // al. 2019. Longer steps than these sank the hips under the floor below)
  { name: 'walkBrisk', v: 1.7, hz: 1.07, mul: { ...WALK, arm: 1.35 }, early: 0.006, elbows: 1.3, reach: [0.995, 0.993] },
  // no hurry at all: 100 steps a minute, 0.67 m steps at 1.12 m/s, less arm, less turn in the hips
  { name: 'walkStroll', v: 1.12, hz: 0.82, mul: { ...WALK, wid: 0.7, arm: 1.1, pYaw: 0.7 }, early: 0.005, elbows: 1.0, reach: [0.995, 0.992] },
  // an old person: short steps on a wider base, both feet down for longer (duty 0.66), the feet barely lifted or
  // rolled, the knees kept bent (reach), the back stooped (his `lean` bends spine and chest and lifts the head back
  // level), hardly any arm
  // (the frailest third of men past seventy: 0.74 m/s; 95 steps a minute, 0.46 m steps)
  { name: 'walkOld', v: 0.72, hz: 0.8, mul: { wid: 0.9, roll: -1, toeOff: 0.75, heel: 0.5, lift: 0.75, pYaw: 0.6, cYaw: 0.6, arm: 0.4, bob: 0.7 },
    set: { duty: 0.66, lean: 0.2 }, elbows: 0.6, reach: [0.98, 0.975] },
  // looking at a phone: slow; the arms, hands, neck and head are spiderbench's own walkPhone clip
  { name: 'walkPhone', v: 1.0, hz: 0.88, mul: { ...WALK, wid: 0.7, pYaw: 0.7, cYaw: 0.5 }, early: 0.005, reach: [0.995, 0.992],
    phone: 1, oneSided: ['upperArm', 'forearm', 'hand', 'neck', 'head'] },
  // the head load with the right hand up on its rim
  { ...CARRY, name: 'walkLoad', hold: 1, oneSided: ['upperArm', 'forearm', 'hand'] },
  // an easy jog: his jog row at a person's speed, 164 steps a minute, the knees and heels lifted less, less lean and
  // arm, the elbows held at 80 degrees
  { name: 'jog', v: 2.9, like: 4.5, hz: 1.37, pace: 2, mul: { wid: 0.7, roll: -1, lift: 0.6, kick: 0.75, lean: 0.6, arm: 0.75, cYaw: 0.8, bob: 0.85, toeOff: 1.2 },
    set: { elbow: 1.4 }, elbows: 0.35, reach: [0.985, 0.99] },
  // a run: between his jog and run rows, 180 steps a minute, each foot down for 0.18 s (duty 0.27; his 0.35 is a
  // stance of 1.1 m, more than these legs span)
  { name: 'run', v: 4.8, like: 6.0, hz: 1.5, pace: 2, mul: { wid: 0.7, roll: -1, lift: 0.8, kick: 0.85, arm: 0.95, cYaw: 0.8, bob: 0.8, toeOff: 1.2 },
    set: { duty: 0.27, elbow: 1.5 }, elbows: 0.35, reach: [0.985, 0.992] },
];

// the palm on the load: beside a basin whose rim is 0.25 m from the head's axis at 1.78 m (the model is 1.74 m)
const LOAD_HAND = [-0.2, 1.8, 0.02];
const PALM = 0.08;                                                // the palm's middle, from the wrist along the hand

// ---- his modules, and one copy of three

async function loadHis(sb) {
  const pkg = JSON.parse(fs.readFileSync(path.join(sb, 'node_modules/three/package.json'), 'utf8'));
  const entry = pkg.exports?.['.']?.import ?? pkg.module;
  // the file his `import * as THREE from 'three'` resolves to, so there is one THREE
  const THREE = await import(pathToFileURL(path.join(sb, 'node_modules/three', entry)).href);
  const at = (f) => import(pathToFileURL(path.join(sb, 'src/player/anim', f)).href);
  const [gait, builder, rigdata, skeleton] = await Promise.all([at('gait.js'), at('builder.js'), at('rigdata.js'), at('skeleton.js')]);
  if (!(builder.X instanceof THREE.Vector3)) throw new Error('spiderbench loaded a second copy of three');
  return { THREE, ...gait, ...builder, ...rigdata, ...skeleton };
}

// our bone names -> the names his code looks up
const HIS = { thighL: 'upperLegL', shinL: 'lowerLegL', thighR: 'upperLegR', shinR: 'lowerLegR', forearmL: 'lowerArmL', forearmR: 'lowerArmR' };

/**
 * The baker: his Skel, RigData, PoseBuilder and Gait on the pedestrians' rig.
 * `pivot` is where the foot turns when the heel rises: 'tip' (the toe tip, on the ground) or 'ball'.
 */
export async function makeBaker(sb = SPIDERBENCH, { pivot = 'tip', prop = 'his' } = {}) {
  const his = await loadHis(sb);
  const { THREE, Skel, Pose, PoseBuilder, RigData, Gait, gaitParams } = his;
  const rig = loadRig(sb);
  const foot = footPoints(rig);
  const nb = rig.nb;

  // a THREE.Bone tree under his names. `prop` rides on the right hand and is written from it, so it is left out.
  const root = new THREE.Object3D();
  const made = [];
  rig.bones.forEach((b, i) => {
    if (b.name === 'prop') return;
    const o = new THREE.Bone();
    o.name = HIS[b.name] ?? b.name;
    const p = b.parent < 0 ? [0, 0, 0] : rig.bones[b.parent].head;
    o.position.set(b.head[0] - p[0], b.head[1] - p[1], b.head[2] - p[2]);
    (b.parent < 0 ? root : made[b.parent]).add(o);
    made[i] = o;
  });
  // His foot code measures the foot's rest direction from the foot's child (a toe bone) and, with none, takes it as
  // level: on a rig without toes that pitches every foot down by the slope from ankle to ball. The rig has no toe
  // bone, so the tree gets two helpers that are never written out. They stand at the point the foot turns about when
  // the heel rises, which is what RigData reads as `ballOff`. A model with a toe joint turns about the ball and its
  // toes stay flat; these feet are one rigid piece, and turning one about the ball drives the toe tip into the ground
  // (0.075 m x sin(pitch): 4 cm at a walker's toe-off), so by default it turns about the toe tip.
  const turn = pivot === 'ball' ? foot.ball : foot.toe;
  for (const S of ['L', 'R']) {
    const t = new THREE.Bone();
    t.name = 'toe' + S;
    t.position.set(turn[0], turn[1], turn[2]);
    made[rig.index['foot' + S]].add(t);
  }
  const logical = {};
  root.traverse((o) => { if (o.isBone) logical[o.name] = o; });
  const skel = new Skel(root, logical);
  const rd = new RigData(skel);
  rd.heelOff.set(foot.heel[0], foot.heel[1], foot.heel[2]);     // his default is 6 cm behind the ankle
  const b = new PoseBuilder(skel);
  const gait = new Gait(rd);
  const pose = new Pose(skel.N);
  const legLen = rd.legLen;

  // his IK returns how far the target is as a fraction of the limb; his build() drops it, so it is caught here
  const reach = { L: 0, R: 0, dz: { L: 0, R: 0 } };
  const ik = b.ik;
  b.ik = function (kind, S, target, ...rest) {
    if (kind === 'leg') reach.dz[S] = target.z - this.pos('upperLeg' + S).z;
    const r = ik.call(this, kind, S, target, ...rest);
    if (kind === 'leg') reach[S] = r;
    return r;
  };

  // the old clips' scale per bone (the head is drawn 6 % larger, about its joint) and whether the phone shows
  const scaleOf = (m, o) => Math.cbrt(Math.abs(m[o] * (m[o + 5] * m[o + 10] - m[o + 6] * m[o + 9]) - m[o + 1] * (m[o + 4] * m[o + 10] - m[o + 6] * m[o + 8])
    + m[o + 2] * (m[o + 4] * m[o + 9] - m[o + 5] * m[o + 8])));
  const oldWalk = rig.old('walk', 0);
  const scale = rig.bones.map((_, i) => (i === rig.index.prop ? 1 : Math.round(scaleOf(oldWalk, i * 12) * 1e4) / 1e4));

  // ---- spiderbench's walkPhone, as local rotations by phase
  const phoneBones = ['upperArmL', 'forearmL', 'handL', 'upperArmR', 'forearmR', 'handR', 'neck', 'head'];
  const phoneClip = rig.clips.walkPhone;
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const quatOf = (m, o) => {
    _m.set(m[o], m[o + 1], m[o + 2], 0, m[o + 4], m[o + 5], m[o + 6], 0, m[o + 8], m[o + 9], m[o + 10], 0, 0, 0, 0, 1);
    const q = new THREE.Quaternion();
    _m.decompose(_p, q, _s);
    return q;
  };
  const phoneLocal = [];                                         // [frame][bone] -> local quaternion
  for (let f = 0; f < phoneClip.len; f++) {
    const m = rig.old('walkPhone', f);
    phoneLocal.push(phoneBones.map((n) => {
      const i = rig.index[n];
      return quatOf(m, rig.bones[i].parent * 12).invert().multiply(quatOf(m, i * 12));
    }));
  }
  const phoneZ = [];                                             // left ankle ahead of the right, per frame of his clip
  for (let f = 0; f < phoneClip.len; f++) {
    const m = rig.old('walkPhone', f);
    phoneZ.push(xf(m, rig.index.footL * 12, rig.bones[rig.index.footL].head)[2] - xf(m, rig.index.footR * 12, rig.bones[rig.index.footR].head)[2]);
  }
  let phoneShift = 0;                                            // his clip's phase when ours is 0 (set by fitPhone)
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();

  // ---- one pose

  /** His parameters for this clip: called after his advance(), before his build(). */
  function shape(c) {
    const p = gait.prm;
    if (c.like !== undefined) { gaitParams(c.like, p); p.v = c.v; }
    for (const k in c.mul) p[k] *= c.mul[k];
    for (const k in c.set) p[k] = c.set[k];
    p.drop = c.drop;
    p.freq = FPS / c.n;
    // duty and cadence changed, so the stance length and the frequency are derived again as his advance() does
    gait.f = p.freq;
    gait.L = c.v * p.duty / p.freq;
    // `pace` is the speed his build() times the heel's rise by and scales effort with (the pelvis tipping forward, the
    // chest heaving, the forearms driving), which is tuned for 8.5 m/s. Past 2 m/s it starts the heel's rise sooner
    // and has the foot fully on its toe at 0.83 of the stance by 4.8 m/s; on these rigid feet that folds the knee
    // just before push-off. Holding it at 2 m/s keeps the heel coming up to the end of the stance.
    if (c.pace !== undefined) gait.vEff = c.pace;
    if (gait.L > gait.maxStance) throw new Error(`${c.name}: stance ${gait.L.toFixed(3)} m is past his limit ${gait.maxStance.toFixed(3)} m`);
  }

  /** The pose of clip `c` at phase `ph` (0 = the left foot touches down), left in the builder. */
  function poseAt(c, ph) {
    pose.copy(skel.rest);
    b.begin(pose);
    gait.phase = ph;
    gait.advance(0, c.v);
    shape(c);
    // The base pose his build() starts from and adds to: the body carried ahead of the feet, a clip's extra sway, and
    // `early` metres of rise a quarter of a bob ahead of his. His bob is highest at the middle of the stance and lowest
    // in the middle of both feet being down; adding this moves both a little earlier (0.02 of a cycle at a walk), so
    // the hips are already rising as the weight comes onto the landing leg, as a body vaulting over a leg does, and
    // that knee gives 27 degrees instead of 34.
    b.moveHips((c.sway ?? 0) * Math.sin(TAU * ph), -(c.early ?? 0) * Math.sin(TAU * 2 * (ph - gait.prm.duty / 2)), c.lead);
    gait.build(b);
    if (c.elbows) {
      // His build bends the elbow more on the forward swing and less on the back swing, but scales that by speed over
      // 8.5 m/s, which at a walk is nothing: the arm swings as one stiff piece. The same motion at a person's speeds:
      // the forearm folds as the upper arm comes forward and opens as it goes back, about the elbow's own hinge.
      for (const S of ['L', 'R']) {
        const sh = b.pos('upperArm' + S), el = b.pos('lowerArm' + S), wr = b.pos('hand' + S);
        const u = el.clone().sub(sh).normalize(), l = wr.clone().sub(el).normalize();
        const swing = Math.atan2(u.z, -u.y) + gait.prm.lean * 0.6;     // ahead of (+) or behind (-) where his arm hangs
        const bend = Math.acos(Math.min(1, Math.max(-1, u.dot(l))));
        b.rot('lowerArm' + S, new THREE.Vector3().crossVectors(u, l).normalize(), Math.max(0.1, bend + c.elbows * swing) - bend);
      }
    }
    if (c.steady) {
      // a head load: whatever turn, tilt and nod the gait leaves in the chest is taken out again at the neck and the
      // head, so the head stays upright and faces the way it walks
      b.setCQ('neck', _q.identity().slerp(b.cq('chest', _q2), 0.5).clone());
      b.setCQ('head', _q.identity().clone());
    } else {
      // His neck and head lines are there to keep the head still, and for lean and turn they do; for roll they pass
      // the pelvis's roll on in full (hips -r, spine +0.5 r, chest +0.3 r, neck -0.5 r, head -0.3 r: -r at the head),
      // so the head tips from side to side with every step. The roll is taken out: half the chest's at the neck, none
      // at the head. Nod and turn are his.
      const roll = _e.setFromQuaternion(b.cq('chest', _q2), 'YXZ').z;
      _e.setFromQuaternion(b.cq('neck', _q2), 'YXZ'); _e.z = roll * 0.5; b.setCQ('neck', new THREE.Quaternion().setFromEuler(_e));
      _e.setFromQuaternion(b.cq('head', _q2), 'YXZ'); _e.z = 0; b.setCQ('head', new THREE.Quaternion().setFromEuler(_e));
    }
    if (c.hold) {
      // the right hand on the rim: the point rides with the head, the elbow is out to the side and a little forward,
      // and it is the palm that goes there (the hand carries on along the forearm, so the wrist stops short of it)
      const hr = rig.bones[rig.index.head].head;
      const t = new THREE.Vector3(LOAD_HAND[0] - hr[0], LOAD_HAND[1] - hr[1], LOAD_HAND[2] - hr[2]).applyQuaternion(b.cq('head')).add(b.pos('head'));
      const sh = b.pos('upperArmR'), pole = new THREE.Vector3(sh.x - 0.6, sh.y - 0.05, sh.z + 0.22), w = t.clone();
      for (let k = 0; k < 4; k++) {
        b.ik('arm', 'R', w, pole, 1);
        w.copy(t).addScaledVector(b.pos('handR').sub(b.pos('lowerArmR')).normalize(), -PALM);
      }
      b.ik('arm', 'R', w, pole, 1);
    }
    if (c.phone) {
      const u = ((ph * phoneClip.len + phoneShift) % phoneClip.len + phoneClip.len) % phoneClip.len;
      const f0 = Math.floor(u) % phoneClip.len, f1 = (f0 + 1) % phoneClip.len, t = u - Math.floor(u);
      phoneBones.forEach((n, k) => {
        _q.copy(phoneLocal[f0][k]).slerp(phoneLocal[f1][k], t);
        pose.setQ(skel.idx(HIS[n] ?? n), _q);
      });
      b.dirty = true;
    }
    b.fk();
  }

  /** The worst reach of the legs over a cycle: ahead of the hip, behind it, and near under it. */
  function reachOf(c) {
    const out = { front: 0, back: 0, mid: 0, max: 0 };
    const M = c.n * 2;
    for (let i = 0; i < M; i++) {
      poseAt(c, i / M);
      for (const S of ['L', 'R']) {
        const k = reach.dz[S] > 0.12 ? 'front' : reach.dz[S] < -0.12 ? 'back' : 'mid';
        if (reach[S] > out[k]) out[k] = reach[S];
        if (reach[S] > out.max) out.max = reach[S];
      }
    }
    return out;
  }

  /**
   * "Keep hips reachable: the stance leg must be able to reach its foot" (his comment in build()). The body's lead
   * over the feet is set so the leg ahead and the leg behind are equally near their limits, and the hips are then
   * sunk (his `drop`) just far enough that neither passes it.
   */
  function fitHips(c) {
    const [rf, rb] = c.reach;
    const worst = (s) => Math.max(s.front / rf, s.back / rb, s.mid / rf);
    const balance = () => {
      let lo = -0.1, hi = 0.5;
      for (let k = 0; k < 18; k++) {
        c.lead = (lo + hi) / 2;
        const s = reachOf(c);
        if (s.front / rf > s.back / rb) lo = c.lead; else hi = c.lead;
      }
      return reachOf(c);
    };
    let lo = -0.03, hi = 0.3;
    for (let k = 0; k < 16; k++) {
      c.drop = (lo + hi) / 2;
      if (worst(balance()) > 1) lo = c.drop; else hi = c.drop;
    }
    c.drop = Math.ceil(hi * 1000) / 1000;                        // to the millimetre, on the safe side
    balance();
    c.lead = Math.round(c.lead * 1000) / 1000;
  }

  /** Lines spiderbench's walkPhone up with this clip's legs: the shift that best matches left-foot-ahead. */
  function fitPhone(c) {
    const mine = [];
    const M = phoneClip.len * 4;
    for (let i = 0; i < M; i++) {
      poseAt({ ...c, phone: 0 }, i / M);
      mine.push(b.pos('footL').z - b.pos('footR').z);
    }
    const his = (u) => { const f = Math.floor(u), t = u - f, n = phoneClip.len; return phoneZ[((f % n) + n) % n] * (1 - t) + phoneZ[(((f + 1) % n) + n) % n] * t; };
    let best = -Infinity;
    for (let s = 0; s < M; s++) {
      let dot = 0;
      for (let i = 0; i < M; i++) dot += mine[i] * his((i + s) / 4);
      if (dot > best) { best = dot; phoneShift = s / 4; }
    }
    return phoneShift;
  }

  /** Bakes a clip: its matrices, and for every frame what his foot plan said and how far each leg reached. */
  function bake(c) {
    c.n = Math.min(48, Math.max(16, 2 * Math.round(FPS / c.hz / 2)));
    c.lead = 0; c.drop = 0;
    fitHips(c);
    if (c.phone) fitPhone(c);
    const n = c.n, data = new Float32Array(n * nb * 12), frames = [];
    const q = new THREE.Quaternion(), p = new THREE.Vector3(), e = new THREE.Matrix4().elements;
    let prm = null;
    for (let f = 0; f < n; f++) {
      poseAt(c, f / n);
      if (f === 0) prm = { ...gait.prm, L: gait.L };
      frames.push({
        L: { pitch: gait.feet.L.pitch, plant: gait.feet.L.plant, reach: reach.L },
        R: { pitch: gait.feet.R.pitch, plant: gait.feet.R.plant, reach: reach.R },
      });
      for (let i = 0; i < nb; i++) {
        const o = (f * nb + i) * 12, isProp = i === rig.index.prop;
        const src = isProp ? rig.index.handR : i, h = rig.bones[i].head;
        const k = skel.idx(HIS[rig.bones[src].name] ?? rig.bones[src].name);
        skel.cQ(k, q); skel.cP(k, p);
        // the old clips keep the phone folded into the wrist (a zero matrix at the hand) except where one is held
        const s = isProp ? (prop === 'hand' || c.phone ? 1 : 0) : scale[i];
        new THREE.Matrix4().makeRotationFromQuaternion(q).toArray(e);    // column-major
        for (let r = 0; r < 3; r++) {
          const a = e[r] * s, bb = e[4 + r] * s, cc = e[8 + r] * s;
          data[o + r * 4] = a; data[o + r * 4 + 1] = bb; data[o + r * 4 + 2] = cc;
          // every rest orientation is identity, so World_posed x inverse(World_rest) = [sR | p - sR rest]; the lead
          // the base pose carried comes off again, which leaves the hips over the origin and the feet trailing
          data[o + r * 4 + 3] = p.getComponent(r) - (a * h[0] + bb * h[1] + cc * h[2]) - (r === 2 ? c.lead : 0);
        }
      }
    }
    return { name: c.name, clip: c, n, speed: c.v, stride: c.v * n / FPS, data, frames, prm, lead: c.lead, drop: c.drop, phoneShift: c.phone ? phoneShift : undefined };
  }

  return { his, rig, foot, skel, rd, legLen, pivot, turn, scale, bake };
}

// ---- the checks, on the baked matrices

const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Runs every check on a baked clip. Returns the numbers and the list of failures. */
export function check(baked, baker) {
  const { rig, foot, turn, legLen } = baker;
  const { n, data, frames, stride, clip } = baked;
  const nb = rig.nb, I = rig.index, fail = [];
  const M = (f) => ((f % n) + n) % n * nb * 12;
  const joint = (f, name) => xf(data, M(f) + I[name] * 12, rig.bones[I[name]].head);
  const point = (f, name, off) => xf(data, M(f) + I[name] * 12, add3(rig.bones[I[name]].head, off));
  const out = { name: baked.name };

  // 5. nothing is NaN
  for (let i = 0; i < data.length; i++) if (!Number.isFinite(data[i])) { fail.push(`not a number at float ${i}`); break; }

  // 1. the loop: the step from the last frame to the first is no larger than the steps between neighbours
  const step = (a, b) => { let d = 0; for (let i = 0; i < nb * 12; i++) d = Math.max(d, Math.abs(data[M(a) + i] - data[M(b) + i])); return d; };
  let inner = 0;
  for (let f = 0; f + 1 < n; f++) inner = Math.max(inner, step(f, f + 1));
  out.loop = step(n - 1, 0) / inner;
  if (!(out.loop <= 1.02)) fail.push(`loop: the wrap moves ${out.loop.toFixed(2)} times the largest step inside the clip`);

  // 2. no foot slide. While his plan has a foot planted, the point it stands on (the heel while the toe is up, the
  //    turning point once the heel is up, either while flat) goes back by stride / n a frame and stays on the ground.
  const per = stride / n;
  out.slide = 0; out.ground = 0; out.side = 0; out.planted = 0;
  for (const S of ['L', 'R']) {
    const ref = (f, up) => {                                     // the planted point, moved to where the flat ankle would be
      const off = up ? foot.heel : turn;
      const p = point(f, 'foot' + S, off);
      return { x: p[0], y: p[1] - (off[1] + foot.ankleH), z: p[2] - off[2] };
    };
    for (let f = 0; f < n; f++) {
      if (frames[f][S].plant !== 1) continue;
      out.planted++;
      const pf = frames[f][S].pitch;
      out.ground = Math.max(out.ground, Math.abs(ref(f, pf >= 0).y));
      const g = (f + 1) % n, pg = frames[g][S].pitch;
      if (frames[g][S].plant !== 1) continue;
      // the same point in both frames where it is down in both: the heel until the foot is flat, the turning point after
      const a = ref(f, pf > 0 || (pf === 0 && pg > 0)), c = ref(g, pg > 0 || (pg === 0 && pf > 0));
      out.slide = Math.max(out.slide, Math.abs((c.z - a.z) + per) / per);
      out.side = Math.max(out.side, Math.abs(c.x - a.x));
    }
  }
  if (!(out.slide <= 0.05)) fail.push(`foot slide: a planted foot is ${(out.slide * 100).toFixed(1)} % off the clip's speed`);
  if (!(out.ground <= 0.01)) fail.push(`ground: a planted foot's contact is ${(out.ground * 1000).toFixed(1)} mm off the ground`);
  if (!(out.side <= 0.05 * per)) fail.push(`foot slide: a planted foot moves ${(out.side * 1000).toFixed(1)} mm sideways in a frame`);
  // and no part of a rigid sole under the ground at any time. (With --toe-pivot=ball the toe tip does go under, which
  // is right only for a foot whose toes bend; it is told, and the heel alone is held to the ground.)
  out.sunk = 0; out.toeSunk = 0;
  for (let f = 0; f < n; f++) for (const S of ['L', 'R']) {
    out.sunk = Math.min(out.sunk, point(f, 'foot' + S, foot.heel)[1]);
    out.toeSunk = Math.min(out.toeSunk, point(f, 'foot' + S, foot.toe)[1]);
  }
  if (baker.pivot !== 'ball') out.sunk = Math.min(out.sunk, out.toeSunk);
  if (out.sunk < -0.01) fail.push(`a sole is ${(-out.sunk * 1000).toFixed(1)} mm under the ground`);

  // 3. knees bend forward only, no leg over-reaches, the hips are at a person's height
  out.reach = 0; out.kneeMin = Infinity; out.kneeMax = -Infinity;
  for (let f = 0; f < n; f++) {
    const hips = M(f) + I.hips * 12, fwd = [data[hips + 2], data[hips + 6], data[hips + 10]];    // the pelvis's forward
    for (const S of ['L', 'R']) {
      out.reach = Math.max(out.reach, frames[f][S].reach);
      const h = joint(f, 'thigh' + S), k = joint(f, 'shin' + S), a = joint(f, 'foot' + S);
      const u = sub3(k, h), l = sub3(a, k), d = sub3(a, h);
      const t = (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
      const off = sub3(u, [d[0] * t, d[1] * t, d[2] * t]);       // the knee, off the line from hip to ankle
      const ahead = off[0] * fwd[0] + off[1] * fwd[1] + off[2] * fwd[2];
      const bend = Math.acos(Math.min(1, (u[0] * l[0] + u[1] * l[1] + u[2] * l[2]) / (len3(u) * len3(l)))) * Math.sign(ahead) * 180 / Math.PI;
      out.kneeMin = Math.min(out.kneeMin, bend); out.kneeMax = Math.max(out.kneeMax, bend);
      const err = len3(d) / legLen - Math.min(frames[f][S].reach, 0.9995);
      if (Math.abs(err) > 2e-3) fail.push(`frame ${f} ${S}: the leg is ${(len3(d) / legLen).toFixed(4)} long, his IK said ${frames[f][S].reach.toFixed(4)}`);
    }
  }
  if (!(out.reach < 1)) fail.push(`a leg over-reaches: ${out.reach.toFixed(4)} of its length`);
  if (!(out.kneeMin > 0)) fail.push(`a knee bends backwards (${out.kneeMin.toFixed(1)} degrees)`);
  const hy = [], headY = [], headX = [];
  for (let f = 0; f < n; f++) { hy.push(joint(f, 'hips')[1]); const h = point(f, 'head', [0, 0.12, 0]); headY.push(h[1]); headX.push(h[0]); }
  const rest = rig.bones[I.hips].head[1];
  out.hipsMin = Math.min(...hy); out.hipsMax = Math.max(...hy);
  out.headBob = Math.max(...headY) - Math.min(...headY); out.headSway = Math.max(...headX) - Math.min(...headX);
  const floor = clip.v > 2 ? rest - 0.17 : rest - 0.1;
  if (out.hipsMin < floor || out.hipsMax > rest + 0.03) fail.push(`hips from ${out.hipsMin.toFixed(3)} to ${out.hipsMax.toFixed(3)} m (rest ${rest.toFixed(3)})`);

  // 4. left and right: frame f mirrored in x is frame f + n / 2 with the sides swapped
  out.mirror = 0;
  const skip = clip.oneSided ?? [];
  rig.bones.forEach((b, i) => {
    if (b.name === 'prop' || skip.some((s) => b.name.startsWith(s))) return;    // the phone is in one hand only
    const j = I[b.name.replace(/L$/, '#').replace(/R$/, 'L').replace(/#$/, 'R')] ?? i;
    for (let f = 0; f < n; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const sign = ((r === 0) !== (c === 0)) ? -1 : 1;           // S M S, S = diag(-1, 1, 1), the translation's x flips too
      const flip = c === 3 ? (r === 0 ? -1 : 1) : sign;
      out.mirror = Math.max(out.mirror, Math.abs(data[M(f) + i * 12 + r * 4 + c] - flip * data[M(f + n / 2) + j * 12 + r * 4 + c]));
    }
  });
  if (!(out.mirror <= 2e-4)) fail.push(`left and right differ by ${out.mirror.toExponential(1)}`);

  // told, not failed on: how near the hands pass the body (the hips are 0.15 m half-wide, the chest 0.17)
  out.hand = Infinity; out.elbow = Infinity;
  for (let f = 0; f < n; f++) {
    const hips = joint(f, 'hips'), chest = joint(f, 'chest');
    for (const S of ['L', 'R']) {
      if (skip.includes('hand') && S === 'R') continue;
      if (clip.phone) continue;
      const w = joint(f, 'hand' + S), e = joint(f, 'forearm' + S);
      if (Math.abs(w[2] - hips[2]) < 0.14 && w[1] < chest[1]) out.hand = Math.min(out.hand, Math.abs(w[0] - hips[0]) - 0.15);
      if (Math.abs(e[2] - chest[2]) < 0.14) out.elbow = Math.min(out.elbow, Math.abs(e[0] - chest[0]) - 0.17);
    }
  }
  return { out, fail };
}

// ---- main

async function main() {
  const a = args();
  const sb = a.spiderbench ?? SPIDERBENCH;
  const outDir = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src');
  const baker = await makeBaker(sb, { pivot: a['toe-pivot'] ?? 'tip', prop: a.prop ?? 'his' });
  const { rig, foot } = baker;

  // the convention, checked on the old walk: a bone's matrix applied to its own rest position is where its joint is
  const oldJoint = (f, nm) => xf(rig.old('walk', f), rig.index[nm] * 12, rig.bones[rig.index[nm]].head);
  let gap = 0, lo = Infinity, hi = -Infinity, zl = [Infinity, -Infinity];
  for (let f = 0; f < rig.clips.walk.len; f++) {
    rig.bones.forEach((b, i) => { if (b.parent >= 0) gap = Math.max(gap, len3(sub3(xf(rig.old('walk', f), i * 12, b.head), xf(rig.old('walk', f), b.parent * 12, b.head)))); });
    const al = oldJoint(f, 'footL');
    lo = Math.min(lo, al[1]); hi = Math.max(hi, al[1]); zl = [Math.min(zl[0], al[2]), Math.max(zl[1], al[2])];
  }
  console.log(`convention, on spiderbench's walk: joints agree between a bone and its parent to ${gap.toExponential(1)} m; left ankle y ${lo.toFixed(3)} to ${hi.toFixed(3)}, `
    + `z ${zl[0].toFixed(3)} to ${zl[1].toFixed(3)}; bone scales ${rig.bones.map((b, i) => (baker.scale[i] !== 1 ? `${b.name} ${baker.scale[i]}` : '')).filter(Boolean).join(', ') || 'all 1'}`);
  if (gap > 1e-5 || Math.abs(lo - foot.ankleH) > 2e-3) throw new Error('the old walk does not read as World_posed x inverse(World_rest) by rows');
  console.log(`rig: leg ${baker.legLen.toFixed(4)} m, ankle ${foot.ankleH.toFixed(4)} m, heel ${foot.heel[2]} m, the foot turns about its ${baker.pivot} (${baker.turn.map((x) => +x.toFixed(4)).join(', ')})\n`);

  const only = a.only ? a.only.split(',') : null;
  const baked = [], rows = [];
  let bad = 0;
  for (const c of CLIPS) {
    if (only && !only.includes(c.name)) continue;
    const k = baker.bake(c);
    const { out, fail } = check(k, baker);
    baked.push(k);
    rows.push([c.name, k.n, c.v.toFixed(2), k.stride.toFixed(4), (FPS / k.n).toFixed(3), `${(out.slide * 100).toFixed(2)} %`, `${(out.ground * 1000).toFixed(2)} mm`,
      `${(-(baker.pivot === 'ball' ? out.toeSunk : out.sunk) * 1000).toFixed(1)} mm`, out.reach.toFixed(4), `${out.kneeMin.toFixed(0)}..${out.kneeMax.toFixed(0)}`, `${out.hipsMin.toFixed(3)}..${out.hipsMax.toFixed(3)}`,
      `${(out.headBob * 1000).toFixed(0)} mm`, `${(out.headSway * 1000).toFixed(0)} mm`, out.loop.toFixed(2), out.mirror.toExponential(0),
      Number.isFinite(out.hand) ? `${(out.hand * 1000).toFixed(0)} mm` : '-', Number.isFinite(out.elbow) ? `${(out.elbow * 1000).toFixed(0)} mm` : '-',
      `${(k.lead * 1000).toFixed(0)} mm`, `${(k.drop * 1000).toFixed(0)} mm`]);
    const p = k.prm, was = baker.his.gaitParams(c.like ?? c.v);
    console.log(`${c.name}: his at ${c.like ?? c.v} m/s -> ours: ` + Object.keys(was).filter((key) => key !== 'v' && Math.abs(was[key] - p[key]) > 1e-9)
      .map((key) => `${key} ${+was[key].toFixed(4)} -> ${+p[key].toFixed(4)}`).join(', '));
    console.log(`  duty ${p.duty.toFixed(3)} stance ${p.L.toFixed(3)} m lift ${p.lift.toFixed(3)} kick ${p.kick.toFixed(3)} bob ${(p.bob * p.bobS).toFixed(4)} lean ${p.lean.toFixed(3)} `
      + `pYaw ${p.pYaw.toFixed(3)} cYaw ${p.cYaw.toFixed(3)} arm ${p.arm.toFixed(3)} elbow ${p.elbow.toFixed(2)} abd ${p.abd.toFixed(3)} wid ${p.wid.toFixed(3)} heel ${p.heel.toFixed(3)} `
      + `toeOff ${p.toeOff.toFixed(3)} roll ${p.roll.toFixed(3)}${k.phoneShift !== undefined ? `; his walkPhone starts ${k.phoneShift} frames in` : ''}`);
    for (const f of fail) { console.error(`  FAIL ${c.name}: ${f}`); bad++; }
  }
  const head = ['clip', 'frames', 'm/s', 'stride m', 'Hz', 'slide', 'ground', 'sole under', 'reach', 'knee deg', 'hips y', 'head bob', 'head sway', 'loop', 'mirror', 'hand clear', 'elbow clear', 'lead', 'drop'];
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  console.log('\n' + [head, ...rows].map((r) => r.map((x, i) => String(x).padEnd(w[i])).join('  ')).join('\n'));
  if (bad) { console.error(`\n${bad} check(s) failed: nothing written`); process.exit(1); }
  if (a.dry) { console.log('\ndry run: nothing written'); return; }

  const total = baked.reduce((s, k) => s + k.n, 0);
  const buf = Buffer.alloc(total * rig.nb * 48);
  const clips = [];
  let row = 0;
  for (const k of baked) {
    for (let i = 0; i < k.data.length; i++) buf.writeFloatLE(k.data[i], (row * rig.nb * 12 + i) * 4);
    clips.push({ name: k.name, row, len: k.n, stride: +k.stride.toFixed(4), speed: k.speed });
    row += k.n;
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'gait.bin'), buf);
  fs.writeFileSync(path.join(outDir, 'gait.json'), JSON.stringify({ nb: rig.nb, clips }) + '\n');
  console.log(`\nwrote ${path.relative(ROOT, path.join(outDir, 'gait.bin'))} (${total} frames, ${(buf.length / 1024).toFixed(0)} kB) and gait.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
