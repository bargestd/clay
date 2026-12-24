// node tools/sea/cpuparts.mjs [high|ultra] [views] [--frames=240] [--qset=]: the sea's processor time on the page's thread, by part (ms a picture, median and
// the 95th of a hundred), on the shore's test page. Timers are set round the parts from outside, each has some thousandths of a ms of its own.
// --kernel=<folder>: with the sea's wasm of that folder in place of the page's own; if it has `sea_laps` (timers inside the Rust), those too.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const [Q = 'high', VIEWS = 'sea,oblique,offshore'] = process.argv.slice(2).filter((a) => !a.startsWith('--')), N = +arg('frames', 240), qs = arg('qset', '');
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const stop = setTimeout(() => { console.log('stopped: over 100 s'); b.close().finally(() => process.exit(1)); }, 100000);
try {
  const page = await b.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 300)));
  const K = arg('kernel', '');
  if (K) await page.route('**/src/wasm/sea/**', (r) => { const f = new URL(r.request().url()).pathname.split('/').pop(); return r.fulfill({ body: readFileSync(`${K}/${f}`), contentType: f.endsWith('.js') ? 'text/javascript' : 'application/wasm', headers: { 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' } }); });
  await page.goto(`http://localhost:5401/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1${qs ? `&qset=${qs}` : ''}`);
  await page.evaluate(() => window.__surf.ready);
  const out = await page.evaluate(async ([views, N]) => {
    const S = window.__surf, o = S.sea.ocean, T = {}, add = (k, ms) => { T[k] = (T[k] ?? 0) + ms; };
    const wrap = (at, f, name) => { const was = at?.[f]; if (typeof was !== 'function') { T['no ' + name] = 0; return; } at[f] = function (...a) { const t = performance.now(), r = was.apply(this, a); add(name, performance.now() - t); return r; }; };
    wrap(o, 'render', 'the whole of it'); wrap(o.sums, 'frame', 'sums of the fields'); wrap(o.windSea, 'update', 'wind sea numbers'); wrap(o.sea, 'frame', 'the shore: Rust and sending'); wrap(o.sea.k, 'frame', '  of it Rust');
    wrap(o.ocean, 'update', 'ocean.update'); wrap(o.clouds, 'update', 'clouds'); wrap(o, 'foamRests', 'foam rests'); wrap(o, 'drawPieces', 'draws'); wrap(o, 'offShore', 'off shore');
    for (const [k, n] of [['waveField', 'passes'], ['capField', 'passes'], ['windSea', 'passes'], ['wakes', 'passes'], ['skyOnce', 'passes'], ['columns', 'passes'], ['foam', 'passes'], ['filmFoam', 'passes']]) wrap(o[k], 'render', n);
    wrap(o.context, 'getCurrentTexture', 'canvas picture'); wrap(o.auxContext, 'getCurrentTexture', 'canvas picture'); wrap(o.device.queue, 'submit', 'submit'); wrap(o.device.queue, 'writeBuffer', '(all writeBuffer)'); wrap(o.device.queue, 'writeTexture', '(all writeTexture)');
    const gl = document.getElementById('pg-view').getContext('webgl2'); wrap(gl, 'texSubImage2D', 'outside: copy to the game');
    const laps = (await import('/src/wasm/sea/accra_sea.js')).sea_laps ?? null;
    const next = () => new Promise((r) => setTimeout(r, 0)), done = () => o.device.queue.onSubmittedWorkDone(), res = {};
    for (const v of views) { S.look(...(S.views[v] ?? [9040, S.views.sea[1] - 900, 3, 165, -3])); for (let k = 0; k < 40; k++) { S.step(1 / 60); await done(); } await o.programs?.settled;
      const all = {}; for (let k = 0; k < N; k++) { for (const n in T) T[n] = 0; laps?.(); const t = performance.now(); S.step(1 / 60); T['outside: the page\'s whole picture'] = performance.now() - t; laps?.().forEach((v, k) => { T[`    lap ${k}`] = v; }); for (const n in T) (all[n] ??= []).push(T[n]); await done(); await next(); }
      res[v] = Object.fromEntries(Object.entries(all).map(([n, a]) => { a.sort((x, y) => x - y); return [n, [a[a.length >> 1], a[Math.floor(a.length * 0.95)]]]; })); }
    return res;
  }, [VIEWS.split(','), N]);
  const vs = Object.keys(out), names = [...new Set(vs.flatMap((v) => Object.keys(out[v])))].sort((x, y) => (out[vs[0]][y]?.[0] ?? 0) - (out[vs[0]][x]?.[0] ?? 0));
  console.log(''.padEnd(34), vs.map((v) => v.padEnd(16)).join('')); for (const n of names) console.log(n.padEnd(34), vs.map((v) => (out[v][n] ?? [0, 0]).map((x) => x.toFixed(3)).join(' / ').padEnd(16)).join(''));
} catch (e) { console.log('failed', e.message.slice(0, 400)); } finally { clearTimeout(stop); await b.close().catch(() => {}); }
