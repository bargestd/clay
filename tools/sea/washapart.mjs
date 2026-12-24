// node tools/sea/washapart.mjs [high|ultra] [views]
// The wash worked out in a worker (Quality.seaWorker) against the wash worked out on the page, in one page: beside the page's kernel stands a second one that gets every call
// the page makes and does the wash itself, from the first frame on. After every frame what is handed to the shaders is compared: where the wash's middle stands along the shore, and
// how far each node is from its rest; and also with what the second had a frame earlier, which it is to be to the bit. The camera walks,
// then with uneven steps (60, 120 and 30 a second by turns), then flies along the shore. What a frame's Rust takes, each: by turns, one first and then the other.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const ROOT = new URL('../..', import.meta.url).pathname, [Q = 'high', VIEWS = 'sea,oblique'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const { chromium } = createRequire(ROOT + 'package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const stop = setTimeout(() => { console.log('stopped: over 100 s'); b.close().finally(() => process.exit(1)); }, 100000);
const TWO = `
const R = globalThis.__two = { on: [], apart: [], rows: [], n: 0 };
class SeaTwo extends Sea {
  constructor(n, a, b, c) { super(n, a, b, c); this.t = new Sea(n, a, b, c); }
  frame() {
    const f = (p, n) => new Float64Array(wasm.memory.buffer, p, n);
    f(this.t.in_ptr(), 209).set(f(this.in_ptr(), 209));
    const time = (g, to) => { const t = performance.now(); g(); to.push(performance.now() - t); };
    const mine = () => time(() => super.frame(), R.apart), old = () => time(() => this.t.frame(), R.on);
    if (R.n++ % 2) { mine(); old(); } else { old(); mine(); }
    if (!this.surfy) return;
    const w = (k) => { const a = new Float32Array(wasm.memory.buffer, k.wash_ptr(), 40960), o = new Float32Array(1500); for (let i = 0; i < 1500; i++) o[i] = a[(i * 7 % 10240) * 4]; return o; };
    const o = f(this.t.out_ptr(), 8), m = f(this.out_ptr(), 8); R.rows.push([o[6], m[6], o[0], w(this.t), w(this)]);
  }
}
for (const g of ['set_coast', 'coast_texels', 'set_cells', 'origin', 'surf_on', 'surf_beach', 'lod_indices']) SeaTwo.prototype[g] = function (...a) { if (g === 'surf_on') this.surfy = true; Sea.prototype[g].apply(this.t, a); return Sea.prototype[g].apply(this, a); };
const Out = globalThis.document ? SeaTwo : Sea;
export { Out as Sea };`;
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 300))); p.on('console', (m) => { if (/wash/.test(m.text())) console.log('page:', m.text().slice(0, 300)); });
  await p.context().route('**/src/wasm/sea/accra_sea.js*', (r) => r.fulfill({ body: readFileSync(ROOT + 'src/wasm/sea/accra_sea.js', 'utf8').replace('export class Sea {', 'class Sea {') + TWO, contentType: 'text/javascript', headers: { 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' } }));
  await p.goto(`http://localhost:5401/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&qset=seaWorker:1`);
  await p.evaluate(() => Promise.race([window.__surf.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready in 45 s: ' + document.body.innerText.slice(0, 200))), 45000))]));
  for (const v of VIEWS.split(',')) for (const [name, uneven, fast] of [['walking', false, 0.03], ['uneven steps', true, 0.03], ['at 70 m/s', false, 1.17]]) {
    const r = await p.evaluate(async ([v, uneven, fast]) => {
      const S = window.__surf, L = S.sea.ocean.sea.link, R = window.__two, at = [...S.views[v]], N = 120;
      const wait = async () => { for (let i = 0; i < 100 && !L.got; i++) await new Promise((r) => setTimeout(r, 0)); };
      S.look(...at); for (let i = 0; i < 40; i++) { S.step(1 / 60); await wait(); }
      R.rows.length = R.on.length = R.apart.length = 0;
      for (let i = 0; i < N; i++) { at[0] += fast; S.look(...at); S.step(uneven ? [1 / 60, 1 / 120, 1 / 60, 1 / 30][i % 4] : 1 / 60); await wait(); if (i % 8 === 7) await S.sea.ocean.device.queue.onSubmittedWorkDone(); }
      const q = (a, f) => (a.sort((x, y) => x - y), a[Math.floor((a.length - 1) * f)]), cm = (late) => { const o = []; for (let i = 1; i < R.rows.length - 1; i++) { const a = R.rows[i + late], c = R.rows[i]; if (c[2] > 0 && Math.abs(a[0] - c[1]) < 1e-6) a[3].forEach((x, j) => o.push(100 * Math.abs(x - c[4][j]))); } return [q(o, 0.5), q(o, 0.99), q(o, 1)].map((x) => x?.toFixed(2)).join(' / '); };
      const same = R.rows.every((c, i) => !i || Math.abs(R.rows[i - 1][0] - c[1]) > 1e-6 || c[4].every((x, j) => x === R.rows[i - 1][3][j]));
      return { same, now: cm(0), before: cm(-1), away: R.rows.filter((c) => Math.abs(c[0] - c[1]) > 1e-6).length, n: R.rows.length, on: q(R.on, 0.5), on95: q(R.on, 0.95), ap: q(R.apart, 0.5), ap95: q(R.apart, 0.95) };
    }, [v, uneven, fast]);
    if (!r.same) { console.log('NOT THE SAME WATER'); process.exitCode = 1; }
    console.log(`${v} ${name}`.padEnd(22), `off by, cm (half, 99 of 100, most): ${r.now}; from a frame earlier ${r.before}; middle a column on ${r.away} of ${r.n}; Rust on ${r.on.toFixed(3)} / ${r.on95.toFixed(3)} ms, apart ${r.ap.toFixed(3)} / ${r.ap95.toFixed(3)}`);
  }
} catch (e) { console.log('failed', e.message.slice(0, 500)); process.exitCode = 1; } finally { clearTimeout(stop); await b.close().catch(() => {}); }
