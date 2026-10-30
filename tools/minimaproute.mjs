// The route guide, checked in a page (src/ui/waypoint.ts, src/ui/minimap.ts, src/ui/bigMap.ts): a waypoint set by
// script, the route found (its length, time, junctions looked at; the roads' load), the minimap with it at a few
// poses; the full-screen map opened with M, a click on it setting the waypoint, a right-click clearing it; K on the
// view setting one under the mouse; Route to from the search (Shift+Enter); arriving (the camera taken to the
// waypoint) clearing it. Screenshots into --out
// (outside the repository).
//   node tools/minimaproute.mjs --url=http://127.0.0.1:5231/ --out=<dir> [--q=high] [--dpr=2] [--night=1]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5231/');
const out = opt('out', '');
if (!out) throw new Error('--out=<dir> (outside the repository)');
mkdirSync(out, { recursive: true });
const ok = (c, what) => console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`);

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: +opt('dpr', 2) });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 200)); });
  await page.goto(`${url}?q=${opt('q', 'high')}${opt('night', '0') === '1' ? '&night=1' : ''}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.minimap?.info, null, { timeout: 90000, polling: 250 });
  const shot = async (name) => {
    const box = await page.locator('#minimap').boundingBox();
    await page.screenshot({ path: `${out}/${name}.png`, clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } });
  };
  const wait = (ms) => page.waitForTimeout(ms);
  const state = () => page.evaluate(() => ({ w: window.__accra.waypoint.get(), r: window.__accra.waypoint.route, roads: window.__accra.minimap.roads, last: window.__accra.minimap.lastRoute }));

  // 1. by script, from a street to Makola
  await page.evaluate(() => window.__accra.look(1089.5, -4326.9, 1.7, 77, -3));
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.waypoint.set(1452, -7145, 'Makola'));
  await page.waitForFunction(() => window.__accra.waypoint.route, null, { timeout: 30000, polling: 100 });
  let s = await state();
  ok(s.r?.ok, `route by script: ${s.r?.length.toFixed(0)} m in ${s.last?.ms.toFixed(2)} ms, ${s.last?.visited} junctions; roads in ${s.roads?.ms.toFixed(0)} ms, ${(s.roads?.held / 1048576).toFixed(1)} MB held, wasm ${(s.roads?.wasm / 1048576).toFixed(1)} MB`);
  await wait(1500);
  await shot('1-street-to-makola');
  // up in the air, the whole route in the minimap
  await page.evaluate(() => window.__accra.look(1200, -5600, 600, 160, -40));
  await wait(2500);
  await shot('2-air-to-makola');

  // 2. the full-screen map: M, a screenshot, a click a little east of the centre, a right-click
  await page.keyboard.press('KeyM');
  await wait(2500);
  ok(await page.evaluate(() => window.__accra.minimap.covering), 'M opens the map');
  await page.screenshot({ path: `${out}/3-map.png` });
  await page.mouse.click(1300, 400);
  await page.waitForFunction(() => window.__accra.waypoint.get()?.name === undefined && window.__accra.waypoint.route, null, { timeout: 10000, polling: 100 }).catch(() => {});
  s = await state();
  ok(s.w && !s.w.name && s.r, `a click on the map sets the waypoint at ${s.w?.x.toFixed(0)}, ${s.w?.y.toFixed(0)}; route ${s.r?.ok ? s.r.length.toFixed(0) + ' m' : 'none'}`);
  await wait(1500);
  await page.screenshot({ path: `${out}/4-map-clicked.png` });
  await page.mouse.click(1300, 400, { button: 'right' });
  ok(!(await page.evaluate(() => window.__accra.waypoint.get())), 'a right-click clears it');
  await page.keyboard.press('KeyM');
  await wait(300);
  ok(!(await page.evaluate(() => window.__accra.minimap.covering)), 'M shuts the map');

  // 3. K: the waypoint under the mouse
  await page.evaluate(() => window.__accra.look(1089.5, -4326.9, 40, 77, -25));
  await page.evaluate(() => window.__accra.idle(90000));
  await page.mouse.move(1100, 700);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(() => window.__accra.waypoint.route, null, { timeout: 10000, polling: 100 }).catch(() => {});
  s = await state();
  const hit = await page.evaluate(() => window.__accra.pick(1100, 700));
  ok(s.w && hit && Math.hypot(s.w.x - hit.x, s.w.y - hit.y) < 3, `K sets it under the mouse (${s.w?.x.toFixed(0)}, ${s.w?.y.toFixed(0)}; the picker's ground ${hit?.x.toFixed(0)}, ${hit?.y.toFixed(0)}), route ${s.r?.ok ? s.r.length.toFixed(0) + ' m' : 'none'}`);
  // what a press costs the main thread (the key's handler: the ground along the ray, the waypoint sent), twelve times
  const kms = await page.evaluate(() => {
    const t = [];
    for (let k = 0; k < 12; k++) {
      const t0 = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' }));
      t.push(performance.now() - t0);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' }));
    }
    t.sort((a, b) => a - b);
    return t;
  });
  console.log(`     a K press: ${kms[6].toFixed(3)} ms (median of 12), ${kms[11].toFixed(3)} at most`);
  await wait(1500);
  await shot('5-k-waypoint');

  // 4. the search's Route to: a name typed, the list (its road buttons), Shift+Enter
  await page.keyboard.press('Slash');
  await page.keyboard.type('Makola', { delay: 30 });
  await page.waitForSelector('.search-list li .route', { timeout: 20000 }).catch(() => {});
  await wait(800);
  const list = await page.locator('.search-list').boundingBox();
  if (list) await page.screenshot({ path: `${out}/6-search.png`, clip: { x: list.x - 8, y: list.y - 8, width: list.width + 16, height: list.height + 50 } });
  const first = await page.evaluate(() => document.querySelector('.search-list li .name')?.textContent ?? '');
  await page.keyboard.press('Shift+Enter');
  await page.waitForFunction(() => window.__accra.waypoint.route, null, { timeout: 10000, polling: 100 }).catch(() => {});
  s = await state();
  ok(s.w?.name === first && s.r?.ok, `Shift+Enter in the search routes to "${s.w?.name}" (${s.r?.ok ? s.r.length.toFixed(0) + ' m' : 'no route'})`);
  await page.evaluate(() => window.__accra.waypoint.clear());

  // 5. arriving: the camera taken to the waypoint, low
  await page.mouse.move(1100, 700);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(() => window.__accra.waypoint.get(), null, { timeout: 5000, polling: 100 }).catch(() => {});
  const w = await page.evaluate(() => window.__accra.waypoint.get());
  if (w) {
    await page.evaluate((w) => window.__accra.look(w.x + 3, w.y, 1.7, 0, -3), w);
    await wait(1500);
    ok(!(await page.evaluate(() => window.__accra.waypoint.get())), 'arriving clears it');
  }
} finally { await browser.close(); }
