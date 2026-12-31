// The mall's loose things lying about: each kind taken up where it stands, let fall before the eye and shot from close by once it lies still.
//   node tools/mall/tipped.mjs <existing folder> [--q=high] [--kinds=6,8,11,...] [--night]        about 4 s a kind
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : (console.error('say which folder the pictures go to'), process.exit(1)), b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 960, height: 600 } }); await p.route('**/__world**', (r) => r.abort()); await p.goto(`http://localhost:5411/playground/mall.html?ui=0&dpr=1&q=${arg('q', 'high')}`);
  await p.waitForFunction(() => window.__mall?.loose?.ready, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  for (const k of arg('kinds', '6,8,9,11,13,16,17,18,27,29,65,67,68,71').split(',').map(Number)) {
    const r = await p.evaluate(async (k) => {
      const M = __mall, t = M.state, f = M.mall.fitout, core = M.mall.core, wait = (n) => new Promise((r) => setTimeout(r, n)), all = []; for (let l = 0; l < 500; l++) { const m = f.copies(l, 0, k); if (m) for (let i = 0; i < m.count; i++) all.push([m, i]); }
      if (!all.length) return 'none in the mall';
      const where = ([m, i]) => { const a = m.instanceMatrix.array, j = i * 16; return [a[j + 12], -a[j + 14], a[j + 13], Math.hypot(a[j], a[j + 1], a[j + 2])]; };
      const look = (c, from, far) => { const dx = from[0] - c[0], dy = from[1] - c[1], n = Math.hypot(dx, dy) || 1; t.x = c[0] + (dx / n) * far; t.y = c[1] + (dy / n) * far; t.yaw = (Math.atan2(-dx, -dy) * 180) / Math.PI; t.pitch = (Math.atan2(c[2] + 0.06 - t.z - 1.65, far) * 180) / Math.PI; };
      let why = 'not reached';
      for (let go = 0; go < 6; go++) {
        const it = all[Math.floor((go * all.length) / 6)], c = where(it), s = core.shop_at(c[0], c[1], c[2]), v = s >= 0 && s < 1e6 ? core.arrive(s) : [c[0], c[1] - 2, c[2]]; t.z = v[2]; look(c, v, 1.2); await wait(600);
        if (!(await M.loose.hold(M.camera))) continue;
        // (carried back towards the door, where the floor is clear)
        look(v, [c[0], c[1]], 1.6); t.pitch = -5; await wait(600); t.pitch = -30; await wait(200); const broke = M.loose.stats.broke; M.loose.letGo(M.camera, 1.5); await wait(1200);
        if (M.loose.stats.broke > broke) { t.pitch = -45; await wait(250); return 'broke'; }
        const l = all.map((o) => [o, where(o)]).filter(([, w]) => w[3] > 0.01).sort((a, b) => Math.hypot(a[1][0] - t.x, a[1][1] - t.y) - Math.hypot(b[1][0] - t.x, b[1][1] - t.y))[0][1]; look(l, [t.x, t.y], 0.75); await wait(300); why = `lies ${(l[2] - t.z).toFixed(2)} m over the floor`; return why;
      }
      return why;
    }, k);
    console.log(k, r); if (r !== 'not reached' && r !== 'none in the mall') await p.screenshot({ path: `${out}/${String(k).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 88 });
    await p.evaluate(() => __mall.loose.tidy()); await p.waitForTimeout(250);
  }
} finally { await b.close(); }
