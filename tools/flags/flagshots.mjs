// Look-dev of the flags (src/render/flags): a row of them on Black Star Square (a landmark's: 11 m, a 2.9 m flag; the UG
// gate's: 9.5 m, 1.9 m; a canoe's: 1.6 m, 0.7 m), photographed close, at each level's distance and far, by day (and by
// night with --night), and a burst of frames a fifth of a second apart close up (--burst) to see them wave. Runs against
// a dev server; nothing is saved.
//   node tools/flags/flagshots.mjs [--base=http://127.0.0.1:5193/] [--out=flags] [--q=high] [--night] [--wind=4.5] [--only=a,b]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'flags');
await mkdir(out, { recursive: true });
const X0 = 3000, Y0 = -6850;
// the flags, south to north 20 m apart; the wind from the south-west carries them north-east
const FLAGS = [
  { id: 'sc', y: 0, z: 0, height: 11, diameter: 0.16, finish: 0, plinth: true, fly: 2.9, hoist: 1.95, design: 0 },
  { id: 'ug', y: 20, z: 0, height: 9.5, diameter: 0.1, finish: 1, fly: 1.9, hoist: 1.2, design: 1 },
  { id: 'canoe', y: 40, z: 0, height: 1.6, diameter: 0.04, finish: 2, fly: 0.7, hoist: 0.45, design: 12 },
];
// views: of a flag, the camera `d` m away at bearing `b` (from the flag), `h` m up, looking at a point `aim` m up it
const VIEWS = [
  { id: 'sc-close', of: 'sc', d: 7, b: 300, h: 9.5, aim: 10 },
  { id: 'sc-6m', of: 'sc', d: 14, b: 300, h: 6, aim: 9.5 },
  { id: 'sc-30m', of: 'sc', d: 30, b: 300, h: 4, aim: 8 },
  { id: 'sc-80m', of: 'sc', d: 80, b: 300, h: 4, aim: 7 },
  { id: 'sc-200m', of: 'sc', d: 200, b: 300, h: 8, aim: 6 },
  { id: 'sc-back', of: 'sc', d: 9, b: 80, h: 9.5, aim: 10 },
  { id: 'ug-close', of: 'ug', d: 6, b: 300, h: 8, aim: 8.6 },
  { id: 'canoe-close', of: 'canoe', d: 2.2, b: 300, h: 1.5, aim: 1.4 },
  { id: 'row', of: 'ug', d: 45, b: 290, h: 3, aim: 6 },
];
const browser = await launchGpuBrowser();
try {
  const [W, H] = (args.size ?? '1200x900').split('x').map(Number);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(async ([list, x0, y0]) => {
    const f = await import('/src/render/flags/flags.ts');
    window.__accra.flags.setGroup('test', list.map((o, k) => f.standing(x0, y0 + o.y, window.__accra.groundAt(x0, y0 + o.y), { ...o, seed: k * 1.3 })));
  }, [FLAGS, X0, Y0]);
  if (args.wind) await page.evaluate((w) => window.__accra.weather?.().set({ wind: Number(w) }), args.wind);
  const only = args.only ? args.only.split(',') : null;
  for (const v of VIEWS) {
    if (only && !only.includes(v.id)) continue;
    const f = FLAGS.find((x) => x.id === v.of), b = (v.b * Math.PI) / 180;
    const fx = X0 + 1.2 * f.fly, fy = Y0 + f.y + 0.8 * f.fly;                          // the fabric's middle, downwind of the pole
    const cx = fx + Math.sin(b) * v.d, cy = fy + Math.cos(b) * v.d;
    const hd = ((Math.atan2(fx - cx, fy - cy) * 180) / Math.PI + 360) % 360, pitch = (Math.atan2(v.aim - v.h, v.d) * 180) / Math.PI;
    await page.evaluate(([x, y, h, d, p]) => window.__accra.look(x, y, h, d, p), [cx, cy, v.h, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(1200);
    const frames = args.burst && v.id.endsWith('close') ? 6 : 1;
    for (let k = 0; k < frames; k++) {
      const file = join(out, `${v.id}${args.night ? '-night' : ''}${frames > 1 ? '-' + k : ''}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
      if (k + 1 < frames) await page.waitForTimeout(200);
    }
    const st = await page.evaluate(() => window.__accra.flags.shown.join(' '));
    console.log(v.id, 'levels drawn', st);
  }
} finally {
  await browser.close();
}
