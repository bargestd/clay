// Motion capture from the free sources (tools/npc/mocap/SOURCES.md), read into the one shape tools/npc/mixamo_bake.mjs
// retargets from: each bone by Mixamo's name, where it is and how it is turned in the world, at rest and 30 times a
// second. (Kobina, 2 Dec 2026: "I want us to also look for other free ones in other places on the internet for mo cap".)
//
//   BVH   Carnegie Mellon's captures in Bruce Hahne's conversion: a T-pose in the first frame, 120 a second.
//   GLB   bare skeletons: 100STYLE (60 a second, its zero pose a T-pose), the parkour set's 15 joints (the same), and
//         Rocketbox's 3ds Max biped (30 a second, its rest as its file leaves it).
//
// What a source has no bone for is made from the ones either side of it (the parkour set's waist and neck). The parkour
// set's limbs are no more than lines: each limb's turn is the shortest one from its rest onto where it points, in the
// world, so it has no twist, and the feet have no turn at all (they follow the shins). limbsOf() makes both: the arms'
// and legs' twist from the elbow's and knee's bend, and each foot flat where it is planted, on its toe as the heel comes
// up, hanging when it is off the ground.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../gait_bake.mjs';

const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = (x = 0, y = 0, z = 0, w = 1) => new THREE.Quaternion(x, y, z, w);
const FPS = 30;
export const SRC = path.join(ROOT, 'tools/npc/mocap/src');

// ---- the readers: { names, parent, frames(t), secs, rest() }, every bone's local place and turn

function readBVH(file) {
  const tok = fs.readFileSync(file, 'utf8').split(/\s+/);
  const names = [], parent = [], off = [], chan = [], stack = [];
  let i = 0, cur = -1, nc = 0;
  while (tok[i] !== 'MOTION') {
    const t = tok[i++];
    if (t === 'ROOT' || t === 'JOINT') { names.push(tok[i++]); parent.push(cur); off.push(null); chan.push(null); }
    else if (t === 'End') { i++; names.push((names[cur] ?? '') + '_end'); parent.push(cur); off.push(null); chan.push([0, []]); }
    else if (t === '{') { stack.push(cur); cur = names.length - 1; }
    else if (t === '}') cur = stack.pop();
    else if (t === 'OFFSET') { off[cur] = V(+tok[i], +tok[i + 1], +tok[i + 2]); i += 3; }
    else if (t === 'CHANNELS') { const n = +tok[i++]; chan[cur] = [nc, tok.slice(i, i + n)]; nc += n; i += n; }
  }
  i += 2;
  const nf = +tok[i++]; i += 2;
  const dt = +tok[i++], data = new Float32Array(nf * nc);
  for (let k = 0; k < data.length; k++) data[k] = +tok[i++];
  const AX = { X: V(1, 0, 0), Y: V(0, 1, 0), Z: V(0, 0, 1) };
  const local = (f) => names.map((_, b) => {
    const p = off[b].clone(), q = Q(), [o, cs] = chan[b];
    let moved = false;
    cs.forEach((c, k) => {
      const v = data[f * nc + o + k];
      if (c.endsWith('position')) { if (!moved) { p.set(0, 0, 0); moved = true; } p['xyz'['XYZ'.indexOf(c[0])]] += v; }
      else q.multiply(Q().setFromAxisAngle(AX[c[0]], v * Math.PI / 180));
    });
    return { p, q, s: 1 };
  });
  return { names, parent, nf, dt, at: (f) => local(f) };
}

function readGLB(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString());
  const bin = b.subarray(20 + n + 8);
  const names = j.nodes.map((x) => x.name ?? ''), parent = names.map(() => -1);
  j.nodes.forEach((x, k) => (x.children ?? []).forEach((c) => { parent[c] = k; }));
  const read = (a) => {
    const acc = j.accessors[a], bv = j.bufferViews[acc.bufferView], w = { SCALAR: 1, VEC3: 3, VEC4: 4 }[acc.type];
    if (acc.componentType !== 5126) throw new Error(`${file}: component ${acc.componentType}`);
    const o = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0), st = bv.byteStride ?? w * 4, out = new Float32Array(acc.count * w);
    for (let k = 0; k < acc.count; k++) for (let c = 0; c < w; c++) out[k * w + c] = bin.readFloatLE(o + k * st + c * 4);
    return out;
  };
  const an = j.animations[0], tracks = an.channels.map((c) => ({ node: c.target.node, path: c.target.path, t: read(an.samplers[c.sampler].input), v: read(an.samplers[c.sampler].output), step: an.samplers[c.sampler].interpolation === 'STEP' }));
  const secs = Math.max(...tracks.map((t) => t.t[t.t.length - 1]));
  const rest = j.nodes.map((x) => ({ p: V(...(x.translation ?? [0, 0, 0])), q: Q(...(x.rotation ?? [0, 0, 0, 1])), s: x.scale?.[0] ?? 1 }));
  const at = (t) => {
    const l = rest.map((r) => ({ p: r.p.clone(), q: r.q.clone(), s: r.s }));
    for (const k of tracks) {
      let i = 0, hi = k.t.length - 1;
      while (hi - i > 1) { const m = (i + hi) >> 1; if (k.t[m] <= t) i = m; else hi = m; }
      const i1 = Math.min(i + 1, k.t.length - 1), u = i1 > i && !k.step ? Math.min(1, Math.max(0, (t - k.t[i]) / (k.t[i1] - k.t[i]))) : 0;
      if (k.path === 'translation') l[k.node].p.set(...[0, 1, 2].map((c) => k.v[i * 3 + c] * (1 - u) + k.v[i1 * 3 + c] * u));
      else if (k.path === 'rotation') l[k.node].q.set(...k.v.subarray(i * 4, i * 4 + 4)).slerp(Q(...k.v.subarray(i1 * 4, i1 * 4 + 4)), u);
    }
    return l;
  };
  return { names, parent, secs, rest, at };
}

