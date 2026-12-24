// ONLY WITH KOBINA'S WORD (docs/research/sea-shore/README.md, "Timed").  node tools/seaprof.mjs <high|ultra> <tag> [--dry] : what the sea costs on playground/surf.html. Frames are stepped by hand in batches of 90 and the
// clock stops only when BOTH graphics devices say the batch is drawn (WebGL fence, WebGPU onSubmittedWorkDone), so a queue cannot hide the cost.
// Sea drawn / not drawn in turns, 5 rounds. Refuses its own result when it cannot be right. --dry: does all of it and reports counts, no times.
import { createRequire } from 'node:module'; import { mkdirSync, rmdirSync, writeFileSync } from 'node:fs'; import { execSync } from 'node:child_process';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), Q = process.argv[2] ?? 'high', TAG = /^\w[\w-]*$/.test(process.argv[3] ?? '') ? process.argv[3] : 'run', DRY = process.argv.includes('--dry'), LOCK = '/tmp/accra-sea-shore.lock', N = DRY ? 6 : 90, ROUNDS = DRY ? 1 : 5;
const { chromium } = createRequire(ROOT + '/package.json')('playwright'); mkdirSync(LOCK);
const others = () => execSync(`ps -Ao command | grep -E "^node .*\\.mjs|^cargo |^rustc " | grep -v seaprof | cut -c1-80 || true`).toString().trim().split('\n').filter(Boolean);
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const bye = async () => { await b.close().catch(() => {}); try { rmdirSync(LOCK); } catch {} }, stop = setTimeout(async () => { console.log('stopped: over 100 s'); await bye(); process.exit(1); }, 100000);
try {
  const page = await b.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window); let q = []; window.__tick = raf; window.__held = false;
    window.requestAnimationFrame = (f) => (window.__held ? q.push(f) : raf(f));
    window.__step = (t) => { const a = q; q = []; for (const f of a) f(t); return a.length; };
    const req = window.GPUAdapter?.prototype.requestDevice; window.__dev = [];
    if (req) GPUAdapter.prototype.requestDevice = async function (...a) { const d = await req.apply(this, a); window.__dev.push(d); return d; };
  });
  await page.goto(`http://127.0.0.1:5173/playground/surf.html?q=${Q}&view=sea`);
  await page.evaluate(() => Promise.race([window.__surf.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready in 25 s')), 25000))]));
  await page.evaluate(() => {
    window.__held = true; const o = window.__surf.sea.ocean, real = o.render.bind(o), T = window.__t = { on: true, sea: 0 };
    o.render = (...a) => { if (!T.on) { o.visible = false; return; } T.sea++; real(...a); };
    const gl = document.getElementById('pg-view').getContext('webgl2');
    T.done = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); await Promise.all(window.__dev.map((d) => d.queue.onSubmittedWorkDone())); let polls = 0; for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; polls++; await new Promise((k) => { const c = new MessageChannel(); c.port1.onmessage = k; c.port2.postMessage(0); }); } gl.deleteSync(s); return polls; };
    T.batch = async (on, n) => { T.on = on; const go = async (k) => { let ran = 0; for (let i = 0; i < k; i++) ran += await new Promise((r) => window.__tick((t) => r(window.__step(t)))); return ran; };
      await go(12); await T.done(); T.sea = 0; const t = performance.now(), ran = await go(n), polls = await T.done(); return { ms: (performance.now() - t) / n, ran, sea: T.sea, polls }; };
  });
  console.log(Q, 'devices', await page.evaluate(() => window.__dev.length), DRY ? '(dry: counts only)' : '');
  const run = (on) => page.evaluate(([on, n]) => window.__t.batch(on, n), [on, N]), med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], r2 = (x) => Math.round(x * 100) / 100, out = {}, seenOthers = new Set();
  const views = ['sea', 'edge', 'oblique', 'air600', 'under', 'sea'];
  for (const [i, v] of views.entries()) {
    await page.evaluate((v) => { const f = window.__surf; f.look(...f.views[v]); }, v); const on = [], off = []; let bad = '';
    for (let k = 0; k < ROUNDS; k++) { const a = await run(true), z = await run(false); on.push(a); off.push(z); others().forEach((o) => seenOthers.add(o)); if (a.ran !== N || z.ran !== N || a.sea !== N || z.sea) bad = 'frames missed'; }
    const id = i === views.length - 1 ? 'sea again' : v;
    if (DRY) { console.log(id.padEnd(10), JSON.stringify({ onFrames: on[0].ran, seaDrawn: on[0].sea, offFrames: off[0].ran, seaDrawnOff: off[0].sea, waitedOn: on[0].polls > 0, waitedOff: off[0].polls > 0, bad })); continue; }
    out[id] = { on: r2(med(on.map((x) => x.ms))), off: r2(med(off.map((x) => x.ms))), sea: r2(med(on.map((x, k) => x.ms - off[k].ms))), rounds: on.map((x, k) => r2(x.ms - off[k].ms)), bad }; console.log(id.padEnd(10), JSON.stringify(out[id]));
  }
  if (!DRY) { const d = Math.abs(out.sea.on - out['sea again'].on), low = Object.values(out).some((x) => x.off < 0.5 || x.bad); console.log(low || d > 0.3 || seenOthers.size ? `NOT USABLE: drift ${r2(d)} ms, ${low ? 'a frame too fast to be real or missed, ' : ''}others running: ${[...seenOthers].join('; ') || 'none'}` : `usable: drift ${r2(d)} ms, nothing else running`); writeFileSync(`${ROOT}/docs/perf/${new Date().toISOString().slice(0, 10)}-sea-${TAG}-${Q}.json`, JSON.stringify(out, null, 1)); }
} catch (e) { console.log('failed', e.message.slice(0, 300)); } finally { clearTimeout(stop); await bye(); }
