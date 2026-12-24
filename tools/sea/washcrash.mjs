// node tools/sea/washcrash.mjs: the wash's worker (Quality.seaWorker) broken in three ways, each in a page of its own: its module does not load, it throws in a frame, the browser ends it without
// a word. Each time the page is to take the wash over: the link is gone, and the wash moves again.
import { createRequire } from 'node:module';
const ROOT = new URL('../..', import.meta.url).pathname, { chromium } = createRequire(ROOT + 'package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const stop = setTimeout(() => { console.log('stopped: over 100 s'); b.close().finally(() => process.exit(1)); }, 100000);
try {
  for (const how of ['does not load', 'throws', 'is ended']) {
    const p = await b.newPage({ viewport: { width: 640, height: 360 } }), said = []; p.on('console', (m) => { if (/wash/.test(m.text())) said.push(m.text().slice(0, 140)); }); p.on('pageerror', (e) => said.push('page error ' + e.message.slice(0, 100)));
    if (how === 'does not load') await p.context().route('**/wash.worker.ts*', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace('async function start(m) {', 'async function start(m) { throw new Error("no module");') }); });
    await p.goto('http://localhost:5401/playground/surf.html?q=high&view=sea&ui=0&hold=1&qset=seaWorker:1'); await p.evaluate(() => window.__surf.ready);
    const r = await p.evaluate(async (how) => {
      const S = window.__surf, K = S.sea.ocean.sea, had = !!K.link, sum = () => new Float32Array(K.f32.buffer, K.k.wash_ptr(), 40960).reduce((a, v, i) => i % 4 ? a : a + v, 0);
      const go = async (n) => { for (let i = 0; i < n; i++) { S.step(1 / 60); await new Promise((r) => setTimeout(r, 2)); } };
      await go(60);
      if (how === 'throws') K.link.w.postMessage({ input: null, frames: 1, out: null, asked: false, origin: null, beach: null });
      if (how === 'is ended') K.link.w.terminate();
      await go(300); const a = sum(); await go(20); return { had, gone: !K.link, moves: Math.abs(sum() - a) > 1e-3, finite: Number.isFinite(a) };
    }, how);
    const ok = r.gone && r.moves && r.finite; if (!ok) process.exitCode = 1;
    console.log(`${how}: ${ok ? 'the page took over' : 'NOT TAKEN OVER ' + JSON.stringify(r)}; ${said.join(' | ')}`); await p.close(); await p.context().unroute?.('**/wash.worker.ts*').catch(() => {});
  }
} catch (e) { console.log('failed', e.message.slice(0, 300)); process.exitCode = 1; } finally { clearTimeout(stop); await b.close().catch(() => {}); }
