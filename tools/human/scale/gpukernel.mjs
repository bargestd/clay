// Adam's WebGPU kernel bench driver (plan item 5, 14 Dec 2026). Chromium with the game's GPU flags and WebGPU on, the
// human dev server, and one of:
//   --test=floor  the round trip of a trivial compute job in a worker of its own (apps/sandbox/gpukernel/floor.worker.ts):
//                 cold and warm, for each of --bytes (comma list), alone on the bench page, or with --people=N inside the
//                 street-life playground once its N people are ready (the frame's own GPU work beside it)
//   --test=keys   the correctives (prepare_pose) two ways on the same DNAs (apps/sandbox/gpukernel/keys.worker.ts): Rust
//                 as the body worker does it, and the keys' skinning on the worker's own WebGPU device; the shapes compared.
//                 With --people=N, inside the playground: the bench, then blocks of --frames frames alternated with no
//                 job, Rust jobs and GPU jobs every --gap ms in that worker (the frame interval and, by a timer query
//                 round the frame's one render, the frame's own GPU time). --wasm=<dir>: the accra_human build to load
//                 (default src/wasm/human); --cpu=<dir>: the build the Rust way is timed on (default src/wasm/human, the
//                 shipped one)
//   node gpukernel.mjs --test=floor [--bytes=4,65536,860000,4000000] [--reps=60] [--people=0] [--port=4319] [--tag=..]
//   node gpukernel.mjs --test=keys [--reps=24] [--people=0|60] [--gap=100] [--frames=240] [--rounds=3] [--wasm=.cache/gpukernel/human]
// Writes .cache/human-scale/gk-<tag>.json and prints it.
// The kernel's module is accra-human built with its `gpukernel` feature (prepare_keys and the kernel's inputs: off in
// the shipped build), in a target dir of its own, then bound and optimised as tools/build-wasm.mjs does:
//   cd wasm/accra-human && CARGO_TARGET_DIR=<dir> RUSTFLAGS='-C target-feature=+simd128' cargo build --release --lib \
//     --target wasm32-unknown-unknown --features gpukernel
//   wasm-bindgen --target web --out-dir .cache/gpukernel/human <dir>/wasm32-unknown-unknown/release/accra_human.wasm
//   wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext \
//     --enable-mutable-globals .cache/gpukernel/human/accra_human_bg.wasm -o .cache/gpukernel/human/accra_human_bg.wasm
// Timing runs go through the main Adam session's measuring queue (Kobina, 14 Dec 2026), never run by hand.
import { writeFileSync, mkdirSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { chromium } = await import(ROOT + 'node_modules/playwright/index.mjs');
await import(ROOT + 'tools/human/lib.mjs'); // (its Chromium fallback: the build the cache has when Playwright's is missing)
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const test = opt('test', 'floor'), people = Number(opt('people', '0')), port = Number(opt('port', '4319'));
const reps = Number(opt('reps', '60')), bytes = opt('bytes', '4,65536,860000,4000000').split(',').map(Number);
const tag = opt('tag', `${test}${people ? `-p${people}` : ''}`), query = opt('query', 'pool=4');
const wasmDir = ROOT + opt('wasm', 'src/wasm/human').replace(/\/$/, '') + '/';
const gap = Number(opt('gap', '100')), nFrames = Number(opt('frames', '240')), rounds = Number(opt('rounds', '3'));
const out = ROOT + '.cache/human-scale/';
mkdirSync(out, { recursive: true });
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await chromium.launch({ headless: true, channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const base = `http://127.0.0.1:${port}`;
// (--cpu=<dir>: the module the Rust way is timed on, default the shipped src/wasm/human; the kernel's module is --wasm's)
const cpuDir = ROOT + opt('cpu', 'src/wasm/human').replace(/\/$/, '') + '/';
const keysArgs = () => ({ wasm: `${base}/@fs${wasmDir}accra_human_bg.wasm`, js: `${base}/@fs${wasmDir}accra_human.js`, pack: `${base}/data/v1/npc/human/`,
  ...(cpuDir !== wasmDir ? { cpuWasm: `${base}/@fs${cpuDir}accra_human_bg.wasm`, cpuJs: `${base}/@fs${cpuDir}accra_human.js` } : {}) });
const { DNA_DEFAULT } = await import(ROOT + 'src/human/dna.gen.ts');
const DNAS = [0.15, 0.5, 0.85, 0.3, 0.7, 0.95].map((s, i) => JSON.stringify({ ...DNA_DEFAULT, body: { ...DNA_DEFAULT.body, sex: s, age: 18 + 9 * i, weight: 0.25 + 0.1 * i, muscle: 0.3 + 0.08 * i } }));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  let result;
  if (!people) {
    await page.goto(`${base}/gpu-kernel.html`);
    await page.waitForFunction(() => window.__gk);
    if (test === 'floor') result = await page.evaluate((a) => window.__gk.floor(a), { bytes, reps });
    if (test === 'keys') result = await page.evaluate(async (a) => {
      const w = new Worker(a.url, { type: 'module' });
      return await new Promise((res, rej) => { w.onmessage = (e) => { res(e.data); w.terminate(); }; w.onerror = (e) => rej(new Error(e.message)); w.postMessage(a.m); });
    }, { url: `${base}/gpukernel/keys.worker.ts`, m: { type: 'bench', ...keysArgs(), dnas: DNAS, reps } });
  } else {
    await page.goto(`${base}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0${query ? `&${query}` : ''}`);
    await page.waitForFunction((n) => window.__street?.state.ready && window.__street.people.length >= n, people, { timeout: 900000, polling: 500 });
    await page.waitForTimeout(Number(opt('settle', '8000')));
    if (test === 'floor') result = await page.evaluate(async ({ a, url }) => {
      const w = new Worker(url, { type: 'module' });
      return await new Promise((res, rej) => { w.onmessage = (e) => { res(e.data); w.terminate(); }; w.onerror = (e) => rej(new Error(e.message)); w.postMessage(a); });
    }, { a: { bytes, reps }, url: `${base}/gpukernel/floor.worker.ts` });
    if (test === 'keys') result = await page.evaluate(async (a) => {
      const s = window.__street, R = s.renderer;
      // (the crowd's own DNAs)
      const crowd = s.people.map((p) => p.h?.text).filter((t) => typeof t === 'string');
      const dnas = crowd.length ? crowd : a.fallback;
      const w = new Worker(a.url, { type: 'module' });
      const ask = (m) => new Promise((res, rej) => { w.onmessage = (e) => (e.data?.error ? rej(new Error(e.data.error)) : res(e.data)); w.onerror = (e) => rej(new Error(e.message)); w.postMessage(m); });
      // (the frame's GPU time: a timer query round its one render, results read when they are in)
      const gl = R.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const gpuMs = [], pend = [], free = [];
      if (ext && !R.__gkTimed) {
        const render = R.render.bind(R);
        R.render = (sc, cam) => {
          for (let i = pend.length - 1; i >= 0; i--) {
            const q = pend[i];
            if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue;
            if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpuMs.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
            pend.splice(i, 1); free.push(q);
          }
          const q = free.pop() ?? gl.createQuery();
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          render(sc, cam);
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          pend.push(q);
        };
        R.__gkTimed = true;
      }
      const bench = await ask({ type: 'bench', ...a.args, dnas, reps: a.reps });
      const q = (xs, p) => { const v = [...xs].sort((x, y) => x - y); return v.length ? +v[Math.min(v.length - 1, Math.floor(v.length * p))].toFixed(2) : null; };
      const frames = (n) => new Promise((ok) => { let k = 0; const f = () => { if (++k >= n) ok(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      // (blocks: no job, Rust jobs, GPU jobs, in A B C C B A order, `rounds` times; each block's frames once its load runs)
      const blocks = [];
      const order = ['none', 'cpu', 'gpu', 'gpu', 'cpu', 'none'];
      for (let r = 0; r < a.rounds; r++) for (const way of order) {
        const ready = await ask({ type: 'load', ...a.args, dnas, way, gapMs: a.gap });
        if (blocks.length) blocks[blocks.length - 1].load = ready.last;
        await frames(30);
        const g0 = gpuMs.length;
        await frames(a.n);
        const fr = s.frames.slice(-Math.min(a.n, 240)), g = gpuMs.slice(g0);
        blocks.push({ way, p50: q(fr, 0.5), p90: q(fr, 0.9), p99: q(fr, 0.99), worst: q(fr, 1), gpuP50: q(g, 0.5), gpuP90: q(g, 0.9), gpuN: g.length });
      }
      const end = await ask({ type: 'load', ...a.args, dnas, way: 'none', gapMs: a.gap });
      blocks[blocks.length - 1].load = end.last;
      w.terminate();
      // (each way's median of its blocks' numbers)
      const med = (xs) => q(xs.filter((x) => x !== null), 0.5);
      const byWay = Object.fromEntries(['none', 'cpu', 'gpu'].map((way) => {
        const bs = blocks.filter((b) => b.way === way);
        return [way, { blocks: bs.length, p50: med(bs.map((b) => b.p50)), p90: med(bs.map((b) => b.p90)), p99: med(bs.map((b) => b.p99)), worst: med(bs.map((b) => b.worst)),
          gpuP50: med(bs.map((b) => b.gpuP50)), gpuP90: med(bs.map((b) => b.gpuP90)), jobMs: med(bs.map((b) => b.load?.times?.p50 ?? null)), jobs: bs.reduce((x, b) => x + (b.load?.jobs ?? 0), 0) }];
      }));
      return { bench, dnas: dnas.length, crowdDnas: crowd.length, timer: !!ext, byWay, blocks };
    }, { url: `${base}/gpukernel/keys.worker.ts`, args: keysArgs(), reps, gap, n: nFrames, rounds, fallback: DNAS });
  }
  const row = { test, people, query, reps, result, errors: errors.slice(0, 8) };
  writeFileSync(`${out}gk-${tag}.json`, JSON.stringify(row, null, 1));
  console.log(JSON.stringify(row, null, 1));
} finally {
  await browser.close();
  await server.close();
}
