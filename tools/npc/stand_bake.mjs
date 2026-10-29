// The people's standing clips (spiderbench's idles, talks, phone call and wave) with their feet on the ground. His clips
// swing the legs with the hips: as the hips sway 1.4 to 7 cm, both feet slide 3 to 28 cm over the ground, so a person
// standing still seems to float, legs swinging (wasm/accra-phys/examples/idlecheck.rs, 25 Oct 2026; the game's player
// is planted at run time by leg IK, wasm/accra-phys/src/character.rs, but the street crowd plays the clips as baked).
// And each foot stands tipped toe down by 2 to 7 degrees, its toe up to 15 mm under the ground and its heel 10 mm over.
// Re-baked here, the torso, arms and head as his:
//   - each foot held flat where it stands: the clip's mean place for its ankle, turned the way it points on average,
//     its sole on y = 0 (the rest's ankle height);
//   - the hips move as his do, lowered where a leg would not reach its foot (smoothly: a third of a second either side);
//   - the legs by two-bone IK from the hips to the held ankles, the knee bending over the toes.
// None of his standing clips lifts a foot, so a foot is held for the whole clip; a clip that lifts one fails here.
//
//   node tools/npc/stand_bake.mjs [--spiderbench=/path/to/spiderbench] [--out=public/data/v1/npc/src] [--only=idle,talk] [--dry]
//
// Writes stand.bin and stand.json beside gait.bin and gait.json, in their layout (tools/npc/gait_bake.mjs): float32, a
// frame 18 bones x 12 floats, a bone's 3 x 4 skinning matrix by rows, World_posed x inverse(World_rest), model space, in
// place. stand.json { "nb", "clips": [{ "name", "row", "len", "stride" }] }. tools/npc/pack_models.py takes these clips
// from here before spiderbench's own, and retargets them to the Sketchfab skeletons as it does every clip.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SPIDERBENCH, args, loadRig, footPoints, xf } from './gait_bake.mjs';

const THREE = await import(path.join(ROOT, 'node_modules/three/build/three.module.js'));

// the clips pack_models.py takes from spiderbench that stand in place (stride 0)
export const STAND = ['idle', 'idleShift', 'idleHip', 'idlePockets', 'idleCrossed', 'talk', 'talk2', 'listen', 'phone', 'wave'];
// how near straight a standing leg may come, as a fraction of its length (the rest's is 0.998, its knee a little bent)
const REACH = 0.997;
// frames either side the hips' lowering is eased over (it starts before a leg needs it and never falls short)
const EASE = 5;
// a foot whose ankle rises more than this over its lowest in the clip has left the ground
const LIFT = 0.02;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** an orthonormal frame with y along `dir` and x across `dir` and `hint` (as a rotation matrix), as mixamo_bake.mjs's */
function frame(dir, hint) {
  const y = dir.clone().normalize();
  let x = V().crossVectors(y, hint);
  if (x.lengthSq() < 1e-10) x = V().crossVectors(y, V(0, 0, 1));
  x.normalize();
  const z = V().crossVectors(x, y);
  return new THREE.Matrix4().makeBasis(x, y, z);
}
const turnBetween = (fromM, toM) => new THREE.Quaternion().setFromRotationMatrix(toM.clone().multiply(fromM.clone().transpose()));

// round the loop: the largest of `xs` within `h` frames, and the mean
const wrap = (i, n) => ((i % n) + n) % n;
const maxOver = (xs, h) => xs.map((_, i) => { let m = -Infinity; for (let k = -h; k <= h; k++) m = Math.max(m, xs[wrap(i + k, xs.length)]); return m; });
const meanOver = (xs, h) => xs.map((_, i) => { let s = 0; for (let k = -h; k <= h; k++) s += xs[wrap(i + k, xs.length)]; return s / (2 * h + 1); });

/** Where each foot's ankle, heel and toe tip are in frame `m` (nb x 12), and its knee's bend forward of the line from
 *  the hip to the ankle (along the way the foot points). */
function legsOf(m, rig) {
  const I = rig.index, fp = footPoints(rig), out = {};
  for (const S of ['L', 'R']) {
    const b = I['foot' + S], h = rig.bones[b].head;
    const ankle = V(...xf(m, b * 12, h)), hip = V(...xf(m, I['thigh' + S] * 12, rig.bones[I['thigh' + S]].head));
    const knee = V(...xf(m, I['shin' + S] * 12, rig.bones[I['shin' + S]].head));
    const heel = V(...xf(m, b * 12, [h[0] + fp.heel[0], h[1] + fp.heel[1], h[2] + fp.heel[2]]));
    const toe = V(...xf(m, b * 12, [h[0] + fp.toe[0], h[1] + fp.toe[1], h[2] + fp.toe[2]]));
    const fwd = V(m[b * 12 + 2], 0, m[b * 12 + 10]).normalize();
    const u = ankle.clone().sub(hip).normalize(), off = knee.clone().sub(hip);
    off.sub(u.multiplyScalar(off.dot(u)));
    out[S] = { ankle, heel, toe, hip, bend: off.dot(fwd), fwd };
  }
  return out;
}

