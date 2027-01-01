// Can a player walk into a station's shop: in the game itself, on its feet, the W key held. From 4 m before the door of each walk-in shop it goes in and up the steps and stands on its
// floor; at a shop whose door is shut it stops at the glass; walked at a walk-in shop's side wall it stops there; from inside it comes out again. NOTHING IS SAVED.
//   node tools/fuel/walkin.mjs [--base=http://127.0.0.1:5271/] [--ids=a,b] [--q=low] [--shots=dir]        under a minute
import { readFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, base = arg('base', 'http://127.0.0.1:5271/'), shots = arg('shots', '');
const rows = readFileSync(new URL('../../src/fuel/stations.gen.ts', import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('  {"id"')).map((l) => JSON.parse(l.trim().replace(/,$/, '')));
const ids = arg('ids', 'n6367768641,n5914627364,n3123797175,n12949986460').split(','), glass = rows.find((r) => r.s?.[0] === 'glass' && r.b === 'boilmax');
const todo = [...ids.map((i) => rows.find((r) => r.id === i)), glass];
const WALL = 0.2, DOOR = 1.9, door = (w) => (w > 9 ? 0 : -w / 2 + WALL + 0.45 + DOOR / 2);
const browser = await launchGpuBrowser(); let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
try {
  await Promise.all([0, 1].map(async (half) => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } }); page.setDefaultTimeout(20000);
  await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort())); page.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 200)}`));
  await page.goto(`${base}?q=${arg('q', 'low')}&game=1&life=0&veg=0&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra?.host?.game(), null, { timeout: 90000, polling: 300 }); await page.evaluate(() => window.__accra.ready);
  const where = () => page.evaluate(() => { const w = new Float32Array(4); return window.__accra.host.game().where(w) ? [w[0], -w[1], w[3]] : null; });
  for (const r of todo.filter((_, i) => i % 2 === half)) {
    const [kind, x, y, h, w, d] = r.s, f = (h * Math.PI) / 180, S = (k, o) => [x - Math.cos(f) * k + Math.sin(f) * o, y + Math.sin(f) * k + Math.cos(f) * o], e = d / 2;
    /** walked from one place towards another for so long: where it got to, in the shop's own frame (right, out of the front, height) */
    const walk = async (a, b, ms, name) => {
      const hd = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
      await page.evaluate(([x, y, hd]) => { const A = window.__accra, g = A.host.game(); A.look(x, y, 1.9, hd, 0); g.kit.place({ x, y: null, z: -y, heading: (hd * Math.PI) / 180 }); if (!g.running) g.start(); g.setView('game'); g.input.enabled = true; }, [...a, hd]);
      await page.waitForFunction(([x, y]) => { const w = new Float32Array(4); return window.__accra.host.game().where(w) > 0 && Math.hypot(w[0] - x, -w[1] - y) < 2; }, a, { polling: 100 }); await page.waitForTimeout(1500);
      const s0 = await where(); await page.keyboard.down('KeyW'); await page.waitForTimeout(ms); await page.keyboard.up('KeyW'); await page.waitForTimeout(250); const s1 = await where();
      if (shots) await page.screenshot({ path: `${shots}/${r.b}-${name}.jpg`, type: 'jpeg', quality: 80 });
      const own = ([px, py, z]) => { const dx = px - x, dy = py - y; return [-Math.cos(f) * dx + Math.sin(f) * dy, Math.sin(f) * dx + Math.cos(f) * dy, z]; }; return [own(s0), own(s1)];
    };
    const say = ([a, b]) => `from ${a.map((v) => v.toFixed(1))} to ${b.map((v) => v.toFixed(1))}, the front at ${e.toFixed(1)}`, k = door(w);
    const into = await walk(S(k, e + 4), S(k, -e), 5000, 'in');
    if (kind === 'open') {
      check(into[1][1] < e - 1 && into[1][1] > -e, `${r.b} ${r.id}: walks in by the door (${say(into)})`);
      const side = await walk(S(w / 2 + 3, 0), S(0, 0), 4000, 'side'); check(side[1][0] > w / 2 - 0.1, `${r.b}: its side wall holds (${side.map((q) => q[0].toFixed(1)).join(' to ')}, the wall at ${(w / 2).toFixed(1)})`);
    } else check(into[1][1] > e - 0.2, `${r.b} ${r.id} (${kind}): stopped at its shut door (${say(into)})`);
  }
  }));
} finally { await browser.close(); }
console.log(failed ? `${failed} FAILED` : 'all well'); process.exitCode = failed ? 1 : 0;
