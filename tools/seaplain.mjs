// ONLY WITH KOBINA'S WORD.  node tools/seaplain.mjs <low|medium> [--views=sea,edge] [--parts=a,b] [--set=default|cuts] [--frames=60] [--size=1920x1080] [--port=5401]
// What each part of Low's and Medium's sea costs (plainSea.ts, plainSurf.ts), as tools/seaparts.mjs does it for the others: one held page, for each variant the
// sheet's shader made again with a piece of it swapped out (nothing on disk changes), or something hidden; frames stepped by hand, the card waited for, every
// third variant the whole of it again, and each read against the wholes on either side of it.
import { createRequire } from 'node:module';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const Q = process.argv[2] ?? 'medium', N = +arg('frames', 60), [W, H] = arg('size', '1920x1080').split('x').map(Number), VIEWS = arg('views', 'sea,edge').split(',');
const END = 'diffuseColor.rgb = mix(seaC * (0.9 + 0.2 * gust)', cut = (before, of) => ({ glsl: [[before, `gl_FragColor = vec4(vec3(${of}) * 1e-3 + 0.2, 0.8); if (gl_FragColor.r > -1.0) return;\n  ${before}`]] });
const sets = {
  default: {
    'no sheet': { js: 'keep.hide = true;', undo: 'keep.hide = false;' },
    'no ground': { js: 'S.terrain.object.visible = false;', undo: 'S.terrain.object.visible = true;' },
    'neither': { js: 'keep.hide = true; S.terrain.object.visible = false;', undo: 'keep.hide = false; S.terrain.object.visible = true;' },
    'sheet one colour': cut('// the pixel on the water: how long it is', '0.5'),
    'no boats': { js: 'S.boats && (S.boats.object ?? S.boats.root ?? S.boats.group) && ((S.boats.object ?? S.boats.root ?? S.boats.group).visible = false);' },
  },
  ground: {
    'to -3 m': { js: 'keep.c = S.terrain.setSeaCull; S.terrain.setSeaCull = function () { keep.c.call(this, -3); };', undo: 'S.terrain.setSeaCull = keep.c;' },
    'to -1 m': { js: 'keep.c = S.terrain.setSeaCull; S.terrain.setSeaCull = function () { keep.c.call(this, -1); };', undo: 'S.terrain.setSeaCull = keep.c;' },
    'water owned': { js: 'S.terrain.setWaterOwned(true);', undo: 'S.terrain.setWaterOwned(false);' },
  },
  less: {
    'no sun flashes': { glsl: [['if (many > 0.0) lit *=', 'if (false) lit *=']] },
    'no waves': { glsl: [['vec4 sf = surfAt(pN, placeS, s, max(still, 0.05), px);', 'vec4 sf = vec4(0.0);']] },
    'one cell': { glsl: [['if (k.y > 0.0) {\n      vec4 n = ripCell', 'if (false) {\n      vec4 n = ripCell']] },
    'no mirror': { glsl: [['#include <lights_fragment_maps>', 'vec3 radiance = vec3(0.0), iblIrradiance = vec3(0.0), clearcoatRadiance = vec3(0.0);']] },
    'no haze': { glsl: [['#include <lights_fragment_end>', '']] },
    'no hulls': { glsl: [['if (uHullN > 0.5 && inHull(vHazeW)) discard;', '']] },
  },
  cuts: {
    'to: start': cut('// the pixel on the water: how long it is', '0.5'),
    'to: place': cut('float still = (s > 0.0', 'sea + placeS.xyz'),
    'to: waves': cut('float dSea = still + sf.x;', 'sf.xyz + sf.w'),
    'to: wash': cut('// the way down through it and the sun', 'vec3(dSea + foamK + distW + fine.x)'),
    'to: ripples': cut('// which way the shore lies, only where', 'seaC + cover + rip.x + lost + unseen'),
    'to: foam': cut('// the foam: a photograph of it', 'seaC + cover + seaN'),
    'to: light': cut(END, 'seaC + cover + white + mirror + froth'),
  },
};
const all = sets[arg('set', 'default')], want = arg('parts', '').split(',').filter(Boolean), list = want.length ? want : Object.keys(all);
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const stop = setTimeout(async () => { console.log('stopped: over 120 s'); await b.close().catch(() => {}); process.exit(1); }, 120000), r2 = (x) => Math.round(x * 100) / 100, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  const page = await b.newPage({ viewport: { width: W, height: H } }); page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 500)); });
  await page.goto(`http://localhost:${arg('port', 5401)}/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1${arg('qset', '') ? `&qset=${arg('qset', '')}` : ''}`);
  await page.evaluate(() => Promise.race([window.__surf.ready, new Promise((_, no) => setTimeout(() => no(new Error('not ready in 60 s')), 60000))]));
  await page.evaluate(() => {
    const S = window.__surf, gl = document.getElementById('pg-view').getContext('webgl2'), ch = new MessageChannel(), keep = window.__keep = {}; let go = null; ch.port1.onmessage = () => go?.();
    let top = S.terrain.object; while (top.parent) top = top.parent;
    top.traverse((o) => { if (o.isMesh && o.geometry?.parameters?.width === 180000) keep.p = o; });
    const next = () => new Promise((r) => { go = r; ch.port2.postMessage(0); }), done = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; await next(); } gl.deleteSync(s); };
    const seen = Object.getOwnPropertyDescriptor(keep.p, 'visible') && keep.p.visible; Object.defineProperty(keep.p, 'visible', { get: () => !keep.hide && (keep.on ?? seen), set(v) { keep.on = v; } });
    const m = keep.p.material, was = m.onBeforeCompile, key = m.customProgramCacheKey; let run = 0;
    window.__remake = (subs) => { const missed = []; run++; const id = `${key.call(m)}:${subs.length ? run : 'whole'}`;
      m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); for (const [from, to] of subs) { const s = sh.fragmentShader.split(from); if (s.length !== 2) missed.push(from.slice(0, 70)); sh.fragmentShader = s.join(to); } };
      m.customProgramCacheKey = () => id; m.needsUpdate = true; S.step(1 / 60); return missed; };
    window.__batch = async (v, n) => { S.look(...S.views[v]); for (let k = 0; k < 6; k++) { S.step(1 / 60); await next(); } await done(); const t = performance.now(); for (let k = 0; k < n; k++) { S.step(1 / 60); if (k % 3 === 2) await done(); else await next(); } await done(); return (performance.now() - t) / n; };
    window.__js = (s) => new Function('S', 'keep', s)(S, keep);
  });
  const time = async (id) => {
    const v = id === 'whole' ? {} : all[id], missed = await page.evaluate((s) => window.__remake(s), v.glsl ?? []), row = {};
    if (missed.length) console.log(id, 'NOT FOUND in the shader:', missed.join(' | '));
    if (v.js) await page.evaluate((s) => window.__js(s), v.js);
    for (const w of VIEWS) { const r = []; for (let i = 0; i < 3; i++) r.push(await page.evaluate(([w, n]) => window.__batch(w, n), [w, N])); row[w] = med(r); }
    if (v.undo) await page.evaluate((s) => window.__js(s), v.undo);
    return row;
  };
  const order = ['whole']; list.forEach((x, k) => { order.push(x); if (k % 3 === 2) order.push('whole'); }); if (order.at(-1) !== 'whole') order.push('whole');
  const rows = []; for (const id of order) rows.push([id, await time(id)]);
  rows.forEach(([id, r], k) => { const a = rows.slice(0, k + 1).findLast((x) => x[0] === 'whole')[1], z = rows.slice(k).find((x) => x[0] === 'whole')[1];
    console.log(id.padEnd(20), VIEWS.map((w) => `${w}: ${r2(r[w])}${id === 'whole' ? '' : ` (${r2(r[w] - (a[w] + z[w]) / 2)})`}`.padEnd(24)).join('')); });
} catch (e) { console.log('failed', e.message.slice(0, 400)); } finally { clearTimeout(stop); await b.close().catch(() => {}); }
