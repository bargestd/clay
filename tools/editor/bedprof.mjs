// What the bed under gpuocean's water costs the terrain (src/render/terrain.ts, uWaterOwn: the bed painted where the
// ground is under the water, against the old painted water), uncapped, in play, at the Jamestown shore and over the
// Korle lagoon; interleaved rounds, median of 240 frames each. And the place worker's answer for the city's sound
// (src/gen/place/cityAmb.ts): the time from the ask to the answer, at the same poses.
//   node tools/editor/bedprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=4]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const rounds = Number(args.rounds ?? 4);
const POSES = { shore: [5.5370, -0.2120, 120, 180, -22], lagoon: [5.5560, -0.2185, 220, 190, -25] };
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
  for (const [name, [lat, lon, agl, hd, pt]] of Object.entries(POSES)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(`${base}?q=${args.q ?? 'high'}`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async ([la, lo, a, h, p]) => {
      const e = window.__accra.editor.host, q = e.frame.toLocal(la, lo), o = Array.isArray(q) ? { x: q[0], y: q[1] } : q;
      window.__accra.look(o.x, o.y, a, h, p);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(60000);
    }, [lat, lon, agl, hd, pt]);
    // (the frame loop sets uWaterOwn from gpuocean every frame: held here by wrapping the terrain's setter)
    const own = (v) => page.evaluate((x) => { const t = window.__accra.editor.host.terrainR(); t.setWaterOwned = () => { t.u.uWaterOwn.value = x; }; }, v);
    const bed = [], old = [];
    for (let r = 0; r < rounds; r++) {
      await own(1); bed.push(await measure(page));
      await own(0); old.push(await measure(page));
    }
    const ask = await page.evaluate(async () => {
      const { place } = await import('/src/render/placeWorker.ts'), c = window.__accra.editor.host.camera.position, t = [];
      await place({ type: 'citynear', x: c.x, y: -c.z });
      for (let i = 0; i < 20; i++) { const t0 = performance.now(); await place({ type: 'citynear', x: c.x + i, y: -c.z }); t.push(performance.now() - t0); }
      t.sort((a, b) => a - b);
      return { med: +t[10].toFixed(2), max: +t[19].toFixed(2), answer: await place({ type: 'citynear', x: c.x, y: -c.z }) };
    });
    await page.close();
    console.log(name.padEnd(6), `bed ${med(bed).toFixed(2)} ms (${bed.map((v) => v.toFixed(2)).join('/')}) | old painted water ${med(old).toFixed(2)} ms (${old.map((v) => v.toFixed(2)).join('/')}) | city sound ask ${ask.med} ms (worst ${ask.max}) ${JSON.stringify(ask.answer)}`);
  }
} finally {
  await browser.close();
}
