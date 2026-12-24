// ONLY WITH KOBINA'S WORD.  node tools/seaflip.mjs <preset> [--views=sea,oblique] [--parts=a,b] [--set=<name of a list in the variants file>] [--size=] [--frames=]
// As seaparts.mjs, for differences too small for it: every variant's pipelines are made first, for each of the sea's meshes by itself, and then
// they are flipped between, round after round, there and back. A variant is read against the whole of its own round; the medians are printed.
import { createRequire } from 'node:module';
import { older } from './sea/older.mjs';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const Q = process.argv[2] ?? 'high', PORT = arg('port', '5401'), N = +arg('frames', 30), [W, H] = arg('size', '1920x1080').split('x').map(Number), VIEWS = arg('views', 'sea,oblique').split(',');
const sets = await import(ROOT + '/tools/seaflip.variants.mjs'), all = sets[arg('set', 'default')], want = arg('parts', '').split(',').filter(Boolean), list = want.length ? want : Object.keys(all);
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-webgpu-developer-features'] });
const stop = setTimeout(async () => { console.log('stopped: over 170 s'); await b.close().catch(() => {}); process.exit(1); }, 290000), r2 = (x) => Math.round(x * 100) / 100, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  const page = await b.newPage({ viewport: { width: W, height: H } }); page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
  await page.addInitScript(() => {
    const req = window.GPUAdapter?.prototype.requestDevice; window.__dev = []; window.__pipes = []; const codes = new Map();
    if (req) GPUAdapter.prototype.requestDevice = async function (...a) { const d = await req.apply(this, a); window.__dev.push(d); return d; };
    const D = GPUDevice.prototype, mod = D.createShaderModule, pipe = D.createRenderPipeline;
    D.createShaderModule = function (d) { const m = mod.call(this, d); codes.set(m, d.code); return m; };
    D.createRenderPipeline = function (d) { const p = pipe.call(this, d); if (d.fragment?.module && codes.get(d.fragment.module)?.includes('fn fsMain(')) window.__pipes.push({ p, d, dev: this, code: codes.get(d.fragment.module) }); return p; };
    // a variant: {pipes: {name: {subs, constants}}, js}. Made once, then put in place in a moment
    window.__made = {};
    window.__make = async (id, v) => { const o = window.__surf.sea.ocean.ocean, missed = []; const out = {};
      for (const [k, w] of Object.entries(v.pipes ?? {})) { const was = (window.__first ??= {})[k] ??= window.__pipes.find((x) => x.p === o[k]); if (!was) { missed.push('no pipe ' + k); continue; }
        let m = was.d.fragment.module; if (w.subs?.length) { let code = was.code; for (const [a, b] of w.subs) { const s = code.split(a); if (s.length < 2) missed.push(a.slice(0, 60)); code = s.join(b); } if (/\bvec[234]h|f16\b/.test(code) && !code.startsWith('enable f16')) code = 'enable f16;\n' + code; const mk = JSON.stringify(w.subs); m = (window.__mods ??= {})[mk] ??= was.dev.createShaderModule({ code }); }
        const c = (x) => ({ ...x, module: m, constants: { ...x.constants, ...w.constants } });
        out[k] = await was.dev.createRenderPipelineAsync({ ...was.d, vertex: c(was.d.vertex), fragment: c(was.d.fragment) }); }
      window.__made[id] = { out, js: v.js && new Function('S', v.js), undo: v.undo && new Function('S', v.undo) }; return missed; };
    window.__put = (id) => { const o = window.__surf.sea.ocean.ocean; window.__on?.undo?.(window.__surf); for (const [k, was] of Object.entries(window.__first ?? {})) o[k] = was.p; const v = window.__made[id]; window.__on = v; if (v) { Object.assign(o, v.out); v.js?.(window.__surf); } };
  });
  if (arg('old', '')) await older(page);
  await page.goto(`http://localhost:${PORT}/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&pane=1&qset=seaWorker:0${arg('qset', '') ? `,${arg('qset', '')}` : ''}`);
  await page.evaluate(() => Promise.race([window.__surf.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready in 60 s')), 60000))]));
  await page.evaluate(() => {
    const S = window.__surf, gl = document.getElementById('pg-view').getContext('webgl2'), o = S.sea?.ocean, ch = new MessageChannel(); let go = null; ch.port1.onmessage = () => go?.(); document.getElementById('ocean')?.remove(); window.__keep = {};
    const next = () => new Promise((r) => { go = r; ch.port2.postMessage(0); }), done = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); await Promise.all(window.__dev.map((d) => d.queue.onSubmittedWorkDone())); for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; await next(); } gl.deleteSync(s); };
    window.__batch = async (v, n) => { S.look(...S.views[v]); for (let k = 0; k < 5; k++) { S.step(1 / 60); await next(); } await done(); o?.times?.reset(); const t = performance.now(); for (let k = 0; k < n; k++) { S.step(1 / 60); if (k % 3 === 2) await done(); else await next(); } await done();
      return { ms: (performance.now() - t) / n, water: o?.times?.ms[o.times.names.indexOf('water')] ?? 0, tris: o?.sea.triangles ?? 0 }; };
    S.views.offshore ??= [9040, S.views.sea[1] - 900, 3, 165, -3]; S.views.away ??= [7000, -5890, 30, 120, -35]; S.views.ski ??= [9010, -5372, 2.5, 140, -18];
    window.__js = (s) => new Function('S', 'keep', s)(S, window.__keep);
  });
  // (--rain=1: it rains)
  if (arg('rain', '')) await page.evaluate(() => window.__surf.sky(0.9, 0.8));
  for (const id of list) { const missed = await page.evaluate(([id, v]) => window.__make(id, v), [id, all[id]]); if (missed.length) console.log(id, 'NOT FOUND', missed.join(' | ')); }
  // (the small programs are compiled as they are met: every view is gone through first, with every variant)
  for (const id of ['whole', ...list]) { await page.evaluate((id) => window.__put(id), id); for (const w of VIEWS) await page.evaluate(async (w) => { await window.__batch(w, 3); await window.__surf.sea.ocean.programs?.settled; }, w); }
  // (shaders are swapped in the whole program's pipelines: it has to be the one that draws)
  if (list.some((id) => all[id].pipes)) await page.evaluate(() => { window.__surf.sea.ocean.programs.off = true; });
  const R = {}, ids = ['whole', ...list], rounds = +arg('rounds', 6);
  for (const w of VIEWS) for (let r = 0; r < rounds; r++) for (const id of r % 2 ? [...ids].reverse() : ids) { await page.evaluate((id) => window.__put(id), id); const x = await page.evaluate(([w, n]) => window.__batch(w, n), [w, N]); ((R[w] ??= {})[id] ??= []).push(x); }
  for (const w of VIEWS) for (const id of ids) { const f = R[w][id].map((x, k) => x.ms - R[w].whole[k].ms), g = R[w][id].map((x, k) => x.water - R[w].whole[k].water); console.log(w.padEnd(9), id.padEnd(26), 'frame', r2(med(R[w][id].map((x) => x.ms))).toFixed(2), 'water', r2(med(R[w][id].map((x) => x.water))).toFixed(2), id === 'whole' ? '' : `saves frame ${(-med(f)).toFixed(2)}  water ${(-med(g)).toFixed(2)}  (${f.map((x) => (-x).toFixed(1)).join(' ')})`); }
} catch (e) { console.log('failed', e.message.slice(0, 400)); } finally { clearTimeout(stop); await b.close().catch(() => {}); }
