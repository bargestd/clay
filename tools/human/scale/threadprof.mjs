// Adam's threads profiled together: the street-life playground with N people, Chrome's own sampler over every thread
// at once (the page and each worker: body, clothes, live cloth, hair), for --seconds once ready. What each kind of
// thread spends its time on, by function (self time), and each kind's total, so what is left in TypeScript, and where,
// is measured, not guessed (Adam at scale, 13 Dec 2026: "Remaining Ts then gpu skinning").
//   node threadprof.mjs --people=60 [--query='pool=4'] [--seconds=20] [--settle=8000] [--tag=tp60] [--port=4308] [--top=25]
// Writes .cache/human-scale/<tag>.threads.txt (and .json). A thread's kind is named by the source file it runs most.
import { writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '19')), query = opt('query', 'pool=4'), tag = opt('tag', `tp${people}`), port = Number(opt('port', '4308'));
const seconds = Number(opt('seconds', '20')), top = Number(opt('top', '25'));
const out = new URL('../../../.cache/human-scale/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
const tracePath = `${out}${tag}.trace.json`;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0${query ? `&${query}` : ''}`);
  await page.waitForFunction((n) => window.__street?.state.ready && window.__street.people.length >= n, people, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(Number(opt('settle', '8000')));
  await browser.startTracing(page, { path: tracePath, categories: ['disabled-by-default-v8.cpu_profiler', '__metadata', 'v8'] });
  const f0 = await page.evaluate(() => window.__street.frames.length);
  await page.waitForTimeout(seconds * 1000);
  const frames = await page.evaluate((k) => window.__street.frames.slice(k), f0);
  await browser.stopTracing();
  const ev = JSON.parse(readFileSync(tracePath, 'utf8'));
  rmSync(tracePath);
  const events = Array.isArray(ev) ? ev : ev.traceEvents;
  // (threads' names; each profile's nodes and samples, by the thread it was taken on)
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
  const file = (u) => (u || '').split('?')[0].split('/').slice(-2).join('/');
  const threads = [];
  for (const p of profs.values()) {
    const self = new Map(), byFile = new Map();
    let total = 0, busy = 0;
    for (let i = 0; i < p.samples.length; i++) {
      const n = p.nodes.get(p.samples[i]), dt = (p.deltas[i + 1] ?? p.deltas[i] ?? 0) / 1000;
      if (!n) continue;
      total += dt;
      const fn = n.callFrame.functionName || '(anon)';
      if (fn === '(idle)' || fn === '(root)') continue;
      busy += dt;
      const k = `${fn} ${file(n.callFrame.url)}:${n.callFrame.lineNumber + 1}`;
      self.set(k, (self.get(k) ?? 0) + dt);
      const f = file(n.callFrame.url);
      if (f && !f.startsWith('chunk-') && !f.includes('three.module')) byFile.set(f, (byFile.get(f) ?? 0) + dt);
    }
    if (busy < 1) continue;
    const name = tname.get(p.thread) ?? p.thread;
    const kind = name.includes('CrRendererMain') ? 'page' : ([...byFile].sort((a, b) => b[1] - a[1])[0]?.[0] ?? name);
    threads.push({ name, kind, totalMs: total, busyMs: busy, self: [...self].sort((a, b) => b[1] - a[1]) });
  }
  // (threads of one kind added up: the pool's workers each run all of a kind's work)
  const kinds = new Map();
  for (const t of threads) {
    const k = kinds.get(t.kind) ?? { kind: t.kind, threads: 0, busyMs: 0, self: new Map() };
    k.threads++; k.busyMs += t.busyMs;
    for (const [f, ms] of t.self) k.self.set(f, (k.self.get(f) ?? 0) + ms);
    kinds.set(t.kind, k);
  }
  const sorted = [...kinds.values()].sort((a, b) => b.busyMs - a.busyMs);
  const q = (p) => { const s = [...frames].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2) : 0; };
  let txt = `${people} people, ${query}, ${seconds} s sampled, ${frames.length} frames, p50 ${q(0.5)} ms, p99 ${q(0.99)} ms, errors ${errors.length}\n`;
  for (const k of sorted) {
    txt += `\n== ${k.kind}: ${k.threads} thread(s), busy ${k.busyMs.toFixed(0)} ms of ${seconds * 1000} ms each (${(k.busyMs / k.threads / (seconds * 10)).toFixed(1)} % a thread) ==\n`;
    for (const [f, ms] of [...k.self].sort((a, b) => b[1] - a[1]).slice(0, top)) txt += `${ms.toFixed(0).padStart(8)} ms  ${f}\n`;
  }
  writeFileSync(`${out}${tag}.threads.txt`, txt);
  writeFileSync(`${out}${tag}.threads.json`, JSON.stringify({ people, query, seconds, frames: frames.length, p50: q(0.5), p99: q(0.99), errors,
    kinds: sorted.map((k) => ({ kind: k.kind, threads: k.threads, busyMs: Math.round(k.busyMs), self: [...k.self].sort((a, b) => b[1] - a[1]).slice(0, 80).map(([f, ms]) => [f, Math.round(ms)]) })) }, null, 1));
  console.log(txt);
} finally {
  await browser.close();
  await server.close();
}
