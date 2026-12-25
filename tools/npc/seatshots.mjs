// Those who sit, looked at in the game (saves nothing): each person seated at the stands and the tables round a spot, close,
// from six sides at a sitting eye's height and from low down, where a hip over its seat or a foot off the floor shows.
//   node tools/npc/seatshots.mjs <outdir> <x>,<y> [--n=8: so many at tables] [--sell=3: and so many sellers on their stools]
//        [--tables=4: and so many tables with company, each from four sides and then every two seconds from one: who looks at whom]
//        [--clip=sitPhone,sitTalk: only those who sit in these motions]
//        [--q=high] [--kinds=<recipe,recipe>] [--night] [--each=2: of one recipe at most] [--base=http://127.0.0.1:5391] [--set=<qset>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const [out, spot, ...rest] = process.argv.slice(2), opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const [X, Y] = spot.split(',').map(Number), KINDS = JSON.parse(readFileSync(new URL('../../src/render/tradeKinds.json', import.meta.url))).kinds.map((k) => k.id);
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser();
// (the page is shared: a run that hangs gives it back)
setTimeout(async () => { console.error('gave up after eight minutes'); await browser.close().catch(() => {}); process.exit(2); }, 480000).unref();
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('worker', (w) => w.on('console', (m) => { if (m.type() === 'error') console.error('worker:', m.text().slice(0, 600)); }));
  page.on('pageerror', (e) => { console.error('page error:', e.message.slice(0, 900)); bad++; });
  page.on('console', (m) => { if (m.type() === 'error') { console.error('console:', m.text().slice(0, 900)); bad++; } });
  const set = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',');
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5391'}/tools/look/run.html?harness=1${'night' in opt ? '&night=1' : ''}&q=${opt.q ?? 'high'}&qset=${set}`);
  const broken = new Promise((_, no) => page.once('pageerror', (e) => setTimeout(() => no(new Error(`the game did not start: ${e.message}`)), 20000)));
  broken.catch(() => {});
  await Promise.race([broken, page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 200000, polling: 500 })]);
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.trade?.total > 2, null, { timeout: 120000 });
  const go = async (v) => { await page.evaluate((v) => window.__accra.look(...v), v); await page.evaluate(() => window.__accra.idle(25000)); };
  await go([X, Y, 12, 0, -40]);
  await page.waitForTimeout(3000);
  const seats = await page.evaluate(([X, Y]) => {
    const c = window.__accra.trade.core.crowd(X, Y, 140, 1024, 14), out = [];
    for (let k = 0; k + 47 <= c.length; k += 47) {
      const q = c.slice(k, k + 47), sn = Math.sin(q[4]), cs = Math.cos(q[4]), at = (a, b) => [q[1] + a * cs + b * sn, q[2] + a * sn - b * cs];
      const sits = [], floors = [];
      for (let i = 0; i < 5; i++) if (q[27 + i * 4] !== 0 && (i === 0 ? q[8] === 1 : i <= q[9])) { sits.push([i, ...at(...(i === 0 ? [q[6], q[7]] : [q[10 + (i - 1) * 2], q[11 + (i - 1) * 2]]))]); floors.push(q[27 + i * 4]); }
      if (sits.length) out.push({ key: q[0], x: q[1], y: q[2], z: q[3], yaw: q[4], sits, floors });
    }
    return out;
  }, [X, Y]);
  console.log(`${seats.length} stands with somebody to sit`, JSON.stringify(seats.slice(0, 2)));
  writeFileSync(`${out}/seats.json`, JSON.stringify(seats));
  const near = (s) => Math.hypot(s.x - X, s.y - Y), kinds = await page.evaluate(([X, Y]) => Array.from(window.__accra.trade.core.near(X, Y, 160, 4000, 14)), [X, Y]);
  for (const s of seats) { s.kind = 'other'; for (let i = 0; i < kinds.length; i += 8) if (Math.hypot(kinds[i + 1] - s.x, kinds[i + 2] - s.y) < 0.05) s.kind = KINDS[kinds[i]]; }
  const by = {}, take = (list, n) => list.sort((a, b) => near(a) - near(b)).filter((s) => (!opt.kinds || opt.kinds.split(',').includes(s.kind)) && (by[s.kind] = (by[s.kind] ?? 0) + 1) <= Number(opt.each ?? 2)).slice(0, n);
  // who is really there: the people's records of the last snapshot (src/npc/life.ts), one who sits has legs' rows in their ninth number
  // (they come a few stands at a time once their outfits are in, longer on a machine that is busy: until no more do)
  for (let was = -1, same = 0, k = 0; k < 40 && same < 4; k++) { const n = await page.evaluate(() => window.__accra.stats().life?.people ?? 0); same = n > 0 && Math.abs(n - was) < 4 ? same + 1 : 0; was = n; await page.waitForTimeout(1000); }
  const slow = setTimeout(async () => { console.error('no snapshot for a minute:', JSON.stringify(await Promise.race([page.evaluate(() => window.__accra.stats()), new Promise((r) => setTimeout(() => r('the page does not answer'), 5000))]).catch((e) => String(e))).slice(0, 1500)); await browser.close().catch(() => {}); process.exit(3); }, 60000);
  const there = await page.evaluate(() => new Promise((r) => { const l = window.__accra.life, was = l.onSnapshot; l.onSnapshot = (f) => { was(f); l.onSnapshot = was;
    const out = []; for (let o = 1024; o + 24 <= f.length; o += 4) if (f[o + 8] >= 65536 && f[o + 8] < 65536 * 400 && f[o + 9] > 1 && f[o + 9] < 400 && Math.abs(f[o + 5] - f[o + 1]) < 1 && Math.abs(f[o]) < 2000 && Math.abs(f[o + 2]) < 2000) out.push([f[o + 4] + f[2], f[3] - f[o + 6], f[o + 5], f[o + 8] % 65536, Math.floor(f[o + 8] / 65536), f[o + 3]]);
    r(out); }; }));
  clearTimeout(slow);
  console.log(`${there.length} people sit in the last snapshot`);
  const all = seats.flatMap((s) => s.sits.map(([i, x, y], k) => ({ kind: s.kind, x, y, z: s.z, yaw: s.yaw, seller: i === 0, high: s.floors[k] }))).map((p) => ({ ...p, at: there.find((t) => Math.hypot(t[0] - p.x, t[1] - p.y) < 0.12) })).filter((p) => p.at);
  // (which motion each sits in, by its first row: src/npc/clips.ts)
  const rows = await page.evaluate(async (low) => { const { loadClipRows } = await import('/src/npc/clips.ts'); const c = await loadClipRows('/data/v1/npc/', low ? 1 : 2);
    return { frames: c.frames, clips: c.meta.clips.map((q, k) => [q.name, c.table[k * 6], c.table[k * 6 + 3]]).filter((q) => q[2] > 0) }; }, opt.q === 'low');
  for (const p of all) p.clip = rows.clips.find(([, a, n]) => { const w = p.at[3] % rows.frames; return w >= a && w < a + n; })?.[0] ?? '?';
  if (opt.clip) for (let k = all.length - 1; k >= 0; k--) if (!opt.clip.split(',').includes(all[k].clip)) all.splice(k, 1);
  console.log(`${all.length} of the ${seats.reduce((n, s) => n + s.sits.length, 0)} places taken`);
  const list = [...take(all.filter((p) => !p.seller), Number(opt.n ?? 8)), ...take(all.filter((p) => p.seller), Number(opt.sell ?? 3))];
  for (const [i, s] of list.entries()) {
    for (const [n, b, d, h, aim] of [['a', 25, 2.1, 1.25, 0.62], ['b', 90, 2.1, 1.25, 0.62], ['c', 180, 2.1, 1.45, 0.62], ['d', 270, 2.1, 1.25, 0.62], ['e', 50, 6.5, 1.72, 0.55], ['f', 240, 6.5, 1.72, 0.55]]) {
      // (the camera goes no lower than an eye's height over the ground: the low views stand back and look through a long lens)
      await page.evaluate((f) => window.__accra.setFov(f), d > 4 ? 15 : Number(opt.fov ?? 40));
      const a = Math.PI - s.at[5] + b * Math.PI / 180, cx = s.x + Math.sin(a) * d, cy = s.y + Math.cos(a) * d;
      await page.evaluate(([cx, cy, z, hd, p]) => { const A = window.__accra; A.look(cx, cy, z - A.groundAt(cx, cy), hd, p); }, [cx, cy, s.z + h, ((a * 180) / Math.PI + 180) % 360, (-Math.atan2(h - aim, d) * 180) / Math.PI]);
      await page.evaluate(() => window.__accra.idle(6000));
      if (n === 'a') await page.waitForTimeout(700);
      const u = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.getElementById('c').toDataURL('image/jpeg', 0.9))))));
      writeFileSync(`${out}/${String(i).padStart(2, '0')}-${s.seller ? 'seller-' : ''}${s.kind}-${s.clip}-${n}.jpg`, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
    }
    console.log(i, s.kind, s.clip, s.seller ? 'seller' : '', s.x.toFixed(1), s.y.toFixed(1), 'seat', s.high.toFixed(2), 'row', s.at[3], 'legs', s.at[4]);
  }
  const shot = async (name) => {
    const u = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.getElementById('c').toDataURL('image/jpeg', 0.9))))));
    writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
  };
  const shared = seats.map((s) => ({ ...s, who: all.filter((p) => s.sits.some(([, x, y]) => Math.hypot(x - p.x, y - p.y) < 0.02)) })).filter((s) => s.who.length > 1);
  if (opt.tables) console.log(`${shared.length} tables with company`);
  for (const k of Object.keys(by)) delete by[k];
  for (const [i, s] of take(shared, Number(opt.tables ?? 0)).entries()) {
    const mx = s.who.reduce((a, p) => a + p.x, 0) / s.who.length, my = s.who.reduce((a, p) => a + p.y, 0) / s.who.length;
    await page.evaluate((f) => window.__accra.setFov(f), 38);
    const from = async (b) => {
      const a = s.yaw + (b * Math.PI) / 180, d = 3.4, h = 1.75, aim = 0.85, cx = mx + Math.sin(a) * d, cy = my + Math.cos(a) * d;
      await page.evaluate(([cx, cy, z, hd, p]) => { const A = window.__accra; A.look(cx, cy, z - A.groundAt(cx, cy), hd, p); }, [cx, cy, s.z + h, ((a * 180) / Math.PI + 180) % 360, (-Math.atan2(h - aim, d) * 180) / Math.PI]);
      await page.evaluate(() => window.__accra.idle(6000));
    };
    for (const b of [45, 135, 225, 315]) { await from(b); await page.waitForTimeout(600); await shot(`t${i}-${s.kind}-${b}`); }
    await from(Number(opt.from ?? 45));
    for (let k = 0; k < 6; k++) { await page.waitForTimeout(2000); await shot(`t${i}-${s.kind}-s${k}`); }
    console.log('table', i, s.kind, s.who.length, 'there', mx.toFixed(1), my.toFixed(1));
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__accra.stats().life ?? null)).slice(0, 400));
  await page.evaluate(() => location.replace('about:blank')).catch(() => {});
} finally { await browser.close(); }
if (bad) { console.error(`${bad} errors on the page`); process.exitCode = 1; }
