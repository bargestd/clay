// What the mall's loose things and its hearing cost: uncapped frame intervals in the food court, with them and without in turns, standing still and while a dozen chairs
// are being thrown about; and the main thread's own ms a frame in them. About 20 s a preset.   node tools/mall/moveprof.mjs [--q=low,medium,high,ultra] [--rounds=3]
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser({ uncapped: true }), rows = [];
try {
  for (const q of arg('q', 'low,medium,high,ultra').split(',')) {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.route('**/__world**', (r) => r.abort());
    await p.goto(`http://localhost:5411/playground/mall.html?ui=0&dpr=1&q=${q}`); await p.waitForFunction(() => window.__mall?.loose?.ready, null, { timeout: 60000 }); await p.mouse.click(5, 5); await p.waitForTimeout(1000);
    rows.push({ q, ...(await p.evaluate(async (rounds) => {
      const M = __mall, L = M.loose, t = M.state, S = M.sound(); let own = 0, longest = 0;
      const timed = (o, k) => { const f = o[k].bind(o); o[k] = (...a) => { const s = performance.now(); const r = f(...a); const d = performance.now() - s; own += d; longest = Math.max(longest, d); return r; }; };
      timed(L, 'step'); timed(L, 'heard'); if (S) timed(S, 'frame');
      // (the chair with most chairs round it, seen level)
      const c = []; for (let l = 0; l < 400; l++) { const m = M.mall.fitout.copies(l, 0, 6); if (m) for (let i = 0; i < m.count; i++) { const a = m.instanceMatrix.array, j = i * 16; c.push([a[j + 12], -a[j + 14], a[j + 13]]); } }
      let best = c[0], most = 0; for (const o of c) { const n = c.filter((q) => Math.hypot(q[0] - o[0], q[1] - o[1]) < 3.4 && Math.abs(q[2] - o[2]) < 1).length; if (n > most) { most = n; best = o; } }
      Object.assign(t, { x: best[0], y: best[1], z: best[2], pitch: -12 }); const spot = { ...t }; let moved = 0, gave = 0; await new Promise((r) => setTimeout(r, 1200));
      const frames = (n) => new Promise((done) => { const v = []; let last = 0; own = 0; longest = 0; const f = (now) => { if (last) v.push(now - last); last = now; if (v.length < n) requestAnimationFrame(f); else { v.sort((a, b) => a - b); done({ p50: v[n >> 1], p99: v[Math.floor(n * 0.99)], own: own / n, longest }); } }; requestAnimationFrame(f); });
      const out = { off: [], still: [], thrown: [] };
      for (let r = 0; r < rounds; r++) {
        Object.assign(t, spot); M.variants.loose(false); await new Promise((r) => setTimeout(r, 300)); out.off.push(await frames(240));
        M.variants.loose(true); await new Promise((r) => setTimeout(r, 700)); out.still.push(await frames(240));
        // (somebody running to and fro through the tables)
        let on = true, a = 0; const run = () => { if (!on) return; a += 0.035; t.x = spot.x + Math.sin(a) * 4; t.y = spot.y + Math.sin(a * 2.3) * 2.5; setTimeout(run, 16); }; run(); out.thrown.push(await frames(240)); on = false; moved = Math.max(moved, M.mall.core.loose_count()[2]); gave = Math.max(gave, L.stats.given); out.ms = Math.max(out.ms ?? 0, L.stats.ms); L.tidy(t.x, t.y);
      }
      const med = (k, f) => +out[k].map((o) => o[f]).sort((x, y) => x - y)[rounds >> 1].toFixed(2);
      return { 'off p50': med('off', 'p50'), 'still p50': med('still', 'p50'), 'stirred p50': med('thrown', 'p50'), 'off p99': med('off', 'p99'), 'still p99': med('still', 'p99'), 'stirred p99': med('thrown', 'p99'), 'main ms still': med('still', 'own'), 'main ms stirred': med('thrown', 'own'), longest: med('thrown', 'longest'), 'worker ms': +out.ms.toFixed(2), given: gave, moved };
    }, +arg('rounds', 3))) }); if (rows.at(-1).moved < 5) throw new Error(`${q}: only ${rows.at(-1).moved} things moved: the stirred column says nothing`); await p.close();
  }
  console.table(rows);
} finally { await b.close(); }
