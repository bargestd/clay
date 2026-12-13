// Adam's GPU skinning, proved on the CPU first (13 Dec 2026): the street skinning (Human.pose mode 0, pose.rs
// street_lbs) against what the GPU does at the street levels, emulated here: each render vertex of the street rest bake
// moved by its four street bones (Topology.skin, a finger folded into its hand) and their street matrices, the
// weights summed; the normals the rest's turned by the same blend and made unit (three's skinnormal_vertex), against
// the worker's (made from the posed triangles). And the clothes: Fitter.pose at the street skin (skin 0) against the
// fit's skinned garments (Fitter.skinned(2)) moved the same way. People's DNAs and their own poses, from a recording
// of the clothes workers (clothesmem.mjs --record).
// With --skin=full (13 Dec 2026, the near levels): the full rig (Human.pose mode 1, its 163 bones cut to 8 a vertex)
// against the same rest moved by its 8 bones' matrices (Human.full_skin_*, pose_bones), and the clothes' Fitter.pose
// at the full skin against Fitter.skinned(0) moved by the body worker's bones.
//   node --experimental-strip-types tools/human/scale/gpuskincheck.mjs --rec=<clothes recording> [--people=12] [--poses=20] [--skin=full]
import '../ts_hooks.mjs';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const REC = opt('rec', ''), PEOPLE = +opt('people', '12'), POSES = +opt('poses', '20'), FULL = opt('skin', 'street') === 'full';
const dec = (x) => {
  if (Array.isArray(x)) return x.map(dec);
  if (x && typeof x === 'object') {
    if (x.__t) { const b = Buffer.from(x.b64, 'base64'); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); return new globalThis[x.__t](ab); }
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, dec(v)]));
  }
  return x;
};
const url = (p) => new URL(`file://${ROOT}${p}`).href;
const js = await import(url('src/wasm/human/accra_human.js'));
const wasm = js.initSync({ module: readFileSync(ROOT + 'src/wasm/human/accra_human_bg.wasm') });
const { Fitter, ReadyStore } = await import(url('src/human/wardrobe/runtime/fitter.ts'));
const C = await import(url('src/human/contract.ts'));
const { readLod } = await import(url('src/human/wardrobe/format/lod.ts'));
const { B } = await import(url('src/npc/pose.ts'));
const f32 = (p, n) => new Float32Array(wasm.memory.buffer, p, n).slice();
const PUB = ROOT + 'public';
const pathOf = (u) => PUB + new URL(u, 'http://x/').pathname;

const { rec } = JSON.parse(readFileSync(REC, 'utf8'));
const msgs = rec.map((r) => ({ w: r.w, m: dec(r.m) }));
const load = msgs.find((x) => x.m.type === 'load').m;
const dir = pathOf(load.packUrl), read = (f) => readFileSync(dir + f), text = (f) => readFileSync(dir + f, 'utf8');
const manifest = text('human.json'), parts = JSON.parse(manifest).bundles.map((b) => read(b.file)), offsets = [0];
for (const p of parts) offsets.push(offsets.at(-1) + p.length);
const rigJson = text('rig.json'), street = JSON.parse(rigJson).street;
const body = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
body.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
body.load_rig(rigJson, read('rig-joints.htgt'), read('rig-weights.bin'));
const lvInfo = JSON.parse(body.load_levels(read('levels.bin')));
const LV = Object.fromEntries(lvInfo.map((l, i) => [l.name, { index: body.level_index(i), render: body.level_render(i), groups: l.groups }]));
const n = body.vertex_count(), k = body.influences();
const sIdx = new Uint8Array(wasm.memory.buffer, body.skin_index_ptr(), k * n).slice(), sW = f32(body.skin_weight_ptr(), k * n);
// (a finger's bone folded into its hand: the street's 18, as street_lbs does)
const fold = (b) => { while (b >= 18) b = street.parent[b]; return b; };
const idx = Uint8Array.from(sIdx, fold);
// (the full rig's 8 a render vertex, and its bones' count: 12 floats a bone a pose)
const fIdx = FULL ? body.full_skin_index() : null, fW = FULL ? body.full_skin_weight() : null, NB = JSON.parse(rigJson).bones.length;

