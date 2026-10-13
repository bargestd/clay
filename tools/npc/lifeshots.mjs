// Street-life screenshots at named poses (tools/npc/poses.json: local x, y, height above ground, heading, pitch, fov),
// against a running dev server, on the real GPU. It waits for the simulation to stock the place before each shot.
//   node tools/npc/lifeshots.mjs --base=http://127.0.0.1:5183/ --out=wip [--poses=a,b] [--q=high] [--night] [--qset=k:v]
//   options: --size=1600x900 --settle=8 (seconds at each pose before the shot) --extra=life=0 (more URL parameters)
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5183/';
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const all = JSON.parse(await readFile(join(ROOT, args.posefile ?? 'tools/npc/poses.json'), 'utf8'));
const want = args.poses ? args.poses.split(',') : all.map((p) => p.id);
const outDir = join(ROOT, 'docs/screens/citylife', args.out ?? 'wip');
await mkdir(outDir, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}${args.qset ? '&qset=' + args.qset : ''}${args.extra ? '&' + args.extra : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  for (const id of want) {
    const p = all.find((x) => x.id === id);
    if (!p) { console.error(`no pose ${id}`); continue; }
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForFunction(() => { const l = window.__accra.stats().life; return !l || l.note || l.loadMs > 0; }, null, { timeout: 60000, polling: 250 }).catch(() => {});
    // a pose may zoom in (`fov`, degrees): a look at something small from where it is drawn at that level of detail
    await page.evaluate((fov) => { const c = window.__accra.life?.o.camera; if (c) { c.fov = fov; c.updateProjectionMatrix(); } }, p.fov ?? 62);
    await page.waitForTimeout(Number(args.settle ?? 8) * 1000);
    const file = join(outDir, `${id}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
    const s = await page.evaluate(() => window.__accra.stats());
    console.log(`${file.replace(ROOT, '')}  ${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris, life ${JSON.stringify(s.life)}`);
  }
} finally {
  await browser.close();
}
