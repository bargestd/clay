// What the effects cost the frame, uncapped, in play (the editor closed): six emitters (one of each kind) and a worst
// case (a dozen thick smokes at twice the size and strength, filling the view) placed in front of the camera at Black
// Star Square from the ground and from the air, against none drawn; interleaved rounds, median of 240 frames each.
//   node tools/editor/fxprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=4]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const rounds = Number(args.rounds ?? 4);
const POSES = { ground: [5.5458, -0.1932, 9, 50, -6, 40], air: [5.5440, -0.1950, 250, 50, -35, 380] };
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
  for (const [name, [lat, lon, agl, hd, pt, dist]] of Object.entries(POSES)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(`${base}?q=${args.q ?? 'high'}`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async ([la, lo, a, h, p]) => {
      const e = window.__accra.editor.host, q = e.frame.toLocal(la, lo), o = Array.isArray(q) ? { x: q[0], y: q[1] } : q;
      window.__accra.look(o.x, o.y, a, h, p);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(60000);
    }, [lat, lon, agl, hd, pt]);
    // what to place: 'six' one of each kind across the view; 'worst' a dozen thick smokes at size and strength 2
    const place = (what) => page.evaluate(async ([w, d]) => {
      const h = window.__accra.editor.host, cam = h.camera.position, fwd = new cam.constructor();
      h.camera.getWorldDirection(fwd);
      const side = (i, n, gap) => (i - (n - 1) / 2) * gap;
      const kinds = ['smoke', 'burning', 'fire', 'dust', 'spray', 'steam'];
      const list = w === 'six'
        ? kinds.map((k, i) => ({ id: 'p' + i, kind: k, x: cam.x + fwd.x * d + side(i, 6, 9) * fwd.z, y: -(cam.z + fwd.z * d - side(i, 6, 9) * fwd.x) }))
        : Array.from({ length: 12 }, (_, i) => ({ id: 'w' + i, kind: 'burning', size: 2, strength: 2, x: cam.x + fwd.x * (d + (i % 3) * 10) + side(i >> 2, 4, 12) * fwd.z, y: -(cam.z + fwd.z * (d + (i % 3) * 10) - side(i >> 2, 4, 12) * fwd.x) }));
      const f = await h.fx();
      f.set(list);
      await new Promise((r) => setTimeout(r, 2500));
      return f.particles;
    }, [what, dist]);
    const show = (on) => page.evaluate(async (v) => { (await window.__accra.editor.host.fx()).group.visible = v; }, on);
    for (const what of ['six', 'worst']) {
      const n = await place(what);
      const on = [], off = [];
      for (let r = 0; r < rounds; r++) {
        await show(true); on.push(await measure(page));
        await show(false); off.push(await measure(page));
      }
      await show(true);
      const s = await page.evaluate(() => window.__accra.stats());
      console.log(name.padEnd(6), what.padEnd(5), `${n} particles: on ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | off ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')}) | draws ${s.calls}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
