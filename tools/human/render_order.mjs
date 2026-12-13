// The render order (HBAS flag 1, tools/human/hbas.py; Kobina, 8 Dec 2026: "Yes, reorder it"): the body's render
// vertices renumbered so each of the street's levels is one run, the far level's first, then the middle's, the near's,
// the close's and the editor's own, the body's among themselves and the face's parts' among themselves (each in its
// numbering by first use within a level). The wasm (bake.rs Topology::new) and the page (contract.ts renderTopology)
// lay it on the numbering by first use; everything per render vertex follows from them, and nothing in the pack is
// kept per render vertex (the contract, the cage, the targets, the rig and the face are per base or part vertex, the
// garments' hides per triangle, whose order is kept). A pose then sends only its level's runs (figure.ts).
//
//   node tools/human/render_order.mjs           write it into base.bin (after levels.py, and again after
//                                               import_makehuman.py, face.py or levels.py)
//   node tools/human/render_order.mjs --check   exit 1 unless base.bin's order is the one the pack makes now
//
// Before writing, it proves the order changes nothing but the numbering: the default DNA baked with and without it,
// every position, normal, tangent, UV, skin weight and level vertex the same bits at its new number, and each level's
// vertices inside its runs.
import './ts_hooks.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { here } from '../clay.mjs';

const PACK = here('public/data/v1/npc/human');
const url = (p) => new URL(`file://${here(p)}`).href;
const js = await import(url('src/wasm/human/accra_human.js'));
const wasm = js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
const { DNA_DEFAULT } = await import(url('src/human/dna.gen.ts'));
const CHECK = process.argv.includes('--check');
/** bake.rs levels' order (NAMES) and each level's rank in the order: far first */
const NAMES = ['close', 'near', 'middle', 'far'], RANK = { far: 0, middle: 1, near: 2, close: 3 }, EDITOR = 4;

const read = (f) => readFileSync(`${PACK}/${f}`), text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
const fail = (m) => { console.error(`render_order: ${m}`); process.exit(1); };

// ---- base.bin as it is, and without its order
const had = read('base.bin');
const dv = new DataView(had.buffer, had.byteOffset, had.byteLength);
const [n, f, m] = [dv.getUint32(8, true), dv.getUint32(12, true), dv.getUint32(16, true)];
const end = 24 + 12 * n + 16 * f + 8 * m + f, at = end + ((4 - (end % 4)) % 4);
const flags = dv.getUint16(6, true);
const plain = Buffer.from(had.subarray(0, at));
plain.writeUInt16LE(flags & ~1, 6);

// ---- the pack's Human on a base (the face, the rig, the levels: as the body worker loads them)
const manifest = text('human.json');
const bundles = JSON.parse(manifest).bundles.map((b) => read(b.file));
const offsets = [0];
for (const b of bundles) offsets.push(offsets.at(-1) + b.length);
const levelsBin = read('levels.bin');
function humanOn(base) {
  const h = new js.Human(manifest, text('calibration.json'), text('measures.json'), base, Buffer.concat(bundles), Uint32Array.from(offsets));
  h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
  h.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
  h.load_levels(levelsBin);
  return h;
}

// ---- the body's render vertices by first use (bake.rs Topology::new's walk of the base's faces)
const fv = new Uint16Array(plain.buffer.slice(plain.byteOffset + 24 + 12 * n, plain.byteOffset + 24 + 12 * n + 8 * f));
const ft = new Uint16Array(plain.buffer.slice(plain.byteOffset + 24 + 12 * n + 8 * f, plain.byteOffset + 24 + 12 * n + 16 * f));
const seen = new Set();
for (let k = 0; k < f; k++) for (let i = 0; i < (fv[4 * k + 3] === 0xffff ? 3 : 4); i++) seen.add(fv[4 * k + i] * 65536 + ft[4 * k + i]);
const body = seen.size;

// ---- the order: each render vertex's coarsest level (EDITOR: none), then by first use, the body's and the parts' apart
const h0 = humanOn(plain);
const r = h0.vertex_count();
if (r > 65536) fail(`${r} render vertices: past u16`);
const coarsest = new Uint8Array(r).fill(EDITOR), counts = {};
for (let l = 0; l < h0.level_count(); l++) {
  const render = h0.level_render(l), name = NAMES[l];
  let b = 0;
  for (const x of render) { coarsest[x] = Math.min(coarsest[x], RANK[name]); if (x < body) b++; }
  counts[name] = { body: b, parts: render.length - b };
}
const sortPart = (lo, hi) => Array.from({ length: hi - lo }, (_, i) => lo + i).sort((a, b) => coarsest[a] - coarsest[b] || a - b);
const was = Uint16Array.from([...sortPart(0, body), ...sortPart(body, r)]);
// (each level's runs: the body's from 0, the parts' from `body`)
const runs = {};
for (const name of NAMES) {
  const k = RANK[name];
  let b = 0, p = 0;
  for (let x = 0; x < r; x++) if (coarsest[x] <= k) { if (x < body) b++; else p++; }
  runs[name] = { body: b, parts: p };
}

