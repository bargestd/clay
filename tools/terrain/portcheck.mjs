// The ground's height in Rust (wasm/accra-ground) against the TypeScript it replaced: the generation worker's own jobs
// run whole (src/workers/gen.worker.ts, as the game sends them: the real terrain, packs, edits and sculpting), from a copy
// of src/ as it was and from src/ now, every array they send back compared bit for bit; then each kind of job timed both
// ways in turn. CLAUDE.md: "every port is proved and benched".
//   node tools/terrain/portcheck.mjs <folder with the old src/> [--new=<folder>] [--all] [--bench] [--count] [--memory] [--profile] [--kinds=walls,roads]
// --all: every chunk of the city, not one in --every=N (the sculpted, graded and coastal ones always). --bench: the times,
// alone, both workers bundled as the game ships them. --count: how many heights each kind of job asks the old sampler
// for. --memory (with node --expose-gc): what a worker holds. --profile: where the new worker's time goes on the twelve
// densest chunks of each kind, by function: its own time, and with what it calls.
import { createServer } from 'vite';
import { rolldown } from 'rolldown';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OLD = resolve(process.argv[2]), NEW = resolve(arg('new', ROOT));
const ALL = process.argv.includes('--all'), BENCH = process.argv.includes('--bench'), COUNT = process.argv.includes('--count'), MEMORY = process.argv.includes('--memory'), PROFILE = process.argv.includes('--profile'), EVERY = +arg('every', 23);
const KINDS = arg('kinds', 'walls,roads,detail,buildings,rparts,bdetail,veg,collide:b,collide:r,collide:d').split(',');
const DATA = join(ROOT, 'public/data/v1'), manifest = JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')), { frame } = manifest, D = frame.detail;

