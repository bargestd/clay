// What a placed light does today, in the game at night (docs/research/placeable-lights): records laid in as moving lights
// (__accra.lightsDebug), nothing saved. A row over the open ground of Black Star Square (bulb, "tube", flood, "neon"), then
// one lamp on the far side of the nearest walls found from a street. Against a dev server.
//   node tools/lights/today.mjs [--base=http://127.0.0.1:5173/] [--q=high] [--out=<folder>]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const out = args.out ?? join(ROOT, 'docs/research/placeable-lights/page/img');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${args.base ?? 'http://127.0.0.1:5173/'}?harness=1&q=${args.q ?? 'high'}&night=1&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  const shot = async (id, v, lamps) => {
    await page.evaluate(([v, lamps]) => {
      const a = window.__accra; a.look(...v);
      // [east, north, up over the ground, range, cd, [r,g,b], radius, dir (east, north, up) | null, inner, outer]
      const c = (d) => Math.cos((d * Math.PI) / 180);
      a.lightsDebug({ lamps: lamps && lamps.flatMap(([x, y, h, range, cd, rgb, rad, d, i, o]) => [x, a.groundAt(x, y) + h, -y, range, ...(d ? [d[0], d[2], -d[1]] : [0, 0, 0]), d ? c(o) : -2, ...rgb.map((k) => k * cd), d ? c(i) : 1, rad, 0, 0, 0, 0, 0, 0, 0]) });
    }, [v, lamps]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, `${id}.jpg`), type: 'jpeg', quality: 86 });
    console.log(id);
  };
  const W = [1.1, 0.98, 0.72], C = [0.95, 1, 1.1], P = [2.9, 0.35, 0.9];
  const X = 2985, Y = -6880, row = [
    [X, Y, 2.2, 12, 150, W, 0.06, null], [X + 8, Y, 2.2, 10, 250, C, 0.3, null],
    [X + 16, Y, 4, 45, 12000, C, 0.25, [0, 0.82, -0.57], 20, 40], [X + 24, Y, 2.2, 5, 60, P, 0.3, null]];
  if (!args.leak) await shot('today-kinds', [X + 12, Y - 14, 3.2, 0, -8], row);
  // a block's wall (north of Ring Road Central), and the same lamp put behind it, at the height of a bulb in a room: the
  // light should stay behind the wall. `pick` takes pixels
  const v = [2999.6, -4201, 1.7, 270, 0];
  await shot('leak-off', v, null);
  const w = await page.evaluate(() => { const a = window.__accra, r = []; for (let i = -9; i <= 9; i++) { const p = a.pick(640 + i * 64, 400); r.push(p && [+(i / 10).toFixed(1), +p.x.toFixed(1), +p.y.toFixed(1), +(p.h - p.ground).toFixed(1)]); } return r; });
  console.log(JSON.stringify(w));
  // (at several depths past what the middle of the view hits, on the ray: the shot kept is the one whose lamp is behind)
  const hit = w[9], dx = hit[1] - v[0], dy = hit[2] - v[1], l = Math.hypot(dx, dy);
  for (const past of (args.past ?? '3,5,7').split(',').map(Number)) {
    const t = l + past;
    await shot(`leak-on-${past}`, v, [[v[0] + (dx / l) * t, v[1] + (dy / l) * t, 1.8, 14, 400, W, 0.06, null]]);
  }
} finally { await browser.close(); }
