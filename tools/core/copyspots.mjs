// Where to look at each store of copies (src/core/scene/copies.ts): for every store with something near the places asked, one of its copies and three eyes looking at it, near, at 25 m and at 70. As
// places same.mjs and seen.mjs take:   node tools/core/same.mjs --was=OLD --is=NEW --turns=1 --at=$(node tools/core/copyspots.mjs --at=makola)
//   node tools/core/copyspots.mjs [--q=high] [--at=street,makola] [--from=4,25,70] [--names]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser({ uncapped: true }), got = new Map();
try {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${arg('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0,birds:0`); await waitForApp(p);
  for (const at of arg('at', 'street,makola').split(',')) {
    const c = CITY[at] ?? await p.evaluate((at) => { const V = window.__accra; if (!V.goto(at, 'low')) throw new Error(`no such place: ${at}`); const m = V.position?.() ?? V.mall().h.camera.position; return [m.x, -m.z]; }, at); if (CITY[at]) await p.evaluate((c) => window.__accra.look(...c), c); await p.evaluate(() => window.__accra.idle(20000));
    const l = await p.evaluate(async ([e, n, from]) => {
      const { copyStores } = await import('/src/core/scene/copies.ts'), V = window.__accra, out = [];
      for (const s of copyStores) s.group.traverse((o) => { if (!o.isInstancedMesh || !o.instanceMatrix) return; const a = o.instanceMatrix, m = a.data?.array ?? a.array, st = a.data?.stride ?? 16, of = a.offset ?? 0; let best = null, bd = 1e9;
        for (let i = 0; i < Math.min(o.count, m.length / st); i++) { const x = m[i * st + of + 12], y = m[i * st + of + 13], z = m[i * st + of + 14], d = Math.hypot(x - e, -z - n); if (d > 8 && d < bd && (x || z)) { bd = d; best = [x, -z, y]; } }
        if (best && bd < 220) out.push([`${s.group.name}/${o.name}`, bd, from.map((d) => { const a = Math.atan2(e - best[0], n - best[1]), x = best[0] + Math.sin(a) * d, y = best[1] + Math.cos(a) * d, g = V.groundAt(x, y), up = Math.max(1.7, Math.min(6, best[2] - g + 1)); return [x, y, up, (Math.atan2(best[0] - x, best[1] - y) * 180) / Math.PI, (Math.atan2(best[2] + 0.8 - g - up, d) * 180) / Math.PI].map((v) => +v.toFixed(2)).join(':'); })]); });
      return out;
    }, [c[0], c[1], arg('from', '4,25,70').split(',').map(Number)]);
    for (const [k, d, v] of l) if (!got.has(k) || got.get(k)[0] > d) got.set(k, [d, v]);
  }
} finally { await b.close(); }
if (process.argv.includes('--names')) for (const [k, [d, v]] of got) console.log(k, d.toFixed(0), 'm', v.join(' ')); else console.log([...got.values()].flatMap((x) => x[1]).join(','));
