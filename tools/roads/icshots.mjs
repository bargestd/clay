// Interchange look-dev shots: poses from tools/roads/poses.json or ringposes.json, optionally with the buildings, walls
// and landmarks hidden so decks, ramps and piers read clearly. Against a running dev server (default :5177).
//   node tools/roads/icshots.mjs --out=NAME --poses=a,b [--posefile=tools/roads/poses.json] [--bare] [--qset=a:b]
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5177/';
const out = join(ROOT, 'docs/screens', args.out ?? 'roads-ic');
const poses = JSON.parse(await readFile(join(ROOT, args.posefile ?? 'tools/roads/poses.json'), 'utf8'));
const want = (args.poses ?? '').split(',').filter(Boolean);
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.qset ? '&qset=' + args.qset : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  for (const id of want) {
    const p = poses.find((x) => x.id === id);
    if (!p) { console.error('no pose', id); continue; }
    const h = (p.heading * Math.PI) / 180;
    const x = p.x - Math.sin(h) * (p.back ?? 0), y = p.y - Math.cos(h) * (p.back ?? 0);
    await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [x, y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(120000));
    if (args.bare) await page.evaluate(() => window.__accra.setTerrain({ layers: { chunk_: false, hero: false, landmark: false, walls_: false, bdetail: false, props: false } }));
    await page.waitForTimeout(Number(args.wait ?? 400));
    await page.screenshot({ path: join(out, `${id}${args.bare ? '-bare' : ''}.jpg`), type: 'jpeg', quality: 86 });
    if (args.bare) await page.evaluate(() => window.__accra.setTerrain({ layers: { chunk_: true, hero: true, landmark: true, walls_: true, bdetail: true, props: true } }));
    console.log('shot', id);
  }
} finally {
  await browser.close();
}