/** every bone's place and turn in the world, from its local ones */
function world(r, l) {
  const out = new Array(l.length), done = (b) => {
    if (out[b]) return out[b];
    const p = r.parent[b];
    if (p < 0) return (out[b] = { p: l[b].p.clone(), q: l[b].q.clone(), s: l[b].s });
    const w = done(p);
    return (out[b] = { p: l[b].p.clone().multiplyScalar(w.s).applyQuaternion(w.q).add(w.p), q: w.q.clone().multiply(l[b].q), s: w.s * l[b].s });
  };
  l.forEach((_, b) => done(b));
  return out;
}

// ---- each source's bones by Mixamo's names

const sides = (f) => Object.fromEntries(['Left', 'Right'].flatMap((S) => Object.entries(f(S)).map(([k, v]) => [S + k, v])));
const MAPS = {
  cmu: { Hips: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Neck1', Head: 'Head',
    ...sides((S) => ({ Arm: S + 'Arm', ForeArm: S + 'ForeArm', Hand: S + 'Hand', UpLeg: S + 'UpLeg', Leg: S + 'Leg', Foot: S + 'Foot', Toe_End: S + 'ToeBase_end' })) },
  style100: { Hips: 'Hips', Spine1: 'Chest2', Spine2: 'Chest4', Neck: 'Neck', Head: 'Head',
    ...sides((S) => ({ Arm: S + 'Shoulder', ForeArm: S + 'Elbow', Hand: S + 'Wrist', UpLeg: S + 'Hip', Leg: S + 'Knee', Foot: S + 'Ankle', Toe_End: S + 'Toe_end' })) },
  rocketbox: { Hips: 'Bip01 Pelvis', Spine1: 'Bip01 Spine1', Spine2: 'Bip01 Spine2', Neck: 'Bip01 Neck', Head: 'Bip01 Head',
    ...sides((S) => ({ Arm: `Bip01 ${S[0]} UpperArm`, ForeArm: `Bip01 ${S[0]} Forearm`, Hand: `Bip01 ${S[0]} Hand`, UpLeg: `Bip01 ${S[0]} Thigh`, Leg: `Bip01 ${S[0]} Calf`, Foot: `Bip01 ${S[0]} Foot`, Toe_End: `Bip01 ${S[0]} Toe0` })) },
  parkour: { Hips: 'pelvis', Spine1: ['pelvis', 'torso'], Spine2: 'torso', Neck: ['torso', 'head'], Head: 'head',
    ...sides((S) => { const s = S.toLowerCase(); return { Arm: s + '_upper_arm', ForeArm: s + '_lower_arm', Hand: s + '_hand', UpLeg: s + '_thigh', Leg: s + '_shin', Foot: s + '_foot', Toe_End: null }; }) },
};

