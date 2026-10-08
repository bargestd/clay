// Variant screenshots for look development and A/Bs, against the running dev server: the same poses under different
// debug settings (window.__accra.setTerrain options, plus `night`), all in one page session so only the setting
// changes between frames.
//   node tools/variants.mjs '{"off":{"carpet":0},"on":{"carpet":4.5}}' --poses=ring-west,bm:weija:overview
//   node tools/variants.mjs '{"a":{"sat":1.2},"b":{"sat":1.4}}' --poses=cbd,median --q=low --url=http://localhost:5175/
//   node tools/variants.mjs --poses=median --qset=texAniso:4 --tag=-a4      (quality overrides for the whole run)
// Poses: names below, or bm:<bookmark>:<overview|low>. Output: test-results/variants/<pose>-<variant>.jpg (git-ignored);
// lay them out side by side with tools/sheet.py.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from './lib.mjs';

const rad = (d) => (d * Math.PI) / 180;
/** local x, y (m), height above ground, heading (deg from north), pitch (deg) */
export const POSES = {
  cbd: { x: 697.7 + 0.342 * 600, y: -5253.1 - 0.94 * 600, heading: 340, agl: 300, pitch: -30 },
  median: { x: 1087.5, y: -4320.9, heading: 120, agl: 1.7, pitch: -12 },
  madina: { x: 5211.6, y: 8169.9, heading: 150, agl: 1.7, pitch: -14 },
  legon: { x: 5800, y: 3000, heading: 330, agl: 160, pitch: -12 },
  ridge: { x: 3000, y: 6500, heading: 15, agl: 60, pitch: 1.5 },
  weija: { x: -11000, y: -6000, heading: 300, agl: 200, pitch: -6 },
  high: { x: 2500, y: -2000, heading: 25, agl: 1500, pitch: -8 },
  circle: { x: 443 - Math.sin(rad(20)) * 90, y: -4424 - Math.cos(rad(20)) * 90, heading: 20, agl: 40, pitch: -32 },
  airfield: { x: 5500, y: -500, heading: 330, agl: 120, pitch: -5 },
  hills: { x: 6000, y: 9000, heading: 20, agl: 30, pitch: -2 },
  coast: { x: 3000, y: -9000, heading: 80, agl: 40, pitch: -6 },
  'ring-west': { x: -17500, y: -6500, heading: 270, agl: 400, pitch: -12 },
  'ring-east': { x: 10500, y: -3000, heading: 80, agl: 400, pitch: -10 },
  // the plan's terrain reference views: the coastal bluffs from the sea, Legon hill and Achimota from the south
  'jamestown-bluff': { x: 700, y: -8900, heading: 20, agl: 25, pitch: -2 },
  'osu-bluff': { x: 3900, y: -7400, heading: 10, agl: 25, pitch: -2 },
  'legon-hill': { x: 2800, y: 2300, heading: 20, agl: 25, pitch: 1 },
  achimota: { x: -600, y: 600, heading: 20, agl: 40, pitch: -3 },
  // the bluffs from ~120 m offshore, ~10 m up, and the coast from Jamestown to Osu from the air
  'jamestown-fort': { x: 760, y: -8770, heading: 15, agl: 12, pitch: 0 },
  'osu-castle': { x: 3990, y: -7210, heading: 15, agl: 12, pitch: 0 },
  'blackstar-bluff': { x: 2950, y: -7410, heading: 10, agl: 12, pitch: 0 },
  'la-bluff': { x: 6950, y: -6090, heading: 15, agl: 10, pitch: 0 },
  'coast-air': { x: 1200, y: -8500, heading: 60, agl: 120, pitch: -14 },
  'crest-beach': { x: 3000, y: -7262, heading: 0, agl: 2, pitch: 12 },
  'crest-top': { x: 4150, y: -6990, heading: 200, agl: 25, pitch: -25 },
  'jamestown-crest': { x: 860, y: -8600, heading: 330, agl: 30, pitch: -25 },
};

const args = process.argv.slice(2);
const variants = JSON.parse(args.find((a) => !a.startsWith('--')) ?? '{"base":{}}');
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const poses = opt('poses', 'cbd').split(',');
const url = opt('url', 'http://localhost:5173/');
const preset = opt('q', 'high');
const qset = opt('qset', '');
const tag = opt('tag', '');
const outDir = join(ROOT, 'test-results/variants');
await mkdir(outDir, { recursive: true });

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${url}?harness=1&q=${preset}${qset ? `&qset=${qset}` : ''}`);
  await waitForApp(page);
  for (const id of poses) {
    if (id.startsWith('bm:')) {
      const [, bm, view] = id.split(':');
      await page.evaluate(([b, v]) => window.__accra.goto(b, v), [bm, view ?? 'overview']);
    } else {
      const p = POSES[id];
      if (!p) throw new Error(`unknown pose ${id}`);
      await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    }
    await page.evaluate(() => window.__accra.idle(90000));
    for (const [name, v] of Object.entries(variants)) {
      await page.evaluate((o) => {
        const { night, ...t } = o;
        if (night !== undefined) window.__accra.setNight(night);
        window.__accra.setTerrain(t);
      }, v);
      await page.waitForTimeout(400);
      const file = join(outDir, `${id.replaceAll(':', '_')}-${name}${tag}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 85 });
      console.log(file.replace(ROOT, ''));
    }
  }
} finally {
  await browser.close();
}
