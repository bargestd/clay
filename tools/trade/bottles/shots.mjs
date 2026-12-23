// Shots of the drinks' page (playground/drinks.html), many views in one load:
//   node tools/trade/bottles/shots.mjs <outdir> '<query>' '<name>|<state json>|cam x,y,z|to x,y,z|fov ; …' [width height dpr]
// (a view without a cam stands where the page would; state: {"drink":"hb-gin","set":"row","light":"shade","fill":0.6,"cold":0.8})
// BOTTLES_URL: another server than :5395. BOTTLES_STILL=1: bubbles held where they are, so two sets can be laid over each other.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../../lib.mjs';

const [dir, query, views, w = '1280', h = '800', dpr = '2'] = process.argv.slice(2);
await mkdir(dir, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
// (never holds the machine's one page for longer than this: a page that does not come up is an error, not a wait)
const late = setTimeout(() => { console.error('no answer from the page in 70 s'); const end = () => process.exit(2); browser.close().then(end, end); setTimeout(end, 4000); }, 70000 + 4000 * views.split(';').length);
try {
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
  await page.routeWebSocket(/.*/, () => {});
  if (process.env.BOTTLES_STILL) await page.addInitScript(() => { document.hasFocus = () => false; });
  // (a file the server cannot serve: no use waiting for the page)
  const broken = new Promise((_, no) => page.on('response', (r) => { if (r.status() < 400) return; console.error(r.status(), r.url()); if (r.status() >= 500) no(new Error('the server could not serve a file')); }));
  broken.catch(() => {});
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { console.error(`${m.type()}:`, m.text().slice(0, 2500)); bad++; } });
  await page.goto(`${process.env.BOTTLES_URL ?? 'http://127.0.0.1:5395'}/playground/drinks.html?${query}`);
  await Promise.race([broken, page.waitForFunction(() => window.__drinks, null, { timeout: 40000 })]);
  await page.evaluate(() => { document.getElementById('panel').style.display = 'none'; return window.__drinks.ready; });
  for (const v of views.split(';').map((s) => s.trim()).filter(Boolean)) {
    const [name, st, cam, to, fov] = v.split('|');
    await page.evaluate(([st, cam, to, fov]) => {
      const d = window.__drinks;
      d.set(st ? JSON.parse(st) : {});
      const at = (s) => s.replace(/^(cam|to)\s+/, '').split(',').map(Number);
      if (cam) d.look(at(cam), at(to), +(fov ?? 40)); else d.stand();
      d.draw(); d.draw();
    }, [st, cam, to, fov]);
    // (a name with .png on it: every pixel as it was drawn)
    const as = name.endsWith('.png') ? { path: join(dir, name), type: 'png' } : { path: join(dir, `${name}.jpg`), type: 'jpeg', quality: 93 };
    await page.screenshot({ ...as, scale: +dpr > 1 && +w > 1000 ? 'css' : 'device' });
  }
  console.log(JSON.stringify(await page.evaluate(() => ({ calls: __drinks.info.render.calls, tris: __drinks.info.render.triangles, programs: __drinks.info.programs.length }))));
} finally { clearTimeout(late); await browser.close(); }
process.exit(bad ? 1 : 0);
