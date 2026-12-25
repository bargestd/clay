// node tools/sea/wakeshot.mjs <low|medium|high|ultra> <out folder> [--craft=0|1] [--speed=6] [--views=behind,above,...] [--t=22] [--qset=...] [--wind=2..14] [--rain=0..1]
// A canoe (0) or a jet ski (1) sent along a straight line off the beach on the surf page, and pictures of her wake from fixed places round her: whether the two arms read at a glance.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../package.json', import.meta.url).pathname)('playwright');
const [Q = 'high', out] = process.argv.slice(2).filter((a) => !a.startsWith('--')), arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const craft = +arg('craft', 0), speed = +arg('speed', craft ? 11 : 6);
// how far behind her (m), to her right, up, then where it looks: so far behind her, at the water
const V = { behind: [30, 3, 5, -25], low: [14, 2, 1.7, -30], above: [28, 0, 70, 27.9], slant: [55, 45, 35, 15], side: [14, 26, 2, 8], beach: [30, 75, 1.7, 5], quarter: [22, 14, 7, 0], front: [-26, 9, 3, 10], ...JSON.parse(arg('own', '{}')) };
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const stop = setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1); }, 110000);
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' || /WGSL|GPUValid|shader/i.test(m.text())) console.log(m.text().slice(0, 900)); });
  await page.goto(`${arg('base', 'http://localhost:5401')}/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&pane=0${arg('qset', '') ? `&qset=${arg('qset', '')}` : ''}`);
  await page.evaluate(() => window.__surf.ready);
  const from = arg('from', '8880,-5470').split(',').map(Number), to = arg('to', '9230,-5395').split(',').map(Number);
  await page.evaluate(async ([craft, speed, from, to, wind, rain]) => {
    const S = window.__surf, l = Math.hypot(to[0] - from[0], to[1] - from[1]), mid = [0.33, 0.66].map((f) => [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f]);
    window.R = S.floats.runs; window.E = [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
    if (wind) S.weather.set({ wind }); if (rain) S.sky(0.9, rain);
    await R.set(new Float64Array([1, 4, craft, speed, 1, 1, 16, ...from, ...mid[0], ...mid[1], ...to]));
  }, [craft, speed, from, to, +arg('wind', 0), +arg('rain', 0)]);
  mkdirSync(out, { recursive: true });
  for (const view of arg('views', 'behind,above,slant,side,low,beach').split(',')) {
    const url = await page.evaluate(async ([v, t]) => {
      const S = window.__surf, c = document.getElementById('pg-view'), her = () => R.kernel.sent ? 0 : 0;
      // (her own clock set back to a little before the moment, then a second of frames for the foam and the boats' answer)
      const N = 40; R.clock = t - N / 30;
      const put = () => { const m = window.P ?? [9000, -5440]; const [ex, ey] = E, at = (back, right, up) => [m[0] - ex * back + ey * right, m[1] - ey * back - ex * right, up], p = at(v[0], v[1], v[2]), q = at(v[3], 0, 0);
        const dx = q[0] - p[0], dy = q[1] - p[1]; S.look(p[0], p[1], p[2], Math.atan2(dx, dy) * 180 / Math.PI, -Math.atan2(p[2], Math.hypot(dx, dy)) * 180 / Math.PI); S.camera.position.y = p[2]; S.camera.updateMatrixWorld(); };
      const find = () => { const a = R.trail, b = R.tiles; if (a.length) window.P = [b[0] + a[0], -(b[1] + a[1])]; };
      put(); S.step(1 / 30); find(); put();
      for (let k = 0; k < N; k++) { S.step(1 / 30); find(); if (k > N - 6) put(); if (k % 3 === 2) await new Promise((r) => setTimeout(r, 0)); }
      await S.floats.asked; await S.sea?.ocean.programs?.settled; put(); S.step(0); S.step(0);
      return c.toDataURL('image/jpeg', 0.92);
    }, [V[view], +arg('t', 22)]);
    writeFileSync(`${out}/${Q}-${craft ? 'ski' : 'canoe'}-${view}${arg('tag', '') ? '-' + arg('tag', '') : ''}.jpg`, Buffer.from(url.slice(23), 'base64'));
  }
  console.log('done');
} catch (e) { console.log('failed', e.message.slice(0, 600)); } finally { clearTimeout(stop); await b.close(); }
