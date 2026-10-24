// Look-dev of the bus shelters (src/render/shelters.ts): a row of five put up on Black Star Square, facing south (their
// paints as their places choose them), photographed as Kobina's three photographs were taken (from in front and to the
// right of the large side, low), from the left, the ends, behind, under the roof, and from far off (the far level);
// then shelters of the city from the pavement. Runs against a dev server; nothing is saved but the pictures.
//   node tools/shelters/sheltershots.mjs [--base=http://127.0.0.1:5193/] [--out=<dir>] [--q=high] [--only=a,b] [--night]
import { mkdir, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = args.out ? (isAbsolute(args.out) ? args.out : join(ROOT, args.out)) : join(ROOT, 'docs/screens/shelters');
await mkdir(out, { recursive: true });
const X0 = 2985, Y0 = -6880, GAP = 7;
/** a camera at (x, y) looking at (tx, ty, tz) */
const aim = (id, x, y, h, tx, ty, tz, fov) => ({ id, x, y, h, hd: (Math.atan2(tx - x, ty - y) * 180) / Math.PI, tx, ty, tz, fov });
const S = X0 + 2 * GAP;              // the middle one of the row (facing south: its large side is east of it, x + 1.9)
const views = [
  aim('photo1', S + 2.6, Y0 - 3.3, 1.5, S - 0.8, Y0 + 0.3, 1.5),       // as the first photograph: in front of the large side, low
  aim('photo3', S + 2.9, Y0 - 4.8, 1.6, S - 0.2, Y0, 1.4),             // as the third: a step further out
  aim('front', S + 0.4, Y0 - 6.5, 1.6, S, Y0, 1.3),
  aim('front-left', S - 4.2, Y0 - 4.6, 1.6, S, Y0, 1.3),
  aim('small-side', X0 - 5.2, Y0 - 1.2, 1.6, X0, Y0 - 0.1, 1.3),       // the row's west end: a small side
  aim('large-side', X0 + 4 * GAP + 5.2, Y0 - 1.4, 1.6, X0 + 4 * GAP, Y0 - 0.1, 1.3),
  aim('behind', S - 2.5, Y0 + 5.5, 1.6, S, Y0, 1.3),
  aim('under', S + 1.2, Y0 - 1.9, 1.3, S - 0.6, Y0 + 0.3, 2.4),
  aim('row', X0 - 6, Y0 - 9, 1.7, S, Y0, 1.3),
  aim('far', S + 120, Y0 - 160, 1.7, S, Y0, 1.3, 4),                   // 200 m off, zoomed: the far level
];
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  const tris = await page.evaluate(([x0, y0, gap]) => {
    const a = window.__accra, rec = [];
    // (a chunk of their own, not the editor's placed lamps' -1: type, x, y, z, heading, variant as the street furniture is; heading pi: they face south)
    for (let k = 0; k < 5; k++) rec.push(11, x0 + k * gap, y0, a.groundAt(x0 + k * gap, y0), Math.PI, 0);
    a.shelters.set(-7777, new Float32Array(rec));
    return a.shelters.triangles;
  }, [X0, Y0, GAP]);
  console.log('triangles a shelter, near / far:', tris.map((t) => t.toFixed(0)).join(' / '));
  const only = args.only ? args.only.split(',') : null;
  const shoot = async (v) => {
    await page.evaluate(([fov]) => window.__accra.setFov(fov), [v.fov ?? null]);
    const dist = Math.hypot(v.tx - v.x, v.ty - v.y), ground = await page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [v.x, v.y]);
    const p = (Math.atan2(v.tz - v.h, dist) * 180) / Math.PI;
    await page.evaluate(([x, y, h, hd, p]) => window.__accra.look(x, y, h, hd, p), [v.x, v.y, v.h, v.hd, p]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, `${v.id}${args.night ? '-night' : ''}.jpg`), type: 'jpeg', quality: 90 });
    console.log(v.id, 'near/far', await page.evaluate(() => window.__accra.shelters.shown.join('/')), `ground ${ground.toFixed(1)}`);
  };
  for (const v of views) if (!only || only.includes(v.id)) await shoot(v);
  // the city's: a few from the pavement in front of them (scratch list of x, y, heading in degrees: --city=<json>)
  if (args.city) {
    const list = JSON.parse(await readFile(args.city, 'utf8')).slice(0, Number(args.n ?? 4));
    await page.evaluate(() => window.__accra.shelters.set(-7777, null));
    for (const [k, [x, y, hdeg]] of list.entries()) {
      const h = (hdeg * Math.PI) / 180, fx = Math.sin(h), fy = Math.cos(h);
      // in front (towards the road) and to its right, looking back at it
      await shoot(aim(`city${k}`, x + fx * 6 - fy * 4, y + fy * 6 + fx * 4, 1.6, x, y, 1.3));
    }
  }
} finally {
  await browser.close();
}
