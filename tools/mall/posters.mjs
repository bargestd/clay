// Every shop poster of the mall as a shopper sees it, from two metres in front of it.   node tools/mall/posters.mjs <out folder> [--q=high] [--part=0/2] [--only=401,503]
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), out = process.argv[2], q = arg('q') ?? 'high', [part, of] = (arg('part') ?? '0/1').split('/').map(Number), b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 600, height: 700 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.route('**/__world**', (r) => r.abort());
  await p.goto(`http://localhost:5411/playground/mall.html?ui=0&hold=1&dpr=1&q=${q}`); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 }); await p.evaluate(() => __mall.ready);
  // (one of each on the shops' walls, else in a window; and the large ones in the upper gallery)
  const at = await p.evaluate(() => { const m = {}, up = []; for (const r of __mall.mall.fitout.boards) if (r[5] > 1.3 && r[7] >= 400 && r[7] < 600) up.push(r); else if (r[7] >= 400 && r[7] < 600 && (!m[r[7]] || r[5] > m[r[7]][5])) m[r[7]] = r; return [...Object.values(m), ...up]; }), only = arg('only')?.split(',').map(Number);
  for (const [i, r] of at.filter((r) => !only || only.includes(r[7])).entries()) { if (i % of !== part) continue;
    // (from the free spot nearest to straight before it, before whichever copy of it has one)
    const off = await p.evaluate(([id, big]) => { let best = [9e9];
      for (const [x, y, z, dx, dy, w, , n] of __mall.mall.fitout.boards) if (n === id && w > 1.3 === big) for (const d of [2, 1.6, 1.3, 2.5, 3.2]) for (const e of [0, 0.7, -0.7, 1.4, -1.4]) { const l = z - 1.5, ax = x + dy * d + dx * e, ay = y - dx * d + dy * e; __mall.stand(ax, ay, 0, 0, l); const s = __mall.state, m = Math.hypot(s.x - ax, s.y - ay) * 4 + Math.abs(e) + Math.abs(d - 2) * 0.5 + (w < 1 ? 0.3 : 0); if (m < best[0]) best = [m, ax, ay, (Math.atan2(x - ax, y - ay) * 180) / Math.PI, -4, l]; }
      __mall.stand(...best.slice(1)); __mall.draw(12); return best[0]; }, [r[7], r[5] > 1.3]); if (off > 2) console.log(r[7], 'nowhere to stand before it', off.toFixed(1));
    await p.screenshot({ path: `${out}/${q}-${r[7]}${r[5] > 1.3 ? '-up' : ''}.jpg`, type: 'jpeg', quality: 88 }); }
} finally { await b.close(); }
