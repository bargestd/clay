// Fuel stations in the city itself, on the look server's page, from the same places every time (before and after).
//   node tools/fuel/shoot.mjs <out folder> [--ids=n123,n456] [--views=all|few] [--base=http://127.0.0.1:5271] [--q=high] [--only=top,ground] [--night] [--set=k:v,k:v]
// About 2 s a view was waiting: it now waits long only on arriving at a station. Two runs at once (--ids split) halve it again on a quiet machine.
// A view is laid out in the station's own frame: u along the canopy, v across it, the totem's side to the front. Nothing but GET leaves the page.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = process.argv[2], base = arg('base', 'http://127.0.0.1:5271'), q = arg('q', 'high'), night = process.argv.includes('--night'); mkdirSync(out, { recursive: true });
const rows = readFileSync(new URL('../../src/fuel/stations.gen.ts', import.meta.url), 'utf8').split('\n').filter((l) => l.trim().startsWith('{"id"')).map((l) => JSON.parse(l.trim().replace(/,$/, '')));
const ids = arg('ids', 'n3974508562,n1212326433,n3950017306,n4971251013,n3797168203,n14234979345').split(','), few = arg('views', 'all') === 'few';
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
p.on('pageerror', (e) => console.log('error', String(e).slice(0, 300)));
await p.goto(`${base}/tools/look/run.html?q=${q}&ui=0&life=${arg('life', '0')}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('set', '') ? `,${arg('set', '')}` : ''}`); await waitForApp(p);
if (night) await p.evaluate(() => window.__accra.setNight(true));
for (const id of ids) {
  const s = rows.find((r) => r.id === id); if (!s) { console.log('no', id); continue; }
  const h = (s.h * Math.PI) / 180, t = s.t ?? [s.x, s.y - 20, 0], side = Math.sign((t[0] - s.x) * Math.cos(h) - (t[1] - s.y) * Math.sin(h)) || 1;
  // u along the canopy, v across it towards the road
  const W = (u, v) => [s.x + u * Math.sin(h) + side * v * Math.cos(h), s.y + u * Math.cos(h) - side * v * Math.sin(h)], R = Math.max(s.L, 14), D = s.D / 2;
  const [rows1, per] = s.i ?? [1, 1], iu = -s.L / 2 + (s.L * 0.5) / per, iv = (-s.D / 2 + (s.D * 0.5) / rows1) * side;
  const T = (d, k) => { const a = (t[2] * Math.PI) / 180; return [t[0] + Math.sin(a) * d + Math.cos(a) * k, t[1] + Math.cos(a) * d - Math.sin(a) * k]; };
  const V = few ? [['road', W(R * 0.3, D + 17), 1.7, W(0, 0), 2.4], ['air', W(R * 1.1, D + 22), 17, W(0, 0), 1], ['pump', W(iu + 2.2, iv + 3.2), 1.65, W(iu, iv), 1]]
    : [['top', W(0.1, 0), 48, W(0, 0), 0], ['road', W(R * 0.3, D + 17), 1.7, W(0, 0), 2.4], ['road-l', W(-R, D + 13), 1.7, W(0, 0), 2.4], ['air', W(R * 1.1, D + 22), 17, W(0, 0), 1], ['air-back', W(-R * 1.1, -D - 22), 17, W(0, 0), 1],
      ['end', W(R / 2 + 13, 0), 1.7, W(0, 0), 2.2], ['under', W(-s.L / 2 + 0.5, 0.6), 1.7, W(s.L / 2, 0), 2.6], ['pump', W(iu + 2.2, iv + 3.2), 1.65, W(iu, iv), 1], ['ground', W(iu + 4, iv + 6), 2.2, W(iu, iv + 2), 0], ['behind', W(0, -D - 1), 1.7, W(0, -D - 14), 1.8],
      ['totem', T(13, 3), 1.7, [t[0], t[1]], 3.6], ['totem-near', T(6, 0), 1.7, [t[0], t[1]], 4.2]];
  // the shop, in its own frame: k to the right as one looks at its front, d out of its front from its middle (m)
  if (s.s) { const [, sx, sy, sh, sw, sd] = s.s, f = (sh * Math.PI) / 180, S = (k, d) => [sx - Math.cos(f) * k + Math.sin(f) * d, sy + Math.sin(f) * k + Math.cos(f) * d], e = sd / 2;
    V.push(['shop', S(sw * 0.45, e + 9), 1.7, S(0, 0), 1.5], ['shop-near', S(-0.8, e + 3.2), 1.7, S(0.3, 0), 1.4], ['shop-in', S(0, e - 0.7), 1.75, S(0, -e), 1.2], ['shop-out', S(sw * 0.3, -e + 1.3), 1.75, S(-sw * 0.2, e + 6), 1.4], ['shop-side', S(sw / 2 + 6, e + 2), 1.7, S(sw / 2, -e / 2), 1.6], ['shop-back', S(sw / 2 + 4, -e - 5), 2.2, S(0, -e), 1.6]); }
  const only = arg('only', ''); if (only) { const w = only.split(','); for (let i = V.length - 1; i >= 0; i--) if (!w.includes(V[i][0])) V.splice(i, 1); }
  let first = true;
  for (const [n, [ax, ay], u, [bx, by], tu] of V) {
    const url = await p.evaluate(async ([ax, ay, u, bx, by, tu, sx, sy, first]) => {
      const A = window.__accra, g = A.groundAt(sx, sy), za = Math.max(g + u, A.groundAt(ax, ay) + 1.7), d = Math.hypot(bx - ax, by - ay); A.setFov?.(60);
      A.look(ax, ay, za - A.groundAt(ax, ay), (Math.atan2(bx - ax, by - ay) * 180) / Math.PI, (Math.atan2(g + tu - za, d) * 180) / Math.PI);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(first ? 300 : 120); await A.idle(40000); await wait(first ? 1200 : 250);
      return new Promise((r) => requestAnimationFrame(() => r(document.getElementById('c').toDataURL('image/jpeg', 0.9))));
    }, [ax, ay, u, bx, by, tu, s.x, s.y, first]); first = false;
    writeFileSync(`${out}/${s.b}-${id}-${n}${night ? '-night' : ''}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(s.b, id, s.n ?? '');
}
await b.close();
