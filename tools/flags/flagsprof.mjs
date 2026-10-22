// What the flags cost (src/render/flags): one page with them on, at each pose their group hidden and shown in turn
// (8 pairs of 120 frames, uncapped; hidden from the shadow passes too), the median of the pairs' differences, with draw
// calls and triangles; the poses are the landmarks' (tools/flags/poses.json) and four canoes put down off Black Star
// Square (their twelve flags afloat and on the sand), and a pose with none in sight (it should cost nothing).
//   node tools/flags/flagsprof.mjs [--base=http://127.0.0.1:5193/] [--q=high] [--pairs=8]
import { readFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const preset = args.q ?? 'high';
const VIEW = { high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
const poses = JSON.parse(await readFile(new URL('./poses.json', import.meta.url), 'utf8')).filter((p) => /-0$|-2$/.test(p.id));
poses.push({ id: 'canoes', x: 2975, y: -7265, agl: 1.7, heading: 160, pitch: -4 }, { id: 'none (Ring Road)', x: 1089, y: -4328, agl: 1.7, heading: 77, pitch: 2 });
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: VIEW[preset] ?? VIEW.high });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${preset}`);
  await waitForApp(page);
  await page.evaluate(async () => (await window.__accra.assets()).set([
    { id: 't1', asset: 'accra/canoe#18', x: 2985, y: -7281, dz: 0, turn: 0.3, scale: [1, 1, 1] }, { id: 't2', asset: 'accra/canoe#19', x: 3000, y: -7280, dz: 0, turn: 0.1, scale: [1, 1, 1] },
    { id: 't3', asset: 'accra/canoe#20', x: 2990, y: -7320, dz: 0, turn: 1.2, scale: [1, 1, 1] }, { id: 't4', asset: 'accra/canoe#21', x: 3010, y: -7335, dz: 0, turn: -0.6, scale: [1, 1, 1] }]));
  console.log(`${preset}, in one page: the flags hidden / shown, ${args.pairs ?? 8} pairs of 120 frames a pose (median of the pairs' differences, ms)`);
  for (const p of poses) {
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    const r = await page.evaluate(async (pairs) => {
      const frames = (n) => new Promise((res) => { const dt = []; let last = performance.now(), k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < n) requestAnimationFrame(f); else res(dt.sort((a, b) => a - b)[dt.length >> 1]); }; requestAnimationFrame(f); });
      const g = window.__accra.flags.group, off = [], on = [];
      await new Promise((res) => setTimeout(res, 800));
      let sOff = null, sOn = null;
      for (let k = 0; k < pairs; k++) {
        g.visible = false; await frames(20); off.push(await frames(120)); sOff = window.__accra.stats();
        g.visible = true; await frames(20); on.push(await frames(120)); sOn = window.__accra.stats();
      }
      const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
      return { off: med(off), diff: med(on.map((v, i) => v - off[i])), dOff: sOff.calls, dOn: sOn.calls, tOff: sOff.tris, tOn: sOn.tris, cpu: sOn.cpuMs?.frame ?? -1,
        levels: window.__accra.flags.shown.join(' '), n: window.__accra.flags.count };
    }, Number(args.pairs ?? 8));
    console.log(`${p.id.padEnd(17)} frame ${r.off.toFixed(2)}  flags ${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(2)}  draws ${r.dOff} -> ${r.dOn}  tris ${(r.tOff / 1e6).toFixed(3)} -> ${(r.tOn / 1e6).toFixed(3)} M  levels ${r.levels} (of ${r.n})`);
  }
  // the page's own cost a frame: update() timed over 600 calls at the busiest pose
  const ms = await page.evaluate(() => {
    const f = window.__accra.flags, c = window.__accra.editor?.host?.camera?.position ?? { x: 2975, y: 3, z: 7265 };
    const t0 = performance.now();
    for (let i = 0; i < 600; i++) f.update(c, 215, 4.5, i / 60);
    return (performance.now() - t0) / 600;
  });
  console.log(`update() on the page: ${(ms * 1000).toFixed(1)} µs a call (the camera still: the wind, the clock)`);
} finally {
  await browser.close();
}
