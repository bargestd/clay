// What the waste bins (Quality.wasteBins, src/render/wasteBins.ts) cost.
//   frame   one page, at each pose the bins' renderer shown and hidden in turn (--rounds pairs, 240 uncapped frames
//           each, after the page is idle): the median of the pairs' differences. Draws and triangles (all passes)
//           per side, the bins near/mid/far
//   worker  page loads A B B A, wasteBins 0 and the preset's, idle at the bench pose: the building detail's job time
//           (stats().layers.detail.genMsAvg: buildBuildingDetail, the bins' placement call included), the bins held,
//           their GPU memory
//   node tools/looks/binprof.mjs [--base=http://127.0.0.1:5371/] [--q=high] [--rounds=7] [--size=1920x1080] [--poses=...] [--worker=1]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5371/');
const rounds = Number(opt('rounds', 7));
const q = opt('q', 'high');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const POSES = {
  bench: [1452, -7145, 150, 0, -18],
  // (Nima's lanes at eye level and from 30 m: the gates' wheelies; Makola's market street: its skips and heaps)
  'nima-street': [3020, -1600, 1.7, 40, 0],
  'nima-30m': [3000, -1620, 30, 40, -35],
  'makola-street': [1460, -7150, 1.7, 200, 2],
  'madina-60m': [5180, 8130, 60, 45, -40],
};
const want = opt('poses', Object.keys(POSES).join(',')).split(',');
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 300));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const show = (page, on) => page.evaluate((on) => { window.__accra.wasteBins.group.visible = on; }, on);
const QS = 'sounds:0,engineVoices:0,sfxVoices:0';

const browser = await launchGpuBrowser({ uncapped: true });
try {
  {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error('  page error:', e.message));
    await page.goto(`${base}?harness=1&q=${q}&qset=${QS}`);
    await waitForApp(page);
    await page.waitForFunction(() => !!window.__accra.wasteBins?.geoms, null, { timeout: 120000 });
    console.log(`frame: ${q}, ${W}x${H}, ${rounds} pairs a pose; on = bins shown, off = hidden`);
    for (const id of want) {
      await show(page, true);
      await page.evaluate((p) => window.__accra.look(...p), POSES[id]);
      await page.evaluate(() => window.__accra.idle(90000));
      await measure(page);
      const on = [], off = [];
      for (let r = 0; r < rounds; r++) {
        for (const side of r % 2 === 0 ? [true, false] : [false, true]) { await show(page, side); (side ? on : off).push(await measure(page)); }
      }
      await show(page, true); await measure(page);
      const sOn = await page.evaluate(() => { const A = window.__accra, s = A.stats(); return { calls: s.calls, tris: s.tris, shown: [...A.wasteBins.shown], total: A.wasteBins.total }; });
      await show(page, false); await measure(page);
      const sOff = await page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris }; });
      const d = med(on.map((v, i) => v - off[i]));
      console.log(`${id.padEnd(14)} off ${med(off).toFixed(2)} ms  on ${med(on).toFixed(2)} ms  paired ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   pairs ${on.map((v, i) => (v - off[i]).toFixed(2)).join(' ')}   draws ${sOff.calls} -> ${sOn.calls}, triangles ${(sOff.tris / 1e6).toFixed(3)} -> ${(sOn.tris / 1e6).toFixed(3)} M, bins near/mid/far ${sOn.shown.join('/')} of ${sOn.total} held`);
    }
    await page.close();
  }
  if (opt('worker', '1') === '1') {
    console.log('worker: page loads A B B A, idle at the bench pose');
    const res = { 0: [], 1: [] };
    for (const side of [0, 1, 1, 0]) {
      const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      await page.goto(`${base}?harness=1&q=${q}&qset=${QS}${side ? '' : ',wasteBins:0'}`);
      await waitForApp(page);
      await page.evaluate((p) => window.__accra.look(...p), POSES.bench);
      await page.evaluate(() => window.__accra.idle(120000));
      await page.waitForTimeout(3000);
      const s = await page.evaluate(() => { const A = window.__accra, s = A.stats(), d = s.layers.detail; return { genMs: d.genMsAvg, ready: d.ready, mem: s.memory?.wastebins ?? 0, total: A.wasteBins?.total ?? 0, heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0 }; });
      res[side].push(s);
      console.log(`  ${side ? 'bins on ' : 'bins off'}: detail ${s.genMs.toFixed(2)} ms/chunk over ${s.ready} chunks, bins held ${s.total}, their GPU memory ${(s.mem / 1048576).toFixed(2)} MB, JS heap ${s.heap.toFixed(0)} MB`);
      await page.close();
    }
    const m = (k) => res[k].reduce((a, s) => a + s.genMs, 0) / res[k].length;
    console.log(`worker: detail job ${m(0).toFixed(2)} -> ${m(1).toFixed(2)} ms/chunk (${(m(1) - m(0) >= 0 ? '+' : '')}${(m(1) - m(0)).toFixed(2)})`);
  }
} finally {
  await browser.close();
}
