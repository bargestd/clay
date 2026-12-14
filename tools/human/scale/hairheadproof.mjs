// The hair's own head map (Adam's open items, 14 Dec 2026), proved in Node, timing nothing: Human.pose_hair_head (Rust)
// against the formula the hair-headslide look job verified on the page (the full rig's head bone's skin matrix of the
// pose, read from pose_bones_ptr, after the street head's map from the rest, street_from_rest's; both 3 × 4 by rows,
// multiplied here in doubles); after pose_bones and after a whole pose; and street_from_rest, rewritten round one
// helper, the same bits as the build before it (--before=<folder holding that build's accra_human.js and _bg.wasm>).
//   node tools/human/scale/hairheadproof.mjs [--before=<folder>] [--bodies=8] [--poses=40]
import '../ts_hooks.mjs';
import { readFileSync } from 'node:fs';
import { here } from '../../clay.mjs';

const argv = process.argv.slice(2), opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const BODIES = Number(opt('bodies', '8')), POSES = Number(opt('poses', '40')), BEFORE = opt('before', '');
const PACK = here('public/data/v1/npc/human');
const url = (p) => new URL(`file://${p}`).href;
const read = (f) => readFileSync(`${PACK}/${f}`), text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
async function load(dir) {
  const js = await import(url(`${dir}/accra_human.js`));
  const wasm = js.initSync({ module: readFileSync(`${dir}/accra_human_bg.wasm`) });
  return { js, wasm };
}
const now = await load(here('src/wasm/human')), before = BEFORE ? await load(BEFORE) : null;
const manifest = text('human.json'), bundles = JSON.parse(manifest).bundles.map((b) => read(b.file));
const offsets = [0];
for (const b of bundles) offsets.push(offsets.at(-1) + b.length);
function humanOf({ js }) {
  const h = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(bundles), Uint32Array.from(offsets));
  h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
  h.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
  h.load_levels(read('levels.bin'));
  return h;
}
const rig = JSON.parse(text('rig.json'));
const fh = rig.bones.findIndex((b) => b.name === 'head'), nb = rig.bones.length;
const { B } = await import(url(here('src/npc/pose.ts')));
const sh = B.head;
const { DNA_DEFAULT } = await import(url(here('src/human/dna.gen.ts')));
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const dnas = [];
for (let i = 0; i < BODIES; i++) {
  const d = structuredClone(DNA_DEFAULT);
  if (i > 0) for (const k of ['age', 'sex', 'height', 'weight', 'muscle', 'bodyFat']) d.body[k] = k === 'age' ? 18 + rnd() * 60 : rnd();
  dnas.push(JSON.stringify(d));
}
/** the formula: G · F, 3 × 4 by rows each, in doubles */
function formula(G, F) {
  const out = new Float64Array(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
    let v = j === 3 ? G[4 * i + 3] : 0;
    for (let k = 0; k < 3; k++) v += G[4 * i + k] * F[4 * k + j];
    out[4 * i + j] = v;
  }
  return out;
}
const hn = humanOf(now), hb = before ? humanOf(before) : null;
let worst = 0, worstFull = 0, n = 0, empty = 0, fromRestSame = 0, fromRestDiff = 0, bonesMoved = 0;
const street = new Float32Array(12 * 18);
for (const dna of dnas) {
  for (const h of [hn, hb].filter(Boolean)) { h.set_dna(dna); h.bake_street(); h.prepare_pose(); }
  const fr = hn.street_from_rest();
  if (hb) {
    const fb = hb.street_from_rest();
    fr.length === fb.length && fr.every((v, i) => Object.is(v, fb[i])) ? fromRestSame++ : fromRestDiff++;
  }
  const F = fr.subarray(12 * sh, 12 * sh + 12);
  for (let p = 0; p < POSES; p++) {
    // a street pose: each of the 18 bones turned up to 0.6 rad about a random axis through a point near the body
    for (let b = 0; b < 18; b++) {
      const ax = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], l = Math.hypot(...ax) || 1, a = (rnd() - 0.5) * 1.2;
      const [x, y, z] = ax.map((v) => v / l), c = Math.cos(a), s = Math.sin(a), t = 1 - c;
      const R = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
      const j = [rnd() * 0.2 - 0.1, 0.9 + rnd() * 0.6, rnd() * 0.1];
      for (let r = 0; r < 3; r++) {
        street[12 * b + 4 * r] = R[3 * r]; street[12 * b + 4 * r + 1] = R[3 * r + 1]; street[12 * b + 4 * r + 2] = R[3 * r + 2];
        street[12 * b + 4 * r + 3] = j[r] - (R[3 * r] * j[0] + R[3 * r + 1] * j[1] + R[3 * r + 2] * j[2]);
      }
    }
    for (const full of [false, true]) {
      if (full) hn.pose(street, 1); else hn.pose_bones(street);
      const got = hn.pose_hair_head();
      if (got.length !== 12) { empty++; continue; }
      const G = new Float32Array(now.wasm.memory.buffer, hn.pose_bones_ptr(), 12 * nb).slice(12 * fh, 12 * fh + 12);
      const want = formula(G, F);
      let d = 0;
      for (let i = 0; i < 12; i++) d = Math.max(d, Math.abs(got[i] - want[i]));
      if (full) worstFull = Math.max(worstFull, d); else worst = Math.max(worst, d);
      // (the head bone moved from the rest: a pose that does nothing would prove nothing)
      if (!full && Math.abs(G[3]) + Math.abs(G[7]) + Math.abs(G[11]) > 1e-3) bonesMoved++;
      n++;
    }
  }
}
console.log(JSON.stringify({ bodies: dnas.length, checks: n, empty, headMoved: bonesMoved, worstAfterPoseBones: worst, worstAfterPose: worstFull, fromRestSame, fromRestDiff, fullHead: fh, streetHead: sh }));
if (empty || worst > 1e-5 || worstFull > 1e-5 || fromRestDiff) process.exit(1);
