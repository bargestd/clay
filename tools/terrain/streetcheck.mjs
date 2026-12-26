// The heights street life stands at, a batch a call in Rust (wasm/accra-ground street.rs, src/npc/streetGround.ts), against the
// TypeScript that gave them a point at a time: the simulation's worker (src/workers/sim.worker.ts) run whole from a copy of src/ as
// it was and from src/ now, the same messages to both (the real terrain, its sculpting, the bridges, the level crossings, road
// chunks' ground laid flat as they come and go, the camera walking, driving and jumping through the city, the editor's questions and
// an edit of the street paths), and everything they send back compared bit for bit: the snapshots, the far traffic, the editor's
// lines, the sound bus.
//   git archive <the commit before this went in> src | tar -x -C <folder>; ln -s "$PWD/node_modules" "$PWD/public" <folder>
//   node tools/terrain/streetcheck.mjs <folder> [--new=<folder>] [--steps=60] [--beds=40] [--stand=1500] [--cull]
// --stand: at the end, so many steps standing in the traffic, for its horns. --cull: with Quality.lifeCull's lists and the lamps
// chosen in the snapshots (the old src/ must know them); without, both are off and the snapshots are as they were before either.
import { createServer } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OLD = resolve(process.argv[2]), NEW = resolve(arg('new', ROOT)), STEPS = +arg('steps', 60), BEDS = +arg('beds', 40), STAND = +arg('stand', 1500), CULL = process.argv.includes('--cull');
const DATA = join(ROOT, 'public/data/v1'), read = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const manifest = read('public/data/v1/manifest.json'), { frame } = manifest, D = frame.detail;
const roots = { '/old/': OLD, '/new/': NEW };
globalThis.fetch = async (u) => {
  const p = String(u).split('?')[0].replace(/^file:\/\//, ''), base = Object.keys(roots).find((b) => p.startsWith(b)), at = base ? p.slice(base.length) : p;
  const file = at.startsWith('/@fs/') || at.startsWith('@fs/') ? at.slice(at.indexOf('@fs') + 3) : base ? (existsSync(join(roots[base], at)) ? join(roots[base], at) : join(ROOT, 'public', at)) : existsSync(p) ? p : join(ROOT, 'public', p);
  if (!existsSync(file)) return new Response(null, { status: 404 });
  return new Response(readFileSync(file), { headers: { 'content-type': file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
};
const servers = [];
async function tree(base) {
  const vite = await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  servers.push(vite);
  const load = (f) => vite.ssrLoadModule(f);
  /** a worker's module: what it posts is kept in `out`; `ask` waits for the answer with this id or type */
  const worker = async (file) => {
    const waits = new Map(), out = [], scope = { postMessage: (m) => { out.push(m); const k = waits.has(m.id) ? m.id : m.type, w = waits.get(k); if (w) { waits.delete(k); w(m); } else if (m.type === 'error') console.error(base, m.message); } };
    globalThis.self = scope;
    await load(file);
    return { out, send: (m) => scope.onmessage({ data: m }), ask: (m, key = m.id) => new Promise((r) => { waits.set(key, r); scope.onmessage({ data: m }); }) };
  };
  return { load, worker };
}
// ---- the same bits?
const TIMES = new Set(['ms', 'rustMs', 'parts']), bad = new Map();
let arrays = 0, values = 0;
function same(p, q, at) {
  const note = (s) => { const k = at.replace(/\d+/g, 'n'); bad.has(k) ? bad.get(k).n++ : bad.set(k, { n: 1, s: `${at}: ${s}` }); };
  if (p instanceof ArrayBuffer && q instanceof ArrayBuffer) { p = new Float32Array(p); q = new Float32Array(q); }
  if (ArrayBuffer.isView(p) && ArrayBuffer.isView(q)) {
    arrays++; values += p.length;
    if (p.length !== q.length) return note(`${p.length} / ${q.length} long`);
    if (Buffer.compare(Buffer.from(p.buffer, p.byteOffset, p.byteLength), Buffer.from(q.buffer, q.byteOffset, q.byteLength)) === 0) return;
    let n = 0, first = -1, most = 0;
    for (let i = 0; i < p.length; i++) if (!Object.is(p[i], q[i])) { if (!n++) first = i; most = Math.max(most, Math.abs(p[i] - q[i]) || 0); }
    return n ? note(`${n} of ${p.length} differ, first ${first} (${p[first]} / ${q[first]}), by ${most} at most`) : undefined;
  }
  if (typeof p !== 'object' || !p || !q || typeof q !== 'object') { values++; if (!Object.is(p, q)) note(`${p} / ${q}`); return; }
  for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) if (!TIMES.has(k)) same(p[k], q[k], `${at}.${k}`);
}

try {
  const [was, now] = [await tree('/old/'), await tree('/new/')];
  const world = read('public/edits/world.json'), grid = { x0: D[0], y0: D[1], chunk: frame.chunk, gx: frame.chunkGrid[0], gy: frame.chunkGrid[1] };
  const { data: terrain } = await (await was.worker('/src/workers/world.worker.ts')).ask({ type: 'init', dataRoot: '/data/v1/', files: manifest.files ?? { overview: 'overview.bin', terrain: 'terrain.bin', ground: 'ground.bin' }, nightFar: 64, grade: true }, 'terrain');
  const sculpt = (await was.load('/src/gen/sculpt.ts')).composeSculpt(world.sculpt?.layers, grid);
  if (sculpt) terrain.sculpt = sculpt;
  const paths = await was.load('/src/traffic/pathEdits.ts');

  // ---- the road chunks along the way, as the generation worker lays their ground flat
  const places = [['ring road', 1089.5, -4326.9], ['oxford street', 4215.6, -5435.7], ['Circle', 699.6, -5252.5], ['Tetteh Quarshie', 6440, 1150], ['the motorway', 8526.2, 2756.3], ['Labadi beach', 9799.7, -5044.6]];
  const gen = await was.worker('/src/workers/gen.worker.ts'), tiles = [];
  gen.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: frame.chunk, workerIndex: 0, m5: true, hero: true, fuel: true, wear: true, weathered: true, concrete: true, drainCover: true, medians: true, track: true, crossings: true, gates: true, roofKit: 1, terrain: structuredClone(terrain) });
  gen.send({ type: 'edits', blocks: structuredClone(world.blocks), fuel: world.fuel ?? undefined });
  let id = 1;
  for (const [, x, y] of places) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1 && tiles.length < BEDS; j++) {
    const ci = Math.floor((x - D[0]) / frame.chunk) + i, cj = Math.floor((y - D[1]) / frame.chunk) + j, file = `packs/r_${ci >> 2}_${cj >> 2}.bin`;
    if (!existsSync(join(DATA, file))) continue;
    const m = await gen.ask({ type: 'chunk', id: id++, ci, cj, file, kind: 'roads' }), find = (o) => o && typeof o === 'object' && !ArrayBuffer.isView(o) ? (o.bed instanceof Float32Array ? o.bed : Object.values(o).map(find).find(Boolean)) : null;
    const tile = find(m);
    if (tile) tiles.push({ ci, cj, tile });
  }

  // ---- the simulation as the page starts it on High (src/npc/life.ts), its vehicles' sizes from their list
  const cars = read('public/data/v1/npc/vehicles.json').models, roles = ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus', 'moto'], L = await was.load('/src/npc/layout.ts');
  const N_MODEL = L.N_MODEL ?? 40, models = new Float32Array(N_MODEL * 5), heights = new Float32Array(N_MODEL).fill(1.4);
  let quad = 0;
  cars.forEach((r, m) => { const role = roles.indexOf(r.role) < 0 ? 7 : roles.indexOf(r.role); models.set([r.len, role === 7 ? r.wid : r.wid * 0.84, 0.32, role, r.weight ?? 1], m * 5); heights[m] = r.hgt; if (r.name.includes('quad')) quad = m; });
  const clips = new Float32Array(384); for (let k = 0; k < 128; k++) clips.set([k * 40, 32, k < 8 ? 1.15 : 0], k * 3);
  const variants = Float32Array.from([0, 0, 32, 0, 1, 0, 1, 1, 33, 2, 1, 0, 0, 0, 48, 0, 1, 0, 1, 1, 32, 0, 1, 0, 1, 1, 38, 2, 1, 0, 0, 0, 96, 1, 1, 0, 1, 1, 34, 2, 1, 0, 0, 3, 8, 1, 1, 0]);
  const cfg = new Float32Array(30); cfg.set([380, 800, 320, 280, 180, 2, 128, 64, 8, 24, 2500, 364, 228, 2600, 6000, 0, 30]);
  const init = { type: 'init', dataRoot: '/data/v1/', terrain, cfg, models, clips, variants, seed: 12345, bridges: world.bridges, crossings: true, rides: { model: quad, most: 6 }, ...(CULL ? { lamps: [8, 4, 80], cull: { heights, casts: true } } : {}),
    paths: paths.encodePaths({ spots: [{ x: 1100, y: -4300, kind: 2 }, { x: 4230, y: -5420, kind: 2 }] }) };
  const sims = [], sabs = [], { BUS_BYTES } = await was.load('/src/sound/bus.ts');
  for (const t of [was, now]) {
    const w = await t.worker('/src/workers/sim.worker.ts'), sab = new SharedArrayBuffer(BUS_BYTES);
    // (some of the ground before the simulation is there, as the page sends it)
    for (const b of tiles.slice(0, 6)) w.send({ type: 'bed', ci: b.ci, cj: b.cj, tile: b.tile.slice() });
    await w.ask(structuredClone(init), 'ready');
    w.send({ type: 'sound', sab, voices: 12, reach: 90 });
    sims.push(w); sabs.push(sab);
  }
  const both = async (m, key) => { for (const w of sims) if (key === undefined) w.send(structuredClone(m)); else await w.ask(structuredClone(m), key); };
  const compare = (at) => {
    const [a, b] = sims.map((w) => w.out.splice(0));
    if (a.length !== b.length) bad.set(`${at}: messages`, { n: 1, s: `${at}: ${a.map((m) => m.type)} / ${b.map((m) => m.type)}` });
    a.forEach((m, i) => { if (b[i]) same(m, b[i], `${at} ${m.type}`); });
    const [p, q] = sabs.map((s) => new Uint8Array(s));
    same(p, q, `${at} sound bus`);
    return a;
  };
  sims.forEach((w) => w.out.splice(0));
  let n = { steps: 0, flows: 0, horns: 0, beds: 0 }, t = 0, next = 6, ask = 1000;
  for (const [pk, [name, px, py]] of places.entries()) {
    let x = px, y = py, h = pk;
    for (let k = 0; k < STEPS; k++) {
      // standing and looking about, walking, driving
      const speed = [0, 1.5, 25, 60][(k >> 4) & 3], fx = Math.sin(h), fy = Math.cos(h);
      h += [0.02, 0.05, 0.01, 0][(k >> 4) & 3]; x += fx * speed * 0.05; y += fy * speed * 0.05; t += 0.05;
      const z = 2 + (k % 7), q = [0, Math.sin(-h / 2), 0, Math.cos(-h / 2)];
      await both({ type: 'step', dt: 0.05, sigT: t, sea: 0.2 * Math.sin(t), railT: 900 + t * 20, cam: Float32Array.from([x, y, z, fx * speed, fy * speed, fx, fy, -0.05, 0.75, 1.7, k & 32 ? 1 : 0]),
        ...(CULL ? { view: Float32Array.from([2, ...q, 0.75, 0.47, 0.3, speed, 0.4, 0.7, 0.55]) } : {}), spare: null }, 'snap');
      const got = compare(`${name}, step ${k}`);
      n.steps++; n.flows += got.filter((m) => m.type === 'flow').length;
      // (ground coming and going, and the editor's questions, in between)
      if (k % 9 === 4 && next < tiles.length) { const b = tiles[next++]; await both({ type: 'bed', ci: b.ci, cj: b.cj, tile: b.tile }); n.beds++; }
      if (k % 40 === 30 && next > 2) { const b = tiles[(next * 7) % next]; await both({ type: 'bed', ci: b.ci, cj: b.cj, tile: null }); n.beds++; }
      if (k % 25 === 12) { ask++; await both({ type: 'pathsNear', id: ask, x, y, r: 220, max: 160, mask: 0xffff, lines: { sel: new Float32Array(0), layers: 0xffff } }, ask); compare(`${name}, pathsNear`); }
      if (k === STEPS - 2) { ask++; await both({ type: 'pathsEdit', id: ask, d: paths.encodePaths({ spots: [{ x: x + 12, y: y + 9, kind: 2 }, { x: x - 30, y, kind: 3 }] }) }, ask); compare(`${name}, pathsEdit`); }
    }
    console.log(`${name}: ${n.steps} steps, ${n.flows} layouts of the far traffic, ${n.beds} chunks' ground come or gone; ${arrays} arrays, ${(values / 1e6).toFixed(1)} M values, ${bad.size ? `${bad.size} kinds differ` : 'every one the same'}`);
  }
  // ---- standing in the traffic for its horns
  for (let k = 0; k < STAND; k++) {
    t += 0.05;
    const [, x, y] = places[k < STAND / 2 ? 0 : 2];
    await both({ type: 'step', dt: 0.05, sigT: t, sea: 0, railT: 900 + t, cam: Float32Array.from([x + 6, y + 3, 9, 0, 0, 0.6, 0.8, -0.05, 0.75, 1.7, 0]), view: null, spare: null }, 'snap');
    compare(`standing, step ${k}`);
  }
  n.horns = new Int32Array(sabs[0])[3];
  console.log(`${STAND} steps standing in the traffic, ${n.horns} soundings of a horn; ${tiles.length} road chunks' ground; ${world.bridges.length} bridges; ${arrays} arrays, ${(values / 1e6).toFixed(1)} M values, ${bad.size ? `${bad.size} kinds differ` : 'every one the same'}`);
  for (const q of [...bad.values()].slice(0, 16)) console.log('  ', q.n, q.s);
  if (bad.size) process.exitCode = 1;
} finally { for (const s of servers) await s.close(); }
process.exit();
