// The ground's height, lookup by lookup: the TypeScript of src/gen/terrainSampler.ts (from a copy of src/ as it was)
// against wasm/accra-ground, over the real terrain with its coast, gradings, saved sculpting and a road bed. Every kind of
// lookup is compared bit for bit at a few hundred thousand points (the sculpted blocks, the cuttings, the coast and the
// edge of the detail map among them), then timed: the TypeScript, one wasm call a lookup, and a batch.
//   node tools/terrain/lookups.mjs <folder with the old src/> [--points=200000]
import { createServer } from 'vite';
import { rolldown } from 'rolldown';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { terrainOf } from './terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, OLD = resolve(process.argv[2]);
const N = +(process.argv.find((a) => a.startsWith('--points='))?.slice(9) ?? 200000);
const tmp = mkdtempSync(join(tmpdir(), 'lookups-'));
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const { terrain: T } = await terrainOf(vite, ROOT);
  // (bundled, as the game ships it: vite's dev modules read each other's constants through getters)
  const b = await rolldown({ input: join(OLD, 'src/gen/terrainSampler.ts'), logLevel: 'silent' });
  await b.write({ file: join(tmp, 'ts.mjs'), format: 'esm' });
  const ts = await import(join(tmp, 'ts.mjs')), G = await import(join(ROOT, 'src/wasm/ground/accra_ground.js'));
  const { memory } = G.initSync({ module: readFileSync(join(ROOT, 'src/wasm/ground/accra_ground_bg.wasm')) });

  const was = new ts.TerrainSampler(T), d = T.detail, r = T.ring, g = T.grade, c = T.coast, sc = T.sculpt;
  const before = memory.buffer.byteLength, now = new G.GroundTerrain(d.data, d.w, d.h, Float64Array.from(d.bounds), d.res, r.data, r.w, r.h, Float64Array.from(r.bounds), r.res, T.hOffset, T.hStep);
  if (c) now.coast(Float64Array.from(c.bounds), c.res, c.w, c.h, c.rows, c.data);
  if (g) {
    const z = new Float32Array(g.patches.reduce((n, p) => n + 3 * p.hi.length, 0));
    let o = 0;
    for (const p of g.patches) for (const a of [p.hi, p.lo, p.sd]) { z.set(a, o); o += a.length; }
    now.grade(g.x0, g.y1, g.res, Int32Array.from(g.patches.flatMap((p) => [p.i0, p.j0, p.w, p.h])), z);
  }
  if (sc) { now.sculpt(sc.x0, sc.y0, sc.chunk, sc.gx, sc.gy); for (const k in sc.tiles) now.sculpt_tile(...k.split(',').map(Number), sc.tiles[k]); }
  // a road bed: bumps in a chunk in three, so both its triangles and its empty chunks are met
  const bed = new ts.RoadBed(d.bounds), bedR = new G.GroundBed(d.bounds[0], d.bounds[3], bed.gx, bed.gy);
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < bed.gx; i++) for (let j = 0; j < bed.gy; j++) if ((i + j) % 3 === 0) { const t = Float32Array.from({ length: 4096 }, () => rnd() * 0.2 - 0.1); bed.set(i, j, t); bedR.set(i, j, t); }
  was.bed = bed; now.bed(bedR);
  const wasM = new ts.MeshGround(was, bed), nowM = G.GroundMesh.on_bed(now, bedR);
  console.log(`wasm memory: ${((memory.buffer.byteLength) / 1048576).toFixed(1)} MB (${(before / 1048576).toFixed(1)} before the ground)`);

  // ---- the points: over the detail map, round its edge and out over the ring, in the sculpted blocks, the cuttings, by the sea
  const P = new Float64Array(2 * N), [x0, y0, x1, y1] = d.bounds, put = (k, x, y) => { P[2 * k] = x; P[2 * k + 1] = y; };
  const tiles = Object.keys(sc?.tiles ?? {}).map((k) => k.split(',').map(Number));
  for (let k = 0; k < N; k++) {
    const w = k % 8;
    if (w === 1) put(k, x0 - 900 + rnd() * (x1 - x0 + 1800), rnd() < 0.5 ? y0 - 900 + rnd() * 1800 : y1 - 900 + rnd() * 1800);
    else if (w === 2 && tiles.length) { const [i, j] = tiles[k % tiles.length]; put(k, sc.x0 + (i - 0.02 + rnd() * 1.04) * sc.chunk, sc.y0 + (j - 0.02 + rnd() * 1.04) * sc.chunk); }
    else if (w === 3 && g) { const p = g.patches[(k >> 3) % g.patches.length]; put(k, g.x0 + (p.i0 - 2 + rnd() * (p.w + 4)) * g.res, g.y1 - (p.j0 - 2 + rnd() * (p.h + 4)) * g.res); }
    else if (w === 4 && c) { const j = Math.floor(rnd() * c.h), a = c.rows[4 * j], e = c.rows[4 * j + 1]; put(k, c.bounds[0] + (a + rnd() * Math.max(1, e - a)) * c.res, c.bounds[3] - (j + rnd()) * c.res); }
    // (on the mesh's and the lattice's own lines)
    else if (w === 5) put(k, x0 + Math.floor(rnd() * 14000) * 3.90625, y0 + Math.floor(rnd() * 8600) * 3.90625);
    else put(k, x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0));
  }
  const kinds = [
    ['heightAt', (x, y) => was.heightAt(x, y), (x, y) => now.height_at(x, y)],
    ['unsculptedAt', (x, y) => was.unsculptedAt(x, y), (x, y) => now.unsculpted_at(x, y)],
    ['highAt', (x, y) => was.highAt(x, y), (x, y) => now.high_at(x, y)],
    ['naturalAt', (x, y) => was.naturalAt(x, y), (x, y) => now.natural_at(x, y)],
    ['bareAt', (x, y) => was.bareAt(x, y), (x, y) => now.bare_at(x, y)],
    ['baseAt', (x, y) => was.baseAt(x, y), (x, y) => now.base_at(x, y)],
    ['drawnAt', (x, y) => was.drawnAt(x, y), (x, y) => now.drawn_at(x, y, false)],
    ['sample', (x, y) => was.sample(d, x, y), (x, y) => now.sample(0, x, y)],
    ['Mesh.at', (x, y) => wasM.at(x, y), (x, y) => nowM.at(x, y, false)],
    ['Mesh.at high', (x, y) => wasM.at(x, y, true), (x, y) => nowM.at(x, y, true)],
    ['Mesh.roadAt', (x, y) => wasM.roadAt(x, y), (x, y) => nowM.road_at(x, y, false)],
    ['Mesh.flatAt', (x, y) => wasM.flatAt(x, y, true), (x, y) => nowM.flat_at(x, y, true)],
    ['Bed.at', (x, y) => bed.at(x, y), (x, y) => bedR.at(x, y)],
    ['fineOff', (x, y) => +was.fineOff(x, y), (x, y) => +now.fine_off(x, y)],
  ];
  for (const [name, a, z] of kinds) {
    let bad = 0, first = '';
    for (let k = 0; k < N; k++) { const p = a(P[2 * k], P[2 * k + 1]), q = z(P[2 * k], P[2 * k + 1]); if (!Object.is(p, q) && !bad++) first = `${P[2 * k]}, ${P[2 * k + 1]}: ${p} / ${q}`; }
    console.log(`${name.padEnd(13)} ${N} points, ${bad ? `${bad} DIFFER, the first at ${first}` : 'every one the same'}`);
    if (bad) process.exitCode = 1;
  }
  for (const [ci, cj] of tiles) { const p = was.sculpt.chords(ci, cj), q = now.chords(ci, cj); if (p.some((v, k) => !Object.is(v, q[k]))) { console.log('chords differ', ci, cj); process.exitCode = 1; } }

  // ---- the times: points along streets of a chunk (what a job asks for: one after another, a metre or two apart) and
  // scattered over the city (the worst for the caches)
  const M = 60000, near = new Float64Array(2 * M);
  for (let k = 0, x = 0, y = 0, a = 0; k < M; k++) { if (k % 200 === 0) { x = x0 + 25000 + rnd() * 500; y = y0 + 15000 + rnd() * 500; a = rnd() * 6.28; } x += Math.cos(a) * 1.5; y += Math.sin(a) * 1.5; near[2 * k] = x; near[2 * k + 1] = y; }
  const far = P.subarray(0, 2 * M), med = (v) => v.sort((p, q) => p - q)[v.length >> 1];
  const time = (f) => { const t = performance.now(); f(); return ((performance.now() - t) * 1e6) / M; };
  let sink = 0;
  const batch = (heights) => (Q) => {
    const at = now.room(2 * M);
    new Float64Array(memory.buffer, at, 2 * M).set(Q);
    heights();
    sink += new Float64Array(memory.buffer, now.out_ptr(), M)[5];
  };
  const batches = { heightAt: batch(() => now.heights(M, false)), 'Mesh.at': batch(() => nowM.heights(M, false)) };
  console.log('\nns a lookup             along a street: TypeScript, wasm one by one, wasm batch   |   scattered');
  for (const [name, a, z] of kinds) {
    const out = [];
    for (const Q of [near, far]) {
      const t = { a: [], z: [], b: [] };
      const loop = (f) => () => { for (let k = 0; k < M; k++) sink += f(Q[2 * k], Q[2 * k + 1]); };
      for (let k = 0; k < 25; k++) { t.a.push(time(loop(a))); t.z.push(time(loop(z))); if (batches[name]) t.b.push(time(() => batches[name](Q))); }
      out.push([t.a, t.z, t.b].map((v) => (v.length ? med(v).toFixed(1) : '').padStart(7)).join(' '));
    }
    console.log(`${name.padEnd(13)} ${out.join('   |   ')}`);
  }
  if (sink === 1) console.log(sink);
} finally { await vite.close(); rmSync(tmp, { recursive: true, force: true }); }
process.exit();
