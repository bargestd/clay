// What the TV aerials (wasm/accra-aerials) cost the CPU, in Node on the built module: `place` for a dense chunk's
// buildings (the generation worker's share of a building-detail job), and on the page's side `set` for a chunk's
// records and `select` over a city's worth held (what a refresh costs, on 8 m of travel or a view change). Buildings are
// made up: rectangles 8 to 18 m, compound houses and bungalows mostly, informal and planned, half pitched, as dense as
// Nima (about 600 a chunk). Prints the medians of --rounds runs.
//   node tools/looks/aerialbench.mjs [--rounds=40] [--buildings=600] [--chunks=60]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';
import { initSync, place, Aerials } from '../../src/wasm/aerials/accra_aerials.js';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const ROUNDS = Number(opt('rounds', 40)), NB = Number(opt('buildings', 600)), NC = Number(opt('chunks', 60));
initSync({ module: readFileSync(join(ROOT, 'src/wasm/aerials/accra_aerials_bg.wasm')) });

let s = 12345;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const P = 14;
/** a chunk of made-up buildings, 250 m square */
function chunk(ox, oy) {
  const rings = new Float32Array(NB * 8), lens = new Uint16Array(NB), params = new Float32Array(NB * P), seeds = new Uint32Array(NB), party = new Uint32Array(NB);
  for (let b = 0; b < NB; b++) {
    const cx = ox + rnd() * 250, cy = oy + rnd() * 250, w = 8 + rnd() * 10, d = 8 + rnd() * 10, a = rnd() * Math.PI;
    const c = Math.cos(a), sn = Math.sin(a);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], k) => { rings[b * 8 + k * 2] = cx + (u * w * c - v * d * sn) / 2; rings[b * 8 + k * 2 + 1] = cy + (u * w * sn + v * d * c) / 2; });
    lens[b] = 4;
    const typ = [1, 1, 1, 2, 2, 3, 4, 5, 6][(rnd() * 9) | 0], ctx = rnd() < 0.6 ? 0 : 2, style = [0, 1, 2, 3, 4][(rnd() * 5) | 0];
    const floors = 1 + ((rnd() * 3) | 0), g = 40 + rnd() * 5;
    params.set([typ, ctx, style, g + floors * 3.1, g, 0.1 + rnd() * 0.15, 1.6, style === 0 || style === 4 ? 0.9 : 0, floors, 0.4, w * d, -1, -1, 0], b * P);
    seeds[b] = (rnd() * 4294967295) >>> 0;
  }
  return { rings, lens, params, seeds, party };
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

// place: the worker's share of one chunk
const ch = Array.from({ length: NC }, (_, i) => chunk((i % 8) * 250, ((i / 8) | 0) * 250));
const placed = ch.map((c) => place(c.rings, c.lens, c.params, c.seeds, c.party, 1));
const tp = [];
for (let r = 0; r < ROUNDS; r++) { const c = ch[r % NC]; const t = performance.now(); place(c.rings, c.lens, c.params, c.seeds, c.party, 1); tp.push(performance.now() - t); }
const per = placed.reduce((n, p) => n + p.length / 6, 0) / NC;
console.log(`place: ${med(tp).toFixed(3)} ms a chunk of ${NB} buildings (median of ${ROUNDS}), ${per.toFixed(0)} aerials a chunk`);

// set: a chunk's records into the page's store
const A = new Aerials();
const ts = [];
placed.forEach((p, i) => { const t = performance.now(); A.set(i, p); ts.push(performance.now() - t); });
console.log(`set: ${med(ts).toFixed(3)} ms a chunk (median of ${NC}), ${A.total()} held`);

// select: a refresh over all held, the view keeping half the ground (x > its middle) and near ones
const view = new Float32Array(33);
view[0] = 1; view[7] = 10;
for (let k = 0; k < 6; k++) view.set([0, 0, 0, 1], 9 + k * 4);
const tsel = [];
for (let r = 0; r < ROUNDS; r++) {
  const cx = 300 + (r % 10) * 120, cz = -(300 + ((r / 10) | 0) * 100);
  view.set([1, 0, 0, -cx], 9); view[1] = cx; view[2] = 45; view[3] = cz;
  const t = performance.now(); A.select(view, cx, 45 + 1.7, cz, 25, 87.5, 200); tsel.push(performance.now() - t);
}
let shown = 0; for (let k = 0; k < 9; k++) shown += A.count(k);
console.log(`select: ${med(tsel).toFixed(3)} ms a refresh over ${A.total()} held (median of ${ROUNDS}), ${shown} chosen at the last`);
