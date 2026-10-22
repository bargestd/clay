// Look-dev of the street lights and signal poles (src/render/kit/poles.ts): one of each placed on Black Star Square
// through the placed lights (src/traffic/placedPoles.ts, as the editor places them), each photographed in the game's own
// light, and views framed as Kobina's reference pictures are (looking up at a double, a mast over the road, a corner
// post), by day and with --night by night. Runs against a dev server; nothing is saved.
//   node tools/poles/poleshots.mjs [--base=http://127.0.0.1:5193/] [--out=poles] [--night] [--q=high] [--only=ref-curved,l2]
//   [--size=1200x900] [--fov=..]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'poles');
await mkdir(out, { recursive: true });
const [W, H] = (args.size ?? '1200x900').split('x').map(Number);

// the lamps in a row across the square, 22 m apart, the signals in a row south of them, facing north (a lamp's first arm reaches north; a signal's heads face north)
const X0 = 2990, Y0 = -6830;
const MODELS = [
  { id: 'l1', kind: 'lamp', style: 'curved', heads: 2 },
  { id: 'l2', kind: 'lamp', style: 'angled', heads: 2 },
  { id: 'l3', kind: 'lamp', style: 'curved', heads: 1 },
  { id: 'l4', kind: 'lamp', style: 'angled', heads: 1 },
  { id: 'l5', kind: 'lamp', style: 'curved', heads: 2, solar: true },
  { id: 'l6', kind: 'lamp', style: 'angled', heads: 1, solar: true },
  { id: 's1', kind: 'signal', signal: 'over', sets: 3 },
  { id: 's2', kind: 'signal', signal: 'corner', sets: 3 },
].map((m, k) => (m.kind === 'lamp' ? { ...m, x: X0 + k * 22, y: Y0, hd: 0 } : { ...m, x: X0 + (k - 6) * 40 + 10, y: Y0 - 60, hd: 0 }));
const at = (id) => MODELS.find((m) => m.id === id);

// views: the camera `d` m from the model's foot at bearing `b` (degrees from north, from the model to the camera), `h` m
// up, looking back at a point `aim` m up the model
const VIEWS = [
  ...MODELS.filter((m) => m.kind === 'lamp').map((m) => ({ id: m.id, of: m.id, d: 16, b: 120, h: 1.7, aim: 6.5 })),
  ...MODELS.filter((m) => m.kind === 'lamp').map((m) => ({ id: `${m.id}-head`, of: m.id, d: 4.5, b: 100, h: 7.2, aim: 9.6 })),
  { id: 's1', of: 's1', d: 22, b: 20, h: 1.7, aim: 4.5 },
  { id: 's1-head', of: 's1', d: 6, b: 25, h: 5.0, aim: 5.3, dx: 6.2 },
  { id: 's2', of: 's2', d: 7, b: 30, h: 1.7, aim: 2.4 },
  { id: 's2-head', of: 's2', d: 2.6, b: 40, h: 2.4, aim: 2.75 },
  // as his pictures: a curved double from below, its arms spread across the view (his first, left); an angled double
  // close from below (his first, right); a mast over the road from the carriageway (his fifth); a corner post (his sixth)
  { id: 'ref-curved', of: 'l1', d: 40, b: 90, h: 1.5, aim: 7.5 },
  { id: 'ref-angled', of: 'l2', d: 6, b: 90, h: 1.5, aim: 9.2 },
  { id: 'ref-solar', of: 'l5', d: 34, b: 80, h: 1.5, aim: 6 },
  { id: 'ref-mast', of: 's1', d: 26, b: 345, h: 1.5, aim: 4.8, dx: 4 },
  { id: 'ref-corner', of: 's2', d: 6, b: 200, h: 1.5, aim: 2.6 },
];

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.poles !== undefined && window.__accra.traffic !== undefined, null, { timeout: 60000, polling: 250 });
  await page.evaluate((list) => window.__accra.poles.placed.set(list), MODELS);
  const only = args.only ? args.only.split(',') : null;
  for (const v of VIEWS) {
    if (only && !only.includes(v.id)) continue;
    const m = at(v.of), b = (v.b * Math.PI) / 180;
    const fx = m.x + (v.dx ?? 0), fy = m.y;
    const cx = fx + Math.sin(b) * v.d, cy = fy + Math.cos(b) * v.d;
    const hd = ((Math.atan2(fx - cx, fy - cy) * 180) / Math.PI + 360) % 360;
    const pitch = (Math.atan2(v.aim - v.h, v.d) * 180) / Math.PI;
    await page.evaluate(([x, y, h, d, p]) => window.__accra.look(x, y, h, d, p), [cx, cy, v.h, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(Number(args.wait ?? 1500));
    const file = join(out, `${v.id}${args.night ? '-night' : ''}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
    console.log(file.replace(ROOT, ''));
  }
} finally {
  await browser.close();
}
