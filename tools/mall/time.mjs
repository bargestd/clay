// What the mall costs: uncapped frame intervals (the mean of each run, since frames come in bursts; the middle run of the rounds) at fixed places, whole against without its goods and without its bounced light, taken in turns.
//   node tools/mall/time.mjs [--q=low,medium,high,ultra] [--rounds=3] [--frames=12] [--extra="&racks=0"] [--only=goods,glass] [--at="Court,TrolleyMax aisle"] (or any of the page's views)
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser({ uncapped: true });
try {
  for (const q of arg('q', 'low,medium,high,ultra').split(',')) {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.route('**/__world**', (r) => r.abort());
    await p.goto(`http://localhost:5411/playground/mall.html?ui=0&hold=1&dpr=1&q=${q}${arg('extra', '')}`); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 }); await p.evaluate(() => { __mall.draw(3); }); await p.waitForTimeout(1200);
    const out = await p.evaluate(async ({ rounds, frames, only, places }) => {
      const M = __mall, med = (a) => a.sort((x, y) => x - y)[a.length >> 1], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, rows = [];
      // (six frames drawn and then one pixel read back, which waits until the GPU has drawn them all: the frame intervals alone came in bursts and swung tenfold)
      const gl = [...document.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).find(Boolean), px = new Uint8Array(4);
      const run = (n) => new Promise((done) => { const t = []; const f = () => { const a = performance.now(); M.draw(6); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push((performance.now() - a) / 6); if (t.length < n + 2) requestAnimationFrame(f); else done(t.slice(2)); }; requestAnimationFrame(f); });
      const V = M.variants, set = (k) => { for (const f of Object.values(V)) f(true); if (k !== 'all') V[k](false); };
      // (into a shop by its door: metres in, metres across, the way turned)
      const into = (id, t, s, turn) => () => { const i = M.shops.findIndex((x) => x.id === id), d = M.mall.core.door_of(i); M.stand(d[0] - d[2] * t - d[3] * s, d[1] - d[3] * t + d[2] * s, (Math.atan2(-d[2], -d[3]) * 180) / Math.PI + turn, -4); };
      const all = { ...Object.fromEntries(M.views.map((v) => [v, () => M.view(v)])), 'Main door': () => M.view('Main door'), 'West door': () => M.view('West door'), 'Court': () => M.view('Court tables'), 'In Slimfitti': into('14', 1.4, 0, 0), 'Cedi Later': into('39A', 0.6, 0, 0), 'Dispenser': into('66/67', 5.05, -4.6, -90), 'Toys': into('10', 2.2, 0, 60), 'Bank door': into('66/67', 1.2, 0, 0), 'Bank middle': into('66/67', 7, 0, 0), 'Bank back': into('66/67', 13, 0, 180), 'Mirror wigs': into('43B', 3.2, 0, -45), 'Mirror make-up': into('43A', 3.2, 0, -35), 'TrolleyMax tills': into('46', 2, 0, 0), 'TrolleyMax aisle': into('46', 14, -1.6, 0), 'In Señor Shito': into('62-64', 2, 0, 0), 'TrolleyMax fridges': into('46', 47, -1.6, 0), 'Bottle shop': into('51', 1.6, 0, 0), 'At the fridge': into('46', 48, -1.6, 0), 'Computer shop': into('22', 1.6, 0, 0), 'Appliances': into('4', 1.6, 0, 0), 'Beds': into('39', 3, 0.5, 20), 'Shoes': into('39B', 2, 0, 0), 'Clothes': into('42', 6, 0, 30), 'Homeware': into('16', 2, 0, 0), 'Sports': into('1B', 1.4, 0, 0), 'Photo': into('2', 1.4, 0, 0), 'Electronics': into('20', 1.4, 0, 0), 'Watches': into('59', 1.4, 0, 0) };
      const at = Object.fromEntries(Object.entries(all).filter(([k]) => !places || places.split(',').includes(k)));
      for (const [name, go] of Object.entries(at)) {
        go(); set('all'); await run(6);
        const got = Object.fromEntries(['all', ...only.split(',').filter((k) => V[k])].map((k) => [k, []])); let every = [];
        for (let r = 0; r < rounds; r++) for (const k of Object.keys(got)) { set(k); const t = await run(frames); got[k].push(med([...t])); if (k === 'all') every.push(...t); }
        set('all'); await run(3); every.sort((x, y) => x - y); const i = M.info();
        rows.push({ at: name, spread: `${Math.min(...got.all).toFixed(2)} to ${Math.max(...got.all).toFixed(2)}`, ms: +med(got.all).toFixed(2), worst: +every.at(-1).toFixed(1), ...Object.fromEntries(Object.keys(got).slice(1).map((k) => ['no ' + k, +med(got[k]).toFixed(2)])), draws: i.calls, triangles: i.triangles });
      }
      return rows;
    }, { rounds: +arg('rounds', 3), frames: +arg('frames', 12), only: arg('only', 'goods,bounce,lamps,mall'), places: arg('at', '') });
    console.log(q); console.table(out); await p.close();
  }
} finally { await b.close(); }
