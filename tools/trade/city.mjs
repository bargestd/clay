// The city's own selling points looked at in the game, from given places (saves nothing: every request but a read is refused).
//   node tools/trade/city.mjs <outdir> '<name>@x,y,agl,heading,pitch[;...]' [--q=high] [--set=<qset>] [--url=<more of the query>] [--night] [--fronts=<n>] [--kinds=<id,id>: only these] [--ring=<reach m>] [--stands=<n>] [--carry=<load,load> [--painted: and as drawn from far off]] [--hide=<what the names of the meshes left out match>] [--serve=<end of an address>=<file>] [--then='(on) => { ... }': each view once more with that done] [--size=<w>x<h>] [--fov=<degrees>] [--base=http://127.0.0.1:5391]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const [out, what, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const views = what.split(';').map((s) => { const [n, p] = s.split('@'); return [n, p.split(',').map((n) => (n[0] === 'z' ? n : Number(n)))]; });
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser();
let bad = 0;
try {
  const [width, height] = (opt.size ?? '1280x800').split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  // (--serve=v1/stands.bin=/tmp/trial.bin: that file in place of the one whose address ends so, to see stands before they are placed)
  if (opt.serve) { const [end, file] = opt.serve.split('='); await page.route((u) => u.pathname.endsWith(end), (r) => r.fulfill({ body: readFileSync(file), contentType: 'application/octet-stream' })); }
  page.on('pageerror', (e) => { console.error('page error:', e.message); bad++; });
  page.on('console', (m) => { if (m.type() === 'error' || /selling points/.test(m.text())) { console.error(m.type(), m.text().slice(0, 600)); bad++; } });
  const set = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',');
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5391'}/tools/look/run.html?harness=1${'night' in opt ? '&night=1' : ''}&q=${opt.q ?? 'high'}&qset=${set}${opt.url ? `&${opt.url}` : ''}`);
  // (a page that broke while it started, somebody's edit half written: no use holding the machine's one page for five minutes)
  const broken = new Promise((_, no) => page.once('pageerror', (e) => setTimeout(() => no(new Error(`the game did not start: ${e.message}`)), 20000)));
  broken.catch(() => {});
  await Promise.race([broken, page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 300000, polling: 500 })]);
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
      if (opt.kinds && !opt.kinds.split(',').includes(id)) continue;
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
      if (opt.kinds && !opt.kinds.split(',').includes(id)) continue;
      if ((seen[id] = (seen[id] ?? 0) + 1) > Number(opt.stands)) continue;
      const hd = (Math.atan2(sn, cs) * 180 / Math.PI + 360) % 360;
      for (const [n, b] of [['f', 15], ['l', 100], ['b', 190], ['r', 280]]) { const a = (hd + b) * Math.PI / 180;
        views.push([`${id}-${seen[id]}${n}`, [sx + Math.sin(a) * 4, sy + Math.cos(a) * 4, 1.6, (hd + b + 180) % 360, -10]]); }
    }
    console.log('kinds within 250 m', JSON.stringify(seen));
  }
  // (--carry=load-water,load-drinks: the nearest person to the first view with each on their head, followed as they walk: at the
  //  walker's eye from before, beside and behind, from over it, and from five metres; --painted: each again as `-p`, the same load
  //  as it is drawn from far off)
  if (opt.carry) {
    const kinds = ['head-ring', 'load-water', 'load-sachets', 'load-drinks', 'load-chips', 'load-bread', 'load-bofrot', 'load-nkate', 'load-yams', 'load-sack'], [x, y, agl, hd, p] = views[0][1];
    await page.evaluate((v) => window.__accra.look(...v), [x, y, agl, hd, p]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForFunction(() => window.__accra.life?.onSnapshot, null, { timeout: 60000 });
    await page.evaluate(() => { const l = window.__accra.life, was = l.onSnapshot; l.onSnapshot = (f) => {
      // (the lists of the near and the close level handed to the middle one's mesh, the longer of the two)
      if (window.__swap) for (let k = 0; k < 10; k++) { const [a, m, c] = [0, 20, 40].map((l) => 540 + 2 * k + l), of = f[a + 1] > f[c + 1] ? a : c; f[m] = f[of]; f[m + 1] = f[of + 1]; f[a + 1] = f[c + 1] = 0; }
      was(f); window.__snap = f.slice(0); }; });
    await page.waitForTimeout(2500);
    for (const what of opt.carry.split(',')) for (const [n, bear, far, up, aim] of [['a', 20, 1.15, 1.72, 1.86], ['b', 110, 1.15, 1.95, 1.84], ['c', 200, 1.15, 1.72, 1.86], ['d', 65, 0.75, 2.45, 1.86], ['e', 330, 5, 1.7, 1.5]].flatMap((v) => ('painted' in opt ? [v, [`${v[0]}-p`, ...v.slice(1)]] : [v]))) {
      await page.evaluate((on) => { window.__swap = on; }, n.endsWith('-p'));
      if ('painted' in opt) await page.waitForTimeout(400);
      const got = await page.evaluate(async ([kind, bear, far, up, aim, home, fresh]) => {
        const next = () => new Promise((r) => requestAnimationFrame(r)), A = window.__accra;
        if (fresh) window.__who = home;
        for (let k = 0; k < 55; k++) {
          const f = window.__snap; let best = null, d0 = 1e9;
          for (let l = 0; l < 3; l++) { const at = 540 + 2 * (l * 10 + kind); for (let i = 0; i < f[at + 1]; i++) {
            const o = 4 * f[(f[at] + (i >> 2)) * 4 + (i & 3)], q = [f[o + 4] + f[2], f[3] - f[o + 6], f[o + 5], l], d = Math.hypot(q[0] - window.__who[0], q[1] - window.__who[1]);
            if (d < d0) { d0 = d; best = q; }
          } }
          if (!best) return null;
          window.__who = best;
          const b = bear * Math.PI / 180, cx = best[0] + Math.sin(b) * far, cy = best[1] + Math.cos(b) * far;
          A.look(cx, cy, best[2] + up - A.groundAt(cx, cy), (bear + 180) % 360, -Math.atan2(up - aim, far) * 180 / Math.PI);
          await next();
        }
        await next();
        return [document.getElementById('c').toDataURL('image/jpeg', 0.92), window.__who];
      }, [kinds.indexOf(what), bear, far, up, aim, [x, y], n === 'a']);
      if (!got) { console.log(what, 'nobody near carries it'); break; }
      writeFileSync(`${out}/${what}-${n}.jpg`, Buffer.from(got[0].slice(got[0].indexOf(',') + 1), 'base64'));
      console.log(what, n, JSON.stringify(got[1]));
    }
    views.length = 0;
  }
  for (const [name, v] of views) {
    // (a height given as `z5.2` is absolute: a bar's upper floor)
    await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, typeof agl === 'string' ? Number(agl.slice(1)) - window.__accra.groundAt(x, y) : agl, hd, p), v);
    if (opt.fov) await page.evaluate((f) => window.__accra.setFov(f), Number(opt.fov));
    // (--idle=15000: no longer than that, when something else in the city never settles)
    await page.evaluate((ms) => window.__accra.idle(ms), Number(opt.idle ?? 60000));
    // (--hide=trade_glass: without what is called that, to see what a thing on the screen comes from)
    if (opt.hide) await page.evaluate((h) => { const r = new RegExp(h); window.__accra.trade.group.traverse((o) => { if (r.test(o.name)) o.visible = false; }); }, opt.hide);
    const [u, t] = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const t = window.__accra.trade;
      res([document.getElementById('c').toDataURL('image/jpeg', 0.9), { total: t.total, shown: [...t.shown], draws: t.draws }]);
    }))));
    writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
    console.log(name, JSON.stringify(t));
    // (--then='(on) => { ... }': the same view once more with that called, as <name>-b, then called again to undo it: one page, one difference)
    if (opt.then) {
      const w = await page.evaluate(async (f) => {
        const go = (0, eval)(f), frames = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); };
        go(true); await frames(24);
        const u = await new Promise((r) => requestAnimationFrame(() => r(document.getElementById('c').toDataURL('image/jpeg', 0.9))));
        go(false); await frames(24);
        return u;
      }, opt.then);
      writeFileSync(`${out}/${name}-b.jpg`, Buffer.from(w.slice(w.indexOf(',') + 1), 'base64'));
    }
  }
} finally {
  await browser.close();
}
process.exit(bad ? 1 : 0);
