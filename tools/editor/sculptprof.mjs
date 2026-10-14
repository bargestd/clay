// What the editor's sculpting costs the frame, uncapped, in play (the editor closed), at fixed poses: the terrain
// without the sculpt code (SCULPT 0), with a sculpted block in view, and with the code in but no tile (one fetch a
// vertex). The sculpted/empty pair is interleaved (the layer's eye); the first is taken once (the define cannot be taken
// out again without a reload) and again on a fresh page at the end, to see the drift.
//   node tools/editor/sculptprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=3]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);
const POSES = { bench: [1452, -7145, 150, 0, -18], air: [2500, -2000, 600, 25, -25] };

const browser = await launchGpuBrowser({ uncapped: true });
const open = async () => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?q=${preset}`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  return page;
};
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const look = (page, p) => page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(60000); }, p);
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  for (const [name, p] of Object.entries(POSES)) {
    let page = await open();
    await look(page, p);
    const none = await measure(page);
    // a stroke where the view looks (a raise of 15 m over 120 m), the editor closed again
    await page.evaluate(async () => {
      const h = window.__accra.editor.host, c = h.canvas.getBoundingClientRect(), q = h.pick(c.left + c.width / 2, c.top + c.height * 0.6);
      const ext = await import('/src/editor/extensions.ts');
      window.__accra.editor.store.getState().setBrush({ radius: 120, strength: 3, falloff: 0.5 });
      const t = ext.strokeToolFor('sculpt.raise');
      t.begin({ x: q.x, y: 0, z: q.z }, false);
      for (let k = 1; k <= 5; k++) { await new Promise((r) => setTimeout(r, 40)); t.move({ x: q.x + k * 30, y: 0, z: q.z }, false); }
      t.end();
      await new Promise((r) => setTimeout(r, 3000));
      await window.__accra.idle(60000);
    });
    const id = await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).find((e) => e.kind === 'terrain' && e.data.sculpt)?.id);
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await page.evaluate((i) => window.__accra.editor.store.getState().updateEntities([i], { visible: true }, null), id);
      on.push(await measure(page));
      await page.evaluate((i) => window.__accra.editor.store.getState().updateEntities([i], { visible: false }, null), id);
      off.push(await measure(page));
    }
    const s = await page.evaluate(() => window.__accra.stats());
    await page.close();
    page = await open();
    await look(page, p);
    const none2 = await measure(page);
    await page.close();
    console.log(name.padEnd(5), `no sculpt code ${none.toFixed(2)} / ${none2.toFixed(2)} ms | sculpted block in view ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | code in, no tile ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')}) | ${s.calls} draws, GPU ${s.gpuMemMB.toFixed(0)} MB`);
  }
} finally {
  await browser.close();
}
