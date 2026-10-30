// What the minimap costs (src/ui/minimap.ts, Quality.minimap), with the page's own UI (the bench and tools/profile.mjs
// load the page as `harness`, which has no minimap). Uncapped Chromium on the real GPU, 1920 x 1080:
//  1. one page, interleaved rounds at each pose: the minimap hidden (its worker's frames stop), shown with the view
//     still (nothing redrawn), shown redrawn every frame (its worst case, the view moving or turning all the time),
//     shown with its colours swapped every 20 frames (the day's and the night's scheme: every tile in view painted
//     again), redrawn every frame with a route to a waypoint 4 km off drawn on it (src/ui/waypoint.ts), and the
//     full-screen map open (M: the view behind it not drawn); the median, p90 and p99 of 300 frame intervals, and the
//     worker's counters;
//  2. the page's own call a frame (Minimap.update), timed over 200,000 calls;
//  3. pages loaded with ?qset=minimap:0 and without, in turn (--loads pairs): the whole of it, the worker included.
// --shots=dir saves the minimap (and the view) at each pose.
//   node tools/minimapprof.mjs --url=http://127.0.0.1:5231/ [--q=high] [--rounds=3] [--loads=2] [--shots=dir]
//     [--poses=name:x,y,agl,heading,pitch;...] [--vsync=1] [--dpr=2: the screen's pixel ratio, the game's and the minimap's]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5231/');
const q = opt('q', 'high');
const rounds = +opt('rounds', 3);
const loads = +opt('loads', 2);
const shots = opt('shots', '');
const dpr = +opt('dpr', 1);
const POSES = Object.fromEntries(opt('poses', 'bench:1452,-7145,150,0,-18;street:1089.5,-4326.9,1.7,77,-3;air:0,-3000,700,30,-35')
  .split(';').map((s) => { const [n, p] = s.split(':'); return [n, p.split(',').map(Number)]; }));
if (shots) mkdirSync(shots, { recursive: true });

const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
/** 300 frame intervals in the page: median, p90, p99, worst */
const sample = (page, flip = false) => page.evaluate(async (flip) => {
  await new Promise((r) => setTimeout(r, 800));
  const dt = [], mm = window.__accra.minimap;
  let last = performance.now();
  await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (flip && n % 20 === 0) mm.preview(n % 40 ? 'neon' : 'verdant'); if (++n < 300) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.shift();
  dt.sort((a, b) => a - b);
  return { med: dt[dt.length >> 1], p90: dt[Math.floor(dt.length * 0.9)], p99: dt[Math.floor(dt.length * 0.99)], max: dt[dt.length - 1] };
}, flip);
const open = async (browser, extra = '') => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 200)); });
  await page.goto(`${url}?q=${q}${extra}`);
  await waitForApp(page);
  return page;
};
const settle = async (page, p) => {
  await page.evaluate((p) => window.__accra.look(...p), p);
  await page.evaluate(() => window.__accra.idle(90000));
};

