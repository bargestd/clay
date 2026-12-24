// ONLY WITH KOBINA'S WORD (it opens the whole game).  node tools/sea/seahide.mjs <folder> [--q=high] [--poses=a,b] [--night] [--time] [--qset=] [--port=5271]
// Quality.seaHide in the full game: at street places near the coast, all round (12 headings) and after a few steps, whether the sea is said to be hidden, against what the picture
// loses without it (the sea drawn whatever is said). Said to be hidden and yet seen: a fault, its picture is kept.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3), has = (k) => process.argv.includes('--' + k);
const OUT = process.argv[2], Q = arg('q', 'high'), SET = { high: 'surf:2,hulls:8,wakes:2,wakeSpray:4096', ultra: 'surf:3,hulls:8,wakes:4,wakeSpray:8192', medium: 'surf:1,hulls:4,wakes:2,wakeSpray:1024', low: 'surf:1,hulls:3,wakes:1,wakeSpray:256' }[Q];
const POSES = { ridge: [2300, -6900], jamestown: [900, -8150], osu: [4600, -6500], chorkor: [-2200, -8250], labadi: [8700, -5150], teshie: [12500, -4700] };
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
  if (has('moving')) {
    // the same way gone twice, a frame a step, the water glowing white: with the question asked, and with the sea always drawn; frames where water is missing
    for (const [name, x, y, way] of [['turn, 120 degrees a second', 4600, -6500, 'turn'], ['turn, 30 degrees a second', 4600, -6500, 'slow'], ['climb, 3 m a second', 4600, -6500, 'up'], ['drive, 14 m a second', 900, -8150, 'go'], ['walk, 1.5 m a second', 900, -8150, 'walk'], ['walk by the ridge', 2300, -6900, 'walk']]) {
      await page.evaluate((p) => window.__accra.look(...p), [x, y, 2, 170, -1]); await page.evaluate(() => window.__accra.idle(15000));
      const r = await page.evaluate(async ([x, y, way]) => {
        const A = window.__accra, g = A.gpuSea, o = g.ocean, said = o.hidden, gain = g.gain, frame = () => new Promise((r) => requestAnimationFrame(r)), W = 800, H = 450, game = document.getElementById('c');
        const small = document.createElement('canvas'); small.width = W; small.height = H; const c = small.getContext('2d', { willReadFrequently: true });
        const at = (k) => way === 'turn' ? [x, y, 2, 60 + k * 2, -1] : way === 'slow' ? [x, y, 2, 130 + k * 0.5, -1] : way === 'up' ? [x, y, 2 + k * 0.05, 170, -1] : way === 'go' ? [x + k * 0.23, y, 2, 170, -1] : [x + k * 0.025, y, 2 + (k > 60 ? (k - 60) * 0.03 : 0), 170, -1];
        const run = async (hide) => { o.hidden = hide ? said : () => false; g.gain = 4000; const n = []; A.look(...at(0)); for (let k = 0; k < 12; k++) await frame(); let left = 0;
          for (let k = 0; k < 120; k++) { A.look(...at(k)); await frame(); await frame(); c.drawImage(game, 0, 0, W, H); const d = c.getImageData(0, H * 0.4, W, H * 0.3).data; let s = 0; for (let i = 0; i < d.length; i += 4) if (d[i] >= 252 && d[i + 1] >= 252 && d[i + 2] >= 252) s++; n.push(s); if (!o.visible) left++; } return { n, left }; };
        const b = await run(false), a = await run(true), b2 = await run(false); g.gain = gain; o.hidden = said;
        const less = a.n.map((v, k) => Math.min(b.n[k], b2.n[k]) - v), at0 = less.map((v, k) => [v, k]).filter(([v]) => v > 40); return { left: a.left, short: at0.length, worst: Math.max(...less), where: at0.slice(0, 5).map(([v, k]) => `${k}: ${v}`), most: Math.max(...b.n) }; }, [x, y, way]);
      console.log(`${name}: sea left out in ${r.left} of 120 frames; water missing in ${r.short} (most ${r.worst} of 360000 pixels; ${r.where.join(', ')}); most white in one ${r.most}`);
    }
    throw new Error('that was all');
  }
  let bad = 0, hid = 0, could = 0, all = 0;
  for (const id of list) {
    const [x, y] = POSES[id]; await page.evaluate((p) => window.__accra.look(...p), [x, y, 2, 170, -1]); await page.evaluate(() => window.__accra.idle(20000)); await page.waitForTimeout(500);
    const r = await page.evaluate(async ([x, y]) => {
      const A = window.__accra, g = A.gpuSea, o = g.ocean, frame = () => new Promise((r) => requestAnimationFrame(r)), said = o.hidden, P = Object.getPrototypeOf(o), W = 800, H = 450;
      const small = document.createElement('canvas'); small.width = W; small.height = H; const c = small.getContext('2d', { willReadFrequently: true }), game = document.getElementById('c');
      const grab = (from) => { c.clearRect(0, 0, W, H); c.drawImage(from, 0, 0, W, H); return c.getImageData(0, 0, W, H).data; }, out = [];
      for (let k = 0; k < 16; k++) {
        const hd = k < 12 ? k * 30 : 170, far = k < 12 ? 0 : (k - 11) * 12; A.look(x + far, y + far * 0.4, k & 1 ? 6 : 2, hd, -1); for (let n = 0; n < 14; n++) await frame();
        let says = false; o.hidden = () => (says = said()); await frame(); await frame(); const t = o.dry;
        o.hidden = () => false; let sea = null; for (let n = 0; n < 6; n++) await frame(); o.render = function (...a) { P.render.apply(this, a); if (!sea && this.visible) sea = grab(this.canvas); }; await frame(); await frame(); delete o.render;
        // (the water made to glow white, so that nothing that passes by is taken for it)
        const gain = g.gain; g.gain = 4000; await frame(); await frame(); await frame(); const on = grab(game); g.gain = gain; g.on = false; await frame(); await frame(); const off = grab(game); g.on = true; o.hidden = said; let drawn = 0, shown = 0;
        if (sea) for (let i = 0; i < sea.length; i += 4) if (sea[i + 3] > 60) { drawn++; if (Math.min(on[i], on[i + 1], on[i + 2]) >= 252 && Math.min(off[i], off[i + 1], off[i + 2]) < 225) shown++; }
        out.push([hd, says, drawn, shown, t]);
      } return out; }, [x, y]);
    for (const [hd, says, drawn, shown] of r) { if (!drawn) continue; all++; if (says) hid++; if (!shown) could++; if (says && shown) { bad++; console.log(`  ${id} ${hd}: said to be hidden, seen on ${shown} of ${drawn}`); } }
    console.log(id.padEnd(10), r.map(([hd, says, d, s]) => `${hd}:${d ? (says ? 'hidden' : !s ? 'not seen but drawn' : 'seen ' + s) : '-'}`).join('  '));
  }
  console.log(`${all} views with water behind or before the city: left out in ${hid}, not to be seen in ${could}, wrongly left out in ${bad}`, JSON.stringify(await page.evaluate(() => window.__accra.seaSeen.said))); if (bad) process.exitCode = 1;
} catch (e) { console.log('failed', e.message.slice(0, 400)); process.exitCode = 1; } finally { clearTimeout(stop); await b.close().catch(() => {}); }