// ---- the workers' globals: files for fetch, a scope each for what they post
const roots = { '/old/': OLD, '/new/': NEW };
globalThis.fetch = async (u) => {
  const p = String(u).split('?')[0].replace(/^file:\/\//, '');
  const base = Object.keys(roots).find((b) => p.startsWith(b)), at = base ? p.slice(base.length) : p;
  const file = at.startsWith('/@fs/') || at.startsWith('@fs/') ? at.slice(at.indexOf('@fs') + 3) : base ? (existsSync(join(roots[base], at)) ? join(roots[base], at) : join(ROOT, 'public', at)) : existsSync(p) ? p : join(ROOT, 'public', p);
  if (!existsSync(file)) return new Response(null, { status: 404 });
  return new Response(readFileSync(file), { headers: { 'content-type': file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
};
/** a worker's module bundled as the game ships it, for the times: vite's dev modules read each other's constants and
 *  functions through getters, which costs the TypeScript's hot loops more than the Rust's */
const tmp = mkdtempSync(join(tmpdir(), 'portcheck-'));
async function bundled(file, root, tag) {
  const b = await rolldown({ input: join(root, file), logLevel: 'silent', transform: { define: { __EDITOR__: 'true', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false', 'import.meta.env': '({})' } },
    plugins: [{ name: 'url', resolveId: (id, from) => (id.endsWith('?url') ? `\0url:${resolve(dirname(from), id.slice(0, -4))}` : null), load: (id) => (id.startsWith('\0url:') ? `export default ${JSON.stringify(id.slice(5))}` : null),
      // (wasm-bindgen's own: the module beside its glue)
      transform: (code, id) => (code.includes("_bg.wasm', import.meta.url)") ? code.replace(/new URL\('([^']+_bg\.wasm)', import\.meta\.url\)/g, (_, f) => JSON.stringify(join(dirname(id), f))) : null) }] });
  const { output } = await b.write({ dir: join(tmp, tag), format: 'esm', entryFileNames: 'main.mjs', chunkFileNames: '[name]-[hash].mjs' });
  return import(join(tmp, tag, output[0].fileName));
}
const servers = [];
async function tree(base) {
  const vite = await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false, fs: { strict: false } }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  servers.push(vite);
  const load = (f) => vite.ssrLoadModule(f);
  const worker = async (file, from = load) => {
    const waits = new Map(), scope = { postMessage: (m) => { const w = waits.get(m.id ?? m.type); if (w) { waits.delete(m.id ?? m.type); w(m); } else if (m.type === 'error') console.error(m.message); } };
    globalThis.self = scope;
    await from(file);
    return { send: (m) => scope.onmessage({ data: m }), ask: (m, key = m.id) => new Promise((r) => { waits.set(key, r); scope.onmessage({ data: m }); }) };
  };
  return { load, worker };
}

try {
  const was = await tree('/old/'), now = await tree('/new/');
  // ---- the ground as the page gets it, and the saved edits
  const ww = await was.worker('/src/workers/world.worker.ts');
  const { data: terrain } = await ww.ask({ type: 'init', dataRoot: '/data/v1/', files: manifest.files ?? { overview: 'overview.bin', terrain: 'terrain.bin', ground: 'ground.bin' }, nightFar: 64, grade: true }, 'terrain');
  const world = JSON.parse(readFileSync(join(ROOT, 'public/edits/world.json'), 'utf8')), grid = { x0: D[0], y0: D[1], chunk: frame.chunk, gx: frame.chunkGrid[0], gy: frame.chunkGrid[1] };
  const sculpt = (await was.load('/src/gen/sculpt.ts')).composeSculpt(world.sculpt?.layers, grid);
  if (sculpt) terrain.sculpt = sculpt;
  console.log(`terrain: detail ${terrain.detail.w} x ${terrain.detail.h}, ring ${terrain.ring.w} x ${terrain.ring.h}, coast ${terrain.coast?.data.length ?? 0} floats, ${terrain.grade?.patches.length ?? 0} gradings, ${Object.keys(sculpt?.tiles ?? {}).length} sculpted blocks`);
  const init = { type: 'init', dataRoot: '/data/v1/', detail: D, chunk: frame.chunk, workerIndex: 0, m5: true, hero: true, heroPack: true, heroRoutes: true, fuel: true, wear: true, weathered: true, concrete: true, drainCover: true, medians: true, track: true, crossings: true,
    vegDensity: 1, vegSlot: -1, vegCity: true, gates: true, shops: true, shopRooms: true, shopFronts: true, occluders: true, nearTops: true, wallStyles: true, wallPiers: true, wireMesh: true, roofKit: 1, secretRoofs: 1, yardTanks: 0.85, yardPlants: 1, yardShrubs: true, yardPots: 300,
    balconies: true, openings: true, porches: true, aerials: true, wasteBins: true, fracture: [20, 24, 0.04, 0.00015] };
  // (--low: as the Low and Medium presets lay the streets: no wear, plain concrete, painted covers, merged track)
  if (process.argv.includes('--low')) Object.assign(init, { wear: false, weathered: false, concrete: false, drainCover: false, track: false });
  const start = async (t) => {
    const w = await t.worker('/src/workers/gen.worker.ts', BENCH || PROFILE ? () => bundled('src/workers/gen.worker.ts', t === was ? OLD : NEW, t === was ? 'old' : 'new') : undefined);
    w.send({ ...init, terrain: structuredClone(terrain) });
    w.send({ type: 'edits', blocks: structuredClone(world.blocks), fuel: world.fuel ?? undefined });
    return w;
  };
  // ---- the chunks
  const pk = (k, i, j) => { const f = `packs/${k}_${i}_${j}.bin`; return existsSync(join(DATA, f)) ? f : null; };
  const must = new Map(), key = (i, j) => `${i},${j}`;
  for (const k in sculpt?.tiles ?? {}) must.set(k, 'sculpted');
  for (const p of terrain.grade?.patches ?? []) for (const [i, j] of [[0.5, 0.5], [0, 0], [1, 1]]) must.set(key(Math.floor((p.i0 + i * p.w) / 64), frame.chunkGrid[1] - 1 - Math.floor((p.j0 + j * p.h) / 64)), 'graded');
  // (the coast: every 500 m block with a stored texel of it whose ground the coast model moves)
  for (let c = terrain.coast, j = 0; c && j < c.h; j += 4) for (let i = c.rows[4 * j]; i < c.rows[4 * j + 1]; i += 4) {
    const o = c.rows[4 * j + 2] + (i - c.rows[4 * j]) * 4;
    if (Math.abs(c.data[o]) > 60 && Math.abs(c.data[o + 1]) > 140) continue;
    const k = key(Math.floor((c.bounds[0] + (i + 0.5) * c.res - D[0]) / frame.chunk), Math.floor((c.bounds[3] - (j + 0.5) * c.res - D[1]) / frame.chunk));
    if (!must.has(k)) must.set(k, 'coast');
  }
  const chunks = [];
  for (let ci = 0; ci < frame.chunkGrid[0]; ci++) for (let cj = 0; cj < frame.chunkGrid[1]; cj++) {
    const i = ci >> 2, j = cj >> 2, b = pk('p', i, j);
    if (!b) continue;
    if (!ALL && !must.has(key(ci, cj)) && (ci * 31 + cj * 7) % EVERY) continue;
    const r = pk('r', i, j), w = pk('w', i, j), v = existsSync(join(DATA, `veg/v_${i}_${j}.bin`)) ? `veg/v_${i}_${j}.bin` : null;
    chunks.push({ ci, cj, why: must.get(key(ci, cj)), file: { walls: w, roads: r, detail: r, buildings: b, rparts: b, bdetail: b, veg: v, 'collide:b': `b|${b}|${w ?? ''}|${v ?? ''}|${r ?? ''}`, 'collide:r': r && `r|${r}`, 'collide:d': r && `d|${r}` } });
  }
  const why = {};
  for (const c of chunks) why[c.why ?? 'the rest'] = (why[c.why ?? 'the rest'] ?? 0) + 1;
  console.log(`${chunks.length} chunks: ${Object.entries(why).map(([k, n]) => `${n} ${k}`).join(', ')}`);
  let id = 1;
  const job = (c, kind) => ({ type: 'chunk', id: id++, ci: c.ci, cj: kind === 'veg' ? c.ci * 4096 + c.cj : c.cj, file: c.file[kind], kind: kind.split(':')[0] });
  const has = (c, kind) => !!c.file[kind];

  // ---- bit for bit
  const TIMES = new Set(['genMs', 'ms', 'fetchMs', 'fetchBytes', 'id']);
  let arrays = 0, values = 0;
  const bad = new Map();
  const same = (p, q, at) => {
    const note = (s) => { const k = at.replace(/\d+/g, 'n'); bad.has(k) ? bad.get(k).n++ : bad.set(k, { n: 1, s: `${at}: ${s}` }); };
    if (ArrayBuffer.isView(p) && ArrayBuffer.isView(q)) {
      arrays++; values += p.length;
      if (p.constructor.name !== q.constructor.name || p.length !== q.length) return note(`${p.constructor.name} ${p.length} / ${q.constructor.name} ${q.length}`);
      if (Buffer.compare(Buffer.from(p.buffer, p.byteOffset, p.byteLength), Buffer.from(q.buffer, q.byteOffset, q.byteLength)) === 0) return;
      let n = 0, first = -1, most = 0;
      for (let i = 0; i < p.length; i++) if (!Object.is(p[i], q[i])) { if (!n++) first = i; most = Math.max(most, Math.abs(p[i] - q[i]) || 0); }
      return n ? note(`${n} of ${p.length} differ from ${first}, most ${most}`) : undefined;
    }
    if (typeof p !== 'object' || !p || !q || typeof q !== 'object') { values++; if (!Object.is(p, q)) note(`${p} / ${q}`); return; }
    for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) if (!TIMES.has(k)) same(p[k], q[k], `${at}.${k}`);
  };

  if (COUNT) {
    // (what the jobs ask the sampler for, from outside it: a call it makes of itself is not counted)
    const T = await was.load('/src/gen/terrainSampler.ts'), n = {};
    let depth = 0;
    for (const C of ['TerrainSampler', 'MeshGround']) for (const f of Object.getOwnPropertyNames(T[C].prototype)) {
      const d = Object.getOwnPropertyDescriptor(T[C].prototype, f);
      if (f === 'constructor' || typeof d.value !== 'function' || f === 'corner' || f === 'bare' || f === 'meshAt' || f === 'fineOff') continue;
      T[C].prototype[f] = function (...a) { if (!depth) n[`${C}.${f}`] = (n[`${C}.${f}`] ?? 0) + 1; depth++; try { return d.value.apply(this, a); } finally { depth--; } };
    }
    const w = await start(was), dense = chunks.filter((c) => c.file.roads).slice(0, 60);
    for (const kind of KINDS) {
      for (const k in n) delete n[k];
      let jobs = 0;
      for (const c of dense) if (has(c, kind)) { await w.ask(job(c, kind)); jobs++; }
      console.log(kind.padEnd(10), `${jobs} jobs, a job:`, Object.entries(n).map(([k, v]) => `${k} ${Math.round(v / jobs)}`).join(', ') || 'none');
    }
  } else if (MEMORY) {
    // (the memory a generation worker holds outside JavaScript's heap: its arrays and its wasm modules', the garbage gone)
    const held = async () => { for (let k = 0; k < 4; k++) { globalThis.gc(); await new Promise((r) => setTimeout(r, 50)); } return process.memoryUsage().arrayBuffers / 1048576; };
    const road = chunks.filter((c) => c.file.roads && c.file.walls).slice(0, 150);
    for (const [name, t] of [['old', was], ['new', now]]) {
      // (Node's count leaves wasm memory out: the generation kernel's own added; before, the ground was not in it)
      const K = await t.load('/src/wasm/pkg/accra_gen.js'), wasm = () => K.wasm_memory().buffer.byteLength / 1048576;
      const m0 = await held(), w = await start(t), c = road[0];
      await w.ask(job(c, 'walls'));
      const m1 = await held(), w1 = wasm();
      for (const q of road) for (const kind of ['roads', 'collide:b']) await w.ask(job(q, kind));
      w.send({ type: 'flush' });
      const m2 = await held(), w2 = wasm(), say = (a, b) => `${(a + b).toFixed(1)} MB (JavaScript's arrays ${a.toFixed(1)}, the kernel ${b.toFixed(1)})`;
      console.log(`${name}: ${say(m1 - m0, w1)} a worker once the ground is in and a chunk made; ${say(m2 - m0, w2)} after ${2 * road.length} more jobs, its packs let go`);
    }
  } else if (PROFILE) {
    const { Session } = await import('node:inspector/promises'), b = await start(now), ss = new Session();
    ss.connect(); await ss.post('Profiler.enable'); await ss.post('Profiler.setSamplingInterval', { interval: 200 });
    for (const kind of KINDS) {
      const t = [];
      for (const c of chunks.filter((q) => has(q, kind))) { await b.ask(job(c, kind)); const t0 = performance.now(); await b.ask(job(c, kind)); t.push({ c, ms: performance.now() - t0 }); }
      t.sort((p, q) => q.ms - p.ms);
      const set = t.slice(0, 12), R = 15;
      await ss.post('Profiler.start');
      for (let r = 0; r < R; r++) for (const { c } of set) await b.ask(job(c, kind));
      const { profile } = await ss.post('Profiler.stop'), at = new Map(profile.nodes.map((n) => [n.id, n])), own = new Map(), all = new Map(), self = new Map();
      profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + profile.timeDeltas[i] / 1000));
      const name = (n) => `${n.callFrame.functionName || '(anonymous)'}${n.callFrame.url.startsWith('wasm') ? ' [wasm]' : n.callFrame.url ? `:${n.callFrame.lineNumber + 1}` : ''}`;
      const walk = (n, up) => { const k = name(n), ms = self.get(n.id) ?? 0, first = !up.has(k), u = first ? new Set([...up, k]) : up; own.set(k, (own.get(k) ?? 0) + ms); let sum = ms; for (const c of n.children ?? []) sum += walk(at.get(c), u); if (first) all.set(k, (all.get(k) ?? 0) + sum); return sum; };
      walk(profile.nodes[0], new Set());
      const jobs = R * set.length, top = (m, n) => [...m].sort((p, q) => q[1] - p[1]).slice(0, n).map(([k, v]) => `    ${(v / jobs).toFixed(2).padStart(7)}  ${k}`).join('\n');
      console.log(`${kind}: the densest ${set.map((q) => `${q.c.ci},${q.c.cj}`).join(' ')}\n  ms a job, its own:\n${top(own, 40)}\n  with what it calls:\n${top(all, 45)}`);
    }
  } else if (BENCH) {
    const a = await start(was), b = await start(now), med = (v) => [...v].sort((p, q) => p - q)[v.length >> 1];
    const run = async (w, c, kind) => { const t = performance.now(); await w.ask(job(c, kind)); return performance.now() - t; };
    for (const kind of KINDS) {
      // the densest twelve (by the old worker's own time), and forty through the city
      const t = [];
      for (const c of chunks.filter((q) => has(q, kind))) { await run(a, c, kind); t.push({ c, ms: await run(a, c, kind) }); await run(b, c, kind); }
      t.sort((p, q) => q.ms - p.ms);
      const sets = { densest: t.slice(0, 12), across: t.filter((_, i) => i % Math.ceil(t.length / 40) === 0) };
      for (const [name, set] of Object.entries(sets)) {
        const ms = { a: [], b: [] };
        for (let r = 0; r < 13; r++) for (const [k, w] of r % 2 ? [['b', b], ['a', a]] : [['a', a], ['b', b]]) { let s = 0; for (const { c } of set) s += await run(w, c, kind); if (r > 2) ms[k].push(s / set.length); }
        console.log(`${kind.padEnd(10)} ${name.padEnd(8)} (${set.length}): ${med(ms.a).toFixed(2)} -> ${med(ms.b).toFixed(2)} ms a job`);
      }
    }
  } else {
    const a = await start(was), b = await start(now);
    for (const kind of KINDS) {
      let jobs = 0;
      for (const c of chunks) if (has(c, kind)) { same(await a.ask(job(c, kind)), await b.ask(job(c, kind)), `${kind} ${c.ci},${c.cj}${c.why ? ` (${c.why})` : ''}`); jobs++; }
      console.log(`${kind}: ${jobs} jobs, ${arrays} arrays, ${(values / 1e6).toFixed(1)} M values, ${bad.size ? `${bad.size} kinds differ` : 'every one the same'}`);
      for (const q of [...bad.values()].slice(0, 12)) console.log('  ', q.n, q.s);
      if (bad.size) process.exitCode = 1;
      bad.clear(); arrays = values = 0;
    }
  }
} finally { for (const s of servers) await s.close(); rmSync(tmp, { recursive: true, force: true }); }
process.exit();
