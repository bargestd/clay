// The ground in Rust (wasm/accra-ground) while it is edited, and the workers the generation check (portcheck.mjs) does not
// run: the place worker's sculpt strokes (raise, lower, flatten, smooth, erosion; over sculpted, graded and untouched
// ground, across blocks' edges), its sea bed before and after heightmap rows change, the chunks a generation worker makes
// again after the strokes, the track worker's rows before and after a road bed, and every footbridge and interchange the
// structures worker builds. All from a copy of src/ as it was and from src/ now, every array bit for bit.
//   node tools/terrain/editcheck.mjs <folder with the old src/> [--new=<folder with the new src/>]
import { createServer } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serveFiles, terrainOf, workerOf } from './terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, OLD = resolve(process.argv[2]), NEW = process.argv.find((a) => a.startsWith('--new=')), roots = { '/old/': OLD, '/new/': NEW ? resolve(NEW.slice(6)) : ROOT };
serveFiles(ROOT, roots);
const TIMES = new Set(['genMs', 'ms', 'fetchMs', 'fetchBytes', 'id', 'extents']);
let arrays = 0, values = 0, failed = 0;
const bad = new Map();
function same(p, q, at) {
  const note = (s) => { const k = at.replace(/\d+/g, 'n'); bad.has(k) ? bad.get(k).n++ : bad.set(k, { n: 1, s: `${at}: ${s}` }); };
  if (ArrayBuffer.isView(p) && ArrayBuffer.isView(q)) {
    arrays++; values += p.length;
    if (p.constructor.name !== q.constructor.name || p.length !== q.length) return note(`${p.length} / ${q.length}`);
    for (let i = 0; i < p.length; i++) if (!Object.is(p[i], q[i])) return note(`from ${i}: ${p[i]} / ${q[i]}`);
    return;
  }
  if (typeof p !== 'object' || !p || !q || typeof q !== 'object') { values++; if (!Object.is(p, q)) note(`${p} / ${q}`); return; }
  for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) if (!TIMES.has(k)) same(p[k], q[k], `${at}.${k}`);
}
function tell(what) {
  if (!arrays && !values) throw new Error(`${what}: nothing compared`);
  console.log(`${what}: ${arrays} arrays, ${(values / 1e6).toFixed(2)} M values, ${bad.size ? `${bad.size} kinds differ` : 'every one the same'}`);
  for (const b of [...bad.values()].slice(0, 8)) console.log('  ', b.n, b.s);
  if (bad.size) failed++;
  bad.clear(); arrays = values = 0;
}

