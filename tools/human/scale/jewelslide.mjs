// How far the worn jewellery slides off the skin under it in the crowd's own poses (Adam, 14 Dec 2026; Kobina: "rings
// aren't being worn"), in Node, timing nothing. Every piece is carried by its place's street bone (placed.ts place,
// jewel.ts carried: the street pose's map after the bone's map from the rest); the body it is worn on is skinned by the
// full rig wherever the ladder draws jewellery (L0 and L1 corrected, L2 and L3 full), whose bones stand a few mm from
// the street's (the hair slid 1.5 to 6 mm on the scalp the same way, 2baa2e5). For each place the skin under its piece
// (the base vertices of a band round its frame) is posed by the body (Human.pose, full and corrected), and its middle
// is set against where each map carries the rest's middle:
//   - street: the street bone's map (as now);
//   - full: the full rig bone the band's skin weighs on most (its skin matrix after the street bone's map from the
//     rest: pose_hair_head's way).
// The poses are the crowd's own, recorded from the body workers (rec2.jsonl: the street matrices and the extra turns
// of each 'pose' request, by the DNA it was asked for).
// With --proof, the per-pose placing is proved too: a piece worn at each place (jewel.ts placement), carried into each
// pose by the Rust (jewelWasm.ts JewelPoserWasm: place, and placeFull with the full rig's bones) and by placed.ts's
// TypeScript (boneMap, fullMap), every number compared to the bit.
//   node tools/human/scale/jewelslide.mjs [--rec=<jsonl>] [--bodies=6] [--poses=300] [--mode=1|2] [--out=<json>] [--proof]
//                                         [--time] (with --proof: each pose's placing timed both ways, place and placeFull,
//                                         A B B A, 50 times a pose; through Adam's measurement queue only)
import '../ts_hooks.mjs';
import { readFileSync, writeFileSync, createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { here } from '../../clay.mjs';
import * as L from '../wardrobe/lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const REC = opt('rec', '/private/tmp/claude-501/s/377065659050/scratchpad/adam/finishport/rec2.jsonl');
const PROOF = argv.includes('--proof'), TIME = PROOF && argv.includes('--time');
const BODIES = Number(opt('bodies', '6')), POSES = Number(opt('poses', '300')), MODE = Number(opt('mode', '1')), OUT = opt('out', '');
const PACK = here('public/data/v1/npc/human');
const url = (p) => new URL(`file://${p}`).href;
const read = (f) => readFileSync(`${PACK}/${f}`), text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

const J = await import(url(here('src/human/wardrobe/jewellery/jewel.ts')));
const S = await import(url(here('src/human/wardrobe/shoes/shoe.ts')));
const W = await import(url(here('src/human/wardrobe/jewellery/jewelWasm.ts')));
W.jewelWasmSync(readFileSync(here('src/wasm/jewel/accra_jewel_bg.wasm')));
/** the pieces worn for the proof, by spot */
const PROOF_PIECE = { finger: 'slim-band', wrist: 'tennis-bracelet', lobe: 'hoops', neck: 'cuban-link', navel: 'barbell' };
const pieceJson = (id) => JSON.parse(readFileSync(here(`public/data/v1/npc/jewellery/${id}/piece.json`), 'utf8'));
const proof = { poses: 0, numbers: 0, differ: 0, full: 0 };
/** --time: each pose's placing of every worn piece, by the street bone (place) and by the full rig's (placeFull), in ns */
const timed = { street: [], full: [], pieces: 0 };
const C = await import(url(here('src/human/contract.ts')));
const js = await import(url(here('src/wasm/human/accra_human.js')));
const wasm = js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });

