// Which of the mall's loose things are open underneath or behind: a thing that tips over shows all its sides. Rays from outside at each model's points: the first face met must
// be turned towards the eye. No picture is drawn.   node tools/mall/under.mjs [--most=2: per cent of the rays that may meet a back]
import { launchGpuBrowser } from '../lib.mjs';
const most = +(process.argv.find((a) => a.startsWith('--most='))?.slice(7) ?? 2), b = await launchGpuBrowser(); let bad = 0;
try {
  const p = await b.newPage(); await p.route('**/__world**', (r) => r.abort()); await p.goto('http://localhost:5411/playground/mall.html?q=low&hold=1&ui=0'); await p.waitForFunction(() => window.__mall, null, { timeout: 60000 });
  const rows = await p.evaluate(() => {
    const T = __mall.mall.core.constructor.loose_table(), f = __mall.mall.fitout, out = [], SIDES = { below: [0, -1, 0], above: [0, 1, 0], front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0] };
    for (let o = 0; o < T.length; o += 6) {
      if (f.bothSides(T[o])) continue;
      const g = f.model(T[o]), P = g.getAttribute('position').array, I = g.index.array, row = { piece: T[o], tris: I.length / 3 };
      const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
      for (const [name, d] of Object.entries(SIDES)) {
        const a = d.findIndex((v) => v !== 0), u = (a + 1) % 3, v = (a + 2) % 3, s = d[a]; let met = 0, back = 0;
        for (let i = 0; i < 18; i++) for (let j = 0; j < 18; j++) {
          const x = lo[u] + ((i + 0.47) / 18) * (hi[u] - lo[u]), y = lo[v] + ((j + 0.53) / 18) * (hi[v] - lo[v]); let best = -1e9, face = 0;
          for (let k = 0; k < I.length; k += 3) {
            const A = I[k] * 3, B = I[k + 1] * 3, C = I[k + 2] * 3, x1 = P[B + u] - P[A + u], y1 = P[B + v] - P[A + v], x2 = P[C + u] - P[A + u], y2 = P[C + v] - P[A + v], n = x1 * y2 - x2 * y1; if (Math.abs(n) < 1e-12) continue;
            const px = x - P[A + u], py = y - P[A + v], q = (px * y2 - x2 * py) / n, r = (x1 * py - px * y1) / n; if (q < 0 || r < 0 || q + r > 1) continue;
            const z = (P[A + a] + q * (P[B + a] - P[A + a]) + r * (P[C + a] - P[A + a])) * s; if (z > best) { best = z; face = n * s; }
          }
          if (face) { met++; if (face < 0) back++; }
        }
        row[name] = met ? Math.round((back / met) * 100) : 0;
      }
      out.push(row);
    }
    return out;
  });
  const open = rows.filter((r) => ['below', 'above', 'front', 'back', 'left', 'right'].some((k) => r[k] > most)); bad = open.length; console.log(`${rows.length - bad} of ${rows.length} loose pieces are whole from every side; those that are not (per cent of what is seen that is a back):`); console.table(open);
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
