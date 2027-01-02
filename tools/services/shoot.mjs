// The pumps' and workshops' playground shot from every side, and its states (playground/services.html), headless.
//   node tools/services/shoot.mjs <out folder> [--base=http://127.0.0.1:5271] [--shops=id,id] [--only=ring|states|night] [--q=high]
// Nothing is ever written to the project: any request but GET is stopped here.
import fs from 'node:fs';
import path from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = process.argv[2]; if (!out || out.startsWith('--')) throw new Error('which folder?'); fs.mkdirSync(out, { recursive: true });
const base = arg('base', 'http://127.0.0.1:5271'), q = arg('q', 'high'), only = arg('only', ''), shops = arg('shops', 'abossey-okai,kokompe,odawna,tudu').split(',');
const browser = await launchGpuBrowser(), page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort())); await page.route(/\/__(world|carmarks)/, (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
const bad = []; page.on('console', (m) => { if (m.type() === 'error' || /warn/.test(m.type())) bad.push(`${m.type()}: ${m.text().slice(0, 400)}`); }); page.on('pageerror', (e) => bad.push(`page: ${String(e).slice(0, 500)}`));
const shot = async (name) => { await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 90 }); console.log(name); };
const settle = (n = 6) => page.evaluate((k) => { __sv.draw(k); }, n);
try {
  await page.goto(`${base}/playground/services.html?q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0&ui=0&hold=1&shop=${shops[0]}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__sv, null, { timeout: 120000 }); await page.evaluate(() => __sv.ready);
  const wait = async () => { for (let i = 0; i < 40; i++) { await page.evaluate(() => __sv.draw(2, 0.3)); await page.waitForTimeout(150); if (await page.evaluate(() => !!__sv.yard?.group.children.some((c) => c.name === 'services_sign' && c.visible && c.count > 0))) break; } await page.waitForTimeout(900); await settle(20); };
  if (!only || only === 'ring' || only === 'night') for (const s of shops) {
    await page.evaluate(async (id) => { __sv.state.place = 'On foot by the car, far from any'; await __sv.set({ shop: id }); }, s); await wait(); if (only === 'night') await page.evaluate(() => __sv.night(true));
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; await page.evaluate(([x, z]) => __sv.look([x, 1.7, z], [0, 1.5, 0], 50), [Math.sin(a) * 14, -Math.cos(a) * 14]); await settle(); await shot(`${s}-${only === 'night' ? 'night' : 'ring'}${k}`); if (only === 'night' && k === 1) break; }
    for (const [n, f, t, v] of [['above', [0.1, 21, 0.2], [0, 0, 0], 46], ['oblique', [9, 9, -11], [0, 0.5, 0], 50], ['shed', [-3.6, 1.65, -5.4], [-2.4, 1.3, 4], 70], ['side', [2.4, 1.6, -4.2], [-3.5, 1.1, 2.4], 66], ['sign', [-3.4, 2.4, -8.4], [-3.4, 3.5, 0], 42], ['back', [2.2, 1.6, 0.4], [4.2, 1.2, 4.2], 74]]) { await page.evaluate(([a, b, c]) => __sv.look(a, b, c), [f, t, v]); await settle(); await shot(`${s}-${only === 'night' ? 'night-' : ''}${n}`); if (only === 'night' && n === 'shed') break; }
    console.log(JSON.stringify(await page.evaluate(() => __sv.info)));
  }
  if (!only || only === 'states') {
    await page.evaluate(async () => { __sv.night(false); await __sv.set({ shop: 'kokompe' }); }); await wait();
    const run = (n, dt = 0.05) => page.evaluate(([k, d]) => { for (let i = 0; i < k; i++) __sv.draw(1, d); }, [n, dt]), go = async (p) => { await page.evaluate((x) => __sv.go(x), p); await run(30); };
    await go('At a pump'); await page.waitForTimeout(400); await run(4); await shot('state-pump-ask'); await page.evaluate(() => __sv.press(true)); await run(90); await page.waitForTimeout(300); await shot('state-pump-filling');
    await run(200); await page.waitForTimeout(300); await shot('state-pump-full'); await page.evaluate(() => __sv.press(false));
    console.log('fuel', await page.evaluate(() => [__sv.snap[5104 + 2], __sv.asked.reduce((a, m) => a + (m.value ?? 0), 0), __sv.asked.length, __sv.sounds.join(' ')]));
    await go('On foot at the pump, no car'); await page.evaluate(() => __sv.press(true)); await run(50); await page.waitForTimeout(300); await shot('state-can'); await run(60); await page.evaluate(() => __sv.press(false)); console.log('can', await page.evaluate(() => __sv.play.can));
    await page.evaluate(() => __sv.hurt({ fuel: 0 })); await go('On foot by the car, far from any'); await page.evaluate(() => __sv.press(true)); await run(50); await page.waitForTimeout(300); await shot('state-pour'); await run(80); await page.evaluate(() => __sv.press(false)); console.log('poured', await page.evaluate(() => [__sv.play.can, __sv.snap[5104 + 2]]));
    await go('In the bay'); await page.waitForTimeout(500); await run(6); await page.waitForTimeout(900); await shot('state-shop'); await page.click('[data-job="paint"]'); await run(10); await page.waitForTimeout(300); await shot('state-paint');
    await page.click('.svc-fin button:nth-child(3)'); await page.click('.svc-tin:nth-child(7)'); await run(6); await shot('state-paint-pearl');
    await page.click('.svc-act.main'); await run(6); await page.waitForTimeout(300); await shot('state-work-start'); await run(50); await page.waitForTimeout(500); await shot('state-work'); await run(60); await page.waitForTimeout(500); await shot('state-shop-after');
    await page.click('.svc-row[data-job="repair"]'); await run(130); await page.waitForTimeout(500); await shot('state-shop-clean'); await page.keyboard.press('Escape'); await run(30); await page.waitForTimeout(300); await shot('state-left');
    await page.evaluate(() => { __sv.hurt({ dirt: 0.9, mud: 0.7 }); }); await go('On foot by the car, far from any'); await go('In the bay'); await page.waitForTimeout(900); await page.click('.svc-row[data-job="wash"]'); await run(110); await page.waitForTimeout(900); await shot('state-washed'); await page.keyboard.press('Escape'); await run(30);
    console.log('asked', JSON.stringify(await page.evaluate(() => __sv.asked.slice(-4))), 'busy', await page.evaluate(() => __sv.play.busy));
    await page.evaluate(async () => { await __sv.set({ car: 'tesla-cybertruck' }); __sv.hurt({ fuel: 0.3 }); }); await go('At the charger'); await page.evaluate(() => __sv.press(true)); await run(80); await page.waitForTimeout(300); await shot('state-charge');
    await page.evaluate(() => { const c = __sv.places.chargerAt(0), a = c.h * Math.PI / 180, y = 0; __sv.go('On foot at the pump, no car'); const at = (d, s, u) => [c.x + Math.sin(a) * d + Math.cos(a) * s, u, -(c.y + Math.cos(a) * d - Math.sin(a) * s)]; __sv.press(false); window.__ch = at; });
    for (const [n, d, s2] of [['a', 2.6, 1.6], ['b', 2.6, -1.6], ['c', -2.2, 1.8]]) { await page.evaluate(([d, s2]) => { const g = __sv.snap; g[5] = g[5]; __sv.look(__ch(d, s2, 1.6), __ch(0, 0, 0.95), 50, true); __sv.draw(6); }, [d, s2]); await shot(`charger-${n}`); } await page.evaluate(() => __sv.press(false)); await go('At a pump'); await page.waitForTimeout(300); await shot('state-wrong');
  }
} catch (e) { console.error(e); await shot('failed').catch(() => {}); } finally { console.log([...new Set(bad)].slice(0, 20).join('\n')); await browser.close(); }
