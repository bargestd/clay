// What a Quality field costs or saves, in one run: the page as it is and the page with the field set otherwise, side by side in one browser, timed in turns. The one that waits gets no frames at all, so it draws
// nothing meanwhile, and what the machine does in the time is in both.
// (the street's traffic is another on each page: leave it out where draws are held against each other, --qset=traffic:0,people:0,birds:0. Draws and triangles: the mean of some frames, shadows and all)
//   node tools/perf/ab.mjs --set=seen:0 [--q=high] [--at=street,makola] [--rounds=4] [--frames=240] [--size=1920x1080] [--qset=..] [--extra=night=1] [--warm=1500: ms run in after a page is let go: for about a second its frames come in pairs of 3 and 14 ms, which is the change of page and not the game] [--each: the last round's frames one by one] [--was=URL: the other page from another server, the code as it was]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from './waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), set = arg('set', 'seen:0'), [w, h] = arg('size', '1920x1080').split('x').map(Number);
const b = await launchGpuBrowser({ uncapped: true });
try {
  const open = async (more, url = arg('url', 'http://127.0.0.1:5271/')) => {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
    await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let wait = []; window.__held = false; window.requestAnimationFrame = (f) => { if (window.__held) { wait.push(f); return 0; } return raf(f); };
      window.__hold = (on) => { window.__held = on; if (!on) { const l = wait; wait = []; for (const f of l) raf(f); } }; });
    await p.goto(`${url}?harness=1&q=${q}${arg('extra', '') ? '&' + arg('extra', '') : ''}&qset=${['sounds:0,engineVoices:0,sfxVoices:0', arg('qset', ''), more].filter(Boolean).join(',')}`); await waitForApp(p); return p;
  };
  const pages = [['as it is', await open('')]]; await pages[0][1].evaluate(() => window.__hold(true)); pages.push([set, await open(set, arg('was', arg('url', 'http://127.0.0.1:5271/')))]); await pages[1][1].evaluate(() => window.__hold(true));
  for (const at of arg('at', 'street,makola').split(',')) {
    const got = pages.map(() => ({ ms: [], long: [], calls: [], tris: [], cpu: [], keep: [], look: [] }));
    for (const [, p] of pages) { await p.bringToFront(); await p.evaluate(() => window.__hold(false)); await p.evaluate((c) => window.__accra.look(...c), CITY[at]); await p.evaluate(() => window.__accra.idle(20000)); await p.waitForTimeout(500); await p.evaluate(() => window.__hold(true)); }
    for (let r = 0; r < +arg('rounds', 4); r++) for (const i of r % 2 ? [1, 0] : [0, 1]) {
      const p = pages[i][1]; await p.bringToFront(); await p.evaluate(() => window.__hold(false));
      const o = await p.evaluate(async ([n, warm]) => { const f = () => new Promise((r) => requestAnimationFrame(r)), V = window.__accra; for (const z = performance.now(); performance.now() - z < warm;) await f(); const t = [], c = [], K = [], L = [], D = [], Q = []; let a = await f(); for (let k = 0; k < n; k++) { const z = await f(); t.push(z - a); a = z; if (k % 19 === 0) { const s = V.stats(); D.push(s.drawCalls ?? s.calls ?? s.draws ?? 0); Q.push(s.triangles ?? s.tris ?? 0); c.push(s.cpuMs?.render ?? 0); if (s.seen) { K.push(s.seen.keepUs); L.push(s.seen.lookUs); } } }
        const mean = (l) => Math.round(l.reduce((x, y) => x + y, 0) / l.length); return { t, c, K, L, calls: mean(D), tris: mean(Q) }; }, [+arg('frames', 240), +arg('warm', 1500)]);
      await p.evaluate(() => window.__hold(true)); const s = [...o.t].sort((x, y) => x - y), g = got[i], mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1] ?? 0;
      g.ms.push(s[s.length >> 1]); (g.mean ??= []).push(o.t.reduce((x, y) => x + y, 0) / o.t.length); g.each = o.t; g.long.push(s[Math.floor(s.length * 0.99)]); g.calls.push(o.calls); g.tris.push(o.tris); g.cpu.push(mid(o.c)); if (o.K.length) { g.keep.push(mid(o.K)); g.look.push(mid(o.L)); }
    }
    const mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1] ?? 0;
    pages.forEach(([n], i) => { const g = got[i]; console.log(`${q} ${at} ${n.padEnd(10)} p50 ${mid(g.ms).toFixed(2)} ms (${g.ms.map((x) => x.toFixed(2)).join(' ')})  mean ${mid(g.mean).toFixed(2)}  p99 ${mid(g.long).toFixed(1)}  draws ${mid(g.calls)}  triangles ${(mid(g.tris) / 1e6).toFixed(2)}M  page's own drawing ${mid(g.cpu).toFixed(2)} ms${g.keep.length ? `  the list ${mid(g.keep)} + ${mid(g.look)} us` : ''}`); if (process.argv.includes('--each')) console.log('   ' + g.each.map((x) => x.toFixed(1)).join(' ')); });
  }
} finally { await b.close(); }