// ---- the body
const manifest = text('human.json'), bundles = JSON.parse(manifest).bundles.map((b) => read(b.file));
const offsets = [0];
for (const b of bundles) offsets.push(offsets.at(-1) + b.length);
const h = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(bundles), Uint32Array.from(offsets));
h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
h.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
const rig = JSON.parse(text('rig.json')), FULL = rig.bones.map((b) => b.name), NB = FULL.length;
const contractJson = JSON.parse(text('contract.json'));
const faceJson = JSON.parse(text('face.json'));
const FACE = Object.fromEntries(faceJson.landmarks.map((l) => [l.id, l.vertex]));
const EARS = (() => {
  const bin = read('face-parts.bin'), [at, n] = faceJson.regions.at, k = faceJson.regions.names.indexOf('ears'), out = [];
  for (let v = 0; v < n; v++) if (bin[at + v] === k) out.push(v);
  return Uint32Array.from(out);
})();
const { src } = C.renderTopology(ab(read('base.bin')));
const NBASE = L.N;

/** render positions to the base's order (each base vertex's first render vertex) */
function toBase(render, out = new Float32Array(3 * NBASE)) {
  const seen = new Uint8Array(NBASE);
  for (let v = 0; v < Math.min(render.length / 3, src.length); v++) {
    const b = src[v];
    if (b >= NBASE || seen[b]) continue;
    seen[b] = 1;
    out[3 * b] = render[3 * v]; out[3 * b + 1] = render[3 * v + 1]; out[3 * b + 2] = render[3 * v + 2];
  }
  return out;
}
/** each base vertex's first render vertex */
const renderOf = (() => {
  const o = new Int32Array(NBASE).fill(-1);
  for (let v = 0; v < src.length; v++) if (src[v] < NBASE && o[src[v]] < 0) o[src[v]] = v;
  return o;
})();

