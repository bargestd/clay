// The city's own selling points looked at in the game, from given places (saves nothing: every request but a read is refused).
//   node tools/trade/city.mjs <outdir> '<name>@x,y,agl,heading,pitch[;...]' [--q=high] [--set=<qset>] [--url=<more of the query>] [--night] [--fronts=<n>] [--ring=<reach m>] [--stands=<n>] [--base=http://127.0.0.1:5391]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const [out, what, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const views = what.split(';').map((s) => { const [n, p] = s.split('@'); return [n, p.split(',').map(Number)]; });
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (m.type() === 'error' || /selling points/.test(m.text())) { console.error(m.type(), m.text().slice(0, 600)); bad++; } });
  const set = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',');
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5391'}/tools/look/run.html?harness=1${'night' in opt ? '&night=1' : ''}&q=${opt.q ?? 'high'}&qset=${set}${opt.url ? `&${opt.url}` : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 300000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.trade?.total > 2, null, { timeout: 120000 });
  // (--fronts=N: the N nearest shops' goods to the first view, each from the street and from its side)
  if (opt.fronts) {
    const [x, y] = views[0][1];
    await page.evaluate(([x, y]) => window.__accra.look(x, y, 30, 0, -30), [x, y]);
    await page.evaluate(() => window.__accra.idle(60000));
    const near = await page.evaluate(([x, y]) => Array.from(window.__accra.trade.core.near(x, y, 250, 4000, 12)), [x, y]);
    const ids = JSON.parse(readFileSync(new URL('../../src/render/tradeKinds.json', import.meta.url))).kinds.map((k) => k.id), list = [];
    for (let i = 0; i < near.length; i += 8) if (ids[near[i]].startsWith('front-')) list.push([ids[near[i]], near[i + 1], near[i + 2], near[i + 4], near[i + 5]]);
    const by = {}; for (const f of list) by[f[0]] = (by[f[0]] ?? 0) + 1;
    console.log('fronts within 250 m', JSON.stringify(by));
    list.sort((a, b) => Math.hypot(a[1] - x, a[2] - y) - Math.hypot(b[1] - x, b[2] - y));
    const seen = {};
    for (const [id, fx, fy, sn, cs] of list) {
      if ((seen[id] = (seen[id] ?? 0) + 1) > Number(opt.fronts)) continue;
      const hd = (Math.atan2(sn, cs) * 180 / Math.PI + 180) % 360;
      views.push([`${id}-${seen[id]}`, [fx + sn * 6, fy + cs * 6, 1.7, hd, -6]]);
      views.push([`${id}-${seen[id]}b`, [fx + sn * 3.2 + cs * 3.5, fy + cs * 3.2 - sn * 3.5, 1.7, hd + 45, -10]]);
    }
  }
  // (--ring=R: round the first view's place: straight down from 25, 60 and 150 m, four obliques, the middle distance and the
  //  walker's eye from every side)
  if (opt.ring) {
    const [x, y] = views[0][1], R = Number(opt.ring), to = (id, b, d, h) => { const a = b * Math.PI / 180;
      views.push([id, [x + Math.sin(a) * d, y + Math.cos(a) * d, h, (b + 180) % 360, -Math.atan2(h - 1, d) * 180 / Math.PI]]); };
    for (const h of [25, 60, 150]) views.push([`top${h}`, [x, y, h, 0, -89]]);
    for (let b = 45; b < 360; b += 90) to(`air${b}`, b, R, R * 0.8);
    for (let b = 0; b < 360; b += 45) to(`eye${b}`, b, R * 0.35, 1.7);
  }
  // (--stands=N: the N nearest stands of each kind, from the front, the two sides and behind, at the walker's eye)
  if (opt.stands) {
    const [x, y] = views[0][1];
    await page.evaluate(([x, y]) => window.__accra.look(x, y, 30, 0, -30), [x, y]);
    await page.evaluate(() => window.__accra.idle(60000));
    const near = await page.evaluate(([x, y]) => Array.from(window.__accra.trade.core.near(x, y, 250, 4000, 12)), [x, y]);
    const ids = JSON.parse(readFileSync(new URL('../../src/render/tradeKinds.json', import.meta.url))).kinds.map((k) => k.id), list = [], seen = {};
    for (let i = 0; i < near.length; i += 8) if (!ids[near[i]].startsWith('front-')) list.push([ids[near[i]], near[i + 1], near[i + 2], near[i + 4], near[i + 5]]);
    list.sort((a, b) => Math.hypot(a[1] - x, a[2] - y) - Math.hypot(b[1] - x, b[2] - y));
    for (const [id, sx, sy, sn, cs] of list) {
      if ((seen[id] = (seen[id] ?? 0) + 1) > Number(opt.stands)) continue;
      const hd = (Math.atan2(sn, cs) * 180 / Math.PI + 360) % 360;
      for (const [n, b] of [['f', 15], ['l', 100], ['b', 190], ['r', 280]]) { const a = (hd + b) * Math.PI / 180;
        views.push([`${id}-${seen[id]}${n}`, [sx + Math.sin(a) * 4, sy + Math.cos(a) * 4, 1.6, (hd + b + 180) % 360, -10]]); }
    }
    console.log('kinds within 250 m', JSON.stringify(seen));
  }
  for (const [name, v] of views) {
    await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), v);
    await page.evaluate(() => window.__accra.idle(60000));
    const [u, t] = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const t = window.__accra.trade;
      res([document.getElementById('c').toDataURL('image/jpeg', 0.9), { total: t.total, shown: [...t.shown], draws: t.draws }]);
    }))));
    writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
    console.log(name, JSON.stringify(t));
  }
} finally {
  await browser.close();
}
process.exit(bad ? 1 : 0);
