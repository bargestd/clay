// node tools/sea/kernelsame.mjs <folder of an older build of the sea's wasm> [high|ultra] [views] [frames a view] [--kernel=<folder>: the newer one; else the page's own]
// Two builds of wasm/accra-sea's `Sea` side by side in the shore's test page, on its real coast: the older gets every call the page makes to the newer, and after
// every frame all that a frame gives is compared to the bit: its numbers, the wash, the waterline's table, the pieces, the draws, the blocks' runs, the sea block. The two are
// timed on the way, by turns the one first and then the other. The camera walks, turns, flies along the shore and stands; a frame is 1/60 or 1/120 s.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), free = process.argv.slice(2).filter((a) => !a.startsWith('--')), [WAS, Q = 'high', VIEWS = 'sea,oblique,air600,offshore,away', N = '240'] = free;
const NOW = process.argv.find((a) => a.startsWith('--kernel='))?.slice(9) ?? `${ROOT}/src/wasm/sea`;
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const stop = setTimeout(() => { console.log('stopped: over 170 s'); b.close().finally(() => process.exit(1)); }, 170000);
// (--piece=3: the older one has three numbers a piece, as till 24 Dec 2026)
const PIECE = +(process.argv.find((a) => a.startsWith('--piece='))?.slice(8) ?? 4);
const TWO = `
import * as WAS from '/__was/accra_sea.js';
// (not awaited here: a worker that imports a module that waits loses the messages sent to it meanwhile)
let was; const both = async (x) => { if (globalThis.document) was ??= await WAS.default({ module_or_path: '/__was/accra_sea_bg.wasm' }); return __wbg_init(x); };
class NoiseTwo extends SeaNoise { constructor(n) { super(n); this.t = new WAS.SeaNoise(n); } field(k, h) { super.field(k, h); this.t.field(k, h); } }
const R = globalThis.__two = { frames: 0, bad: 0, notes: [], now: [], was: [] };
class SeaTwo extends Sea {
  constructor(n, a, b, c) { super(n, a, b, c); this.t = new WAS.Sea(n.t, a, b, c); }
  frame() {
    const IN = 209, a = new Float64Array(wasm.memory.buffer, this.in_ptr(), IN); new Float64Array(was.memory.buffer, this.t.in_ptr(), IN).set(a);
    const time = (f, to) => { const t = performance.now(); f(); to.push(performance.now() - t); };
    const mine = () => time(() => super.frame(), R.now), old = () => time(() => this.t.frame(), R.was);
    if (R.frames++ % 2) { mine(); old(); } else { old(); mine(); }
    const look = (what, p, q, n) => { if (!p) return; const x = new Uint32Array(wasm.memory.buffer, p, n), y = new Uint32Array(was.memory.buffer, q, n); let d = 0, first = -1; for (let i = 0; i < n; i++) if (x[i] !== y[i]) { if (!d) first = i; d++; } if (d) { const f = new Float32Array(x.buffer, p, n), g = new Float32Array(y.buffer, q, n); let most = 0; for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(f[i] - g[i]) || 0); R.bad++; if (R.notes.length < 12) R.notes.push('frame ' + R.frames + ', ' + what + ': ' + d + ' of ' + n + ', first ' + first + ', at most ' + most + ' as 32-bit numbers'); } };
    const o = new Float64Array(wasm.memory.buffer, this.out_ptr(), 38).slice(), draws = o[26] + o[27] + o[28] + o[29];
    look('its numbers', this.out_ptr(), this.t.out_ptr(), 76); look('the wash', this.wash_ptr(), this.t.wash_ptr(), 64 * 160 * 4); look('the table', this.table_ptr(), this.t.table_ptr(), 4096);
    { const P = ${PIECE}, x = new Uint32Array(wasm.memory.buffer, this.lod_pieces(), o[30] * 4), y = new Uint32Array(was.memory.buffer, this.t.lod_pieces(), o[30] * P); let d = 0; for (let i = 0; i < o[30] * P; i++) if (y[i] !== x[(i / P | 0) * 4 + i % P]) d++; if (d) { R.bad++; if (R.notes.length < 12) R.notes.push('frame ' + R.frames + ', the pieces: ' + d); } }
    look('the draws', this.lod_draws(), this.t.lod_draws(), draws * 5); look('the runs', this.runs_ptr(), this.t.runs_ptr(), o[10]);
    if (this.asked) look('the block', this.block_ptr(), this.t.block_ptr(), this.asked);
  }
  ask_block(on) { const n = super.ask_block(on); this.t.ask_block(on); this.asked = on ? n : 0; return n; }
}
for (const f of ['set_coast', 'coast_texels', 'set_cells', 'origin', 'surf_on', 'surf_beach', 'lod_indices']) SeaTwo.prototype[f] = function (...a) { this.t[f](...a); return Sea.prototype[f].apply(this, a); };
export { SeaTwo as Sea, NoiseTwo as SeaNoise, initSync, both as default };`;
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); page.on('console', (m) => { if (m.type() === 'error') console.log('page:', m.text().slice(0, 300)); }); page.on('requestfailed', (r) => console.log('no', r.url().slice(0, 150))); page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 300)));
  const send = (dir, two) => (r) => { const f = new URL(r.request().url()).pathname.split('/').pop(), js = f.endsWith('.js'); let body = readFileSync(`${dir}/${f}`);
    if (js && two) body = String(body).replace('export class Sea {', 'class Sea {').replace('export class SeaNoise {', 'class SeaNoise {').replace('export { initSync, __wbg_init as default };', '') + TWO;
    return r.fulfill({ body, contentType: js ? 'text/javascript' : 'application/wasm', headers: { 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' } }); };
  await page.route('**/src/wasm/sea/**', send(NOW, true)); await page.route('**/__was/**', send(WAS, false));
  await page.goto(`http://localhost:5401/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&qset=seaWorker:0`);
  await page.evaluate(() => Promise.race([window.__surf.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready in 40 s: ' + document.body.innerText.slice(0, 200))), 40000))]));
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const v of VIEWS.split(',')) {
    const r = await page.evaluate(async ([v, N]) => {
      const S = window.__surf, R = window.__two; S.views.offshore ??= [9040, S.views.sea[1] - 900, 3, 165, -3]; S.views.away ??= [7000, -5890, 30, 120, -35];
      const p = [...S.views[v]]; S.look(...p); for (let k = 0; k < 30; k++) { S.step(1 / 60); await new Promise((r) => setTimeout(r, 0)); }
      R.now.length = R.was.length = 0; const f0 = R.frames;
      for (let k = 0; k < N; k++) { const part = Math.floor(k / N * 4); if (part) { p[0] += [0, 0.03, 1.2, 0][part]; p[3] += [0, 1.7, 0, 3][part]; S.look(...p); } S.step(k % 3 ? 1 / 60 : 1 / 120); if (k % 4 === 3) await S.sea.ocean.device.queue.onSubmittedWorkDone(); }
      return { frames: R.frames - f0, now: R.now.slice(), was: R.was.slice() };
    }, [v, +N]);
    console.log(v.padEnd(10), `${r.frames} frames; before ${med(r.was).toFixed(3)} ms, now ${med(r.now).toFixed(3)} ms`);
  }
  const { bad, notes, frames } = await page.evaluate(() => window.__two); for (const n of notes) console.log('NOT THE SAME', n); console.log(frames && !bad ? `the same to the bit, ${frames} frames` : `${bad} wrong of ${frames} frames`); process.exitCode = bad || !frames ? 1 : 0;
} catch (e) { console.log('failed', e.message.slice(0, 500)); process.exitCode = 1; } finally { clearTimeout(stop); await b.close().catch(() => {}); }
