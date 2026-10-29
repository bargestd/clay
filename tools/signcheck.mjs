// A car into a junction's direction board in the page (`?game=1`, High: the signs' renderer's own signs, which stand in
// the game's collision since 29 Oct 2026; before, cars went through their posts): the page's first load lists the
// signs (src/render/signs/signs.ts solid) and picks the board nearest --near (east, north) of --shape (5 two rows, 6
// three, 7 an overhead board's mast); the second starts the game on its approach, 70 m back the way its face looks, puts
// the player in a car (the dev key 1) and drives at the board's post at --kmh. It tells whether the board came loose
// (the worker's propBroken event: its type 41 and shape), the car's speed and heading before and 1.5 s after, and
// whether the renderer still draws a sign where it stood; screenshots before and after into --shots.
//   node tools/signcheck.mjs [--url=http://localhost:5199/] [--near=3000,-6500] [--shape=5] [--kmh=50] [--shots=dir]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5199/');
const near = opt('near', '3000,-6500').split(',').map(Number);
const shape = +opt('shape', '5');
const kmh = +opt('kmh', '50');
const shots = opt('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
const geo = (x, y) => [5.61 + y / 110600, -0.22 + x / (111320 * Math.cos((5.61 * Math.PI) / 180))];

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const events = [];
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (t.startsWith('[game] propBroken') || t.startsWith('[game] vehicleHit')) events.push(t);
    else if (m.type() === 'error') console.log('  console:', t);
  });
  // the signs, from a first load near the place asked
  const [la, lo] = geo(near[0], near[1]);
  await page.goto(`${url}?harness=1&q=high#@${la.toFixed(6)},${lo.toFixed(6)},200,0,-60`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.signs?.version > 0, null, { timeout: 120000, polling: 500 });
  const all = await page.evaluate(() => Array.from(window.__accra.signs.solid()));
  let best = null;
  for (let o = 0; o + 5 < all.length; o += 6) {
    if (all[o + 4] !== shape) continue;
    const d = Math.hypot(all[o] - near[0], all[o + 1] - near[1]);
    if (!best || d < best.d) best = { d, x: all[o], y: all[o + 1], hd: all[o + 3] };
  }
  if (!best) throw new Error(`no sign of shape ${shape}`);
  console.log(`the board: (${best.x.toFixed(1)}, ${best.y.toFixed(1)}), facing ${((best.hd * 180) / Math.PI).toFixed(0)} deg, ${best.d.toFixed(0)} m from --near; ${all.length / 6} signs of their own lists`);
  // its face looks at the traffic coming: the approach is that way from it
  const fx = Math.sin(best.hd), fy = Math.cos(best.hd);
  const ax = best.x + fx * 70, ay = best.y + fy * 70;
  const [la2, lo2] = geo(ax, ay - 20);
  await page.goto('about:blank');
  await page.goto(`${url}?harness=1&q=high&game=1&gamelog=1&qset=gameTraffic:0#@${la2.toFixed(6)},${lo2.toFixed(6)},25,${(((best.hd * 180) / Math.PI) + 180).toFixed(1)},-40`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__accra.game.press(1024));
  await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
  await page.waitForTimeout(2000);
  if (shots) await page.screenshot({ path: `${shots}/sign-before.png` });
  const r = await page.evaluate(async ([bx, by, hd, kmh]) => {
    const g = window.__accra.game, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now() / 1000;
    const k = g.input.keys, s = () => g.snapshot;
    const me = () => { const c = s(); const qx = c[67], qy = c[68], qz = c[69], qw = c[70];
      return { x: c[64] + c[1], z: c[66] - c[2], fx: 1 - 2 * (qy * qy + qz * qz), fz: 2 * (qx * qz - qw * qy), v: c[12] }; };
    // (at the post nearer the car: the board's posts 1.36 m each side of its middle, along its width)
    const wx = Math.cos(hd), wy = -Math.sin(hd), m0 = me();
    const posts = [[bx + wx * 1.36, by + wy * 1.36], [bx - wx * 1.36, by - wy * 1.36]];
    const post = posts.sort((a, b) => Math.hypot(a[0] - m0.x, -a[1] - m0.z) - Math.hypot(b[0] - m0.x, -b[1] - m0.z))[0];
    const tx = post[0], tz = -post[1];
    const heading = (m) => (Math.atan2(m.fx, -m.fz) * 180) / Math.PI;
    let before = null, after = null, hitAt = 0;
    const t0 = now();
    while (now() - t0 < 25) {
      const m = me(), dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz) || 1, cross = (m.fx * dz - m.fz * dx) / d;
      const go = !hitAt;
      for (const [c, on] of [['KeyW', go && m.v * 3.6 < kmh], ['KeyA', go && cross < -0.02], ['KeyD', go && cross > 0.02], ['KeyS', false]]) on ? k.add(c) : k.delete(c);
      if (!hitAt && d < 6) { before = { kmh: m.v * 3.6, hd: heading(m), d }; }
      if (!hitAt && before && d > 8 && (m.fx * dx + m.fz * dz) < 0) hitAt = now();
      if (hitAt && now() - hitAt > 1.5) { after = { kmh: m.v * 3.6, hd: heading(m) }; break; }
      await frame();
    }
    for (const c of ['KeyW', 'KeyA', 'KeyD']) k.delete(c);
    // (still drawn? the renderer's near and far instances within a metre of where the board stood)
    return { before, after, post };
  }, [best.x, best.y, best.hd, kmh]);
  await page.waitForTimeout(500);
  if (shots) {
    await page.screenshot({ path: `${shots}/sign-after.png` });
    // (and where it stood, from the editor's camera 12 m off its face, 3 m up: the board down, its posts gone)
    await page.evaluate(([x, y, hd]) => { const A = window.__accra; A.game.setView('editor');
      A.look(x + Math.sin(hd) * 12, y + Math.cos(hd) * 12, 3, ((hd * 180) / Math.PI + 180) % 360, -12); }, [best.x, best.y, best.hd]);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${shots}/sign-where.png` });
  }
  const broke = events.filter((e) => e.startsWith('[game] propBroken'));
  console.log(`at its post (${r.post.map((v) => v.toFixed(1))}): ${r.before ? `${r.before.kmh.toFixed(0)} km/h heading ${r.before.hd.toFixed(1)}` : 'never reached'}`
    + ` -> 1.5 s after passing it ${r.after ? `${r.after.kmh.toFixed(0)} km/h heading ${r.after.hd.toFixed(1)}` : 'not passed'}`);
  console.log(`events: ${broke.length ? broke.join('; ') : 'nothing knocked loose'}; hits ${events.length - broke.length}`);
} finally {
  await browser.close();
}
