// Pictures at fixed poses against a dev server, for look-dev of the street surfaces (pavements, dropped kerbs, paving,
// dirt): each view `name:x,y,agl,heading,pitch` (local metres, degrees), with a URL's extra settings. Nothing is saved
// but the pictures.
//   node tools/streetedit/look.mjs --views='a:4209,-5470,2,0,-20;b:...' [--base=http://127.0.0.1:5193/] [--q=high] [--extra=&x=1] [--out=<dir>] [--size=1400x900]
import { mkdir } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)]; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = args.out ? (isAbsolute(args.out) ? args.out : join(ROOT, args.out)) : join(ROOT, 'docs/screens/street-surfaces');
await mkdir(out, { recursive: true });
const views = (args.views ?? '').split(';').filter(Boolean).map((v) => { const [name, rest] = v.split(':'); const [x, y, h, hd, p] = rest.split(',').map(Number); return { name, x, y, h, hd, p }; });
const [W, H] = (args.size ?? '1400x900').split('x').map(Number);
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.extra ?? ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  for (const v of views) {
    await page.evaluate((v) => window.__accra.look(v.x, v.y, v.h, v.hd, v.p), v);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(Number(args.wait ?? 2500));
    await page.screenshot({ path: join(out, `${v.name}.jpg`), type: 'jpeg', quality: 88 });
    console.log('shot', v.name);
  }
} finally {
  await browser.close();
}
