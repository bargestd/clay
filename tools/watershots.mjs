// Screenshots of the sea at fixed poses, against the running dev server, in a browser with WebGPU (the stock harness
// browser has none, so there the page would fall back to the GLSL ocean). One page session; per pose a shot of each
// variant: `ocean` (what the quality asks for) and, with --plane, the plane it replaced.
//   node tools/watershots.mjs                                    -> test-results/water/<pose>-ocean.jpg
//   node tools/watershots.mjs --poses=beach,coast --plane --night --q=ultra --tag=-u
//   node tools/watershots.mjs --qset=ocean:1                     (the GLSL ocean)   --extra=sky=0 (the M0 sky)
//   node tools/watershots.mjs --params='{"cloudCover":0.45}'     (gpuocean parameters, see src/render/gpuocean/host.ts)
//   node tools/watershots.mjs --poses=lagoon,weija --eval='__accra.gpuSea.inland.looks.pin = "lake"'
//     (--eval: run in the page once the sea and the inland water are there; ...inland.on = false for the sea alone)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, waitForApp } from './lib.mjs';

/** local x, y (m), height above the ground (or the sea), heading (deg from north), pitch (deg) */
export const POSES = {
  beach: { x: 3000, y: -7262, agl: 2, heading: 180, pitch: -4 },            // standing on the beach below Black Star Square
  shore: { x: 3000, y: -7290, agl: 12, heading: 120, pitch: -14 },          // low over the shallows, along the shore
  surf: { x: 3000, y: -7320, agl: 6, heading: 100, pitch: -8 },
  sea: { x: 3000, y: -7700, agl: 25, heading: 215, pitch: -12 },            // open water towards the sun
  fort: { x: 760, y: -8770, agl: 12, heading: 15, pitch: 0 },               // Jamestown from the water
  coast: { x: 1200, y: -8500, agl: 120, heading: 60, pitch: -14 },          // Jamestown to Osu
  korle: { x: -300, y: -8500, agl: 350, heading: 200, pitch: -25 },         // over Korle Gonno, out to sea
  labadi: { x: 8974, y: -5900, agl: 500, heading: 330, pitch: -35 },        // La from the sea
  shore300: { x: 3000, y: -7350, agl: 300, heading: 75, pitch: -42 },        // the beach from 300 m, obliquely
  shore150: { x: 3000, y: -7350, agl: 150, heading: 75, pitch: -38 },
  high: { x: 2500, y: -9500, agl: 1500, heading: 25, pitch: -20 },          // the city's coast from 1500 m
  west: { x: -17500, y: -6500, agl: 400, heading: 200, pitch: -12 },        // the ring's coast (no coast field there)
  city: { x: 1452, y: -7145, agl: 150, heading: 0, pitch: -18 },            // no sea in view
  // inland water
  lagoon: { x: 200, y: -7600, agl: 250, heading: 200, pitch: -25 },         // Korle Lagoon and its mouth
  lagoonlow: { x: 60, y: -7950, agl: 12, heading: 200, pitch: -8 },         // low over Korle Lagoon
  odaw: { x: -400, y: -7350, agl: 120, heading: 350, pitch: -28 },          // the Odaw channel above the lagoon
  weija: { x: -11000, y: -6000, agl: 200, heading: 300, pitch: -6 },        // Weija reservoir from the dam side
  weijahigh: { x: -12500, y: -6000, agl: 900, heading: 310, pitch: -28 },
  weijalow: { x: -14500, y: -3600, agl: 6, heading: 300, pitch: -4 },       // on the reservoir
  densu: { x: -10050, y: -6400, agl: 150, heading: 335, pitch: -25 },       // the Densu below the dam
  saltponds: { x: -6200, y: -8600, agl: 450, heading: 300, pitch: -28 },    // the Densu delta: salt ponds and lagoon
};

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5178/');
const poses = opt('poses', Object.keys(POSES).join(',')).split(',');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const qset = opt('qset', ''), extra = opt('extra', ''), tag = opt('tag', '');
const params = JSON.parse(opt('params', '{}'));
const outDir = join(ROOT, 'test-results/water');
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true, channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${url}?harness=1&q=${opt('q', 'high')}${qset ? `&qset=${qset}` : ''}${extra ? `&${extra}` : ''}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.gpuSea || window.__accra.water, null, { timeout: 30000 }).catch(() => {});
  console.log('sea:', await page.evaluate(() => (window.__accra.gpuSea ? 'gpuocean (WebGPU)' : window.__accra.water ? 'GLSL ocean'
    : `the plane${window.__accra.seaNote ? ` (${window.__accra.seaNote})` : ''}`)));
  // (the inland water follows the ground classes, which come in after the city is flyable)
  await page.waitForFunction(() => !window.__accra.gpuSea || window.__accra.gpuSea.inland, null, { timeout: 30000 }).catch(() => console.log('  no inland water'));
  await page.evaluate((p) => { if (window.__accra.gpuSea) Object.assign(window.__accra.gpuSea.ocean.params, p); }, params);
  if (opt('eval', '')) await page.evaluate(opt('eval', ''));
  if (args.includes('--night')) await page.evaluate(() => window.__accra.setNight(true));
  for (const id of poses) {
    const p = POSES[id];
    if (!p) throw new Error(`unknown pose ${id}`);
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    for (const v of args.includes('--plane') ? ['ocean', 'plane'] : ['ocean']) {
      await page.evaluate((on) => window.__accra.setTerrain({ ocean: on }), v === 'ocean');
      await page.waitForTimeout(v === 'ocean' ? 2500 : 500);        // (the foam and the swash take a moment to build up)
      const file = join(outDir, `${id}-${v}${tag}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      console.log(file.replace(ROOT, ''));
    }
    await page.evaluate(() => window.__accra.setTerrain({ ocean: true }));
  }
} finally {
  await browser.close();
}
