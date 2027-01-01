// tries the page: node docs/research/airport/check.mjs <folder for its pictures>
import { launchGpuBrowser } from '../../../tools/lib.mjs';
const out = process.argv[2], b = await launchGpuBrowser(), url = new URL('./page/index.html', import.meta.url).href, bad = [];
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); p.on('pageerror', (e) => bad.push(e.message)); p.on('requestfailed', (r) => bad.push('missing ' + r.url()));
  await p.goto(url); await p.waitForTimeout(500);
  console.log('pictures not loaded', await p.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src)));
  console.log('stages', await p.evaluate(() => Flow.say())); if (out) await p.screenshot({ path: `${out}/page.png`, fullPage: true });
  // one lane open must fill security's queue
  console.log('one lane', await p.evaluate(() => { Flow.open[2] = 1; for (let i = 0; i < 3600; i++) Flow.step(1); return Flow.say()[2]; }));
  await p.locator('#floors button').nth(1).click(); for (const r of await p.locator('[data-room]').all()) { await r.click(); if (!(await p.locator('#room').innerText()).includes('\n')) bad.push('no words for a room'); }
  await p.locator('#plan').click({ position: { x: 500, y: 200 } }); console.log('clicked:', (await p.locator('#room').innerText()).split('\n')[0]);
  if (out) await p.locator('#plan').screenshot({ path: `${out}/arrivals.png` });
  await p.locator('#rec').click(); console.log(await p.locator('#out').innerText());
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(200); console.log('sideways at 390 px:', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
} finally { await b.close(); }
console.log(bad.length ? 'WRONG ' + bad.join(' | ') : 'no errors');