const servers = [];
try {
  const trees = [];
  for (const base of ['/old/', '/new/']) {
    const v = await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', resolve: { alias: { '@sculptor': join(roots[base], 'src/editor/vendor/sculptor') } }, define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
    servers.push(v); trees.push(v);
  }
  const { terrain: T, world, manifest } = await terrainOf(trees[0], ROOT, '/old/'), { frame } = manifest, D = frame.detail;
  const pair = async (file, init, key) => { const out = []; for (const v of trees) { const w = await workerOf(() => v.ssrLoadModule(file)); await w.ask(structuredClone(init), key); out.push(w); } return out; };
  const both = async ([a, b], m, key) => [await a.ask(structuredClone(m), key), await b.ask(structuredClone(m), key)];
  let id = 1;

  // ---- the strokes
  const place = await pair('/src/workers/place.worker.ts', { id: 0, type: 'init', terrain: T, classes: null, dataRoot: '/data/v1/', frame: { detail: D, chunk: frame.chunk, chunksX: frame.chunkGrid[0], chunksY: frame.chunkGrid[1] } }, 0);
  const [si, sj] = Object.keys(T.sculpt.tiles)[0].split(',').map(Number), g = T.grade.patches[0];
  const spots = [[D[0] + (si + 0.5) * 500, D[1] + (sj + 0.5) * 500], [D[0] + (si + 1) * 500 + 3, D[1] + (sj + 1) * 500 - 2], [T.grade.x0 + (g.i0 + g.w / 2) * T.grade.res, T.grade.y1 - (g.j0 + g.h / 2) * T.grade.res], [D[0] + 20250, D[1] + 13010]];
  const touched = {};
  for (const [n, [x, y]] of spots.entries()) for (const [t, tool] of ['sculpt.raise', 'sculpt.lower', 'sculpt.flatten', 'sculpt.smooth', 'sculpt.erosion'].entries()) for (let k = 0; k < 4; k++) {
    const m = { id: id++, type: 'sculptstamp', stroke: `s${n}-${t}`, tool, sign: 1, only: null, smooth: t % 2 ? 0.5 : 0, x: x + k * 9, y: y - k * 7, brush: { radius: 12 + 15 * t, strength: 0.6, falloff: 0.5, noiseScale: 0.1, octaves: 4, iterations: 8, targetHeight: 0 } };
    const [p, q] = await both(place, m, m.id);
    if (!p.ok || !q.ok) throw new Error(`${p.error}\n${q.error}`);
    same(p.data, q.data, tool);
    Object.assign(touched, q.data.tiles);
  }
  tell(`sculpt strokes, ${Object.keys(touched).length} blocks`);

  // ---- the sea bed, before and after rows of the heightmaps change under it
  const sea = { type: 'seabed', keys: Object.keys(touched), cap: 2 }, rows = (h, j0, n) => [j0, h.data.slice(j0 * h.w, (j0 + n) * h.w).map((v, i) => v + (i % 5))];
  for (const at of ['before', 'after']) {
    const [p, q] = await both(place, { ...sea, id: ++id }, id); same(p.data, q.data, `sea bed ${at}`);
    if (!p.data?.length) throw new Error(`the sea bed: nothing came back ${p.error ?? ''}`);
    if (at === 'before') await both(place, { id: ++id, type: 'heights', detail: rows(T.detail, 300, 500), ring: rows(T.ring, 400, 400) }, id);
  }
  const m = { id: ++id, type: 'sculptstamp', stroke: 'last', tool: 'sculpt.raise', sign: 1, only: null, smooth: 0, x: spots[0][0], y: spots[0][1], brush: { radius: 60, strength: 0.6, falloff: 0.5 } };
  const [p, q] = await both(place, m, m.id); same(p.data, q.data, 'a stroke on the changed rows');
  tell('the sea bed, and a stroke on changed rows');

  // ---- the structures (before the generation workers: all the workers here share one copy of the modules, and those
  // make their own module the ground's, where the structures' kit is not)
  const st = [];
  for (const v of trees) { const w = await workerOf(() => v.ssrLoadModule('/src/workers/structures.worker.ts')); w.send({ type: 'init', terrain: structuredClone(T), nearTops: true, concrete: true }); st.push(w); }
  const { FOOTBRIDGE_SITES } = await trees[0].ssrLoadModule('/src/roads/footbridges.gen.ts'), { INTERCHANGE_SITES } = await trees[0].ssrLoadModule('/src/roads/interchanges.gen.ts');
  // (an interchange also moved a little, so its decks take the ground's heights)
  for (const [kind, sites, off] of [['footbridge', FOOTBRIDGE_SITES, 0], ['interchange', INTERCHANGE_SITES, 0], ['interchange', INTERCHANGE_SITES, 7]]) for (const s of sites) {
    const n = `${s.id}+${off}`, [o, w] = await both(st, { type: 'build', req: 1, id: n, site: s.id, kind, x: s.x + off, y: s.y - off, heading: s.heading ?? 0 }, n);
    if (!o.meshes) throw new Error(`${s.id}: not built`);
    same(o, w, `${kind} ${n}`);
  }
  tell(`${FOOTBRIDGE_SITES.length} footbridges, ${INTERCHANGE_SITES.length} interchanges in place and moved`);

  // ---- the chunks made again over the strokes
  const pk = (k, i, j) => { const f = `packs/${k}_${i}_${j}.bin`; return existsSync(join(ROOT, 'public/data/v1', f)) ? f : ''; };
  const gens = [];
  for (const v of trees) {
    const w = await workerOf(() => v.ssrLoadModule('/src/workers/gen.worker.ts'));
    w.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: frame.chunk, workerIndex: 0, m5: true, hero: true, fuel: true, wear: true, concrete: true, crossings: true, track: true, gates: true, roofKit: 1, terrain: structuredClone(T) });
    w.send({ type: 'edits', blocks: structuredClone(world.blocks), fuel: world.fuel ?? undefined });
    gens.push(w);
  }
  const jobs = async (tag) => {
    for (const k in touched) {
      const [ci, cj] = k.split(',').map(Number), i = ci >> 2, j = cj >> 2, r = pk('r', i, j), b = pk('p', i, j), w = pk('w', i, j);
      for (const [kind, file] of [['roads', r], ['detail', r], ['buildings', b], ['walls', w], ['collide', b && `b|${b}|${w}||${r}`], ['collide', r && `r|${r}`], ['collide', r && `d|${r}`]]) {
        if (!file) continue;
        const [o, n] = await both(gens, { type: 'chunk', id: ++id, ci, cj, file, kind }, id);
        same(o, n, `${tag} ${kind}`);
      }
    }
  };
  await jobs('before');
  for (const w of gens) w.send({ type: 'sculpt', grid: { x0: D[0], y0: D[1], chunk: frame.chunk, gx: frame.chunkGrid[0], gy: frame.chunkGrid[1] }, tiles: structuredClone(touched) });
  await jobs('after');
  tell('the chunks before and after the strokes');

  // ---- the track's rows, on the ground and on a road bed that comes after
  const tr = await pair('/src/workers/track.worker.ts', { type: 'init', url: '/data/v1/rail/track.json', crossings: '/data/v1/rail/crossings.json', terrain: T, near: 60, mid: 200, far: 600 }, 'ready');
  const file = JSON.parse(readFileSync(join(ROOT, 'public/data/v1/rail/crossings.json'), 'utf8')), x0 = (file.crossings ?? file)[0];
  const X = new (await trees[0].ssrLoadModule('/src/rail/crossings.ts')).Crossings(file);
  void x0;
  for (let i = 0; i < Math.min(X.n, 12); i++) {
    const cam = { type: 'cam', x: X.cx[i], y: X.cy[i], z: 20, agl: 5, back: [] };
    let [o, n] = await both(tr, cam, 'pick'); same(o, n, 'track pick');
    const ci = Math.floor((X.cx[i] - D[0]) / 500), cj = Math.floor((X.cy[i] - D[1]) / 500);
    [o, n] = await both(tr, { type: 'bed', ci, cj, tile: Float32Array.from({ length: 4096 }, (_, k) => Math.sin(k + i) * 0.2) }, 'rows'); same(o, n, 'track rows');
  }
  tell('the track, before and after beds');
} finally { for (const s of servers) await s.close(); }
process.exit(failed ? 1 : 0);
