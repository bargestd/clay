// The grass's makers in Rust (wasm/accra-grass make.rs, plants.rs; wasm/accra-ground turf.rs: the patches' cells and
// triangles) against the TypeScript they replaced (tools/grass/ts/
// blades.ts, noise.ts, plants.ts, page.ts): the same arrays compared, then each timed both ways in turn. CLAUDE.md: "every port is
// proved and benched".
//   node tools/grass/portcheck.mjs [--rounds=15]
import { readFileSync } from 'node:fs';
import { rolldown } from 'rolldown';
import initGround, * as G from '../../src/wasm/ground/accra_ground.js';
import init, { Plant, Tile, noise_texture } from '../../src/wasm/grass/accra_grass.js';

const ROUNDS = +(process.argv.find((a) => a.startsWith('--rounds='))?.slice(9) ?? 15);
await init({ module_or_path: readFileSync(new URL('../../src/wasm/grass/accra_grass_bg.wasm', import.meta.url)) });
await initGround({ module_or_path: readFileSync(new URL('../../src/wasm/ground/accra_ground_bg.wasm', import.meta.url)) });
// (the TypeScript bundled as the game ships it)
const SRC = new URL('./ts/', import.meta.url).pathname;
const bundle = await rolldown({ input: 'old', logLevel: 'silent', plugins: [{ name: 'old', resolveId: (id) => (id === 'old' ? id : null),
  load: (id) => (id === 'old' ? `export * from '${SRC}blades.ts'; export * from '${SRC}noise.ts'; export * from '${SRC}plants.ts'; export * from '${SRC}page.ts';` : null) }] });
const { output } = await bundle.generate({ format: 'esm' });
const { bladeTile, grassNoiseTexture, makePlant, patchCells, ringTris } = await import(`data:text/javascript,${encodeURIComponent(output[0].code)}`);
const SHAPE = { fine: 0, tri: 1, tuft: 2 };
let bad = 0;
/** the most two arrays differ by, and how many numbers do */
function same(name, a, b) {
  if (a.length !== b.length) { console.log(`  ${name}: ${a.length} numbers against ${b.length}`); bad++; return; }
  let n = 0, most = 0;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i]) && a[i] !== b[i]) { n++; most = Math.max(most, Math.abs(a[i] - b[i])); }
  if (n) { console.log(`  ${name}: ${n} of ${a.length} differ, by ${most} at most`); bad++; }
}
const rustTile = (n, s, sh, seed) => { const t = new Tile(n, s, SHAPE[sh], seed); const o = { pos: t.pos(), blade: t.blade(), index: t.index(), per: t.per }; t.free(); return o; };
const rustPlant = (k, l, h, s) => { const p = new Plant(k, l, h, s); const o = { pos: p.pos(), nrm: p.nrm(), col: p.col(), sway: p.sway(), index: p.index() }; p.free(); return o; };