/** One of his standing clips with its feet held. Returns the frames (n x nb x 12 floats) and what was measured. */
export function bakeStand(name, rig) {
  const c = rig.clips[name], n = c.len, nb = rig.nb, I = rig.index;
  const H = (k) => V(...rig.bones[I[k]].head);
  const his = [...Array(n)].map((_, f) => rig.old(name, f));
  const hisLegs = his.map((m) => legsOf(m, rig));
  const fail = [];
  // ---- where each foot is held: its ankle's mean place over the clip at the rest's height, turned the way it points
  const hold = {};
  for (const S of ['L', 'R']) {
    const at = V(), fwd = V();
    let lo = Infinity, hi = -Infinity;
    for (const L of hisLegs) { at.add(L[S].ankle); fwd.add(L[S].fwd); lo = Math.min(lo, L[S].ankle.y); hi = Math.max(hi, L[S].ankle.y); }
    if (hi - lo > LIFT) fail.push(`the ${S} foot leaves the ground (its ankle rises ${((hi - lo) * 1000).toFixed(0)} mm)`);
    at.divideScalar(n);
    at.y = H('foot' + S).y;
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z));
    hold[S] = { ankle: at, q, pole: V(0, 0, 1).applyQuaternion(q), l1: H('shin' + S).distanceTo(H('thigh' + S)), l2: H('foot' + S).distanceTo(H('shin' + S)) };
  }
  // ---- how far the hips come down in each frame so that both legs reach (his hips' height, less where they would not)
  let reachHis = 0;
  const need = hisLegs.map((L) => Math.max(0, ...['L', 'R'].map((S) => {
    const { ankle, l1, l2 } = hold[S], hip = L[S].hip;
    reachHis = Math.max(reachHis, hip.distanceTo(ankle) / (l1 + l2));
    const r = REACH * (l1 + l2), across = Math.hypot(ankle.x - hip.x, ankle.z - hip.z);
    return hip.y - ankle.y - Math.sqrt(Math.max(0, r * r - across * across));
  })));
  // (eased: the largest need within 2 EASE frames, averaged twice over EASE either side, is never under the need)
  const drop = meanOver(meanOver(maxOver(need, 2 * EASE), EASE), EASE).map((d, f) => Math.max(d, need[f]));
  // ---- each frame: his bones lowered with the hips, then the legs to the held feet
  const data = new Float32Array(n * nb * 12);
  const legBones = new Set(['thigh', 'shin', 'foot'].flatMap((k) => [I[k + 'L'], I[k + 'R']]));
  const put = (o, q, p, rest) => {
    const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;       // column-major
    for (let r = 0; r < 3; r++) {
      const a = e[r], b = e[4 + r], cc = e[8 + r];
      data[o + r * 4] = a; data[o + r * 4 + 1] = b; data[o + r * 4 + 2] = cc;
      data[o + r * 4 + 3] = p.getComponent(r) - (a * rest.x + b * rest.y + cc * rest.z);
    }
  };
  let reach = 0;
  for (let f = 0; f < n; f++) {
    const o = f * nb * 12;
    data.set(his[f], o);
    for (let b = 0; b < nb; b++) if (!legBones.has(b)) data[o + b * 12 + 7] -= drop[f];
    for (const S of ['L', 'R']) {
      const { ankle: target, q, pole, l1, l2 } = hold[S];
      const hip = hisLegs[f][S].hip.clone(); hip.y -= drop[f];
      const toT = target.clone().sub(hip);
      reach = Math.max(reach, toT.length() / (l1 + l2));
      const d = Math.min(Math.max(toT.length(), Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995);
      const dir = toT.normalize();
      const p2 = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const knee = hip.clone().add(dir.clone().multiplyScalar(a)).add(p2.clone().multiplyScalar(hgt));
      // (bone frames: along the bone, across the plane the knee bends in; at rest the knee points forward)
      const restT = frame(H('shin' + S).sub(H('thigh' + S)), V(0, 0, 1)), restS = frame(H('foot' + S).sub(H('shin' + S)), V(0, 0, 1));
      const qT = turnBetween(restT, frame(knee.clone().sub(hip), p2)), qS = turnBetween(restS, frame(target.clone().sub(knee), p2));
      const ankle = knee.clone().add(H('foot' + S).sub(H('shin' + S)).applyQuaternion(qS));
      put(o + I['thigh' + S] * 12, qT, hip, H('thigh' + S));
      put(o + I['shin' + S] * 12, qS, knee, H('shin' + S));
      put(o + I['foot' + S] * 12, q, ankle, H('foot' + S));
    }
  }
  // ---- what it measures, his and now: each foot's slide over the ground and how far its sole is off it, the knees
  const legs = [...Array(n)].map((_, f) => legsOf(data.subarray(f * nb * 12, (f + 1) * nb * 12), rig));
  const measure = (Ls) => {
    const r = { slide: 0, rise: 0, under: 0, over: 0, bendMin: Infinity, bendMax: -Infinity };
    for (const S of ['L', 'R']) {
      const xs = Ls.map((L) => L[S].ankle.x), zs = Ls.map((L) => L[S].ankle.z), ys = Ls.map((L) => L[S].ankle.y);
      const span = (v) => Math.max(...v) - Math.min(...v);
      r.slide = Math.max(r.slide, Math.hypot(span(xs), span(zs)));
      r.rise = Math.max(r.rise, span(ys));
      for (const L of Ls) {
        r.under = Math.min(r.under, L[S].heel.y, L[S].toe.y);
        r.over = Math.max(r.over, L[S].heel.y, L[S].toe.y);
        r.bendMin = Math.min(r.bendMin, L[S].bend); r.bendMax = Math.max(r.bendMax, L[S].bend);
      }
    }
    return r;
  };
  const step = (fr, a, b) => { let d = 0; for (let i = 0; i < nb * 12; i++) d = Math.max(d, Math.abs(fr[a][i] - fr[b][i])); return d; };
  const loopOf = (fr) => { let inner = 0; for (let f = 0; f + 1 < n; f++) inner = Math.max(inner, step(fr, f, f + 1)); return step(fr, n - 1, 0) / inner; };
  const frames = [...Array(n)].map((_, f) => data.subarray(f * nb * 12, (f + 1) * nb * 12));
  const hipsY = frames.map((m) => xf(m, I.hips * 12, rig.bones[I.hips].head)[1]);
  const out = { name, n, his: measure(hisLegs), now: measure(legs), reachHis, reach, dropMin: Math.min(...drop), dropMax: Math.max(...drop),
    hipsMin: Math.min(...hipsY), hipsMax: Math.max(...hipsY), loopHis: loopOf(his), loop: loopOf(frames) };
  for (let i = 0; i < data.length; i++) if (!Number.isFinite(data[i])) { fail.push(`not a number at float ${i}`); break; }
  if (out.now.slide > 0.002) fail.push(`a held foot slides ${(out.now.slide * 1000).toFixed(1)} mm`);
  if (out.now.under < -0.001) fail.push(`a sole is ${(-out.now.under * 1000).toFixed(1)} mm under the ground`);
  if (out.now.bendMin < 0) fail.push(`a knee bends backwards (${(out.now.bendMin * 100).toFixed(1)} cm behind the line)`);
  if (out.reach > 0.9995) fail.push(`a leg is asked to reach ${out.reach.toFixed(4)} of its length`);
  if (out.loop > Math.max(1.5, out.loopHis * 1.1)) fail.push(`loop: the wrap moves ${out.loop.toFixed(2)} times the largest step inside the clip (his ${out.loopHis.toFixed(2)})`);
  return { data, out, fail };
}

