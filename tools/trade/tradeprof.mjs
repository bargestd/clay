// What the selling points cost (src/render/trade.ts; Quality.trade): the same page with the stands drawn and not, in turns,
// uncapped (perf-measure's protocol). The people stay as they are in both. A fixed pose first and last says whether the
// machine held still. Nothing is saved: every request but a read is refused.
//   node tools/trade/tradeprof.mjs [--q=high,medium,low,ultra] [--rounds=5] [--poses=makola,...] [--night] [--set=<qset>] [--base=http://127.0.0.1:5391]
// A field that cannot change on a page (shopRoom, hawkers, tradePeople): --ab='shopRoom:0|shopRoom:2' loads a page for each, and reads
// every pose with the stands drawn.
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const night = process.argv.includes('--night'), rounds = +opt('rounds', 5), base = opt('base', 'http://127.0.0.1:5391');
// (a market at the walker's eye, along its stalls, over it; a dense quarter's street; a junction with hawkers; the flight's height; nothing near)
const POSES = { makola: [4418, -2338, 1.7, 20, -4], along: [4418, -2331, 1.7, 110, -4], over: [4418, -2420, 60, 0, -30], nima: [2262, -3330, 1.7, 20, -4], lights: [4228, -2296, 1.7, 0, -4], bench: [1452, -7145, 150, 0, -18], air: [2500, -2000, 600, 25, -25] };
const only = opt('poses', Object.keys(POSES).join(',')).split(',').filter((k) => POSES[k]);
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await launchGpuBrowser({ uncapped: true });
let bad = 0;
async function open(q, set) {
  const page = await browser.newPage(q === 'low' ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 } });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => { console.log('  page error:', e.message); bad++; });
  await page.goto(`${base}/?harness=1${night ? '&night=1' : ''}&q=${q}&qset=${['sounds:0', 'engineVoices:0', 'sfxVoices:0', set, opt('set', '')].filter(Boolean).join(',')}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.trade === undefined || window.__accra.trade.total > 2, null, { timeout: 120000 });
  return page;
}
async function go(page, p) {
  await page.evaluate((v) => window.__accra.look(...v), p);
  await page.evaluate(() => window.__accra.idle(90000));
  await sleep(1500);
}
/** 240 frames: their median and p99, and the page's own ms a frame in the stands' update */
const read = (page, shown) => page.evaluate(async (v) => {
  const A = window.__accra, T = A.trade, ms = [];
  if (T && v !== null) T.setShown(v);
  await new Promise((f) => setTimeout(f, 400));
  const was = T?.update; if (T) T.update = function (...a) { const t = performance.now(); was.apply(this, a); ms.push(performance.now() - t); };
  const dt = []; let last = performance.now();
  await new Promise((f) => { let n = 0; const g = () => { const t = performance.now(); dt.push(t - last); last = t; if (++n < 240) requestAnimationFrame(g); else f(); }; requestAnimationFrame(g); });
  if (T) delete T.update;
  dt.sort((a, b) => a - b); const s = A.stats();
  return { m: dt[120], w: dt[237], page: ms.length ? ms.reduce((a, b) => a + b) / ms.length : 0, calls: s.calls, tris: s.tris, programs: s.programs, mb: (s.memory.trade ?? 0), shown: T ? [...T.shown] : [], draws: T?.draws ?? 0, life: s.life };
}, shown);
const f2 = (x) => x.toFixed(2);
try {
  for (const q of opt('q', 'high').split(',')) {
    const ab = opt('ab', '');
    if (ab) {
      // (a page each, in order, and the first again at the end: the two firsts must agree)
      const sets = ab.split('|'), got = [];
      for (const set of [...sets, sets[0]]) {
        const page = await open(q, set), row = {};
        await go(page, POSES.bench); await go(page, POSES.makola); await read(page, null);
        for (const k of only) { await go(page, POSES[k]); const r = []; for (let i = 0; i < rounds; i++) r.push(await read(page, null)); row[k] = { m: med(r.map((o) => o.m)), w: med(r.map((o) => o.w)), calls: med(r.map((o) => o.calls)), tris: med(r.map((o) => o.tris)), life: r.at(-1).life }; }
        got.push(row); await page.close();
      }
      for (const k of only) {
        [...sets, `${sets[0]} again`].forEach((n, i) => { const o = got[i][k]; console.log(`${q} ${k.padEnd(7)} ${n.padEnd(34)} ${f2(o.m)} ms, p99 ${f2(o.w)}, draws ${o.calls}, triangles ${f2(o.tris / 1e6)} M${i === 0 || opt('life', '') ? ` | life ${JSON.stringify(o.life)}` : ''}`); });
        if (Math.abs(got[0][k].m - got.at(-1)[k].m) > 0.3) console.log(`${q} ${k}: the two firsts differ. NOT STEADY`);
      }
      continue;
    }
    const page = await open(q, '');
    // (once there and to the market before the first reference: read on a page just loaded it came out 2 ms under every later one)
    await go(page, POSES.bench); await go(page, POSES.makola); await go(page, POSES.bench); await read(page, true); const ref0 = (await read(page, true)).m;
    for (const k of only) {
      await go(page, POSES[k]);
      const r = { off: [], on: [] }, w = { off: [], on: [] }, pg = [], s = {}, pair = [];
      for (let i = 0; i < rounds; i++) {
        const one = {};
        for (const on of i & 1 ? [true, false] : [false, true]) { const o = await read(page, on), n = on ? 'on' : 'off'; r[n].push(o.m); w[n].push(o.w); s[n] = o; one[n] = o.m; if (on) pg.push(o.page); }
        pair.push(one.on - one.off);
      }
      console.log(`${q} ${k.padEnd(7)} off ${f2(med(r.off))} on ${f2(med(r.on))} ms, paired ${f2(med(pair))} (${pair.map(f2).join(' ')}), p99 ${f2(med(w.off))} / ${f2(med(w.on))} | page ${med(pg).toFixed(3)} ms | draws ${s.off.calls} > ${s.on.calls}, triangles ${f2(s.off.tris / 1e6)} > ${f2(s.on.tris / 1e6)} M, programs ${s.off.programs} > ${s.on.programs}, near/mid/far ${s.on.shown.join('/')}, ${s.on.draws} trade draws, ${JSON.stringify(s.on.mb)}`);
    }
    await page.evaluate(() => window.__accra.trade?.setShown(true));
    await go(page, POSES.bench); const ref1 = (await read(page, true)).m;
    console.log(`${q} reference ${f2(ref0)} first, ${f2(ref1)} last${Math.abs(ref0 - ref1) > 0.3 ? '  NOT STEADY: take this run again' : ''}`);
    await page.close();
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
