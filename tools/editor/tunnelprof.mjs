// What placed tunnels cost the frame, uncapped, in play (the editor closed), at fixed poses: N of Clay's tunnels
// round the view (each finish in turn), drawn and hidden in turn (interleaved rounds), with the time to build them (main
// thread) and the draws and memory they add.
//   node tools/editor/tunnelprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--n=20] [--rounds=3]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const n = Number(args.n ?? 20);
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
      const l = await window.__accra.editor.host.tunnels(), h = window.__accra.editor.host, types = ['rock', 'concrete', 'brick', 'stone', 'modern'];
      const list = [];
      for (let i = 0; i < N; i++) { const x = at[0] + 120 + (i % 5) * 110, y = at[1] + 120 + Math.floor(i / 5) * 90; list.push({ id: `t${i}`, x, y, z: h.terrain.heightAt(x, y) + 4, turn: (i * 0.7) % 3.14, type: types[i % 5], length: 80, width: 12, height: 10 }); }
      const t0 = performance.now();
      l.set(list);
      const ms = performance.now() - t0;
      
      return { ms, objects: 1 };
    }, [n, p]);
    await page.evaluate(() => window.__accra.idle(30000));
    const on = [], off = [];
    let sOn = null, sOff = null;
    for (let r = 0; r < rounds; r++) {
      await page.evaluate(async () => { (await window.__accra.editor.host.tunnels()).mesh.visible = true; });
      on.push(await measure(page));
      sOn = await page.evaluate(() => window.__accra.stats());
      await page.evaluate(async () => { (await window.__accra.editor.host.tunnels()).mesh.visible = false; });
      off.push(await measure(page));
      sOff = await page.evaluate(() => window.__accra.stats());
    }
    await page.close();
    console.log(name.padEnd(6), `${n} tunnels (built in ${built.ms.toFixed(1)} ms, ${built.objects} draws' objects) | shown ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | hidden ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})`,
      `| draws ${sOff.calls} -> ${sOn.calls} | tunnels ${JSON.stringify(sOn.memory?.tunnels ?? null)} B, tris ${(sOff.tris / 1e6).toFixed(2)}M -> ${(sOn.tris / 1e6).toFixed(2)}M`);
  }
} finally {
  await browser.close();
}
