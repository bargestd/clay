// Adam's worker jobs profiled by job, not by function: the street-life playground with N people, Chrome's sampler
// over every thread for --seconds once ready, each thread given its role (body, clothes, live cloth, hair, page) by
// the files it runs, and each sample counted once under every named frame of its stack (inclusive time). The wasm's
// own functions have no names, but the wasm-bindgen exports that call them do (Human.bake_street, Garment.step, ...),
// so a job's whole cost shows under its export or its worker handler. Made for plan item 5 (the WebGPU kernel,
// 14 Dec 2026): which worker job is heaviest at 60 people, so a GPU kernel is picked by measurement.
//   node jobprof.mjs --people=60 [--query='pool=4'] [--seconds=20] [--settle=8000] [--tag=jp60] [--port=4309] [--top=30]
// Writes .cache/human-scale/<tag>.jobs.txt and .jobs.json.
// Also counts each pool's requests by type in the window (asked, answered, the workers' own ms). A timing run: it goes
// through the main Adam session's measuring queue (Kobina, 14 Dec 2026), never run by hand.
import { writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '60')), query = opt('query', 'pool=4'), tag = opt('tag', `jp${people}`), port = Number(opt('port', '4309'));
const seconds = Number(opt('seconds', '20')), top = Number(opt('top', '30'));
const out = new URL('../../../.cache/human-scale/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
const tracePath = `${out}${tag}.trace.json`;
const file = (u) => (u || '').split('?')[0].split('/').slice(-2).join('/');
const roleOf = (name, files) => name.includes('CrRendererMain') ? 'page'
  : files.has('runtime/liveWorker.ts') || files.has('live/accra_live.js') ? 'live'
  : files.has('runtime/worker.ts') || files.has('runtime/fitter.ts') || files.has('runtime/cloth.ts') ? 'clothes'
  : files.has('human/worker.ts') ? 'body'
  : [...files].some((f) => f.startsWith('hair/') || f.includes('HairSystem') || f.startsWith('head/')) ? 'hair' : 'other';
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // (every request to Adam's workers counted by kind and type, and each reply's own `ms` summed by its type, from the
  // moment counting is switched on: so a job's calls a second and its time a call are read in Chrome itself)
  await page.addInitScript(() => {
    const W = window.Worker;
    const rec = (window.__jobs = { on: false, asked: {}, answered: {} });
    const kindOf = (u) => (u.includes('liveWorker') ? 'live' : u.includes('wardrobe') ? 'clothes' : u.includes('/human/worker') ? 'body' : u.includes('rigWorker') ? 'rig' : u.includes('grow') || u.includes('hair') ? 'hair' : 'other');
    const msOf = (d) => d?.ms ?? d?.bake?.ms ?? d?.rig?.ms ?? d?.posed?.ms ?? d?.live?.ms ?? null;
    window.Worker = class extends W {
      constructor(u, o) {
        super(u, o);
        const kind = kindOf(String(u));
        this.addEventListener('message', (e) => {
          if (!rec.on) return;
          const t = `${kind}.${e.data?.type ?? '?'}`, ms = msOf(e.data);
          const a = (rec.answered[t] ??= { n: 0, ms: 0, timed: 0 });
          a.n++; if (typeof ms === 'number') { a.ms += ms; a.timed++; }
        });
        this.__kind = kind;
      }
      postMessage(m, t) {
        if (rec.on && m && typeof m === 'object') { const k = `${this.__kind}.${m.type ?? '?'}`; rec.asked[k] = (rec.asked[k] ?? 0) + 1; }
        return super.postMessage(m, t);
      }
    };
  });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0${query ? `&${query}` : ''}`);
  await page.waitForFunction((n) => window.__street?.state.ready && window.__street.people.length >= n, people, { timeout: 900000, polling: 500 });
  const readyS = (Date.now() - t0) / 1000;
  await page.waitForTimeout(Number(opt('settle', '8000')));
  await browser.startTracing(page, { path: tracePath, categories: ['disabled-by-default-v8.cpu_profiler', '__metadata', 'v8'] });
  const f0 = await page.evaluate(() => { window.__jobs.on = true; return window.__street.frames.length; });
  await page.waitForTimeout(seconds * 1000);
  const got = await page.evaluate((k) => { window.__jobs.on = false; return { frames: window.__street.frames.slice(k), levels: window.__street.levels?.() ?? null, jobs: window.__jobs }; }, f0);
  await browser.stopTracing();
  const ev = JSON.parse(readFileSync(tracePath, 'utf8'));
  rmSync(tracePath);
  const events = Array.isArray(ev) ? ev : ev.traceEvents;
  const tname = new Map();
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') tname.set(`${e.pid}:${e.tid}`, e.args.name);
  const profs = new Map();
  for (const e of events) {
    if (e.name !== 'Profile' && e.name !== 'ProfileChunk') continue;
    const k = `${e.pid}:${e.id}`;
    let p = profs.get(k);
    if (!p) profs.set(k, (p = { thread: `${e.pid}:${e.tid}`, nodes: new Map(), samples: [], deltas: [] }));
    if (e.name === 'Profile') p.thread = `${e.pid}:${e.tid}`;
    const c = e.args?.data?.cpuProfile;
    if (c?.nodes) for (const n of c.nodes) p.nodes.set(n.id, n);
    if (c?.samples) p.samples.push(...c.samples);
    if (e.args?.data?.timeDeltas) p.deltas.push(...e.args.data.timeDeltas);
  }
  const roles = new Map();
  for (const p of profs.values()) {
    // (each node's key, and its stack's named keys once each, made once a node)
    const keyOf = (n) => {
      const fn = n.callFrame.functionName || '';
      if (!fn || fn === '(idle)' || fn === '(root)' || fn === '(program)' || fn === '(garbage collector)') return fn || null;
      return `${fn} ${file(n.callFrame.url)}`;
    };
    const stacks = new Map();
    const stackOf = (id) => {
      let s = stacks.get(id);
      if (s) return s;
      const n = p.nodes.get(id);
      if (!n) return [];
      const up = n.parent !== undefined ? stackOf(n.parent) : [];
      const k = keyOf(n);
      s = k && !up.includes(k) ? [...up, k] : up;
      stacks.set(id, s);
      return s;
    };
    const incl = new Map(), files = new Set();
    let busy = 0;
    for (let i = 0; i < p.samples.length; i++) {
      const n = p.nodes.get(p.samples[i]), dt = (p.deltas[i + 1] ?? p.deltas[i] ?? 0) / 1000;
      if (!n) continue;
      const fn = n.callFrame.functionName;
      if (fn === '(idle)' || fn === '(root)' || fn === '(program)') continue;
      busy += dt;
      for (const k of stackOf(n.id)) { incl.set(k, (incl.get(k) ?? 0) + dt); const f = k.split(' ').pop(); if (f) files.add(f); }
    }
    if (busy < 1) continue;
    const name = tname.get(p.thread) ?? p.thread, role = roleOf(name, files);
    const r = roles.get(role) ?? { role, threads: 0, busyMs: 0, incl: new Map() };
    r.threads++; r.busyMs += busy;
    for (const [k, ms] of incl) r.incl.set(k, (r.incl.get(k) ?? 0) + ms);
    roles.set(role, r);
  }
  const q = (a, x) => { const s = [...a].sort((u, v) => u - v); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * x))].toFixed(2) : 0; };
  const sorted = [...roles.values()].sort((a, b) => b.busyMs - a.busyMs);
  let txt = `${people} people, ${query}, ready ${readyS.toFixed(0)} s, ${seconds} s sampled, ${got.frames.length} frames, p50 ${q(got.frames, 0.5)} ms, p99 ${q(got.frames, 0.99)} ms, errors ${errors.length}\n`;
  if (got.levels) txt += `levels ${JSON.stringify(got.levels)}\n`;
  txt += `roles: ${sorted.map((r) => `${r.role} ${r.threads}t ${r.busyMs.toFixed(0)} ms`).join(', ')}\n`;
  txt += `\n== requests in the ${seconds} s (asked; answered, the workers' own ms summed and a call) ==\n`;
  for (const [k, a] of Object.entries(got.jobs.answered).sort((x, y) => y[1].ms - x[1].ms))
    txt += `${k.padEnd(22)} asked ${String(got.jobs.asked[k] ?? 0).padStart(5)}  answered ${String(a.n).padStart(5)}  ${a.ms.toFixed(0).padStart(7)} ms  ${a.timed ? (a.ms / a.timed).toFixed(2) : '-'} ms a call\n`;
  for (const [k, n] of Object.entries(got.jobs.asked)) if (!got.jobs.answered[k]) txt += `${k.padEnd(22)} asked ${String(n).padStart(5)}  (no reply of that type)\n`;
  for (const r of sorted) {
    txt += `\n== ${r.role}: ${r.threads} thread(s), busy ${r.busyMs.toFixed(0)} ms in ${seconds * 1000} ms (${(r.busyMs / (seconds * 1000)).toFixed(2)} cores) — inclusive by named frame ==\n`;
    for (const [f, ms] of [...r.incl].filter(([k]) => !/^wasm-function/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, top)) txt += `${ms.toFixed(0).padStart(8)} ms  ${f}\n`;
  }
  writeFileSync(`${out}${tag}.jobs.txt`, txt);
  writeFileSync(`${out}${tag}.jobs.json`, JSON.stringify({ people, query, seconds, readyS, jobs: got.jobs, frames: got.frames.length, p50: q(got.frames, 0.5), p99: q(got.frames, 0.99), errors,
    roles: sorted.map((r) => ({ role: r.role, threads: r.threads, busyMs: Math.round(r.busyMs), incl: [...r.incl].sort((a, b) => b[1] - a[1]).slice(0, 120).map(([f, ms]) => [f, Math.round(ms)]) })) }, null, 1));
  console.log(txt);
} finally {
  await browser.close();
  await server.close();
}
