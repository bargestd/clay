// The signs of the pumps and workshops on the minimap and the full-screen map, in the real game: node tools/services/maps.mjs <out folder> [--q=high]
// On foot and at the wheel by the Total on Liberia Road and at Tudu, the big map opened, pointed at, zoomed out and moved, by day and by night; and a car low on petrol with a flat tyre. Nothing is written.
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, out = process.argv[2]; mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await p.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort())); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) console.log('console', m.text().slice(0, 200)); });
await p.goto(`http://127.0.0.1:5271/?harness=1&game=1&hud=1&bm=makola&q=${arg('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p); await p.waitForFunction(() => !!window.__accra?.game && window.__accra.services?.(), null, { timeout: 120000 });
await p.evaluate(() => { window.G = __accra.game; G.setView('game'); window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // (set down, the ground there waited for, and set down again: the first one falls through what is not in yet)
  window.at = async (model, x, y, h) => { const put = async () => { G.pg.scene('drive', { model, x, z: -y, heading: h }); for (let i = 0; i < 50; i++) { await wait(200); if (G.snapshot[3] > 1) break; } }; await put(); await wait(1500); await __accra.idle(25000); await wait(1500); await put(); await wait(2500); return G.snapshot[3]; }; });
const small = async (n) => { const r = await p.evaluate(() => { const q = document.getElementById('minimap').getBoundingClientRect(); return [q.x, q.y, q.width, q.height]; }); await p.screenshot({ path: `${out}/${n}.png`, clip: { x: Math.max(0, r[0] - 8), y: r[1] - 8, width: r[2] + 16, height: r[3] + 16 } }); };
const shot = (n) => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 }), car = 'lp-mercedes-amg-c63-coupe';
console.log('mode', await p.evaluate(([c]) => at(c, 1812, -5956, 80), [car])); await p.evaluate(() => __accra.idle(20000)); await small('wheel-total');
await p.keyboard.press('KeyM'); await p.waitForTimeout(2500); await shot('big-open');
// (the pointer on the first workshop's sign that the window has, or the station's)
const on = await p.evaluate(() => { const m = __accra.minimap.big, w = m.places.shopNear(m.x, m.y, 1800) ?? m.places.stationsNear(m.x, m.y, 500, 1)[0], r = document.querySelector('#bigmap canvas').getBoundingClientRect(); return [r.width / 2 + (w.x - m.x) / m.mpp, r.height / 2 - (w.y - m.y) / m.mpp, w.name]; }); console.log('pointing at', on);
await p.mouse.move(on[0] + 3, on[1] + 2); await p.waitForTimeout(400); await shot('big-pointed'); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(3500); await shot('big-waypoint'); console.log('waypoint', JSON.stringify(await p.evaluate(() => __accra.waypoint.get())));
await p.mouse.move(640, 400); for (let i = 0; i < 9; i++) { await p.keyboard.press('Minus'); await p.waitForTimeout(150); if (i === 2 || i === 4) { await p.waitForTimeout(2200); await shot(`big-out${i}`); } } await p.waitForTimeout(2500); await shot('big-far');
await p.keyboard.press('KeyM'); await p.waitForTimeout(600); await p.keyboard.press('KeyM'); await p.waitForTimeout(600); for (let i = 0; i < 9; i++) { await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); } await p.waitForTimeout(2500); await shot('big-moved'); await p.keyboard.press('KeyM');
await p.evaluate(() => __accra.waypoint.clear()); await p.evaluate(() => { __accra.setNight?.(true); }); await p.waitForTimeout(1500); await small('wheel-night'); await p.keyboard.press('KeyM'); await p.waitForTimeout(2500); await shot('big-night'); await p.keyboard.press('KeyM');
await p.evaluate(() => __accra.setNight?.(false));
console.log('at Tudu, mode', await p.evaluate(([c]) => at(c, 1845, -5440, 80), [car])); await p.evaluate(() => __accra.idle(20000)); await small('wheel-tudu'); await shot('tudu');
// what it needs stays on the rim: 420 m from any workshop, before and after a wheel is bent (`service` cannot take petrol out, so a low tank is not tried here)
console.log('away from any, mode', await p.evaluate(([c]) => at(c, 1400, -5100, 80), [car])); await small('rim-before');
console.log('bent', await p.evaluate(async () => { const c = G.snapshot; let s = 0; for (let i = 0; i < c[15]; i++) { const o = 64 + i * 32; if (c[o + 8] & 4) s = c[o + 22]; } G.pg.service(s, 'wheel', 0, 2); await wait(2500); return s; })); await small('rim-after'); await shot('rim');
await p.keyboard.press('KeyF'); await p.waitForTimeout(4000); await small('foot'); console.log('on foot, mode', await p.evaluate(() => G.snapshot[3]));
console.log(JSON.stringify(await p.evaluate(() => __accra.minimap.stats()))); await b.close();
