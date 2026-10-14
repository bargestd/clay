// What bridges cost the frame, uncapped, in play (the editor closed), at fixed poses: N of Clay's bridges (its five
// structures in turn, 200 m long) round the view, built in the worker with the drawn roads, drawn and hidden in turn
// (interleaved rounds), with the worker's time and the triangles they add. Needs the dev server (it imports Clay's
// createBridge from the page's own modules).
//   node tools/editor/bridgeprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--n=10] [--rounds=3]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const n = Number(args.n ?? 10);
const rounds = Number(args.rounds ?? 3);
const POSES = { street: [1820, -5470, 25, 30, -8], air: [1700, -5700, 300, 25, -30] };

const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  for (const [name, p] of Object.entries(POSES)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${base}?q=${preset}`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(60000); }, p);
    const built = await page.evaluate(async ([N, at]) => {
      const { createBridge } = await import('/src/editor/vendor/sculptor/modules/bridges/bridgeEditing.ts');
      const { applyBridgeStructure } = await import('/src/editor/vendor/sculptor/modules/bridges/bridgeClasses.ts');
      const h = window.__accra.editor.host, kinds = ['beam', 'arch', 'truss', 'suspension', 'cable-stayed'], list = [];
      for (let i = 0; i < N; i++) {
        const x = at[0] + 150 + (i % 5) * 120, y = at[1] + 150 + Math.floor(i / 5) * 160;
        const e = createBridge([x, h.terrain.heightAt(x, y) + 14, -y]);
        list.push({ ...e, rotation: [0, (i * 0.9) % 3.1, 0], data: { ...applyBridgeStructure(e.data, kinds[i % 5]), length: 200 } });
      }
      const d = h.drawnRoads;
      const done = new Promise((res) => { d.onBuilt = (r, ms) => res({ ms, tris: r.bridges?.tris ?? 0, count: r.bridges?.count ?? 0 }); });
      d.set(list);
      return done;
    }, [n, p]);
    await page.evaluate(() => window.__accra.idle(30000));
    const on = [], off = [];
    let sOn = null, sOff = null;
    for (let r = 0; r < rounds; r++) {
      await page.evaluate(() => { window.__accra.editor.host.drawnRoads.group.visible = true; });
      on.push(await measure(page));
      sOn = await page.evaluate(() => window.__accra.stats());
      await page.evaluate(() => { window.__accra.editor.host.drawnRoads.group.visible = false; });
      off.push(await measure(page));
      sOff = await page.evaluate(() => window.__accra.stats());
    }
    await page.close();
    console.log(name.padEnd(6), `${built.count} bridges (worker ${built.ms.toFixed(0)} ms, ${built.tris} triangles) | shown ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | hidden ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})`,
      `| draws ${sOff.calls} -> ${sOn.calls} | drawnRoads ${JSON.stringify(sOn.memory?.drawnRoads ?? null)} B`);
  }
} finally {
  await browser.close();
}
