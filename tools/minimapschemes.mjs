// The minimap's colour schemes side by side (src/ui/minimapSchemes.ts): each scheme at the same places, the day's on
// a day page and the night's on a night one, cropped with the view round the minimap, laid out as one sheet each
// (<out>/day.png, <out>/night.png). Screenshots stay out of git: give --out a folder outside the repository.
//   node tools/minimapschemes.mjs --url=http://127.0.0.1:5231/ --out=<dir> [--q=high] [--dpr=2]
//     [--day=slate,paper,laterite,verdant] [--night=midnight,sodium,neon,blueprint] [--only=day|night]
import { mkdirSync, readFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5231/');
const out = opt('out', '');
if (!out) throw new Error('--out=<dir> (outside the repository)');
mkdirSync(out, { recursive: true });
const only = opt('only', '');
const SETS = Object.fromEntries(Object.entries({ day: opt('day', 'slate,paper,laterite,verdant').split(','), night: opt('night', 'midnight,sodium,neon,blueprint').split(',') })
  .filter(([t]) => !only || t === only));
/** where: a pose (x, y, agl, heading, pitch) or a bookmark's overview */
const PLACES = [
  ['Street level, Kojo Thompson Rd', [1089.5, -4326.9, 1.7, 77, -3]],
  ['Over Makola, 150 m', [1452, -7145, 150, 0, -18]],
  ['Jamestown and Korle Lagoon, 400 m', [600, -8350, 400, 250, -30]],
  ['North, 700 m', [0, -3000, 700, 30, -35]],
];

const browser = await launchGpuBrowser();
try {
  for (const [time, names] of Object.entries(SETS)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: +opt('dpr', 2) });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${url}?q=${opt('q', 'high')}${time === 'night' ? '&night=1' : ''}`);
    await waitForApp(page);
    await page.waitForFunction(() => window.__accra.minimap?.info, null, { timeout: 90000, polling: 250 });
    const shots = {};
    for (const [label, where] of PLACES) {
      await page.evaluate((w) => (typeof w === 'string' ? window.__accra.goto(w, 'overview') : window.__accra.look(...w)), where);
      await page.waitForTimeout(500);
      await page.evaluate(() => window.__accra.idle(90000));
      const box = await page.locator('#minimap').boundingBox();
      const m = 16;
      for (const name of names) {
        if (!(await page.evaluate((n) => window.__accra.minimap.preview(n), name))) throw new Error(`no scheme ${name}`);
        await page.waitForTimeout(1500);
        const file = `${out}/${time}-${name}-${PLACES.findIndex((p) => p[0] === label)}.png`;
        await page.screenshot({ path: file, clip: { x: box.x - m, y: box.y - m, width: box.width + 2 * m, height: box.height + 2 * m } });
        (shots[name] ??= []).push(file);
      }
      console.log(`${time}: ${label}`);
    }
    // the sheet: a row a scheme, a column a place
    const img = (f) => `<img src="data:image/png;base64,${readFileSync(f).toString('base64')}">`;
    const html = `<html><body style="margin:0;padding:24px;background:${time === 'day' ? '#f2f2f0' : '#141518'};color:${time === 'day' ? '#222' : '#eee'};font:600 22px system-ui">
      <table style="border-spacing:14px 10px"><tr><td></td>${PLACES.map(([l]) => `<td style="font-weight:500;font-size:17px;text-align:center">${l}</td>`).join('')}</tr>
      ${names.map((n, i) => `<tr><td style="padding-right:10px;white-space:nowrap">${i + 1}. ${n[0].toUpperCase() + n.slice(1)}</td>${shots[n].map((f) => `<td>${img(f)}</td>`).join('')}</tr>`).join('')}
      </table></body></html>`;
    const sheet = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
    await sheet.setContent(html);
    await sheet.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    await sheet.screenshot({ path: `${out}/${time}.png`, fullPage: true });
    console.log(`${out}/${time}.png`);
    await sheet.close();
    await page.close();
  }
} finally { await browser.close(); }
