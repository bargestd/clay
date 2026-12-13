// node tools/human/archetypes.mjs [--count=1200] [--seed=10]: the crowd's archetype variants and the identity row
// (PROMPT §11.2, ADR-0002, ADR-0014), Adam's own work only (nothing of Clay's is built, run or measured here):
//   1. a population of `count` DNAs drawn, seeded, from a distribution (until Phase 11's designer-authored ones exist,
//      PROVISIONAL below: an Accra street's ages, sexes and builds, the pack's face presets);
//   2. each baked into the street rest in src/human/worker.ts (a Node worker thread, node_worker.mjs), its render
//      vertices the near and middle levels use kept (.cache/human/population.bin, int16 at 0.1 mm, ±3.2 m);
//   3. archetypes.py cluster: per sex and age band, after each person's `scale` and `build` (what Clay's people shader
//      already varies) are taken out, k-means into the variants (as many as today's people bodies, so no draw is added);
//      each variant's DNA is its members' mean;
//   4. the variants' DNAs baked;
//   5. archetypes.py basis: each member against its variant, scale and build fitted out; the residual's principal
//      components, body and face apart (the head bone's weight splits them), measured on held-out members for k = 0..8;
//      the pack's archetypes.json and identity.bin, docs/adam/phase-10/identity-k.{json,png}, identity-faces.png.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { here } from '../clay.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const count = Number(opt('count', '1200')), seed = Number(opt('seed', '10'));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const cache = here('.cache/human');
mkdirSync(cache, { recursive: true });

/** until Phase 11: a street's people. Ages: Ghana's census shares, weighted to who is out on a street (fewer infants and
 *  very old); children 5-12 as ped.rs makes them. Builds: the DNA's own 0-1 sliders, about their middle, weight and
 *  body fat together. Faces: one to three of the pack's presets, now and then a region from another */
export const PROVISIONAL = {
  sexMale: 0.5,
  ages: [[5, 12, 0.12], [13, 17, 0.1], [18, 29, 0.28], [30, 44, 0.25], [45, 64, 0.18], [65, 85, 0.07]],
  body: { height: [0.5, 0.17], weight: [0.5, 0.16], muscle: [0.5, 0.15], bodyFat: [0.5, 0.15], fatWithWeight: 0.6 },
  face: { presets: [1, 3], regionChance: 0.35 },
};

