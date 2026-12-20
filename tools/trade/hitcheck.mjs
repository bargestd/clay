// A car into the city's own stands in the game (`game=1`), one page a stand: the nearest of each --kinds to --near, driven at from
// its front at --kmh. Tells whether it came loose (the worker's propBroken), the car's speed before and after, whether the stand
// is still drawn and still solid; pictures before, at the blow and after. Nothing is saved.
//   node tools/trade/hitcheck.mjs <outdir> [--near=4418,-2331] [--kinds=fruit,moca-counter] [--kmh=40] [--back=50] [--tries=4] [--q=high] [--base=http://127.0.0.1:5391]
import { mkdirSync, readFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const out = process.argv[2], opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5391'), near = opt('near', '4418,-2331').split(',').map(Number), kmh = +opt('kmh', 40), back = +opt('back', 50), q = opt('q', 'high');
const ids = JSON.parse(readFileSync(new URL('../../src/render/tradeKinds.json', import.meta.url))).kinds.map((k) => k.id);
mkdirSync(out, { recursive: true });
const geo = (x, y) => [5.61 + y / 110600, -0.22 + x / (111320 * Math.cos((5.61 * Math.PI) / 180))];
const quiet = 'sounds:0,engineVoices:0,sfxVoices:0';
const browser = await launchGpuBrowser();
let bad = 0;
async function open(url, log) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => { console.log('  page error:', e.message); bad++; });
  page.on('console', (m) => log?.(m.text()));
  await page.goto(url);
  await waitForApp(page);
  return page;
}
try {
  const first = await open(`${base}/?harness=1&q=${q}&qset=${quiet}`);
  await first.waitForFunction(() => window.__accra.trade?.total > 2, null, { timeout: 120000 });
  await first.evaluate(([x, y]) => window.__accra.look(x, y, 30, 0, -30), near);
  await first.evaluate(() => window.__accra.idle(60000));
  const rows = await first.evaluate(([x, y]) => Array.from(window.__accra.trade.core.near(x, y, 250, 4000, 12)), near);
  await first.close();
  for (const kind of opt('kinds', 'fruit,moca-counter').split(',')) {
    // (the car starts where the camera looks, some 23 m nearer than --back: the nearest with no other stand in that run-up, and
    // the next one when a wall or a shed kept the car from it)
    const all = []; for (let i = 0; i < rows.length; i += 8) all.push({ kind: ids[rows[i]], d: Math.hypot(rows[i + 1] - near[0], rows[i + 2] - near[1]), x: rows[i + 1], y: rows[i + 2], sn: rows[i + 4], cs: rows[i + 5] });
    const free = (b) => !all.some((o) => { const dx = o.x - b.x, dy = o.y - b.y, along = dx * b.sn + dy * b.cs, side = Math.abs(dx * b.cs - dy * b.sn); return along > 1.5 && along < back - 12 && side < 3.5; });
    const run = all.filter((b) => b.kind === kind).sort((a, b) => a.d - b.d), clear = run.filter(free).slice(0, +opt('tries', 4));
    if (!clear.length) { console.log(`${kind}: ${run.length} within 250 m, none with a clear run-up`); continue; }
    for (const best of clear) {
    const broke = [], hd = (Math.atan2(-best.sn, -best.cs) * 180) / Math.PI;
    const [la, lo] = geo(best.x + best.sn * back, best.y + best.cs * back);
    const page = await open(`${base}/?harness=1&q=${q}&game=1&gamelog=1&qset=${quiet},gameTraffic:0#@${la.toFixed(6)},${lo.toFixed(6)},3,${((hd + 360) % 360).toFixed(1)},-10`, (t) => { if (t.startsWith('[game] propBroken')) broke.push(t); });
    await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 300 });
    await page.evaluate(() => window.__accra.idle(60000));
    await page.evaluate(() => window.__accra.game.press(1024));
    await page.waitForFunction(() => window.__accra.game.snapshot[3] === 2, null, { timeout: 20000, polling: 200 });
    await page.screenshot({ path: `${out}/${kind}-before.jpg`, type: 'jpeg', quality: 88 });
    const r = await page.evaluate(async ([bx, by, kmh]) => {
      const g = window.__accra.game, k = g.input.keys, frame = () => new Promise((r) => requestAnimationFrame(r)), now = () => performance.now() / 1000;
      // (the player's own vehicle: its record's flag 4, src/game/shared.ts; the first record is any other car of the street's)
      const me = () => { const c = g.snapshot; let o = 64; for (let i = 0; i < c[15]; i++) if (c[64 + i * 32 + 8] & 4) { o = 64 + i * 32; break; } const qx = c[o + 3], qy = c[o + 4], qz = c[o + 5], qw = c[o + 6]; return { x: c[o] + c[1], z: c[o + 2] - c[2], fx: 1 - 2 * (qy * qy + qz * qz), fz: 2 * (qx * qz - qw * qy), v: c[12] }; };
      const t0 = now(), m0 = me(); let v0 = 0, closest = Infinity, done = 0, after = null;
      while (now() - t0 < 25) {
        const m = me(), dx = bx - m.x, dz = -by - m.z, d = Math.hypot(dx, dz) || 1, cross = (m.fx * dz - m.fz * dx) / d;
        closest = Math.min(closest, d);
        if (!done && d > 4) v0 = m.v * 3.6;
        for (const [c, on] of [['KeyW', !done && m.v * 3.6 < kmh], ['KeyA', !done && cross < -0.02], ['KeyD', !done && cross > 0.02]]) on ? k.add(c) : k.delete(c);
        if (!done && d < 2.6) done = now();
        if (done && now() - done > 1.5) { after = m.v * 3.6; break; }
        await frame();
      }
      for (const c of ['KeyW', 'KeyA', 'KeyD']) k.delete(c);
      return { start: Math.hypot(bx - m0.x, -by - m0.z), v0, closest, after };
    }, [best.x, best.y, kmh]);
    await page.screenshot({ path: `${out}/${kind}-after.jpg`, type: 'jpeg', quality: 88 });
    const left = await page.evaluate(async ([x, y, hd]) => { const A = window.__accra; A.game.setView('editor'); const a = (hd + 35) * Math.PI / 180; A.look(x - Math.sin(a) * 9, y - Math.cos(a) * 9, 3, (hd + 395) % 360, -14); await A.idle(30000);
      const n = A.trade.core.near(x, y, 250, 4000, 12); let still = false; for (let i = 0; i < n.length; i += 8) if (Math.hypot(n[i + 1] - x, n[i + 2] - y) < 0.05) still = true;
      return { still, solids: A.trade.citySolid(x - 2, y - 2, x + 2, y + 2)?.length ?? 0 }; }, [best.x, best.y, hd]);
    await page.screenshot({ path: `${out}/${kind}-where.jpg`, type: 'jpeg', quality: 88 });
    console.log(`${kind} at (${best.x.toFixed(1)}, ${best.y.toFixed(1)}): from ${r.start.toFixed(0)} m, ${r.v0.toFixed(0)} km/h before, ${r.after === null ? 'never reached' : `${r.after.toFixed(0)} km/h 1.5 s after`}, closest ${r.closest.toFixed(1)} m; loose: ${broke.join('; ') || 'nothing'}; still drawn ${left.still}, solid numbers left ${left.solids}`);
    await page.close();
    if (r.after !== null) break;
    }
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
