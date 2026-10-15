// What the buoyancy costs (src/gen/place/buoy.ts): sixty canoes placed on the sea off Jamestown, the frame with their
// buoyancy asked for twenty times a second against without (the clock's swell), uncapped, interleaved rounds, median of
// 240 frames each; and the place worker's answer time for one ask. And the view from under the water against above it,
// at the same spot.
//   node tools/editor/buoyprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=4]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const rounds = Number(args.rounds ?? 4);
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
  await page.goto(`${base}?q=${args.q ?? 'high'}#@5.5330,-0.2100,40,180,-25`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  // sixty canoes on the sea in front of the camera, then the camera low over them
  const at = await page.evaluate(async () => {
    const h = window.__accra.editor.host, c = h.camera.position, { placeLibraryAsset } = await import('/src/editor/modules/placedAssets.tsx');
    let z = c.z; while (h.terrain.heightAt(c.x, -z) > -2.5) z += 5;
    for (let i = 0; i < 60; i++) {
      const x = c.x + ((i % 10) - 4.5) * 14, zz = z + 20 + Math.floor(i / 10) * 18;
      placeLibraryAsset('accra/canoe#' + (18 + (i % 4)), [x, h.terrain.heightAt(x, -zz), zz]);
    }
    await new Promise((r) => setTimeout(r, 4000));
    h.camera.position.set(c.x, 6, z); h.cam.yaw = Math.PI; h.cam.pitch = -0.2; h.cam.applyRotation();
    await new Promise((r) => setTimeout(r, 2500));
    return [c.x, z];
  });
  const floating = await page.evaluate(async () => (await window.__accra.editor.host.placedAssets()).floating);
  const set = (on) => page.evaluate(async (v) => {
    const pa = await window.__accra.editor.host.placedAssets();
    if (!pa.__floating) pa.__floating = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(pa), 'floating').get;
    Object.defineProperty(pa, 'floating', { configurable: true, get: v ? pa.__floating : () => 0 });
  }, on);
  const on = [], off = [];
  for (let r = 0; r < rounds; r++) {
    await set(true); on.push(await measure(page));
    await set(false); off.push(await measure(page));
  }
  await set(true);
  const ask = await page.evaluate(async () => {
    const { place } = await import('/src/render/placeWorker.ts'), h = window.__accra.editor.host, pa = await h.placedAssets(), g = h.gpuSea(), t = [];
    for (let i = 0; i < 20; i++) { const t0 = performance.now(); await place({ type: 'buoy', gen: pa.buoyGen, t: performance.now() / 1000, sea: g.ocean.waveState(), inland: null }); t.push(performance.now() - t0); }
    t.sort((a, b) => a - b);
    return { med: +t[10].toFixed(2), max: +t[19].toFixed(2) };
  });
  console.log(`buoyancy: ${floating} floating batches (60 canoes): on ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | off ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')}) | an ask answered in ${ask.med} ms (worst ${ask.max})`);
  // under the water against above it
  const pose = (y) => page.evaluate(async ([p, yy]) => { const h = window.__accra.editor.host; h.camera.position.set(p[0], yy, p[1] + 60); h.cam.yaw = 0; h.cam.pitch = -0.1; h.cam.applyRotation(); await new Promise((r) => setTimeout(r, 1500)); }, [at, y]);
  const under = [], above = [];
  for (let r = 0; r < rounds; r++) {
    await pose(-2.5); under.push(await measure(page));
    await pose(3); above.push(await measure(page));
  }
  // (and under the water with the camera's far plane at 200 m: what the murk lets through)
  const nearFar = [];
  for (let r = 0; r < rounds; r++) {
    await pose(-2.5);
    await page.evaluate(() => { const c = window.__accra.editor.host.camera; c.far = 200; c.updateProjectionMatrix(); });
    nearFar.push(await measure(page));
    await page.evaluate(() => { const c = window.__accra.editor.host.camera; c.far = 90000; c.updateProjectionMatrix(); });
  }
  console.log(`under the water, far plane 200 m: ${med(nearFar).toFixed(2)} ms (${nearFar.map((v) => v.toFixed(2)).join('/')})`);
  console.log(`under the water: ${med(under).toFixed(2)} ms (${under.map((v) => v.toFixed(2)).join('/')}) | above it ${med(above).toFixed(2)} ms (${above.map((v) => v.toFixed(2)).join('/')})`);
} finally {
  await browser.close();
}