// ---- base.bin with the order
const tail = Buffer.alloc(8 + 2 * r + ((4 - ((2 * r) % 4)) % 4));
tail.writeUInt32LE(r, 0);
tail.writeUInt32LE(body, 4);
Buffer.from(was.buffer).copy(tail, 8);
const next = Buffer.concat([plain, tail]);
next.writeUInt16LE(flags | 1, 6);

if (CHECK) {
  const same = had.length === next.length && had.equals(next);
  console.log(same ? 'render_order: base.bin\'s order is the pack\'s' : (flags & 1) ? 'render_order: base.bin\'s order is stale (run node tools/human/render_order.mjs)' : 'render_order: base.bin has no render order');
  process.exit(same ? 0 : 1);
}

// ---- the proof: the same body at its new numbers
const h1 = humanOn(next);
if (h1.vertex_count() !== r) fail('the render vertices changed in number');
const dna = JSON.stringify(DNA_DEFAULT);
const view = (h, ptr, k, T = Float32Array) => new T(wasm.memory.buffer, ptr, k).slice();
const snap = (h) => {
  const rep = JSON.parse(h.set_dna(dna));
  if (rep.ok === false) fail(`the default DNA refused: ${JSON.stringify(rep)}`);
  h.bake();
  const o = { pos: view(h, h.position_ptr(), 3 * r), nrm: view(h, h.normal_ptr(), 3 * r), tan: view(h, h.tangent_ptr(), 4 * r), uv: view(h, h.uv_ptr(), 2 * r),
    sw: view(h, h.skin_weight_ptr(), 4 * r), si: view(h, h.skin_index_ptr(), 4 * r, Uint8Array), index: view(h, h.index_ptr(), h.index_count(), Uint32Array), levels: [] };
  h.bake_levels(false);
  for (let l = 0; l < h.level_count(); l++) {
    const k = h.level_vertex_count(l);
    o.levels.push({ pos: view(h, h.level_position_ptr(l), 3 * k), nrm: view(h, h.level_normal_ptr(l), 3 * k), index: h.level_index(l), render: h.level_render(l) });
  }
  return o;
};
const a = snap(h0), b = snap(h1);
const bits = (x) => new Uint32Array(x.buffer, x.byteOffset, x.byteLength >> 2);
const moved = (A, B, k, name) => {
  const ua = A.BYTES_PER_ELEMENT === 4 ? bits(A) : A, ub = B.BYTES_PER_ELEMENT === 4 ? bits(B) : B;
  for (let x = 0; x < r; x++) for (let c = 0; c < k; c++) if (ub[k * x + c] !== ua[k * was[x] + c]) fail(`${name}: render vertex ${x} (was ${was[x]}) differs`);
};
moved(a.pos, b.pos, 3, 'position'); moved(a.nrm, b.nrm, 3, 'normal'); moved(a.tan, b.tan, 4, 'tangent'); moved(a.uv, b.uv, 2, 'uv');
moved(a.sw, b.sw, 4, 'skin weight'); moved(a.si, b.si, 4, 'skin index');
for (let t = 0; t < a.index.length; t++) if (was[b.index[t]] !== a.index[t]) fail(`triangle corner ${t} differs`);
for (let l = 0; l < a.levels.length; l++) {
  const A = a.levels[l], B = b.levels[l], name = NAMES[l];
  if (A.pos.length !== B.pos.length || !bits(A.pos).every((x, i) => x === bits(B.pos)[i]) || !bits(A.nrm).every((x, i) => x === bits(B.nrm)[i])) fail(`${name}: the level's bake differs`);
  if (!A.index.every((x, i) => x === B.index[i])) fail(`${name}: the level's triangles differ`);
  const run = runs[name];
  for (let i = 0; i < B.render.length; i++) {
    const x = B.render[i];
    if (was[x] !== A.render[i]) fail(`${name}: level vertex ${i} gathers another render vertex`);
    if (!(x < run.body || (x >= body && x < body + run.parts))) fail(`${name}: level vertex ${i} (render ${x}) past its runs`);
  }
}
h0.free(); h1.free();

writeFileSync(`${PACK}/base.bin`, next);
console.log(`render_order: ${r} render vertices (the body's ${body}); base.bin ${had.length} -> ${next.length} bytes`);
for (const name of NAMES) {
  const c = counts[name], k = runs[name];
  console.log(`  ${name.padEnd(6)} runs: body 0..${k.body} (${c.body} its own), parts ${body}..${body + k.parts} (${c.parts} its own): ${(100 * (k.body + k.parts) / r).toFixed(1)}% of the vertices`);
}
console.log('  the default DNA baked both ways: every position, normal, tangent, UV, skin weight, triangle and level vertex the same at its new number');
