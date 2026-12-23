// The beaches' hand-built bars walked in the game itself, by the player's character: along the ways tools/look/beachcheck.py found
// over the colliders (from the open ground in, to the counter, behind it, the kitchen, up the stair, the balcony, the upper
// room). Tells his feet's height against the one beach-bars.json gives at each. Nothing is saved.
//   uv run --no-project --with numpy python tools/look/beachcheck.py --walks=<walks.json>
//   node tools/look/beachwalk.mjs <walks.json> [--only=labadi-beach-bar,laboma-moonrise] [--q=high] [--shot=<dir>] [--empty=0: with the stands, tables and people in] [--base=http://127.0.0.1:5391/]
import { readFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5391/'), q = opt('q', 'high'), shot = opt('shot', ''), only = opt('only', '').split(',').filter(Boolean);
const geo = (x, y) => [5.61 + y / 110600, -0.22 + x / (111320 * Math.cos((5.61 * Math.PI) / 180))];
// (a point every 0.9 m of the way, and each stage's own end with its name)
const walks = Object.fromEntries(Object.entries(JSON.parse(readFileSync(process.argv[2]))).filter(([k]) => !only.length || only.includes(k))
  .map(([k, w]) => [k, w.flatMap(([name, p]) => p.flatMap((v, i) => (i === p.length - 1 ? [[...v, name]] : i % 6 === 0 ? [[...v, '']] : [])))]));
const browser = await launchGpuBrowser();
let bad = 0;
try {
  for (const [name, pts] of Object.entries(walks)) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.routeWebSocket(/.*/, () => {});
    await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
    // (this page only: he starts where the camera looks, at the bar's way in and its height, a deck's too, not on the road nearest to it; the bicycle the game stands
    // before him goes 40 m off)
    let moved = false;
    await page.route('**/game/graph/runtime.ts*', async (r) => {
      const res = await r.fetch(), was = await res.text(), now = was.replace('if (!this.g.road_near(', `at.x = ${pts[0][0]}; at.z = ${-pts[0][1]}; at.y = ${pts[0][2] + 0.15}; if (true || !this.g.road_near(`).replace(/(spawnVehicle\(model[^)]*\)[^{]*\{)/, '$1 at.x += 40;');
      moved = now !== was && now.includes('at.x += 40;');
      await r.fulfill({ response: res, body: now });
    });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    const [la, lo] = geo(...pts[0]), hd = ((Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) * 180) / Math.PI + 360) % 360;
    await page.goto(`${base}?harness=1&q=${q}&game=1&qset=sounds:0,engineVoices:0,sfxVoices:0,gameTraffic:0${opt('empty', '1') === '1' ? ',trade:0,hawkers:0,people:0' : ''}#@${la.toFixed(6)},${lo.toFixed(6)},3,${hd.toFixed(1)},-85`);
    await waitForApp(page);
    await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 300 });
    await page.evaluate(() => window.__accra.idle(60000));
    const r = await page.evaluate(async (pts) => {
      const { CHR_OFF, VEH_OFF, VEH_REC, VEH_CAP } = await import('/src/game/shared.ts'), g = window.__accra.game, k = g.input.keys, frame = () => new Promise((r) => requestAnimationFrame(r));
      const pos = () => { const s = g.snapshot; return [s[CHR_OFF] + s[1], -s[CHR_OFF + 2] + s[2], s[CHR_OFF + 1]]; };
      const out = [];
      for (const to of pts) {
        const t0 = performance.now(), log = []; let ok = false, n = 0;
        while (performance.now() - t0 < 9000) {
          const s = g.snapshot, qx = s[7], qy = s[8], qz = s[9], qw = s[10], v = [-2 * (qx * qz + qw * qy), -(1 - 2 * (qx * qx + qy * qy))], p = pos();
          const dx = to[0] - p[0], dy = to[1] - p[1];
          if (Math.hypot(dx, dy) < (to[3] ? 0.3 : 0.4)) { ok = true; break; }
          let d = Math.atan2(dx, dy) - Math.atan2(v[0], -v[1]); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          g.input.lookX += d * 0.2;
          // (the keys nearest the way to go, from where the camera looks: it turns after him in its own time)
          const o = Math.round(d / (Math.PI / 4));
          for (const [c, on] of [['KeyW', Math.abs(o) < 2], ['KeyS', Math.abs(o) > 2], ['KeyD', o > 0 && o < 4], ['KeyA', o < 0 && o > -4]]) on ? k.add(c) : k.delete(c);
          if (n++ % 40 === 0) log.push([...p, d].map((v) => +v.toFixed(2)).concat([...k].map((c) => c[3]).join('')));
          await frame();
        }
        if (!ok) window.__walk = { to, n, log: log.slice(0, 6).concat(log.slice(-4)), vehicles: Array.from({ length: VEH_CAP }, (_, i) => VEH_OFF + i * VEH_REC).filter((o) => g.snapshot[o + 8]).map((o) => [g.snapshot[o] + g.snapshot[1], -g.snapshot[o + 2] + g.snapshot[2], g.snapshot[o + 1]].map((v) => +v.toFixed(2))),
          street: g.snapshot[43] };
        if (to[3] || !ok) { for (let k2 = 0; to[3] && k2 < 20; k2++) { for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) k.delete(c); await frame(); } out.push([ok, ...pos(), to[2], to[3]]); }
        if (!ok) break;
      }
      k.delete('KeyW');
      return out;
    }, pts);
    if (!moved) console.log('  (he started on the road: the start was not moved)');
    const last = r.at(-1), good = last[0] && r.every((p) => Math.abs(p[3] - p[4]) < (p[5] === 'way in' ? 0.5 : 0.1));
    if (!good) bad++;
    console.log(`${good ? 'ok  ' : 'STOP'} ${name} (${q}): ${r.map((p) => `${p[5] || 'on the way'} ${(p[3] - p[4] >= 0 ? '+' : '')}${(p[3] - p[4]).toFixed(2)}`).join(', ')}`);
    if (!last[0]) console.log(`   stopped at ${last.slice(1, 4).map((v) => v.toFixed(2)).join(', ')}, of ${pts.length} points; ${JSON.stringify(await page.evaluate(() => window.__walk))}`);
    if (shot) await page.screenshot({ path: `${shot}/walk-${name}.jpg`, type: 'jpeg', quality: 88 });
    await page.close();
  }
} finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
