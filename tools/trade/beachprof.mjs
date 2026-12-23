// What the beaches cost (Labadi and Laboma: the bars, their goods and furniture, the bulbs' light), on one page with the
// parts switched off in turns, uncapped, as perf-measure asks: median of 240 frames, `rounds` turns, a fixed pose first and
// last says whether the machine held still. Whoever stands and sits there stays in both. Nothing is saved.
//   node tools/trade/beachprof.mjs [--q=high] [--night] [--rounds=5] [--poses=in,strip,...] [--set=<qset>] [--base=http://127.0.0.1:5391]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const night = process.argv.includes('--night'), rounds = +opt('rounds', 5), q = opt('q', 'high');
// (in a bar; the deepest look along the sand, at eye height; the picture from the air; Laboma's; 150 m up over the sea; far from both)
const POSES = { in: [8810.5, -5314, 1.9, 356, -6], along: [8860, -5325, 1.7, 75, -3], drone: [8930, -5420, 45, 20, -16], laboma: [9700, -5075, 12, 20, -8], sea: [9200, -6200, 150, 5, -8], far: [2262, -3330, 1.7, 20, -4] };
const only = opt('poses', Object.keys(POSES).join(',')).split(',');
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], f2 = (x) => x.toFixed(2);
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage(q === 'low' ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 } });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => { console.log('  page error:', e.message); process.exitCode = 1; });
  await page.goto(`${opt('base', 'http://127.0.0.1:5391')}/?harness=1${night ? '&night=1' : ''}&q=${q}&qset=${['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt('set', '')].filter(Boolean).join(',')}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.trade === undefined || window.__accra.trade.total > 2, null, { timeout: 100000 });
  const go = async (p) => { await page.evaluate((v) => window.__accra.look(...v), p); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(1500); };
  // the ways: all of it; no goods and furniture; no buildings; no bulbs' light; none of the three
  const WAYS = { all: [1, 1, 1], goods: [0, 1, 1], buildings: [1, 0, 1], ...(night ? { bulbs: [1, 1, 0] } : {}), none: [0, 0, 0] };
  const read = (w) => page.evaluate(async ([trade, land, bulbs]) => {
    const A = window.__accra;
    A.trade?.setShown(!!trade); A.setTerrain({ layers: { landmark_: !!land } }); A.lightsDebug?.({ skip: bulbs ? [] : ['bars'] });
    await new Promise((f) => setTimeout(f, 350));
    const dt = []; let last = performance.now();
    await new Promise((f) => { let n = 0; const g = () => { const t = performance.now(); dt.push(t - last); last = t; if (++n < 240) requestAnimationFrame(g); else f(); }; requestAnimationFrame(g); });
    dt.sort((a, b) => a - b); const s = A.stats();
    return { m: dt[120], w: dt[237], calls: s.calls, tris: s.tris, cpu: s.cpuMs?.frame, mb: s.memory };
  }, w);
  await go(POSES.far); await go(POSES[only[0]]); await go(POSES.far);
  // (after loading, the frame time takes up to some minutes to come to rest: until four readings running agree)
  const seen = []; for (const t0 = Date.now(); Date.now() - t0 < 240000;) { seen.push((await read(WAYS.all)).m); const l = seen.slice(-4); if (l.length === 4 && Math.max(...l) - Math.min(...l) < 0.3) break; await page.waitForTimeout(3000); }
  console.log(`${q} settled after ${seen.length} readings: ${seen.map(f2).join(' ')}`);
  const ref0 = med(seen.slice(-4));
  for (const k of only) {
    await go(POSES[k]);
    const got = Object.fromEntries(Object.keys(WAYS).map((n) => [n, []])), names = Object.keys(WAYS);
    for (let i = 0; i < rounds; i++) for (const n of i & 1 ? [...names].reverse() : names) got[n].push(await read(WAYS[n]));
    const M = (n, f) => med(got[n].map((o) => o[f])), part = (n) => f2(med(got.all.map((o, i) => o.m - got[n][i].m)));
    console.log(`${q}${night ? ' night' : ''} ${k.padEnd(7)} ${f2(M('none', 'm'))} -> ${f2(M('all', 'm'))} ms (p99 ${f2(M('none', 'w'))} -> ${f2(M('all', 'w'))}) | ${names.slice(1, -1).map((n) => `${n} ${part(n)}`).join(', ')} | draws ${M('none', 'calls')} -> ${M('all', 'calls')}, triangles ${f2(M('none', 'tris') / 1e6)} -> ${f2(M('all', 'tris') / 1e6)} M`);
  }
  await read(WAYS.all); await go(POSES.far); const ref1 = (await read(WAYS.all)).m;
  console.log(`${q} reference ${f2(ref0)} first, ${f2(ref1)} last${Math.abs(ref0 - ref1) > 0.3 ? '  NOT STEADY: take this run again' : ''}`);
} finally { await browser.close(); }