const tiles = [[20, 0.5, 'fine', 1], [90, 2, 'fine', 7], [64, 4, 'tri', 11], [120, 16, 'tri', 4e9], [100, 32, 'tuft', 99]];
for (const t of tiles) { const a = bladeTile(...t), b = rustTile(...t); for (const k of ['pos', 'blade', 'index']) same(`tile ${t.join(' ')} ${k}`, a[k], b[k]); if (a.per !== b.per) bad++; }
same('noise', grassNoiseTexture(), noise_texture());
let pn = 0;
for (let k = 0; k < 8; k++) for (const l of [0, 1]) for (const [h, s] of [[0.3, 17 + k], [0.85, 17 + k], [1.4, 3], [0.12, 900]]) {
  const a = makePlant(k, l, h, s), b = rustPlant(k, l, h, s); pn++;
  for (const f of ['pos', 'nrm', 'col', 'sway', 'index']) same(`plant ${k} level ${l} h ${h} ${f}`, a[f], b[f]);
}
// the page's: forty outlines of 40 to 400 m, a star's worth of bends in each, over a grid of classes
let seed = 5;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const GW = 600, GH = 600, classes = Uint8Array.from({ length: GW * GH }, () => Math.floor(rnd() * 10));
const ringAt = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, q = r * (0.55 + 0.45 * rnd()); return [+(cx + q * Math.cos(a)).toFixed(2), +(cy + q * Math.sin(a)).toFixed(2)]; });
const patches = Array.from({ length: 40 }, (_, k) => { const x = 400 + rnd() * 5200, y = 400 + rnd() * 5200, r = 20 + rnd() * 180; return { orig: ringAt(x, y, r, 24 + k * 3), ring: ringAt(x + 10, y, r, 24 + k * 3), cover: rnd(), hidden: k % 9 === 8 }; });
const kinds = patches.map((_, k) => k % 4);
const flatRings = (rings) => { const start = new Uint32Array(rings.length + 1); rings.forEach((r, i) => { start[i + 1] = start[i] + r.length; }); return [Float64Array.from(rings.flat(2)), start]; };
// (patchCells as it is now: runs from Rust, the classes looked up on the page)
const rustCells = () => {
  const out = new Map(), GROWS = new Set([2, 3, 4, 6]), n = patches.length, [pts, start] = flatRings([...patches.map((p) => p.orig), ...patches.map((p) => p.ring)]);
  const runs = G.ring_cells(pts, start, new Float64Array(2 * n), GW, GH, 0, 6000, 10);
  for (let r = 0; r < runs.length; r += 3) {
    const k = runs[r + 2] - n;
    if (k < 0) { for (let o = runs[r], e = o + runs[r + 1]; o < e; o++) if (GROWS.has(classes[o] & 15)) out.set(o, 1); continue; }
    const p = patches[k], c = p.hidden ? 1 : kinds[k] === 2 ? 3 : kinds[k] === 3 ? 6 : p.cover >= 0.6 ? 2 : p.cover >= 0.2 ? 4 : 1;
    for (let o = runs[r], e = o + runs[r + 1]; o < e; o++) { const b = classes[o] & 15; if (b !== 9 && !(p.hidden && !GROWS.has(b))) out.set(o, c); }
  }
  return out;
};
const tsCells = () => patchCells(patches, kinds, (o) => classes[o], GW, GH, 0, 6000);
const flatMap = (m) => [...m].flat();
same('the patches\' cells', flatMap(tsCells()), flatMap(rustCells()));
const rings = patches.map((p) => p.ring), [rp, rs] = flatRings(rings);
const areaOf = (t) => { let a = 0; for (let i = 0; i < t.length; i += 9) a += Math.abs((t[i + 3] - t[i]) * (t[i + 7] - t[i + 1]) - (t[i + 4] - t[i + 1]) * (t[i + 6] - t[i])) / 2; return a; };
const ringAreaOf = (r) => { let a = 0; r.forEach(([x, y], i) => { const [u, v] = r[(i + 1) % r.length]; a += x * v - u * y; }); return Math.abs(a) / 2; };
rings.forEach((r, i) => { const A = ringAreaOf(r), b = areaOf(G.ring_tris(Float64Array.from(r.flat()), Uint32Array.from([0, r.length]), Float32Array.from([1]))); if (Math.abs(A - b) > 1e-3 * A) { console.log(`  outline ${i}: ${A} m2 but triangles of ${b}`); bad++; } });
console.log(bad ? `${bad} arrays differ` : `the same, number for number: ${tiles.length} tiles, the noise, ${pn} plants, the patches' cells; the outlines' triangles cover them`);

const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
function bench(name, ts, rust) {
  const a = [], b = [];
  for (let i = 0; i < 4; i++) { ts(); rust(); }
  for (let i = 0; i < ROUNDS; i++) { let t = performance.now(); ts(); a.push(performance.now() - t); t = performance.now(); rust(); b.push(performance.now() - t); }
  console.log(`${name.padEnd(34)} TypeScript ${med(a).toFixed(2)} ms | Rust ${med(b).toFixed(2)} ms | ${(med(a) / med(b)).toFixed(1)} times`);
}
bench('a set of blade tiles', () => tiles.forEach((t) => bladeTile(...t)), () => tiles.forEach((t) => rustTile(...t)));
bench('the noise texture', grassNoiseTexture, noise_texture);
const all = (f) => () => { for (let k = 0; k < 8; k++) { f(k, 0, 0.6, 17 + k); f(k, 1, 0.6, 17 + k); } };
bench('the sixteen plant models', all(makePlant), all(rustPlant));
bench('forty patches\' cells', tsCells, rustCells);
bench('their triangles', () => rings.forEach((r) => ringTris(r, 1)), () => G.ring_tris(rp, rs, new Float32Array(rings.length)));
process.exit(bad ? 1 : 0);