// the clothes' fitter (the worker's set-up, clothesmem.mjs)
const contract = JSON.parse(text('contract.json')), cbin = read('contract.bin');
const { baseLayer: field } = C.readContractBin(cbin.buffer.slice(cbin.byteOffset, cbin.byteOffset + cbin.byteLength), contract);
const hr = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
hr.load_rig(rigJson, read('rig-joints.htgt'), read('rig-weights.bin'));
const hc = hr.fork_for_face();
hc.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
const W = new js.WardrobeBody(read('base.bin'), read('cage.bin')), R = new js.WardrobeRig(rigJson, read('rig-weights.bin'));
const tri = W.triangles();
let nb = 0;
for (const v of tri) if (v >= nb) nb = v + 1;
const fitter = new Fitter(js, hc, W, R, contract, nb, B.head, hr, { field, iso: contract.baseLayer.iso, offset: contract.baseLayer.offset }, new ReadyStore());
const LEVELS = ['editor', 'close', 'near', 'middle', 'far'];
const garmentCache = new Map();
function garment(gurl, id, level = 0) {
  const key = `${id}#${level}`;
  let g = garmentCache.get(key);
  if (!g) {
    const gd = pathOf(new URL(`${id}/`, gurl).href), man = JSON.parse(readFileSync(gd + 'garment.json', 'utf8'));
    const l = man.lods.find((x) => x.level === LEVELS[level]);
    if (!l) throw new Error(`${id}: no level ${level}`);
    const b = readFileSync(gd + l.file);
    g = { manifest: man, lod: readLod(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), level };
    if (level && man.eyewear) {
      const r0 = man.lods.find((x) => x.level === 'editor'), b0 = readFileSync(gd + r0.file);
      g.ref = readLod(b0.buffer.slice(b0.byteOffset, b0.byteOffset + b0.byteLength));
    }
    garmentCache.set(key, g);
  }
  return g;
}

