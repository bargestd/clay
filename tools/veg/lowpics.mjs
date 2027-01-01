// Low's trees as pictures (Quality.vegImpostor, src/veg/treeimpOwn.gen.ts) against the plain balls they were, on one page of the city: the uncapped
// frame interval in turns, at the poses where trees fill the most, and a picture of each.
//   node tools/veg/lowpics.mjs --out=<folder> [--poses=street,achimota-eye] [--rounds=4]
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';
import { startVegServer } from './server.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), rounds = Number(args.rounds ?? 4);
const all = JSON.parse(await readFile(join(ROOT, 'tools/veg/poses.json'), 'utf8')), want = (args.poses ?? 'street,achimota-eye,achimota-air,airport-res-eye,street').split(',');
const server = await startVegServer(), browser = await launchGpuBrowser({ uncapped: true });
try {
  if (args.out) await mkdir(args.out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
  page.on('pageerror', (e) => console.log('page error:', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text().slice(0, 300)); });
  await page.goto(`${server.url}?harness=1&q=low`); await waitForApp(page); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(8000);
  console.log('pictures in:', await page.evaluate(() => window.__accra.veg.impostors));
  for (const [n, id] of want.entries()) {
    const p = all.find((q) => q.id === id); if (!p) { console.log(`no pose ${id}`); continue; }
    await page.evaluate(([x, y, a, h, t]) => window.__accra.look(x, y, a, h, t), [p.x, p.y, p.agl, p.heading, p.pitch]); await page.evaluate(() => window.__accra.idle(30000));
    const r = await page.evaluate(async (rounds) => {
      const A = window.__accra, mid = (l) => l.sort((a, b) => a - b)[l.length >> 1], out = [[], []];
      const frames = () => new Promise((ok) => { const d = []; let was = performance.now(); const f = () => { const t = performance.now(); d.push(t - was); was = t; if (d.length < 240) requestAnimationFrame(f); else ok(mid(d)); }; requestAnimationFrame(f); });
      for (let k = 0; k < rounds; k++) for (const on of [0, 1]) { A.veg.setImpostors(!!on); await new Promise((ok) => setTimeout(ok, 250)); out[on].push(await frames()); }
      return { off: mid(out[0]), on: mid(out[1]), rounds: out.map((l) => l.map((v) => v.toFixed(1)).join(' ')).join(' | '), calls: A.stats().calls };
    }, rounds);
    console.log(`${id.padEnd(18)} balls ${r.off.toFixed(2)} ms, pictures ${r.on.toFixed(2)} (${(r.on - r.off).toFixed(2)})   ${r.rounds}   ${r.calls} draws`);
    if (args.out) for (const on of [false, true]) { await page.evaluate((on) => window.__accra.veg.setImpostors(on), on); await page.waitForTimeout(200); await page.screenshot({ path: join(args.out, `${n}-${id}-${on ? 'pictures' : 'balls'}.png`), scale: 'css' }); }
  }
} finally { await browser.close(); server?.stop(); }