const unit = (v, d) => (v.lengthSq() > 1e-10 ? v.normalize() : d.clone());
const off = (v, n) => v.clone().sub(n.clone().multiplyScalar(v.dot(n)));        // what of v is square to n
/** the turn that takes the frame (a, b) (b squared to a) onto (c, d) */
function turnFrom(a, b, c, d) {
  const m = (x, y) => { const X = x.clone().normalize(), Y = unit(off(y, X), V(0, 1, 0)), Z = X.clone().cross(Y); return new THREE.Matrix4().makeBasis(X, Y, Z); };
  return Q().setFromRotationMatrix(m(c, d).multiply(m(a, b).transpose()));
}
/** the parkour set's limbs, from its joints alone (the head of this file). `sole`: the ankle's height over its sole */
function limbsOf(frames, sole) {
  const n = frames.length, mid = (xs, f, w) => { let s = 0, k = 0; for (let i = Math.max(0, f - w); i <= Math.min(n - 1, f + w); i++) { s += xs[i]; k++; } return s / k; };
  for (const S of ['Left', 'Right']) {
    const x = S === 'Left' ? 1 : -1;
    // ---- the arm: the elbow bends forward at the T-pose, the palm down
    const poles = [];
    for (const f of frames) {
      const a = f[S + 'Arm'].p, e = f[S + 'ForeArm'].p, h = f[S + 'Hand'].p, u = unit(e.clone().sub(a), V(x)), l = unit(h.clone().sub(e), u);
      // (straight: as the arm would hang from the T-pose by the shortest way, in the trunk's own frame)
      const t = f.Spine2.q, rest = V(x).applyQuaternion(t);
      const hang = V(0, 0, 1).applyQuaternion(t).applyQuaternion(Q().setFromUnitVectors(rest, u));
      const bend = off(l, u), w = Math.min(1, Math.max(0, (bend.length() - 0.2) / 0.4));
      poles.push(unit(off(hang.multiplyScalar(1 - w).add(unit(bend.clone(), hang).multiplyScalar(w)), u), V(0, 0, 1)));
    }
    frames.forEach((f, i) => {
      const p = V();
      for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) p.add(poles[k]);
      const a = f[S + 'Arm'].p, e = f[S + 'ForeArm'].p, h = f[S + 'Hand'].p, u = unit(e.clone().sub(a), V(x)), l = unit(h.clone().sub(e), u);
      const up = turnFrom(V(x), V(0, 0, 1), u, p);
      f[S + 'Arm'].q = up;
      f[S + 'ForeArm'].q = Q().setFromUnitVectors(u, l).multiply(up);
      f[S + 'Hand'].q = f[S + 'ForeArm'].q.clone();
    });
    // ---- the leg's front and the foot
    const front = frames.map((f) => {
      const h = f[S + 'UpLeg'].p, k = f[S + 'Leg'].p, a = f[S + 'Foot'].p, ax = unit(a.clone().sub(h), V(0, -1)), fwd = V(0, 0, 1).applyQuaternion(f.Hips.q);
      const bend = off(k.clone().sub(h), ax), w = Math.min(1, Math.max(0, (bend.length() - 0.04) / 0.1));
      return unit(off(fwd, ax), V(0, 0, 1)).multiplyScalar(1 - w).add(unit(bend.clone(), fwd).multiplyScalar(w));
    });
    const A = frames.map((f) => f[S + 'Foot'].p), speed = A.map((p, f) => { const q = A[Math.min(n - 1, f + 1)], o = A[Math.max(0, f - 1)]; return (q.distanceTo(o) / Math.max(1, Math.min(n - 1, f + 1) - Math.max(0, f - 1))) * FPS; });
    const slow = speed.map((_, f) => mid(speed, f, 1));
    // (how far its toe points under the horizon: 0 planted, up on the toe as the heel comes off, hanging off the shin)
    let floor = A[0].y, since = 0;
    const down = [], flat = [];
    frames.forEach((f, i) => {
      const planted = slow[i] < 0.45;
      if (planted) { floor = A[i].y; since = 0; } else since++;
      const shin = unit(A[i].clone().sub(f[S + 'Leg'].p), V(0, -1)), fr = unit(off(front[i], shin), V(0, 0, 1));
      const rise = A[i].y - floor;
      const hang = fr.clone().multiplyScalar(Math.cos(0.42)).add(shin.clone().multiplyScalar(Math.sin(0.42)));
      const hung = Math.asin(Math.max(-1, Math.min(1, -hang.y)));
      const toe = rise > 0 && rise < 0.15 && since < 9 ? Math.asin(Math.min(1, rise / 0.17)) : hung;
      down.push(planted ? 0 : toe);
      flat.push(planted ? 1 : 0);
    });
    frames.forEach((f, i) => {
      // (its heading: the leg's front over the ground; while it hangs steeply, the hips')
      const d = V();
      for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) d.add(V(front[k].x, 0, front[k].z));
      const hp = V(0, 0, 1).applyQuaternion(f.Hips.q), g = unit(d.lengthSq() > 0.3 ? d : V(hp.x, 0, hp.z), V(0, 0, 1));
      const shin = unit(A[i].clone().sub(f[S + 'Leg'].p), V(0, -1));
      // (lying back or upside down the toe follows the shin, not the ground)
      const fr = unit(off(front[i], shin), V(0, 0, 1)), hang = fr.clone().multiplyScalar(Math.cos(0.42)).add(shin.clone().multiplyScalar(Math.sin(0.42)));
      const tilted = Math.min(1, Math.max(0, (0.75 - Math.max(0, -shin.y)) / 0.35)), w = Math.min(1 - mid(flat, i, 2), tilted);
      const pitch = mid(down, i, 2), level = g.clone().multiplyScalar(Math.cos(pitch)).add(V(0, -Math.sin(pitch)));
      const toe = unit(level.multiplyScalar(1 - w).add(hang.multiplyScalar(w)), g);
      const up = unit(off(shin.clone().negate(), toe), V(0, 1));
      const q = turnFrom(V(0, 0, 1), V(0, 1, 0), toe, up);
      f[S + 'Foot'].q = q;
      f[S + 'Toe_End'] = { p: V(0, -sole, 0.19).applyQuaternion(q).add(A[i]), q: q.clone() };
    });
  }
}