const browser = await launchGpuBrowser({ uncapped: opt('vsync', '0') !== '1' });
try {
  // 1, 2: one page
  const page = await open(browser);
  await page.waitForFunction(() => window.__accra.minimap?.info, null, { timeout: 90000, polling: 250 });
  const info = await page.evaluate(() => window.__accra.minimap.info);
  console.log(`minimap ready in ${info.ms.toFixed(0)} ms: ${info.lines} lines, ground at ${info.res} m, ${(info.held / 1048576).toFixed(1)} MB held in the worker's wasm memory of ${(info.wasm / 1048576).toFixed(1)}, ${(info.bytes / 1048576).toFixed(1)} MB read (cache)`);
  const VARIANTS = { hidden: { shown: false, force: false }, still: { shown: true, force: false }, redraw: { shown: true, force: true },
    swap: { shown: true, force: false, flip: true }, route: { shown: true, force: true, route: true }, map: { shown: true, force: false, map: true } };
  for (const [pose, p] of Object.entries(POSES)) {
    await settle(page, p);
    if (shots) {
      await page.evaluate(() => { window.__accra.minimap.shown = true; window.__accra.minimap.force(false); });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${shots}/${pose}-view.png` });
      const box = await page.locator('#minimap').boundingBox();
      await page.screenshot({ path: `${shots}/${pose}-minimap.png`, clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 } });
    }
    const res = {};
    for (let r = 0; r < rounds; r++) for (const [name, v] of Object.entries(VARIANTS)) {
      // (the waypoint 4 km off on a bearing of 135 deg from where the view is; the map opened and shut)
      await page.evaluate(async ([v, p]) => {
        const a = window.__accra, mm = a.minimap;
        mm.shown = v.shown; mm.force(v.force);
        if (v.route && !a.waypoint.get()) {
          a.waypoint.set(p[0] + 2828, p[1] - 2828);
          for (let k = 0; k < 100 && !a.waypoint.route; k++) await new Promise((r) => setTimeout(r, 50));
        } else if (!v.route) a.waypoint.clear();
        if (v.map) mm.big?.show(); else mm.big?.hide();
      }, [v, p]);
      (res[name] ??= []).push(await sample(page, !!v.flip));
    }
    await page.evaluate(() => { window.__accra.minimap.big?.hide(); window.__accra.waypoint.clear(); });
    const rt = await page.evaluate(() => ({ last: window.__accra.minimap.lastRoute, roads: window.__accra.minimap.roads }));
    if (rt.last) console.log(`  route: ${rt.last.length.toFixed(0)} m found in ${rt.last.ms.toFixed(2)} ms, ${rt.last.visited} junctions; roads ${rt.roads ? `${rt.roads.ms.toFixed(0)} ms, ${(rt.roads.held / 1048576).toFixed(1)} MB, wasm ${(rt.roads.wasm / 1048576).toFixed(1)} MB` : '-'}`);
    await page.evaluate(() => { window.__accra.minimap.shown = true; window.__accra.minimap.force(false); });
    const st = await page.evaluate(() => window.__accra.minimap.stats());
    console.log(`${pose} (${p.join(', ')}):`);
    for (const [name, rs] of Object.entries(res))
      console.log(`  ${name.padEnd(7)} med ${med(rs.map((r) => r.med)).toFixed(2)} ms [${rs.map((r) => r.med.toFixed(2)).join(' ')}]  p90 ${med(rs.map((r) => r.p90)).toFixed(2)}  p99 ${med(rs.map((r) => r.p99)).toFixed(2)}  worst ${Math.max(...rs.map((r) => r.max)).toFixed(1)}`);
    console.log(`  worker: ${st.draws} redraws at ${st.drawMs.toFixed(3)} ms, ${st.paints} tiles painted at ${st.paintMs.toFixed(2)} ms (longest ${st.paintMax.toFixed(1)}), ${st.tiles}/${st.cap} kept, level ${st.level}, ${st.mpp.toFixed(2)} m a CSS px`);
  }
  const callUs = await page.evaluate(() => {
    const a = window.__accra, cam = a.camera ?? null;
    const mm = a.minimap, v = { x: 3, y: 0, z: -4 };
    const camera = cam ?? { quaternion: { x: 0.1, y: 0.2, z: 0.05, w: 0.97 }, position: { x: 1, y: 2, z: 3 } };
    const t0 = performance.now();
    for (let k = 0; k < 200000; k++) mm.update(camera, 150, v, null);
    return ((performance.now() - t0) / 200000) * 1000;
  });
  console.log(`Minimap.update: ${callUs.toFixed(3)} us a call (free camera)`);
  const mem = await page.evaluate(() => window.__accra.stats?.().memory?.minimap ?? null);
  console.log(`registered GPU memory: ${mem === null ? 'n/a' : (mem / 1048576).toFixed(1) + ' MB'}`);
  await page.close();

  // 3: off and on, a page each, in turn
  if (loads > 0) {
    const res = { off: [], on: [] };
    const p = POSES.bench;
    for (let r = 0; r < loads; r++) for (const [name, extra] of [['off', '&qset=minimap:0'], ['on', '']]) {
      const pg = await open(browser, extra);
      if (name === 'on') await pg.waitForFunction(() => window.__accra.minimap?.info, null, { timeout: 90000, polling: 250 });
      await settle(pg, p);
      const s = await sample(pg);
      const heap = await pg.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576));
      res[name].push({ ...s, heap });
      await pg.close();
    }
    console.log('page loads at bench, off (qset=minimap:0) and on, in turn:');
    for (const [name, rs] of Object.entries(res))
      console.log(`  ${name.padEnd(4)} med ${med(rs.map((r) => r.med)).toFixed(2)} ms [${rs.map((r) => r.med.toFixed(2)).join(' ')}]  p99 ${med(rs.map((r) => r.p99)).toFixed(2)}  page heap ${rs.map((r) => r.heap).join('/')} MB`);
  }
} finally { await browser.close(); }
