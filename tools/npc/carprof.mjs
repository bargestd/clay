// What a traffic car model costs where it is seen most: each variant loads the game with ?car=<id> (every vehicle of
// that car's role is that car: src/npc/assets.ts), finds the vehicle of that role with the most others within 14 m (a
// queue, a full kerb), stands the camera 9 m from it looking at it, and times 240 uncapped frames, with the triangles
// and draws the frame had. Variants in turn, rounds of them, so the machine's drift falls on all alike.
//   node tools/npc/carprof.mjs --cars=car-hyundai-accent,2016-honda-civic-lx-sedan [--rounds=2] [--q=high] [--at=kerb]
import { readFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5183/';
const cars = (args.cars ?? '').split(',').filter(Boolean);
const rounds = Number(args.rounds ?? 2);
const poses = JSON.parse(await readFile(join(ROOT, 'tools/npc/poses.json'), 'utf8'));
const at = poses.find((p) => p.id === (args.at ?? 'kerb'));
const KINDS = ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus', 'moto'];
const meta = await (await fetch(new URL('data/v1/npc/vehicles.json', base))).json();
const conv = meta.models.filter((x) => x.role && x.role !== x.name && KINDS.includes(x.role)).slice(0, 24);
const SLOTS = [...KINDS.map((k) => ({ name: k, role: KINDS.indexOf(k) })), ...conv.map((x) => ({ name: x.name, role: KINDS.indexOf(x.role) }))];
const load = () => execSync('uptime').toString().trim().replace(/.*load averages?: /, '');

console.log(`load before: ${load()}`);
const browser = await launchGpuBrowser({ uncapped: true });
try {
  for (let r = 0; r < rounds; r++) {
    for (const car of cars) {
      const slot = SLOTS.findIndex((s) => s.name === car);
      if (slot < 0) throw new Error(`no model ${car}`);
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      page.on('pageerror', (e) => console.log('  page error:', e.message));
      await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}&car=${car}`);
      await waitForApp(page);
      await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [at.x, at.y, at.agl, at.heading, at.pitch]);
      await page.evaluate(() => window.__accra.idle(120000));
      await page.waitForFunction(() => { const l = window.__accra.stats().life; return l && l.loadMs > 0; }, null, { timeout: 120000, polling: 250 });
      await page.waitForTimeout(8000);
      // the vehicle of that model with the most of its kind near it
      const who = await page.evaluate((m) => {
        const f = window.__accra.life.u.uLife.value.image.data;
        const start = f[10], n = f[11], ox = f[2], oy = f[3];
        const all = [];
        for (let i = 0; i < n; i++) {
          const k = (start + i * 3) * 4;
          all.push({ e: f[k + 4] + ox, n: oy - f[k + 6], z: f[k + 5], h: f[k + 7], kd: Math.floor(f[k + 9] / 8) });
        }
        const mine = all.filter((a) => a.kd === m);
        for (const a of mine) a.near = mine.reduce((s, b) => s + (Math.hypot(a.e - b.e, a.n - b.n) < 14 ? 1 : 0), 0);
        mine.sort((a, b) => b.near - a.near);
        return mine[0] ?? null;
      }, slot);
      if (!who) { console.log(`${car}: none in view`); await page.close(); continue; }
      const side = 0.7;
      const ce = who.e + 9 * Math.sin(who.h + side), cn = who.n - 9 * Math.cos(who.h + side);
      const heading = (Math.atan2(who.e - ce, who.n - cn) * 180) / Math.PI;
      await page.evaluate(([x, y, h]) => window.__accra.look(x, y, 1.7, h, -6), [ce, cn, heading]);
      await page.waitForTimeout(2500);
      const res = await page.evaluate(async () => {
        const dt = [];
        let last = performance.now();
        await new Promise((ok) => {
          let k = 0;
          const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else ok(); };
          requestAnimationFrame(f);
        });
        dt.sort((a, b) => a - b);
        const s = window.__accra.stats();
        return { p50: dt[dt.length >> 1], p90: dt[Math.floor(dt.length * 0.9)], tris: s.tris, calls: s.calls };
      });
      console.log(`round ${r + 1}  ${car.padEnd(42)} p50 ${res.p50.toFixed(2)} ms  p90 ${res.p90.toFixed(2)} ms  ${(res.tris / 1e6).toFixed(2)} M tris  ${res.calls} draws  (${who.near} of it within 14 m)`);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`load after: ${load()}`);