/** the GPU's maths on the CPU: `rest` (3 a vertex) moved by `k` bones a vertex and the street matrices (3 × 4 by rows) */
function skin(rest, ix, wt, kk, M, out, normal = false) {
  const nv = rest.length / 3;
  for (let v = 0; v < nv; v++) {
    const x = rest[3 * v], y = rest[3 * v + 1], z = rest[3 * v + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let j = 0; j < kk; j++) {
      const w = wt[kk * v + j];
      if (!w) continue;
      const o = 12 * ix[kk * v + j];
      ox += w * (M[o] * x + M[o + 1] * y + M[o + 2] * z + (normal ? 0 : M[o + 3]));
      oy += w * (M[o + 4] * x + M[o + 5] * y + M[o + 6] * z + (normal ? 0 : M[o + 7]));
      oz += w * (M[o + 8] * x + M[o + 9] * y + M[o + 10] * z + (normal ? 0 : M[o + 11]));
    }
    if (normal) { const l = Math.hypot(ox, oy, oz) || 1; ox /= l; oy /= l; oz /= l; }
    out[3 * v] = ox; out[3 * v + 1] = oy; out[3 * v + 2] = oz;
  }
  return out;
}
const q = (xs, p) => { const s = Float64Array.from(xs).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
const stat = () => ({ d: [], a: [] });
const res = { body: stat(), cloth: stat(), far: stat(), middle: stat() };
/** a level's own normals over render positions (figure.ts farNormals: area-weighted over the level's triangles) */
function levelNormals(p, l) {
  const nv = l.render.length, out = new Float64Array(3 * nv), ix = l.index;
  for (let t = 0; t < ix.length; t += 3) {
    const i = 3 * l.render[ix[t]], j = 3 * l.render[ix[t + 1]], kk = 3 * l.render[ix[t + 2]];
    const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], uz = p[j + 2] - p[i + 2], vx = p[kk] - p[i], vy = p[kk + 1] - p[i + 1], vz = p[kk + 2] - p[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const c of [ix[t], ix[t + 1], ix[t + 2]]) { out[3 * c] += nx; out[3 * c + 1] += ny; out[3 * c + 2] += nz; }
  }
  for (let c = 0; c < nv; c++) { const L = Math.hypot(out[3 * c], out[3 * c + 1], out[3 * c + 2]); if (L > 0) for (let a = 0; a < 3; a++) out[3 * c + a] /= L; }
  return out;
}
const gather = (a, render) => { const o = new Float64Array(3 * render.length); render.forEach((r, i) => { o[3 * i] = a[3 * r]; o[3 * i + 1] = a[3 * r + 1]; o[3 * i + 2] = a[3 * r + 2]; }); return o; };
function compare(s, got, want, gn, wn) {
  for (let v = 0; v < got.length / 3; v++) {
    s.d.push(Math.hypot(got[3 * v] - want[3 * v], got[3 * v + 1] - want[3 * v + 1], got[3 * v + 2] - want[3 * v + 2]));
    if (gn) { const c = gn[3 * v] * wn[3 * v] + gn[3 * v + 1] * wn[3 * v + 1] + gn[3 * v + 2] * wn[3 * v + 2]; s.a.push((Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI); }
  }
}

// people: each slot's fit (its DNA, its items at its level) and its own poses
const bySlot = new Map();
for (const { w, m } of msgs) {
  const key = `${w}:${m.slot ?? 0}`;
  if (m.type === 'load') bySlot.set(key, { gurl: new URL(m.garmentsUrl, 'http://x/').href, fit: null, poses: [] });
  const s = bySlot.get(key);
  if (!s) continue;
  if (m.type === 'fit') { s.fit = m; s.poses = []; }
  if (m.type === 'pose') s.poses.push(m);
}
const people = [...bySlot.values()].filter((s) => s.fit && s.poses.length).slice(0, PEOPLE);
let posesDone = 0;
for (const s of people) {
  const dna = typeof s.fit.dna === 'string' ? s.fit.dna : JSON.stringify(s.fit.dna);
  body.set_dna(dna);
  body.bake_street();
  const rest = f32(body.position_ptr(), 3 * n), restN = f32(body.normal_ptr(), 3 * n);
  body.prepare_pose();
  // (the clothes fitted at the street's level as the recording's fit, then skinned for the GPU: Fitter.skinned(2))
  const level = s.fit.level ?? 0;
  const items = s.fit.items.map((it) => ({ garment: garment(s.gurl, it.id, level), slot: it.slot, tucked: it.tucked, rings: it.rings }));
  fitter.fit(s.fit.dna, items, { measure: s.fit.measure ?? true, quickHide: s.fit.quickHide ?? false });
  const sk = fitter.skinned(2);
  const poses = s.poses.slice(0, POSES);
  if (FULL) {
    const sk0 = fitter.skinned(0);
    for (const m of poses) {
      body.pose_extra(m.extra ?? new Float32Array(0));
      body.pose(m.street, 1);
      const P = f32(body.posed_position_ptr(), 3 * n), N = f32(body.posed_normal_ptr(), 3 * n), M = f32(body.pose_bones_ptr(), 12 * NB);
      // (pose_bones alone gives the same bones)
      body.pose_bones(m.street);
      const M2 = f32(body.pose_bones_ptr(), 12 * NB);
      for (let i = 0; i < M.length; i++) if (M[i] !== M2[i]) { res.bonesDiffer = (res.bonesDiffer ?? 0) + 1; break; }
      const G = skin(rest, fIdx, fW, 8, M, new Float64Array(3 * n)), GN = skin(restN, fIdx, fW, 8, M, new Float64Array(3 * n), true);
      compare(res.body, G, P, GN, N);
      for (const [name, l] of [['near', LV.near], ['middle', LV.middle]]) compare(res[name] ??= stat(), gather(G, l.render), gather(P, l.render), gather(GN, l.render), gather(N, l.render));
      const posed = fitter.pose(m.street, 1, m.extra);
      sk0.forEach((g, i) => {
        if (!g.influences) return;
        const x = posed[i];
        const gp = skin(g.position, g.skinIndex, g.skinWeight, g.influences, M, new Float64Array(g.position.length));
        const gn = skin(g.normal, g.skinIndex, g.skinWeight, g.influences, M, new Float64Array(g.normal.length), true);
        compare(res.cloth, gp, x.positions, gn, x.normals);
        res.clothK = g.influences;
      });
      posesDone++;
    }
    continue;
  }
  for (const m of poses) {
    body.pose(m.street, 0);
    const P = f32(body.posed_position_ptr(), 3 * n), N = f32(body.posed_normal_ptr(), 3 * n);
    const G = skin(rest, idx, sW, k, m.street, new Float64Array(3 * n)), GN = skin(restN, idx, sW, k, m.street, new Float64Array(3 * n), true);
    compare(res.body, G, P, GN, N);
    // (at the far level, its own normals: the posed triangles' (the CPU's) against the rest's turned (the GPU's); at the
    // middle, the worker's normals against the rest's turned, at the level's vertices)
    {
      const l = LV.far, restFar = levelNormals(rest, l), cpu = levelNormals(P, l);
      const rr = l.render, ixf = new Uint8Array(4 * rr.length), wf = new Float32Array(4 * rr.length);
      rr.forEach((r, i) => { for (let j = 0; j < 4; j++) { ixf[4 * i + j] = idx[4 * r + j]; wf[4 * i + j] = sW[4 * r + j]; } });
      const gpu = skin(restFar, ixf, wf, 4, m.street, new Float64Array(restFar.length), true);
      compare(res.far, gather(G, rr), gather(P, rr), gpu, cpu);
      const mid = LV.middle.render;
      compare(res.middle, gather(G, mid), gather(P, mid), gather(GN, mid), gather(N, mid));
    }
    const posed = fitter.pose(m.street, 0, m.extra);
    sk.forEach((g, i) => {
      if (!g.influences) return;
      const x = posed[i];
      const gp = skin(g.position, g.skinIndex, g.skinWeight, g.influences, m.street, new Float64Array(g.position.length));
      const gn = skin(g.normal, g.skinIndex, g.skinWeight, g.influences, m.street, new Float64Array(g.normal.length), true);
      compare(res.cloth, gp, x.positions, gn, x.normals);
    });
    posesDone++;
  }
}
const mm = (s) => `positions off by p50 ${(q(s.d, 0.5) * 1e3).toFixed(4)} mm, p99 ${(q(s.d, 0.99) * 1e3).toFixed(4)} mm, most ${(s.d.reduce((a, b) => Math.max(a, b), 0) * 1e3).toFixed(4)} mm; normals turned p50 ${q(s.a, 0.5).toFixed(2)}°, p99 ${q(s.a, 0.99).toFixed(2)}°, most ${s.a.reduce((a, b) => Math.max(a, b), 0).toFixed(1)}° (${s.d.length} vertices)`;
console.log(`${people.length} people, ${posesDone} poses`);
console.log(`body: ${mm(res.body)}`);
console.log(`clothes: ${mm(res.cloth)}`);
if (FULL) {
  console.log(`near level: ${mm(res.near)}`);
  console.log(`middle level: ${mm(res.middle)}`);
  console.log(`clothes' influences ${res.clothK}; pose_bones differs from pose's bones in ${res.bonesDiffer ?? 0} poses`);
} else {
  console.log(`far level: ${mm(res.far)}`);
  console.log(`middle level: ${mm(res.middle)}`);
}
process.exit(0);