async function main() {
  const a = args();
  const outDir = path.resolve(ROOT, a.out ?? 'public/data/v1/npc/src');
  const only = a.only ? new Set(a.only.split(',')) : null;
  const rig = loadRig(a.spiderbench ?? SPIDERBENCH);
  const parts = [], clips = [], rows = [];
  let row = 0, failed = 0;
  const mm = (x) => (x * 1000).toFixed(1), cm = (x) => (x * 100).toFixed(1);
  for (const name of STAND) {
    if (only && !only.has(name)) continue;
    const { data, out, fail } = bakeStand(name, rig);
    parts.push(data);
    clips.push({ name, row, len: out.n, stride: 0 });
    row += out.n;
    const { his, now } = out;
    rows.push([name, out.n, `${cm(his.slide)} cm -> ${mm(now.slide)} mm`, `${mm(his.rise)} -> ${mm(now.rise)} mm`,
      `${mm(his.under)}..${mm(his.over)} -> ${mm(now.under)}..${mm(now.over)} mm`, `${cm(now.bendMin)}..${cm(now.bendMax)} cm`,
      `${out.reachHis.toFixed(4)} -> ${out.reach.toFixed(4)}`, `${mm(out.dropMin)}..${mm(out.dropMax)} mm`, `${out.hipsMin.toFixed(3)}..${out.hipsMax.toFixed(3)}`,
      `${out.loopHis.toFixed(2)} -> ${out.loop.toFixed(2)}`, fail.join('; ')]);
    if (fail.length) failed++;
  }
  const head = ['clip', 'frames', 'foot slide', 'ankle rise', 'sole (heel, toe) y', 'knee bend', 'reach', 'hips down', 'hips y', 'loop', 'failed'];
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
  fs.writeFileSync(path.join(outDir, 'stand.bin'), buf);
  fs.writeFileSync(path.join(outDir, 'stand.json'), JSON.stringify({ nb: rig.nb, clips }) + '\n');
  console.log(`\nwrote ${path.relative(ROOT, path.join(outDir, 'stand.bin'))} (${row} frames, ${(buf.length / 1024).toFixed(0)} kB) and stand.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) await main();