const mirrorName = (n) => n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n;

/** A clip of `source` as mixamo_bake's loadMixamo gives one: { rest, frames, n }, 30 frames a second. `mirror`: left
 *  and right exchanged. Units are the source's (the bake scales by the hips' heights). */
export function load(source, name, { mirror = false } = {}) {
  const bvh = path.join(SRC, source, name + '.bvh');
  let r, restW, frames;
  if (fs.existsSync(bvh)) {
    r = readBVH(bvh);
    restW = world(r, r.at(0));
    const secs = (r.nf - 2) * r.dt;
    frames = Array.from({ length: Math.floor(secs * FPS + 1e-4) + 1 }, (_, k) => world(r, r.at(1 + Math.min(r.nf - 2, Math.round(k / FPS / r.dt)))));
  } else {
    r = readGLB(path.join(SRC, source, name + '.glb'));
    restW = world(r, r.rest);
    frames = Array.from({ length: Math.floor(r.secs * FPS + 1e-4) + 1 }, (_, k) => world(r, r.at(k / FPS)));
  }
  const ix = Object.fromEntries(r.names.map((n, i) => [n, i])), map = MAPS[source];
  const pick = (w) => {
    const o = {};
    for (const [k, m] of Object.entries(map)) {
      if (m === null) continue;
      if (Array.isArray(m)) { const a = w[ix[m[0]]], b = w[ix[m[1]]]; o[k] = { p: k === 'Neck' ? a.p.clone().lerp(b.p, 0.75) : a.p.clone().lerp(b.p, 0.5), q: a.q.clone().slerp(b.q, 0.5) }; }
      else { const a = w[ix[m]]; if (!a) throw new Error(`${source}/${name}: no bone ${m}`); o[k] = { p: a.p.clone(), q: a.q.clone() }; }
    }
    return o;
  };
  let rest = pick(restW), fr = frames.map(pick);
  // the rest stands at the origin with its soles on y = 0 (the BVH's and the GLBs' rests hang from wherever their file
  // has the hips); a source with no toe: the sole as far under the ankle as its feet stand in the clip
  const feetLow = (f) => Math.min(f.LeftFoot.p.y, f.RightFoot.p.y);
  let sole;
  if (map.LeftToe_End === null) {
    const lows = fr.map(feetLow).sort((a, b) => a - b);
    sole = lows[Math.floor(lows.length * 0.1)];
    for (const S of ['Left', 'Right']) { const f = rest[S + 'Foot']; rest[S + 'Toe_End'] = { p: V(0, -sole, 0.19).add(f.p), q: f.q.clone() }; }
    limbsOf(fr, sole);
  }
  const ankle = rest.LeftFoot.p.y, toe = rest.LeftToe_End.p.y;
  const ground = sole !== undefined ? ankle - sole : toe - (source === 'cmu' ? 0.3 : source === 'style100' ? 0.0 : 0.0);
  const shift = V(-rest.Hips.p.x, -ground, -rest.Hips.p.z);
  for (const b of Object.values(rest)) b.p.add(shift);
  if (mirror) {
    const mq = (q) => Q(q.x, -q.y, -q.z, q.w), mp = (p) => V(-p.x, p.y, p.z);
    const flip = (o) => Object.fromEntries(Object.entries(o).map(([k, b]) => [mirrorName(k), { p: mp(b.p), q: mq(b.q) }]));
    rest = flip(rest); fr = fr.map(flip);
  }
  return { rest, frames: fr, n: fr.length };
}

/** where a clip's feet stand: the lowest the ankles come (a tenth up, so a stray frame does not set it), less their
 *  height at rest: the ground in the capture, which the bake's y = 0 is laid on */
export function groundOf(mx) {
  const h = mx.rest.LeftFoot.p.y, lows = mx.frames.map((f) => Math.min(f.LeftFoot.p.y, f.RightFoot.p.y)).sort((a, b) => a - b);
  return lows[Math.floor(lows.length * 0.08)] - h;
}
