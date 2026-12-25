// Poses made by hand for the people's rig, where no capture has the motion (a front crawl, floating on the back, hands on
// a tiller): the hips' place and turn, the back's bends, and where each hand and foot is to be; the elbows and knees by
// two bones towards a pole. Out come a frame's 18 skinning matrices as the bakes write them (gait_bake.mjs).
import path from 'node:path';
import { ROOT } from './gait_bake.mjs';
import { frame, turnBetween } from './mixamo_bake.mjs';

const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180, 'YXZ'));
/** the right hand's fingers and its palm's normal at rest (clips.py PALM); the left's mirrored */
const HAND = { R: [V(-0.0656, -0.9902, 0.123), V(0.9881, -0.0816, -0.1303)], L: [V(0.0656, -0.9902, 0.123), V(-0.9881, -0.0816, -0.1303)] };

/** a closed curve through `keys` [[u, x, y, z], ...] (u 0 to 1) at `u`: cubic, its slopes by the neighbours' */
export function round(keys, u) {
  const n = keys.length;
  u -= Math.floor(u);
  let i = n - 1;
  while (i > 0 && keys[i][0] > u) i--;
  if (keys[0][0] > u) i = n - 1;
  const at = (k) => { const w = Math.floor(k / n); return { u: keys[k - w * n][0] + w, p: keys[k - w * n].slice(1) }; };
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], x = keys[0][0] > u ? u + 1 : u, t = (x - b.u) / (c.u - b.u), h = c.u - b.u;
  return b.p.map((p, k) => {
    const m0 = (c.p[k] - a.p[k]) / (c.u - a.u) * h, m1 = (d.p[k] - b.p[k]) / (d.u - b.u) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c.p[k] + (t3 - t2) * m1;
  });
}

/** `s`: { hips, turn (hips' quaternion), spine, chest, neck, head (each a quaternion on its parent), L, R: { hand, elbow
 *  (which way it points), fingers, palm (directions; left out: the hand goes on as the forearm does) }, legL, legR: {
 *  foot, knee (which way it points), toes (direction) } }, places in metres in the model's space, or, with `of: 'chest'`
 *  on a hand, on the chest's axes from its shoulder */
export function pose(rig, scales, s, data, f) {
  const I = rig.index, H = (n) => V(...rig.bones[I[n]].head), R = { hips: s.turn ?? Q() }, P = { hips: s.hips ?? H('hips') };
  const put = (c, p) => { P[c] = P[p].clone().add(H(c).sub(H(p)).applyQuaternion(R[p])); };
  for (const [c, p] of [['spine', 'hips'], ['chest', 'spine'], ['neck', 'chest'], ['head', 'neck']]) { put(c, p); R[c] = R[p].clone().multiply(s[c] ?? Q()); }
  // (two bones from `a` to `goal`, the joint between them towards `pole`; `hint`, the pole at rest)
  const two = (a, b, c, goal, pole, hint) => {
    const l1 = H(b).distanceTo(H(a)), l2 = H(c).distanceTo(H(b)), to = goal.clone().sub(P[a]), d = Math.min(Math.max(to.length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.9985), u = to.normalize();
    const w = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    P[b] = P[a].clone().addScaledVector(u, x).addScaledVector(w, h);
    P[c] = P[a].clone().addScaledVector(u, d);
    R[a] = turnBetween(frame(H(b).sub(H(a)), hint), frame(P[b].clone().sub(P[a]), w));
    R[b] = turnBetween(frame(H(c).sub(H(b)), hint), frame(P[c].clone().sub(P[b]), w));
  };
  for (const S of ['L', 'R']) {
    const a = s[S], ua = 'upperArm' + S, fa = 'forearm' + S, ha = 'hand' + S;
    put(ua, 'chest');
    const goal = a.of === 'chest' ? a.hand.clone().applyQuaternion(R.chest).add(P[ua]) : a.hand;
    two(ua, fa, ha, goal, a.of === 'chest' ? a.elbow.clone().applyQuaternion(R.chest) : a.elbow, V(0, 0, -1));
    R[ha] = R[fa].clone();
    if (a.fingers) {
      const [fr, pr] = HAND[S], turn = (v) => (a.of === 'chest' ? v.clone().applyQuaternion(R.chest) : v);
      R[ha] = turnBetween(frame(fr, pr), frame(turn(a.fingers), turn(a.palm)));
      // (half of what the hand turns about the forearm is the forearm's own: the wrist does not wring)
      const rel = R[fa].clone().invert().multiply(R[ha]), ax = H(ha).sub(H(fa)).normalize(), k = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z;
      let half = Math.atan2(k, rel.w);
      if (half > Math.PI / 2) half -= Math.PI; else if (half < -Math.PI / 2) half += Math.PI;
      R[fa].multiply(new THREE.Quaternion().setFromAxisAngle(ax, half));
    }
    const l = s['leg' + S], th = 'thigh' + S, sh = 'shin' + S, fo = 'foot' + S;
    put(th, 'hips');
    two(th, sh, fo, l.foot, l.knee, V(0, 0, 1));
    R[fo] = l.toes ? turnBetween(frame(V(0, 0, 1), V(0, 1, 0)), frame(l.toes, V(0, 1, 0).applyQuaternion(R[sh]))) : R[sh].clone();
  }
  rig.bones.forEach((b, i) => {
    const o = (f * rig.nb + i) * 12;
    if (b.name === 'prop') { data.fill(0, o, o + 12); return; }
    const m = new THREE.Matrix4().makeRotationFromQuaternion(R[b.name]).elements, sc = scales[i];
    for (let r = 0; r < 3; r++) {
      const x = m[r] * sc, y = m[4 + r] * sc, z = m[8 + r] * sc;
      data[o + r * 4] = x; data[o + r * 4 + 1] = y; data[o + r * 4 + 2] = z;
      data[o + r * 4 + 3] = P[b.name].getComponent(r) - (x * b.head[0] + y * b.head[1] + z * b.head[2]);
    }
  });
  return { P, R };
}
