// The workshops in the city itself, on the look server's page, by the game's own part (src/main.ts `services`). Nothing but GET leaves the page.
//   node tools/services/city.mjs <out folder> [--base=http://127.0.0.1:5271] [--shops=id,id|all] [--views=all|two] [--q=high] [--night]
import { writeFileSync, mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = process.argv[2], base = arg('base', 'http://127.0.0.1:5271'), q = arg('q', 'high'), night = process.argv.includes('--night'); mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
p.on('pageerror', (e) => console.log('error', String(e).slice(0, 300)));
await p.goto(`${base}/tools/look/run.html?q=${q}&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
await p.waitForFunction(() => window.__accra.services?.()?.yard, null, { timeout: 60000 }); const list = { shops: await p.evaluate(async () => (await (await fetch('/data/v1/services.json')).json()).workshops) };
const ids = arg('shops', 'all'), two = arg('views', 'all') === 'two'; if (night) await p.evaluate(() => window.__accra.setNight(true));
for (const s of list.shops.filter((s) => ids === 'all' || ids.split(',').includes(s.id))) {
  const h = (s.h * Math.PI) / 180, W = (x, z) => [s.x + x * Math.cos(h) - z * Math.sin(h), s.y - x * Math.sin(h) - z * Math.cos(h)];
  // (name, where from in the yard's own frame, how high over its ground, where to, how high)
  const V = two ? [['top', 0.1, -1, 42, 0, 0, 0], ['front', 2, -19, 2.2, 0, 0, 1.6]] : [['top', 0.1, -1, 42, 0, 0, 0], ['front', 2, -19, 2.2, 0, 0, 1.6], ['air-l', -17, -17, 13, 0, 0, 1], ['air-r', 17, -17, 13, 0, 0, 1], ['air-b', 15, 18, 15, 0, 0, 1], ['air-bl', -15, 18, 15, 0, 0, 1],
    ['seam-l', -11, -9, 1.8, -5, -3, 0.2], ['seam-r', 11, -9, 1.8, 5, -3, 0.2], ['seam-bl', -10, 9, 2.4, -5, 3, 0.3], ['seam-br', 10, 9, 2.4, 5, 3, 0.3], ['out', -3.5, 3, 1.8, -3.5, -20, 1.2], ['driver', -3.5, -13, 1.8, -3.5, 2, 1.2]];
  for (const [n, x, z, u, tx, tz, tu] of V) {
    const [ax, ay] = W(x, z), [bx, by] = W(tx, tz);
    const url = await p.evaluate(async ([ax, ay, u, bx, by, tu, sx, sy]) => {
      const A = window.__accra, g = A.groundAt(sx, sy), za = Math.max(g + u, A.groundAt(ax, ay) + 1.7), d = Math.hypot(bx - ax, by - ay); A.setFov?.(60);
      A.look(ax, ay, za - A.groundAt(ax, ay), (Math.atan2(bx - ax, by - ay) * 180) / Math.PI, (Math.atan2(g + tu - za, d) * 180) / Math.PI);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(300); await A.idle(40000); await wait(1600);
      return new Promise((r) => requestAnimationFrame(() => r(document.getElementById('c').toDataURL('image/jpeg', 0.9))));
    }, [ax, ay, u, bx, by, tu, s.x, s.y]);
    writeFileSync(`${out}/${s.id}-${n}${night ? '-night' : ''}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(s.id, await p.evaluate(([x, y, bx, by]) => { const l = window.__accra.services().yard.lies, g = window.__accra.wasteBins?.ground ?? window.__accra.groundAt; return 'slab over the ground at its middle ' + (l[0] - g(x, y)).toFixed(3) + ' m, slope ' + l[1].toFixed(3) + ' ' + l[2].toFixed(3) + ', gap ' + l[3]?.toFixed(3); }, [s.x, s.y]));
}
await b.close();