function rng(s) {
  let a = s >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const r3 = (x) => Math.round(x * 1000) / 1000;

function population(manifest, n, s) {
  const r = rng(s), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const presets = manifest.presets.map((p) => p.id), regions = ['brow', 'eyes', 'nose', 'cheeks', 'mouth', 'jaw', 'chin', 'ears'];
  const P = PROVISIONAL, total = P.ages.reduce((a, b) => a + b[2], 0), out = [];
  for (let i = 0; i < n; i++) {
    let u = r() * total, band = P.ages[0];
    for (const b of P.ages) { if (u < b[2]) { band = b; break; } u -= b[2]; }
    const age = band[0] + r() * (band[1] + 1 - band[0]), male = r() < P.sexMale;
    const g = (k) => P.body[k][0] + P.body[k][1] * gauss();
    const weight = clamp01(g('weight')), f = P.body.fatWithWeight;
    const bodyFat = clamp01(P.body.bodyFat[0] + P.body.bodyFat[1] * (f * (weight - 0.5) / P.body.weight[1] + Math.sqrt(1 - f * f) * gauss()));
    const k = P.face.presets[0] + Math.floor(r() * (P.face.presets[1] - P.face.presets[0] + 1)), picked = new Set();
    while (picked.size < k) picked.add(presets[Math.floor(r() * presets.length)]);
    const regionBlends = {};
    if (r() < P.face.regionChance) regionBlends[regions[Math.floor(r() * regions.length)]] = [{ presetId: presets[Math.floor(r() * presets.length)], weight: r3(0.3 + 0.6 * r()) }];
    out.push({
      schemaVersion: 1,
      body: { age: r3(age), sex: r3(male ? 0.8 + 0.2 * r() : 0.2 * r()), height: r3(clamp01(g('height'))), weight: r3(weight), muscle: r3(clamp01(g('muscle'))), bodyFat: r3(bodyFat), proportions: {}, regionalShape: {} },
      face: { presetBlend: [...picked].map((id) => ({ presetId: id, weight: r3(0.3 + 0.7 * r()) })), regionBlends, sculpt: {}, asymmetry: 0 },
    });
  }
  return out;
}

const worker = new Worker(here('tools/human/node_worker.mjs'));
const waiting = new Map();
let nextId = 1;
worker.on('message', (m) => { waiting.get(m.id)?.(m); waiting.delete(m.id); });
worker.on('error', (e) => { console.error(e); process.exit(1); });
const ask = (req) => new Promise((resolve) => { const id = nextId++; waiting.set(id, resolve); worker.postMessage({ ...req, id }); });
const pack = here('public/data/v1/npc/human/');
const loaded = await ask({ type: 'load', url: pathToFileURL(pack).href });
if (loaded.type !== 'load') { console.error(loaded); process.exit(1); }
const topo = loaded.topology;
if (topo.levels?.length !== 4) { console.error('the pack has no levels: node tools/py.mjs tools/human/levels.py'); process.exit(1); }
const [, near, middle] = topo.levels;
// the render vertices the near and the middle levels use, in one list
const U = [...new Set([...near.render, ...middle.render])].sort((a, b) => a - b), at = new Map(U.map((r, i) => [r, i]));
const nearIdx = Uint32Array.from(near.render, (r) => at.get(r)), middleIdx = Uint32Array.from(middle.render, (r) => at.get(r));
// (the near level's body triangles in U, for the sheets)
const body = near.groups.find((g) => g.part < 0);
const nearTris = Uint32Array.from(near.index.subarray(body.first, body.first + body.count), (k) => nearIdx[k]);
const skinI = new Uint8Array(4 * U.length), skinW = new Float32Array(4 * U.length);
U.forEach((r, i) => { for (let k = 0; k < 4; k++) { skinI[4 * i + k] = topo.skin.index[4 * r + k]; skinW[4 * i + k] = topo.skin.weight[4 * r + k]; } });
log(`the near and middle levels' render vertices: ${U.length} (near ${near.vertices}, middle ${middle.vertices})`);

/** bake DNAs and write their positions at U: a JSON header, then the arrays, each at a 4-byte boundary */
async function bakeTo(file, dnas, label) {
  const pos = new Int16Array(dnas.length * U.length * 3), heights = new Float32Array(dnas.length);
  const t0 = performance.now();
  for (const [i, dna] of dnas.entries()) {
    const r = await ask({ type: 'bake', dna: JSON.stringify(dna), pose: 'street' });
    if (r.type !== 'bake') { console.error(label, i, JSON.stringify(r).slice(0, 300)); process.exit(1); }
    const p = r.bake.position, o = i * U.length * 3;
    let top = 0;
    for (let j = 0; j < U.length; j++) for (let a = 0; a < 3; a++) {
      const x = p[3 * U[j] + a];
      if (a === 1) top = Math.max(top, x);
      pos[o + 3 * j + a] = Math.max(-32767, Math.min(32767, Math.round(x * 10000)));
    }
    heights[i] = top;
    if ((i + 1) % 200 === 0) log(`${label}: ${i + 1} of ${dnas.length} baked (${((performance.now() - t0) / (i + 1)).toFixed(1)} ms each)`);
  }
  const arrays = { pos, heights, nearIdx, middleIdx, nearTris, skinI, skinW };
  const header = { members: dnas.length, vertices: U.length, quantum: 1 / 10000, arrays: {} };
  let off = 0;
  for (const [k, a] of Object.entries(arrays)) { header.arrays[k] = { type: a.constructor.name, offset: off, length: a.length }; off += Math.ceil(a.byteLength / 4) * 4; }
  const head = Buffer.from(JSON.stringify(header).padEnd(Math.ceil((JSON.stringify(header).length + 4) / 4) * 4 - 4, ' '));
  const fd = openSync(file, 'w'), len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  writeSync(fd, len); writeSync(fd, head);
  for (const a of Object.values(arrays)) {
    writeSync(fd, new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    const pad = Math.ceil(a.byteLength / 4) * 4 - a.byteLength;
    if (pad) writeSync(fd, new Uint8Array(pad));
  }
  closeSync(fd);
}

const manifest = JSON.parse(readFileSync(here('public/data/v1/npc/human/human.json'), 'utf8'));
const dnas = population(manifest, count, seed);
writeFileSync(`${cache}/population.json`, JSON.stringify({ seed, distribution: PROVISIONAL, dnas }));
await bakeTo(`${cache}/population.bin`, dnas, 'the population');
const py = (...a) => { const r = spawnSync('node', [here('tools/py.mjs'), here('tools/human/archetypes.py'), ...a], { stdio: 'inherit' }); if (r.status !== 0) process.exit(r.status ?? 1); };
py('cluster');
const variants = JSON.parse(readFileSync(`${cache}/archetypes-cluster.json`, 'utf8')).variants;
await bakeTo(`${cache}/archetypes.bin`, variants.map((v) => v.dna), 'the variants');
await worker.terminate();
py('basis');
