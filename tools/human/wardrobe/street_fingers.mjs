// The street people's fingers (22 Dec 2026, Kobina's beach bars: the people drinking lifted an open, empty hand).
//   node tools/human/wardrobe/street_fingers.mjs [--variant <id>]
// Adam's street skin has forty-eight bones, thirty of them the fingers' (three a finger), and the street pack folded those
// into the hands (street_pack.mjs: Fitter.skinned(2)), so the game could not close a hand round anything. This writes what
// was folded away, from Adam's own bake of each body (nothing worked out anew): the body's forty-eight joints and its lips
// in the street rest, and for each vertex of its hands (the editor's mesh, which every level's vertices are taken from) where it is
// and the four bones that carry it. tools/npc/people/fingers.py puts them back into the game's packs by where each vertex is.
// Writes public/data/v1/npc/human/dressed/fingers.json and fingers.bin (a vertex: x y z as f32, 4 bones, 4 weights of 255).
import '../ts_hooks.mjs';
import { Worker } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { here } from '../../clay.mjs';
import { PACK } from './lib.mjs';

const at = process.argv.indexOf('--variant'), only = at > 0 ? process.argv[at + 1] : null;
const OUT = here('public/data/v1/npc/human/dressed/fingers');
// (the hooks that compile Adam's TypeScript, in the worker's own thread too: Node strips types only)
const worker = new Worker(here('tools/human/node_worker.mjs'), { execArgv: ['--import', pathToFileURL(here('tools/human/ts_hooks.mjs')).href] });
let nextId = 1;
const wait = new Map();
worker.on('message', (m) => { wait.get(m.id)?.(m); wait.delete(m.id); });
const ask = (req) => new Promise((ok) => { const id = nextId++; wait.set(id, ok); worker.postMessage({ ...req, id }); });
const load = await ask({ type: 'load', url: pathToFileURL(here('public/data/v1/npc/human/')).href });
if (load.type !== 'load') throw new Error(`load: ${JSON.stringify(load).slice(0, 200)}`);
const { skin } = load.topology;
if (skin.bones.length !== 48) throw new Error(`the street skin has ${skin.bones.length} bones, not 48`);
// (the middle of the upper and of the lower lip: where a glass is put to: street_holds.mjs)
const { renderTopology } = await import('../../../src/human/contract.ts');
const raw = readFileSync(here('public/data/v1/npc/human/base.bin')), BASE = renderTopology(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const face = JSON.parse(readFileSync(here('public/data/v1/npc/human/face.json'), 'utf8'));
const LIPS = ['upper-lip', 'lower-lip'].map((id) => { const l = face.landmarks.find((q) => q.id === id); if (!l) throw new Error(`face.json has no ${id}`); return BASE.of[l.vertex]; });
const hands = new Set(skin.bones.map((b, k) => (k > 17 || /^hand[LR]$/.test(b) ? k : -1)).filter((k) => k >= 0));
const out = { version: 1, bones: skin.bones.slice(18), variants: {} }, parts = [], n = skin.index.length / 4;
let size = 0;
for (const v of JSON.parse(readFileSync(`${PACK}/archetypes.json`, 'utf8')).variants) {
  if (only && only !== v.id) continue;
  const b = await ask({ type: 'bake', dna: JSON.stringify(v.dna), pose: 'street', levels: true });
  if (b.type !== 'bake') throw new Error(`bake ${v.id}: ${b.type}`);
  const P = b.bake.position, keep = [];
  if (b.bake.street.length !== 144 || P.length !== 3 * n) throw new Error(`${v.id}: ${b.bake.street.length / 3} joints, ${P.length / 3} vertices for a skin of ${n}`);
  for (let r = 0; r < n; r++) for (let q = 0; q < 4; q++) if (skin.weight[4 * r + q] > 0 && hands.has(skin.index[4 * r + q])) { keep.push(r); break; }
  const buf = Buffer.alloc(keep.length * 20);
  let fingers = 0;
  keep.forEach((r, k) => {
    for (let a = 0; a < 3; a++) buf.writeFloatLE(P[3 * r + a], k * 20 + a * 4);
    // (the weights as the street pack keeps them: of 255, what rounding leaves on the heaviest)
    const all = [0, 1, 2, 3].reduce((s, q) => s + skin.weight[4 * r + q], 0), w = [0, 1, 2, 3].map((q) => Math.round((skin.weight[4 * r + q] / all) * 255));
    w[w.indexOf(Math.max(...w))] += 255 - w.reduce((s, x) => s + x, 0);
    for (let q = 0; q < 4; q++) { buf[k * 20 + 12 + q] = skin.index[4 * r + q]; buf[k * 20 + 16 + q] = w[q]; }
    if (skin.index[4 * r] > 17) fingers++;
  });
  const lips = LIPS.map((r) => [0, 1, 2].map((a) => P[3 * r + a]));
  out.variants[v.id] = { joints: Array.from(b.bake.street, (x) => +x.toFixed(5)), lips: lips.map((l) => l.map((x) => +x.toFixed(5))), at: size, count: keep.length };
  parts.push(buf); size += buf.length;
  console.log(`${v.id}: ${keep.length} vertices of the hands, ${fingers} mostly a finger's`);
}
if (only) console.log('one body alone: nothing written');
else { writeFileSync(`${OUT}.bin`, Buffer.concat(parts)); writeFileSync(`${OUT}.json`, JSON.stringify(out)); console.log(`${OUT}.bin: ${(size / 1e3).toFixed(0)} kB`); }
await worker.terminate();
