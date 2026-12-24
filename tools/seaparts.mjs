// ONLY WITH KOBINA'S WORD.  node tools/seaparts.mjs <preset> [--views=sea,oblique] [--parts=a,b] [--set=<name of a list in the variants file>] [--size=] [--frames=]
// What each part of the new sea costs. One page: for each variant the surface's shader is made again with a piece of it swapped out (nothing on disk changes) and
// its pipelines put in place of the page's; frames stepped by hand, both graphics devices waited for. The whole of it is timed between them, every fourth: a
// variant is read against the wholes on either side of it.
import { createRequire } from 'node:module';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const Q = process.argv[2] ?? 'high', PORT = arg('port', '5401'), N = +arg('frames', 30), [W, H] = arg('size', '1920x1080').split('x').map(Number), VIEWS = arg('views', 'sea,oblique').split(',');
const sets = await import(ROOT + '/tools/seaparts.variants.mjs'), all = sets[arg('set', 'default')], want = arg('parts', '').split(',').filter(Boolean), list = want.length ? want : Object.keys(all);
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-webgpu-developer-features'] });
const stop = setTimeout(async () => { console.log('stopped: over 170 s'); await b.close().catch(() => {}); process.exit(1); }, 170000), r2 = (x) => Math.round(x * 100) / 100, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  const page = await b.newPage({ viewport: { width: W, height: H } }); page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
  await page.addInitScript(() => {
    const req = window.GPUAdapter?.prototype.requestDevice; window.__dev = []; window.__pipes = []; const codes = new Map();
    if (req) GPUAdapter.prototype.requestDevice = async function (...a) { const d = await req.apply(this, a); window.__dev.push(d); return d; };
    const D = GPUDevice.prototype, mod = D.createShaderModule, pipe = D.createRenderPipeline;
    D.createShaderModule = function (d) { const m = mod.call(this, d); codes.set(m, d.code); return m; };
    D.createRenderPipeline = function (d) { const p = pipe.call(this, d); if (d.fragment?.module && codes.get(d.fragment.module)?.includes('fn fsMain(')) window.__pipes.push({ p, d, dev: this, code: codes.get(d.fragment.module) }); return p; };
    window.__remake = async (subs) => {
      const o = window.__surf.sea.ocean.ocean, missed = []; let code = window.__pipes[0].code; const dev = window.__pipes[0].dev;
      for (const [from, to] of subs) { const s = code.split(from); if (s.length < 2) missed.push(from.slice(0, 70)); code = s.join(to); }
      const m = mod.call(dev, { code });
      for (const k of ['envGridPipeline', 'envSheetPipeline', 'envRibbonPipeline', 'envLipPipeline', 'fillLipPipeline', 'envSprayPipeline', 'fillGridPipeline', 'fillSheetPipeline', 'fillRibbonPipeline', 'sprayPipeline']) {
        const was = (window.__first ??= {})[k] ??= window.__pipes.find((x) => x.p === o[k]); if (!was) continue;
        o[k] = subs.length ? await dev.createRenderPipelineAsync({ ...was.d, vertex: { ...was.d.vertex, module: m }, fragment: { ...was.d.fragment, module: m } }) : was.p;
      }
      return missed;
    };
  });
  await page.goto(`http://localhost:${PORT}/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&pane=1${arg('qset', '') ? `&qset=${arg('qset', '')}` : ''}`);
  await page.evaluate(() => Promise.race([window.__surf.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready in 60 s')), 60000))]));
  await page.evaluate(() => {
    const S = window.__surf, gl = document.getElementById('pg-view').getContext('webgl2'), o = S.sea?.ocean, ch = new MessageChannel(); let go = null; ch.port1.onmessage = () => go?.(); document.getElementById('ocean')?.remove(); window.__keep = {};
    const next = () => new Promise((r) => { go = r; ch.port2.postMessage(0); }), done = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); await Promise.all(window.__dev.map((d) => d.queue.onSubmittedWorkDone())); for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; await next(); } gl.deleteSync(s); };
    window.__batch = async (v, n) => { S.look(...S.views[v]); for (let k = 0; k < 5; k++) { S.step(1 / 60); await next(); } await done(); o?.times?.reset(); const t = performance.now(); for (let k = 0; k < n; k++) { S.step(1 / 60); if (k % 3 === 2) await done(); else await next(); } await done();
      return { ms: (performance.now() - t) / n, water: o?.times?.ms[o.times.names.indexOf('water')] ?? 0, tris: o?.sea.triangles ?? 0 }; };
    window.__js = (s) => new Function('S', 'keep', s)(S, window.__keep);
  });
  const time = async (id) => {
    const v = id === 'whole' ? {} : all[id], missed = await page.evaluate((s) => window.__remake(s), v.wgsl ?? []), row = {};
    if (missed.length) console.log(id, 'NOT FOUND in the shader:', missed.join(' | '));
    if (v.js) await page.evaluate((s) => window.__js(s), v.js);
    for (const w of VIEWS) { const r = []; for (let i = 0; i < 2; i++) r.push(await page.evaluate(([w, n]) => window.__batch(w, n), [w, N])); row[w] = { ms: Math.min(...r.map((x) => x.ms)), water: Math.min(...r.map((x) => x.water)), tris: r[1].tris }; }
    if (v.undo) await page.evaluate((s) => window.__js(s), v.undo);
    return row;
  };
  const order = ['whole']; list.forEach((x, k) => { order.push(x); if (k % 4 === 3) order.push('whole'); }); if (order.at(-1) !== 'whole') order.push('whole');
  const rows = []; for (const id of order) rows.push([id, await time(id)]);
  rows.forEach(([id, r], k) => { const a = rows.slice(0, k + 1).findLast((x) => x[0] === 'whole')[1], z = (rows.slice(k).find((x) => x[0] === 'whole') ?? rows[0])[1], base = (w, f) => (a[w][f] + z[w][f]) / 2;
    console.log(id.padEnd(22), VIEWS.map((w) => `${w}: frame ${r2(r[w].ms)} water ${r2(r[w].water)} ${Math.round(r[w].tris / 1000)}k${id === 'whole' ? '' : ` (${r2(r[w].water - base(w, 'water'))})`}`.padEnd(52)).join('')); });
} catch (e) { console.log('failed', e.message.slice(0, 400)); } finally { clearTimeout(stop); await b.close().catch(() => {}); }
