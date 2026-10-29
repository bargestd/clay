// What the cars of the Assets panel's Cars section (src/editor/carLibrary.ts) cost the frame when placed, uncapped, in
// play (the editor closed), on Black Star Square: one car at the distance View puts the camera, and every car that
// loads in a row seen from where Levels would put it, at each level of detail; shown and hidden in turn (interleaved
// rounds), with the draws and triangles they add. Nothing is saved.
//   node tools/editor/carsprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=3]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);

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
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?q=${preset}#@5.546900,-0.192300,40,0,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  const cars = await page.evaluate(async () => (await (await fetch(`${window.__accra.editor.host.dataRoot}cars/cars.json`)).json()).cars.map((c) => ({ id: c.id, len: c.size[0] })));
  // the square's middle (local metres)
  const at = await page.evaluate(() => { const p = window.__accra.editor.host.frame.toLocal(5.5466, -0.1931); return Array.isArray(p) ? p : [p.x, p.y]; });
  // placing with View in the editor (its drawer made and warmed when it opened, as Kobina has it): the longest frame
  // from the click until the car is drawn, each car the first time (its model made then) and again (made already)
  await page.evaluate(async () => { await window.__accra.editor.setOpen(true); await new Promise((r) => setTimeout(r, 5000)); });
  for (const id of ['2008-toyota-yaris-s', 'car-hyundai-accent', 'hyundai-ix35-tucson', '2008-toyota-yaris-s']) {
    const r = await page.evaluate(async ([id, at]) => {
      const m = await import('/src/editor/carLibrary.ts'), h = window.__accra.editor.host, a = await h.placedAssets();
      await m.loadCars();
      let worst = 0, last = performance.now(), on = true;
      const f = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (on) requestAnimationFrame(f); };
      requestAnimationFrame(f);
      await new Promise((r) => setTimeout(r, 300));
      worst = 0;
      const t0 = performance.now(), n0 = a.count;
      m.placeCar(id, 0, [at[0], h.terrain.heightAt(at[0], at[1]), -at[1]]);
      while (a.count <= n0 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 20));
      const ms = performance.now() - t0;
      await new Promise((r) => setTimeout(r, 500));
      on = false;
      window.__accra.editor.store.getState().undo();
      await new Promise((r) => setTimeout(r, 1500));
      return { ms, worst };
    }, [id, at]);
    console.log(`View ${id}: drawn after ${r.ms.toFixed(0)} ms, longest frame meanwhile ${r.worst.toFixed(1)} ms`);
  }
  await page.evaluate(async () => { await window.__accra.editor.setOpen(false); });
  const cases = [
    { name: 'one car, full', list: [{ id: '2008-toyota-yaris-s', level: 0 }], view: [at[0], at[1] - 6.5, 2.9, 0, -22] },
    ...[0, 1, 2].map((lv) => ({ name: `every car, level ${lv}`, list: cars.map((c) => ({ id: c.id, level: lv })), view: [at[0], at[1] - 34, 6, 0, -10] })),
  ];
  for (const c of cases) {
    const built = await page.evaluate(async ([list, at]) => {
      const a = await window.__accra.editor.host.placedAssets();
      const recs = list.map((x, i) => ({ id: `car${i}`, asset: x.level ? `car/${x.id}/lod${x.level}` : `car/${x.id}`, x: at[0] + (i - (list.length - 1) / 2) * 6, y: at[1], dz: 0, turn: 0.7 - Math.PI / 2, scale: [1, 1, 1], fit: false }));
      let worst = 0, last = performance.now(), on = true;
      const f = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (on) requestAnimationFrame(f); };
      requestAnimationFrame(f);
      const t0 = performance.now();
      await a.set(recs);
      const ms = performance.now() - t0;
      await new Promise((r) => setTimeout(r, 100));
      on = false;
      const made = (await Promise.all(recs.map((r) => a.template(r.asset)))).filter(Boolean).length;
      return { ms, worst, made, n: recs.length };
    }, [c.list, at]);
    await page.evaluate((v) => window.__accra.look(...v), c.view);
    await page.evaluate(() => window.__accra.idle(30000));
    await page.waitForTimeout(1500);
    const on = [], off = [];
    let sOn = null, sOff = null;
    for (let r = 0; r < rounds; r++) {
      await page.evaluate(async () => { const a = await window.__accra.editor.host.placedAssets(); a.group.visible = true; a.update(window.__accra.editor.host.camera.position); });
      on.push(await measure(page));
      sOn = await page.evaluate(() => window.__accra.stats());
      await page.evaluate(async () => { (await window.__accra.editor.host.placedAssets()).group.visible = false; });
      off.push(await measure(page));
      sOff = await page.evaluate(() => window.__accra.stats());
    }
    console.log(c.name.padEnd(20), `${built.made}/${built.n} made (build ${built.ms.toFixed(0)} ms, longest frame ${built.worst.toFixed(1)} ms)`,
      `| shown ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | hidden ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})`,
      `| draws ${sOff.calls} -> ${sOn.calls}, tris ${(sOff.tris / 1e6).toFixed(3)}M -> ${(sOn.tris / 1e6).toFixed(3)}M | assets MB ${((sOn.memory?.assets ?? 0) / 1e6).toFixed(1)}`);
  }
  await page.evaluate(async () => (await window.__accra.editor.host.placedAssets()).set([]));
} finally {
  await browser.close();
}
