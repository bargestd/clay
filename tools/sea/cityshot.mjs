// ONLY WITH KOBINA'S WORD (it opens the whole game).  node tools/sea/cityshot.mjs <folder> [--q=high] [--poses=a,b] [--night] [--time] [--film] [--eval=js] [--qset=] [--port=5271]
// The new sea (Quality.surf and what goes with it, as designed) in the full game with the city, silent: a picture of each pose; how much of the water drawn lies hidden behind
// the city (the sea's own frame against what changes in the game's picture without it); with --time the frame with the sea and without it, by turns, uncapped.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3), has = (k) => process.argv.includes('--' + k);
const OUT = process.argv[2], Q = arg('q', 'high'), SET = { high: 'surf:2,hulls:8,wakes:2,wakeSpray:4096', ultra: 'surf:3,hulls:8,wakes:4,wakeSpray:8192', medium: 'surf:1,hulls:4,wakes:2,wakeSpray:1024', low: 'surf:1,hulls:3,wakes:1,wakeSpray:256' }[Q];
const POSES = { wall: [1180, -8470, 90, 350, -50], beach: [3000, -7262, 2, 180, -4], along: [3000, -7278, 3, 95, -8], shore: [3000, -7290, 12, 120, -14], fort: [760, -8770, 12, 15, 0], coast: [1200, -8500, 120, 60, -14], korle: [-300, -8500, 350, 200, -25], labadi: [8974, -5900, 500, 330, -35], labadilow: [9040, -5560, 3, 100, -4],
  high: [2500, -9500, 1500, 25, -20], lagoon: [200, -7600, 250, 200, -25], lagoonlow: [60, -7950, 12, 200, -8], odaw: [-400, -7350, 120, 350, -28], weijalow: [-14500, -3600, 6, 300, -4], densu: [-10050, -6400, 150, 335, -25], saltponds: [-6200, -8600, 450, 300, -28], tema: [22500, -1500, 150, 200, -14],
  street: [2300, -6900, 2, 170, -1], jamestown: [900, -8150, 2, 170, -1], osu: [4600, -6500, 25, 170, -8] };
mkdirSync(OUT, { recursive: true });
const { chromium } = createRequire(ROOT + 'package.json')('playwright'), list = arg('poses', Object.keys(POSES).join(',')).split(',');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', ...(has('time') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const stop = setTimeout(() => { console.log('stopped: over 280 s'); b.close().finally(() => process.exit(1)); }, 280000);
try {
  const page = await b.newPage({ viewport: { width: 1600, height: 900 } }), seen = new Set(); const say = (t) => { if (!seen.has(t)) { seen.add(t); console.log('  ' + t); } };
  page.on('pageerror', (e) => say('page error: ' + e.message.slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error' || /gpuocean|wash/.test(m.text())) say(`${m.type()}: ${m.text().slice(0, 200)}`); });
  const t0 = Date.now(); await page.goto(`http://localhost:${arg('port', '5271')}/?harness=1&q=${Q}&qset=${SET},sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`);
  await page.waitForFunction(() => window.__accra?.ready, null, { timeout: 90000 }); await page.evaluate(() => window.__accra.ready); if (has('night')) await page.evaluate(() => window.__accra.setNight(true));
  await page.waitForFunction(() => window.__accra.gpuSea, null, { timeout: 40000 }).catch(() => say('no WebGPU sea')); await page.waitForFunction(() => window.__accra.gpuSea?.inland, null, { timeout: 30000 }).catch(() => say('no inland water'));
  console.log(`ready after ${Math.round((Date.now() - t0) / 1000)} s; worker ${await page.evaluate(() => !!window.__accra.gpuSea?.ocean.sea.link)}`);
  if (arg('eval', '')) await page.evaluate(arg('eval', ''));
  for (const id of list) {
    const was = Date.now(); await page.evaluate((p) => window.__accra.look(...p), POSES[id]); const calm = await page.evaluate(() => window.__accra.idle(25000)); await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${id}.jpg`, type: 'jpeg', quality: 88 });
    // (--film: nine pictures, or --film=n, some 0.4 s apart)
    if (has('film') || arg('film', '')) { for (let k = 0; k < +arg('film', 9); k++) { await page.screenshot({ path: `${OUT}/${id}-${k}.jpg`, type: 'jpeg', quality: 88 }); await page.waitForTimeout(300); } }
    const r = await page.evaluate(async (time) => {
      const A = window.__accra, g = A.gpuSea, o = g?.ocean, frame = () => new Promise((r) => requestAnimationFrame(r)); if (!o) return null;
      const small = document.createElement('canvas'); small.width = 400; small.height = 225; const c = small.getContext('2d', { willReadFrequently: true });
      const grab = (from) => { c.clearRect(0, 0, 400, 225); c.drawImage(from, 0, 0, 400, 225); return c.getImageData(0, 0, 400, 225).data; };
      let sea = null; const P = Object.getPrototypeOf(o); o.render = function (...a) { P.render.apply(this, a); if (!sea) sea = grab(this.canvas); }; await frame(); await frame(); delete o.render;
      const game = document.getElementById('c');
      // (read in the frame's own turn, after the game has drawn: later its canvas is empty)
      const pic = async () => { await frame(); await frame(); return grab(game); };
      const w = o.visible, on = await pic(); g.on = false; for (let k = 0; k < 4; k++) await frame(); const off = await pic(); g.on = true; await frame();
      let drawn = 0, shown = 0; if (sea && w) for (let i = 0; i < sea.length; i += 4) if (sea[i + 3] > 100) { drawn++; if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 6) shown++; }
      const out = { visible: w, drawn: drawn / 90000, shown: shown / 90000, ms: null };
      if (time) { const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], run = async (v) => { g.on = v; for (let k = 0; k < 10; k++) await frame(); const a = []; let t = performance.now(); for (let k = 0; k < 90; k++) { await frame(); const n = performance.now(); a.push(n - t); t = n; } return med(a); };
        const y = [], z = []; for (let k = 0; k < 3; k++) { y.push(await run(true)); z.push(await run(false)); } g.on = true; out.ms = [med(y), med(z)]; }
      return out; }, has('time'));
    console.log(id.padEnd(10), calm ? '' : '(still loading)', r && `water drawn on ${(r.drawn * 100).toFixed(1)} % of the picture, seen on ${(r.shown * 100).toFixed(1)} %${r.ms ? `; with the sea ${r.ms[0].toFixed(1)} ms, without ${r.ms[1].toFixed(1)}` : ''}`, `[${Math.round((Date.now() - was) / 1000)} s]`);
  }
} catch (e) { console.log('failed', e.message.slice(0, 400)); process.exitCode = 1; } finally { clearTimeout(stop); await b.close().catch(() => {}); }
