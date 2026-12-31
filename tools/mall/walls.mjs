// What lies behind the walls of the shop one stands in is left out (wasm/accra-mall/src/sight.rs), and from the walkways and the court what is round a corner: is the picture the same
// as with all of it drawn?
//   node tools/mall/walls.mjs [--q=high] [--part=0/2] [--shop=29B] [--ways=6]  (--ways: a grid of so many metres over the walkways, the court and the hall instead of the shops; from outside: ground.mjs --out)        every shop below, from its middle and by its door, four ways each, and a part of a step further on
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, [part, parts] = arg('part', '0/1').split('/').map(Number), b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.route('**/__world**', (r) => r.abort());
  await p.goto(`http://localhost:5411/playground/mall.html?ui=0&hold=1&dpr=1&q=${arg('q', 'high')}`); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 }); await p.evaluate(() => __mall.ready);
  const r = await p.evaluate(({ part, parts, shop, ways }) => {
    const M = __mall, f = M.mall.fitout, core = M.mall.core, gl = [...document.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).find(Boolean), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const grab = () => { const a = new Uint8Array(W * H * 4); M.draw(1); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const off = (p, q) => { let k = 0; for (let j = 0; j < p.length; j += 4) if (Math.abs(p[j] - q[j]) + Math.abs(p[j + 1] - q[j + 1]) + Math.abs(p[j + 2] - q[j + 2]) > 24) k++; return k; };
    const out = []; let n = 0, less = 0, all = 0;
    const look = (id, name, x, y, z, h, t) => {
      M.stand(x, y, h + t, 0, z); for (let q = 0; q < 300; q++) M.mall.fronts.move(1 / 60, new Float32Array([x, y, z])); for (let q = 0; q < 70; q++) M.draw(1);
      const w = ((t + 45) * Math.PI) / 180, go = (on) => { M.stand(x, y, h + t, 0, z); f.askWalls(on); M.draw(4); M.stand(x + 0.35 * Math.cos(w), y + 0.35 * Math.sin(w), h + t, 0, z); M.draw(4); return [grab(), M.info().triangles]; };
      const [again] = go(true), [two, t2] = go(false), [one, t1] = go(true), k = off(one, two), k2 = off(one, again); n++; less += t1; all += t2; if (k > 12 + k2 * 2) out.push(`${id} ${name}, turned ${t}: ${k} of ${W * H} (the same view twice: ${k2})`);
    };
    if (ways) { let i = 0; for (let e = -80; e < 60; e += ways) for (let n = -60; n < 95; n += ways) { if (core.from_in(e, n) !== 0 || core.unit_at(e, n) >= 0 || !core.step(e, n, 0, 0.01, 0, 0.3).length || i++ % parts !== part) continue; for (const t of [0, 90, 180, 270]) look(`${e},${n}`, 'way', e, n, core.floor(e, n), (i * 37) % 90, t); } return { n, less: Math.round(less / n), all: Math.round(all / n), out }; }
    M.shops.forEach((s, i) => {
      if (shop ? s.id !== shop : i % parts !== part) return; const a = core.arrive(i); if (!a.length || a[2] > 3) return; const d = core.door_of(i);
      for (const [name, x, y] of [['middle', a[0], a[1]], ['door', d[0] - d[2] * 0.9, d[1] - d[3] * 0.9]]) for (const t of [0, 90, 180, 270]) {
        // (the doors come to rest and the eye settles to the light first; then a part of a step on, both ways walked alike)
        look(`${s.id} ${s.name}`, name, x, y, a[2], a[3], t);
      }
    });
    return { n, less: Math.round(less / n), all: Math.round(all / n), out };
  }, { part, parts, shop: arg('shop', ''), ways: +arg('ways', 0) });
  console.log(`${r.n} views, ${r.less} triangles against ${r.all} with all drawn`); for (const l of r.out) console.log('FAIL', l); console.log(r.out.length ? `${r.out.length} FAILED` : 'all ok'); process.exitCode = r.out.length ? 1 : 0;
} finally { await b.close(); }