// ---- the recorded poses, by DNA
const byDna = new Map();
const f32 = (x) => { const b = Buffer.from(x.b64, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
for await (const line of createInterface({ input: createReadStream(REC) })) {
  const m = JSON.parse(line).m;
  if (m.type !== 'pose' || !m.street || !m.dna) continue;
  let list = byDna.get(m.dna);
  if (!list) byDna.set(m.dna, (list = []));
  list.push({ street: m.street, extra: m.extra });
}
const dnas = [...byDna.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, BODIES);

// ---- the places measured, and the band of skin under each
const PLACES = ['index.L', 'middle.R', 'ring.L', 'little.R', 'thumb.L', 'wrist.L', 'wrist.R', 'lobe.L', 'lobe.R', 'neck', 'navel'];
const kindOf = (id) => J.placeOf(id).spot;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const vtx = (P, v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
/** the base vertices of the skin under a piece at its frame `f` */
function band(pos, labels, regions, f, spot) {
  const out = [];
  const reg = (names) => names.map((n) => regions.indexOf(n));
  const side = f.mirror ? 'R' : 'L';
  const keep = spot === 'finger' ? reg([`hand.${side}`]) : spot === 'wrist' ? reg([`hand.${side}`, `forearm.${side}`]) : spot === 'neck' ? reg(['neck', 'torso']) : spot === 'navel' ? reg(['torso']) : null;
  for (let v = 0; v < NBASE; v++) {
    if (keep && !keep.includes(labels[v])) continue;
    const r = sub(vtx(pos, v), f.o);
    if (spot === 'finger' || spot === 'wrist') {
      const t = dot(r, f.y), rad = len(sub(r, [f.y[0] * t, f.y[1] * t, f.y[2] * t]));
      if (Math.abs(t) < (spot === 'finger' ? 0.0025 : 0.004) && rad < 1.6 * (f.radius ?? 0.01)) out.push(v);
    } else if (spot === 'neck') { if (len(r) < 0.05) out.push(v); }
    else if (len(r) < (spot === 'navel' ? 0.02 : 0.006)) out.push(v);
  }
  return out;
}
const mid = (P, vs) => { const c = [0, 0, 0]; for (const v of vs) { c[0] += P[3 * v]; c[1] += P[3 * v + 1]; c[2] += P[3 * v + 2]; } return c.map((x) => x / vs.length); };
/** a 3 × 4 by rows applied to a point; two of them multiplied (A · B), in doubles */
const ap = (M, p) => [0, 1, 2].map((i) => M[4 * i] * p[0] + M[4 * i + 1] * p[1] + M[4 * i + 2] * p[2] + M[4 * i + 3]);
function mul34(A, B) {
  const o = new Float64Array(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
    let v = j === 3 ? A[4 * i + 3] : 0;
    for (let k = 0; k < 3; k++) v += A[4 * i + k] * B[4 * k + j];
    o[4 * i + j] = v;
  }
  return o;
}

const res = {};
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
for (const [dnaText, poses] of dnas) {
  h.set_dna(dnaText);
  // (the body's rest, as the crowd's bake has it and the jewellery is placed on: worker.ts 'bake' without the street
  // pose; then the street bake the poses are made from)
  h.bake();
  const nv = h.vertex_count();
  const restR = new Float32Array(wasm.memory.buffer, h.position_ptr(), 3 * nv).slice(), nrmR = new Float32Array(wasm.memory.buffer, h.normal_ptr(), 3 * nv).slice();
  h.bake_street();
  h.prepare_pose();
  const pos = toBase(restR), nrm = toBase(nrmR);
  const jb = {
    pos, nrm, labels: L.contract.labels, regions: contractJson.regions, base: L.BASE_POS,
    sockets: contractJson.sockets, landmarks: contractJson.landmarks, face: FACE, ears: EARS, tri: L.TRI, skin: { pos, tri: L.TRI },
  };
  const fromRest = h.street_from_rest();
  const sIdx = h.full_skin_index(), sW = h.full_skin_weight();
  const sites = [];
  for (const id of PLACES) {
    const place = J.placeOf(id), spot = kindOf(id);
    let f;
    try { f = J.placeFrame(jb, place); } catch (e) { console.warn(id, e.message); continue; }
    const vs = band(pos, jb.labels, jb.regions, f, spot);
    if (!vs.length) { console.warn(`${id}: no skin under it`); continue; }
    // (the full bone the band weighs on most)
    const wsum = new Float64Array(NB);
    for (const v of vs) { const r = renderOf[v]; for (let k = 0; k < 8; k++) wsum[sIdx[8 * r + k]] += sW[8 * r + k]; }
    let fb = 0;
    for (let i = 1; i < NB; i++) if (wsum[i] > wsum[fb]) fb = i;
    const tot = wsum.reduce((s, x) => s + x, 0);
    sites.push({ id, spot, f, vs, c0: mid(pos, vs), fb, share: wsum[fb] / tot, F: fromRest.subarray(12 * f.bone, 12 * f.bone + 12), es: [], ef: [] });
  }
  // (the proof's pieces: each place's piece placed, its slot, its full rig bone by jewel.ts fullBoneOf)
  const poser = PROOF ? new W.JewelPoserWasm() : null, worn = [];
  if (PROOF) {
    for (const s of sites) {
      const m = pieceJson(PROOF_PIECE[s.spot]), M = J.placement(s.f, m, { place: s.id, piece: m.id }, s.spot);
      const place = J.placeOf(s.id), slot = J.PLACES.indexOf(place), full = FULL.indexOf(J.fullBoneOf(place));
      if (FULL[s.fb] !== J.fullBoneOf(place)) console.warn(`${s.id}: the band rides ${FULL[s.fb]}, fullBoneOf says ${J.fullBoneOf(place)}`);
      poser.set(slot, M, s.f.bone, full);
      worn.push({ slot, M, bone: s.f.bone, full });
    }
  }
  const step = Math.max(1, Math.floor(poses.length / POSES));
  const posedB = new Float32Array(3 * NBASE);
  for (let p = 0; p < poses.length; p += step) {
    const street = f32(poses[p].street), extra = poses[p].extra ? f32(poses[p].extra) : null;
    if (extra) h.pose_extra(extra);
    h.pose(street, MODE);
    const posedR = new Float32Array(wasm.memory.buffer, h.posed_position_ptr(), 3 * nv);
    toBase(posedR, posedB);
    const bones = new Float32Array(wasm.memory.buffer, h.pose_bones_ptr(), 12 * NB);
    if (poser) {
      // (the Rust's matrices, both ways, against placed.ts's TypeScript)
      proof.poses++;
      if (TIME) {
        const REP = 50;
        poser.place(street, fromRest); poser.placeFull(street, bones, fromRest);
        for (const withBones of [false, true, true, false]) {
          const t0 = performance.now();
          for (let r = 0; r < REP; r++) if (withBones) poser.placeFull(street, bones, fromRest); else poser.place(street, fromRest);
          (withBones ? timed.full : timed.street).push((1e6 * (performance.now() - t0)) / REP);
        }
        timed.pieces = worn.length;
      }
      for (const withBones of [false, true]) {
        const out = withBones ? poser.placeFull(street, bones, fromRest) : poser.place(street, fromRest);
        for (const w of worn) {
          const T = J.mul(withBones && w.full >= 0 ? S.fullMap(bones, w.full, fromRest, w.bone) : S.boneMap(street, fromRest, w.bone), w.M);
          if (withBones && w.full >= 0) proof.full++;
          for (let k = 0; k < 16; k++) { proof.numbers++; if (!Object.is(out[16 * w.slot + k], T[k])) proof.differ++; }
        }
      }
    }
    for (const s of sites) {
      const c1 = mid(posedB, s.vs);
      const S = mul34(street.subarray(12 * s.f.bone, 12 * s.f.bone + 12), s.F), G = mul34(bones.subarray(12 * s.fb, 12 * s.fb + 12), s.F);
      s.es.push(len(sub(ap(S, s.c0), c1)));
      s.ef.push(len(sub(ap(G, s.c0), c1)));
    }
  }
  const who = JSON.parse(dnaText).name ?? '?';
  for (const s of sites) {
    const r = (res[s.id] ??= { spot: s.spot, street: [], full: [], bones: new Set(), share: [] });
    r.street.push(...s.es); r.full.push(...s.ef); r.bones.add(FULL[s.fb]); r.share.push(s.share);
  }
  console.error(`${who}: ${Math.ceil(poses.length / step)} poses, ${sites.length} places`);
}
const mm = (x) => +(1000 * x).toFixed(2);
const table = Object.entries(res).map(([id, r]) => ({
  place: id, full_bone: [...r.bones].join('/'), band_share: +Math.min(...r.share).toFixed(2), n: r.street.length,
  street_p50: mm(q(r.street, 0.5)), street_p95: mm(q(r.street, 0.95)), street_max: mm(Math.max(...r.street)),
  full_p50: mm(q(r.full, 0.5)), full_p95: mm(q(r.full, 0.95)), full_max: mm(Math.max(...r.full)),
}));
console.table(table);
if (PROOF) console.log(`proof: ${proof.poses} poses, ${proof.full} placings by a full rig bone, ${proof.numbers} numbers compared, ${proof.differ} differ`);
if (TIME) {
  const t = (x) => ({ p50: +q(x, 0.5).toFixed(0), p95: +q(x, 0.95).toFixed(0) });
  Object.assign(proof, { timeNs: { pieces: timed.pieces, place: t(timed.street), placeFull: t(timed.full) } });
  console.log(`time a pose, ${timed.pieces} pieces worn (ns, p50 / p95): by the street bone ${t(timed.street).p50} / ${t(timed.street).p95}, by the full rig's ${t(timed.full).p50} / ${t(timed.full).p95}`);
}
if (OUT) writeFileSync(OUT, JSON.stringify({ mode: MODE, bodies: dnas.length, table, ...(PROOF ? { proof } : {}) }, null, 1));
if (PROOF && (proof.differ || !proof.numbers)) process.exit(1);
