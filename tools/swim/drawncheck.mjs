// tools/swim/withpage.sh node tools/swim/drawncheck.mjs <high|ultra> [--waves=1.2] [--outs=12,20,46,80] [--raw=file.json] [--phys=an older accra_phys_bg.wasm]
// The water the physics has against the sea as it is DRAWN, on playground/shore.html: the ocean's frame says in its alpha how far off its surface is
// (vendor/shaders/ocean.wgsl, with the eye by the water; here made to say so for every pixel, thin water too), so a pixel is a place of the drawn surface.
// The physics is asked for its water at those places, twice, and what it says is taken back to the moment that was drawn. In centimetres, + where the
// physics' water stands higher. (watercheck.mjs lays the physics beside the page's own sum: both can be off from the picture alike, and were.)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(new URL('../../package.json', import.meta.url).pathname)('playwright');
const Q = process.argv[2] ?? 'high', arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const SAYS = ', whole > 0.998); }\n  else if (SURF > 0.5 && hid)';
const everywhere = { name: 'swim-drawncheck', enforce: 'pre', transform(code, id) {
  if (!id.includes('ocean.wgsl')) return null;
  const at = [SAYS, JSON.stringify(SAYS).slice(1, -1)].find((s) => code.includes(s));
  if (!at) throw new Error('ocean.wgsl no longer says how far off it is where this looks');
  return { code: code.replace(at, at.replace('whole > 0.998', 'true')), map: null };
}, configureServer(server) {
  const old = arg('phys', '') && readFileSync(arg('phys', ''));
  if (old) server.middlewares.use((q, r, next) => { if (!/accra_phys_bg\.wasm(\?|$)/.test(q.url) || /[?&](url|import|init)/.test(q.url)) return next(); console.log('  (the physics is', arg('phys', '') + ')'); r.setHeader('content-type', 'application/wasm'); r.end(old); });
} };
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.shore.config.ts'), cacheDir: 'node_modules/.vite-swim-shore', logLevel: 'error', plugins: [everywhere], optimizeDeps: { entries: ['playground/shore.html'] }, server: { port: 0, strictPort: false, host: '127.0.0.1' } });
await vite.listen();
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const stop = setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1); }, Number(arg('limit', 110)) * 1000);
try {
  const page = await b.newPage({ viewport: { width: 960, height: 600 } });
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/playground/shore.html?q=${Q}&life=1&hold=1&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`);
  await page.evaluate(() => window.__shore.ready);
  const rows = await page.evaluate(async ([waves, outs]) => {
    const S = window.__shore, G = S.life.game, sea = S.real.sea.ocean, view = G.o?.canvas ?? document.getElementById('pg-view'), gl = view.getContext('webgl2');
    // (which of the page's textures the ocean's frame goes into)
    let frame = null;
    for (const k of ['texImage2D', 'texSubImage2D']) { const f = gl[k].bind(gl); gl[k] = (...a) => { if (a.at(-1) === sea.canvas) frame = gl.getParameter(gl.TEXTURE_BINDING_2D); return f(...a); }; }
    if (waves) S.real.waves(waves);
    await Promise.race([Promise.all([S.life.ready, S.play(10)]), S.play(20)]);
    const fb = gl.createFramebuffer(), V = S.camera.position.constructor, rows = [];
    /** the places of the drawn surface under a lattice of the frame's pixels */
    const look = () => {
      const w = sea.canvas.width, h = sea.canvas.height, d = new Float32Array(w * h * 4), was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, frame, 0);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, d); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
      const o = [], c = S.camera, e = c.getWorldPosition(new V());
      for (let j = Math.round(h * 0.42); j < h; j += Math.round(h / 22)) for (let i = 8; i < w; i += Math.round(w / 16)) {
        const a = d[(j * w + i) * 4 + 3], far = (a - 4) / 64; if (!(a > 4) || far > 24) continue;
        const r = new V((2 * (i + 0.5)) / w - 1, 1 - (2 * (j + 0.5)) / h, 0.5).unproject(c).sub(e).normalize();
        o.push([e.x + r.x * far, e.y + r.y * far, e.z + r.z * far, far]);
      }
      return o;
    };
    const frames = async (n) => { let was = performance.now(); for (let k = 0; k < n; ) { await new Promise((r) => setTimeout(r, 4)); const t = performance.now(); if (t - was < 15) continue; S.frame(Math.min(0.1, (t - was) / 1000)); was = t; k++; } };
    for (const out of outs) {
      const p = S.at(-20 - out * 0.3, -out);
      S.life.put('player', p[0], p[1], 0);
      const q = S.at(-26 - out * 0.3, -out), ground = S.ground.heightAt(...q);
      for (const head of [100, 230]) {
        S.look(q[0], q[1], 0.7 - ground, head, -13);
        await frames(70);
        for (let n = 0; n < 6; n++) {
          await frames(9);
          const t = G.drawnAt, l = look(), at = l.flatMap((x) => [x[0], x[2]]);
          if (!l.length) continue;
          const page = l.map((x) => S.real.level(x[0], x[2])), one = await G.waterAt(at); await frames(2); const two = await G.waterAt(at);
          const go = (t - one[0]) / Math.max(1e-6, two[0] - one[0]);
          l.forEach((x, i) => { const a = 1 + i * 8, y = one[a] + (two[a] - one[a]) * go; rows.push([out, x[0], x[2], x[1], y, page[i], one[a + 6], x[3], one[a + 1], t - one[0], n].map((v) => +v.toFixed(4))); });
        }
      }
    }
    return { rows, size: [sea.canvas.width, sea.canvas.height] };
  }, [Number(arg('waves', 0)), arg('outs', '14,22,32,46,60,80,100,130,200').split(',').map(Number)]);
  const by = new Map(); for (const r of rows.rows) (by.get(r[0]) ?? by.set(r[0], []).get(r[0])).push(r);
  const say = (n, l) => { const f = (k) => { const e = l.map((r) => r[k] - r[3]).filter((v) => v === v), s = e.map(Math.abs).sort((a, b) => a - b), at = (x) => ((s[Math.min(s.length - 1, Math.floor(s.length * x))] ?? 0) * 100).toFixed(1).padStart(5);
    return `usual ${at(0.5)}, 95% ${at(0.95)}, worst ${at(1)}, mean ${((e.reduce((a, v) => a + v, 0) / Math.max(1, e.length)) * 100).toFixed(1).padStart(5)}`; }; console.log(`  ${n.padStart(6)}: ${String(l.length).padStart(5)} places; the physics: ${f(4)}; the page's own sum: ${f(5)}`); };
  console.log(`${Q}, waves ${arg('waves', 'as the page')}: cm off the drawn surface (a frame of ${rows.size.join(' x ')})`);
  for (const [k, l] of [...by].sort((a, b) => a[0] - b[0])) say(`${k} m`, l);
  say('all', rows.rows);
  if (arg('raw', '')) writeFileSync(arg('raw', ''), JSON.stringify(rows.rows));
} catch (e) { console.log('failed', String(e).slice(0, 700)); } finally { clearTimeout(stop); await b.close().catch(() => {}); await vite.close(); }
