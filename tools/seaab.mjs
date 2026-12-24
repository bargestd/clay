// ONLY WITH KOBINA'S WORD.  node tools/seaab.mjs <low|medium|high|ultra> <tag> [--b=<qset>] [--views=sea,edge] [--port=5401] [--rounds=4] [--frames=60] [--size=1920x1080]
// The new sea against another (the old one unless --b says otherwise), on playground/surf.html: two held pages in one browser, frames stepped by
// hand in turns, the clock stopped only when BOTH graphics devices say the batch is drawn. For each view: a frame's time with each, and without
// any sea; the main thread's share; what each pass takes on the card; and the bytes each page's sea holds on its own device.
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import { older } from './sea/older.mjs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const Q = process.argv[2] ?? 'high', TAG = process.argv[3] ?? 'run', OLD = arg('b', 'surf:0,hulls:0,wakes:0,wakeSpray:0'), A = arg('a', ''), PORT = arg('port', '5401'), ROUNDS = +arg('rounds', 4), N = +arg('frames', 60), [W, H] = arg('size', '1920x1080').split('x').map(Number);
const VIEWS = arg('views', 'sea,edge,oblique,air600,under,offshore,sea').split(',');
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-webgpu-developer-features'] });
const stop = setTimeout(async () => { console.log('stopped: over 170 s'); await b.close().catch(() => {}); process.exit(1); }, 170000);
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], r2 = (x) => Math.round(x * 100) / 100;
try {
  // (--old=1: the second page has an older copy of the sea's code, tools/sea/older.mjs, and what --b says)
  const open = async (qset, old = false) => {
    const page = await b.newPage({ viewport: { width: W, height: H } }); page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
    await page.addInitScript(() => {
      const req = window.GPUAdapter?.prototype.requestDevice, size = { r8unorm: 1, rg8unorm: 2, rgba8unorm: 4, 'rgba8unorm-srgb': 4, bgra8unorm: 4, r16float: 2, rg16float: 4, rgba16float: 8, r32float: 4, rgba32float: 16, depth24plus: 4, depth32float: 4 };
      window.__dev = []; window.__held = new Map();
      if (req) GPUAdapter.prototype.requestDevice = async function (...a) { const d = await req.apply(this, a); window.__dev.push(d); return d; };
      const keep = (o, k, n, bytes) => { window.__held.set(o, [k, n, bytes]); const x = o.destroy.bind(o); o.destroy = () => { window.__held.delete(o); x(); }; return o; };
      const t = GPUDevice.prototype.createTexture, u = GPUDevice.prototype.createBuffer;
      GPUDevice.prototype.createTexture = function (d) { const s = [].concat(d.size.width ? [d.size.width, d.size.height ?? 1, d.size.depthOrArrayLayers ?? 1] : d.size), l = s[2] ?? 1, m = d.mipLevelCount ?? 1; let px = 0; for (let k = 0; k < m; k++) px += Math.max(1, s[0] >> k) * Math.max(1, (s[1] ?? 1) >> k) * (d.dimension === '3d' ? Math.max(1, l >> k) : l);
        return keep(t.call(this, d), 'texture', `${d.label ?? ''} ${d.format} ${s.join('x')}${m > 1 ? ' mips' : ''}`.trim(), px * (size[d.format] ?? 4) * (d.sampleCount ?? 1)); };
      GPUDevice.prototype.createBuffer = function (d) { return keep(u.call(this, d), 'buffer', d.label ?? 'buffer', d.size); };
    });
    if (old) await older(page);
    await page.goto(`http://localhost:${PORT}/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&pane=1${qset ? `&qset=${qset}` : ''}`);
    await page.evaluate(() => Promise.race([window.__surf.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready in 60 s')), 60000))]));
    await page.evaluate(() => {
      const S = window.__surf, gl = document.getElementById('pg-view').getContext('webgl2'), o = S.sea?.ocean, ch = new MessageChannel(); let go = null; ch.port1.onmessage = () => go?.();
      document.getElementById('ocean')?.remove();
      const next = () => new Promise((r) => { go = r; ch.port2.postMessage(0); });
      const done = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); await Promise.all(window.__dev.map((d) => d.queue.onSubmittedWorkDone())); for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; await next(); } gl.deleteSync(s); };
      const real = o?.render.bind(o); let on = true; if (o) o.render = (...a) => { if (on) real(...a); else o.visible = false; };
      window.__batch = async (sea, n) => { on = sea; for (let k = 0; k < 6; k++) { S.step(1 / 60); await next(); } await done(); o?.times?.reset(); let cpu = 0; const t = performance.now(); for (let k = 0; k < n; k++) { const c = performance.now(); S.step(1 / 60); cpu += performance.now() - c; if (k % 3 === 2) await done(); else await next(); } await done();
        const i = S.info?.() ?? {}; return { ms: (performance.now() - t) / n, cpu: cpu / n, gpu: sea && o?.times ? Object.fromEntries(o.times.names.map((x, k) => [x, o.times.ms[k]])) : {}, draws: i.calls, tris: i.triangles }; };
      if (!S.views.offshore) S.views.offshore = [9040, S.views.sea[1] - 900, 3, 165, -3];
    });
    return page;
  };
  const [pa, pb] = await Promise.all([open(A), open(arg('old', '') ? arg('b', '') : OLD, !!arg('old', ''))]), out = { preset: Q, size: `${W}x${H}`, b: OLD, a: A, views: {} };
  for (const [i, v] of VIEWS.entries()) {
    const id = VIEWS.indexOf(v) < i ? `${v} again` : v, R = { a: [], b: [], a0: [], b0: [] };
    for (const p of [pa, pb]) await p.evaluate((v) => window.__surf.look(...window.__surf.views[v]), v);
    for (let k = 0; k < ROUNDS; k++) for (const [n, p, on] of k % 2 ? [['b', pb, true], ['a', pa, true], ['b0', pb, false], ['a0', pa, false]] : [['a', pa, true], ['b', pb, true], ['a0', pa, false], ['b0', pb, false]]) R[n].push(await p.evaluate(([on, n]) => window.__batch(on, n), [on, on ? N : N >> 1]));
    const m = (n, f) => r2(med(R[n].map(f))), last = R.a.at(-1), g = (n) => Object.fromEntries(Object.keys(R[n].at(-1).gpu).map((x) => [x, m(n, (q) => q.gpu[x] ?? 0)]));
    const o = (out.views[id] = { new: m('a', (x) => x.ms), old: m('b', (x) => x.ms), 'without, new': m('a0', (x) => x.ms), 'without, old': m('b0', (x) => x.ms), cpuNew: m('a', (x) => x.cpu), cpuOld: m('b', (x) => x.cpu), passesNew: g('a'), passesOld: g('b'), drawsNew: [last.draws, last.tris], drawsOld: [R.b.at(-1).draws, R.b.at(-1).tris], spread: R.a.map((x) => r2(x.ms)) });
    console.log(`${id.padEnd(12)} new ${o.new}  old ${o.old}  | no sea ${o['without, new']} / ${o['without, old']} | main thread ${o.cpuNew} / ${o.cpuOld} | card: ${JSON.stringify(o.passesNew)} old ${JSON.stringify(o.passesOld)} | draws, triangles ${o.drawsNew} / ${o.drawsOld} | rounds ${o.spread}`);
  }
  const held = (p) => p.evaluate(() => { const by = {}; let all = 0; for (const [, [k, n, s]] of window.__held) { all += s; by[n] = (by[n] ?? 0) + s; } return { mb: all / 1048576, top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([n, s]) => `${(s / 1048576).toFixed(1)} ${n}`) }; });
  out.bytesNew = await held(pa); out.bytesOld = await held(pb);
  console.log(`on the sea's own device: new ${out.bytesNew.mb.toFixed(1)} MB, old ${out.bytesOld.mb.toFixed(1)} MB`); if (process.argv.includes('--held')) console.log(' ', out.bytesNew.top.join('\n  '), '\n  old:\n ', out.bytesOld.top.join('\n  '));
  mkdirSync(`${ROOT}/docs/perf`, { recursive: true }); writeFileSync(`${ROOT}/docs/perf/${new Date().toISOString().slice(0, 10)}-seaab-${TAG}-${Q}.json`, JSON.stringify(out, null, 1));
} catch (e) { console.log('failed', e.message.slice(0, 400)); } finally { clearTimeout(stop); await b.close().catch(() => {}); }
