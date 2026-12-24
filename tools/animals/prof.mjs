// What the animals cost a frame, at Labadi's horses, on every preset: uncapped frame intervals, the animals shown and
// hidden in turns on one page (rounds x frames each, the median of the rounds), then drawn 8 more times (the difference
// over 8 is one drawing of them: the way to see a cost under 0.3 ms). A reference pose with none in view at both ends.
//   node tools/animals/prof.mjs --url=http://127.0.0.1:5271/ [--q=low,medium,high,ultra] [--rounds=4] [--frames=240]
// (The plain game page: tools/look/run.html ticks its own frames every 16 ms, and every cost reads as nothing there.)
// Run it with nothing else drawing on the machine. Riders and handlers are the animals' own and are hidden with them.
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5173/'), rounds = +opt('rounds', 4), frames = +opt('frames', 240);
const POSES = { near: [8923, -5317, 0, 1.7, -4], beach: [8860, -5338, 65, 6, -6] }, REF = [8923, -5300, 0, 1.7, 5];
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const q of opt('q', 'low,medium,high,ultra').split(',')) {
  const browser = await launchGpuBrowser({ uncapped: true });
  try {
    const page = await browser.newPage(q === 'low' ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${url}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(page); if (await page.evaluate(() => !/native code/.test(String(window.requestAnimationFrame)))) throw new Error('this page times its own frames: use the plain game page');
    await page.evaluate(async () => { for (let i = 0; i < 100 && !window.__accra.animals; i++) await new Promise((r) => setTimeout(r, 100)); }); const go = async ([x, y, h, agl, p]) => { await page.evaluate(() => window.__accra.animals?.freeze(false)); await page.evaluate((o) => window.__accra.look(...o), [x, y, agl, h, p]); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(1500); await page.evaluate(() => window.__accra.animals?.freeze(true)); };
    const take = (mode) => page.evaluate(async ([m, n]) => {
      const g = window.__accra.animals?.group; if (!g) return null; const home = g.parent;
      const copies = m === 'x9' ? Array.from({ length: 8 }, () => { const c = g.clone(); c.matrixWorldNeedsUpdate = true; home.add(c); return c; }) : []; if (m === 'off') home.remove(g); // (its own update shows it again: taken out)
      const dt = []; let last = 0;
      await new Promise((r) => { let i = 0; const f = () => { for (const c of copies) c.children.forEach((k, j) => { k.visible = g.children[j].visible; }); const t = performance.now(); if (i > 20) dt.push(t - last); last = t; if (++i < n + 21) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      for (const c of copies) c.removeFromParent(); const s = window.__accra.stats(); if (!g.parent) home.add(g); dt.sort((a, b) => a - b); return { t: dt[dt.length >> 1], mean: dt.reduce((a, b) => a + b, 0) / dt.length, p10: dt[dt.length / 10 | 0], p90: dt[dt.length * 0.9 | 0], calls: s.calls, tris: s.tris };
    }, [mode, frames]);
    await go(POSES.near); await take('on'); await go(REF); await take('on'); let r0 = await take('on'); // (a round thrown away: the page just loaded is not yet itself)
    const seen = r0 ? [r0.t] : []; while (r0 && seen.length < 30) { r0 = await take('on'); seen.push(r0.t); const l = seen.slice(-4); if (l.length === 4 && Math.max(...l) - Math.min(...l) < 0.3) break; } // until four in a row agree
    console.log(`${q.padEnd(7)}settling ${seen.map((x) => x.toFixed(1)).join(' ')}`);
    if (!r0) { console.log(q, 'no animals'); continue; }
    for (const [id, p] of Object.entries(POSES)) {
      await go(p); const v = { on: [], off: [], x9: [] }, mean = { on: [], off: [], x9: [] }, ends = {}; let c = {};
      for (let r = 0; r < rounds; r++) for (const m of ['off', 'on', 'x9']) { const s = await take(m); v[m].push(s.t); mean[m].push(s.mean); ends[m] = `${s.p10.toFixed(1)}..${s.p90.toFixed(1)}`; c[m] = s; }
      console.log(`${q.padEnd(7)}${id.padEnd(6)} rounds hidden ${v.off.map((x) => x.toFixed(1)).join(' ')} | shown ${v.on.map((x) => x.toFixed(1)).join(' ')} | x9 ${v.x9.map((x) => x.toFixed(1)).join(' ')}`);
      const [on, off, x9] = [med(v.on), med(v.off), med(v.x9)];
      console.log(`${q.padEnd(7)}${id.padEnd(6)} hidden ${off.toFixed(2)} shown ${on.toFixed(2)} (${(on - off).toFixed(2)}) one drawing ${((x9 - on) / 8).toFixed(3)} ms; draws +${c.on.calls - c.off.calls}, triangles +${((c.on.tris - c.off.tris) / 1e3).toFixed(1)} k`);
      // (short frames come in short and long pairs, and their median is one or the other: the mean is what they cost)
      console.log(`${q.padEnd(7)}${id.padEnd(6)} means  hidden ${med(mean.off).toFixed(2)} shown ${med(mean.on).toFixed(2)} (${(med(mean.on) - med(mean.off)).toFixed(2)}) one drawing ${((med(mean.x9) - med(mean.on)) / 8).toFixed(3)} ms; 10%..90% of the last round: hidden ${ends.off}, shown ${ends.on}, x9 ${ends.x9}`);
    }
    await go(REF); const r1 = await take('on'); console.log(`${q.padEnd(7)}reference ${r0.t.toFixed(2)} then ${r1.t.toFixed(2)} ms${Math.abs(r0.t - r1.t) > 0.3 ? '  NOT USABLE: the machine moved' : ''}`);
  } finally { await browser.close(); }
}
