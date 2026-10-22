// The road signs in the city (src/render/signs): the junctions' direction boards and speed limits (src/render/signs/
// roadside.ts) from the driver's seat 50 m before a board, and the city's own signs at tools/signs/poses.json (a driver's
// view of stop, give way, name and bus stop signs). Runs against a dev server; nothing is saved.
//   node tools/signs/cityshots.mjs [--base=http://127.0.0.1:5193/] [--out=signs-city] [--q=high] [--boards=6] [--qset=..] [--night]
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'signs-city');
await mkdir(out, { recursive: true });
const poses = JSON.parse(await readFile(join(ROOT, 'tools/signs/poses.json'), 'utf8'));
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
  page.on('console', (m) => { if (/junction signs/.test(m.text())) console.log(m.text()); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.qset ? '&qset=' + args.qset : ''}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.signs?.extra?.has('junctions'), null, { timeout: 60000, polling: 250 }).catch(() => console.log('(no junction signs)'));
  // the boards near the middle of the city, a few, each from 50 m before it on the road
  const boards = await page.evaluate(([n, back]) => {
    const a = window.__accra.signs.extra.get('junctions'), out = [];
    for (let i = 0; i < a.length; i += 9) {
      if (a[i + 4] < 5) continue;
      const x = a[i], y = a[i + 1], h = a[i + 3];
      if (Math.hypot(x - 2500, y + 5000) > 4000) continue;
      // the traffic goes against the board's face: it comes from where the face looks
      const fx = Math.sin(h), fy = Math.cos(h), rx = -fy, ry = fx;
      out.push({ id: `board-${out.length}`, x: x + fx * back - rx * 6, y: y + fy * back - ry * 6, heading: ((h * 180) / Math.PI + 180) % 360, shape: a[i + 4] });
      if (out.length >= n) break;
    }
    console.log(`${a.length / 9} junction signs`);
    return out;
  }, [Number(args.boards ?? 6), Number(args.back ?? 45)]);
  for (const v of [...boards.map((b) => ({ ...b, agl: 1.4, pitch: 3 })), ...(args.boardsOnly ? [] : poses)]) {
    await page.evaluate(([x, y, h, hd, p]) => window.__accra.look(x, y, h, hd, p), [v.x, v.y, v.agl, v.heading, v.pitch]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, `${v.id}.jpg`), type: 'jpeg', quality: 88 });
    console.log(v.id, v.name ?? `board shape ${v.shape} from ${v.x.toFixed(1)}, ${v.y.toFixed(1)} heading ${v.heading.toFixed(0)}`);
  }
} finally {
  await browser.close();
}
