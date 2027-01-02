// What his house, and a mirror in it, cost a frame: one page, the house (its dock, its lamps) or the mirror's picture put in and taken out by turns, uncapped. One page and not two side by side as
// tools/perf/ab.mjs has: with two whole cities open on High every frame went to 12 to 23 ms, house or not.
//   node tools/home/cost.mjs [--q=high] [--rounds=5] [--frames=160] [--size=1920x1080] [--base=http://127.0.0.1:5423/index.html]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '1920x1080').split('x').map(Number), AT = [5759, -6306], A = 20 * Math.PI / 180, W = (x, y) => [AT[0] + x * Math.cos(A) - y * Math.sin(A), AT[1] + x * Math.sin(A) + y * Math.cos(A)];
const pose = (x, y, z, tx, ty, tz) => { const [e, n] = W(x, y), [f, m] = W(tx, ty); return [e, n, z + 0.45, Math.atan2(f - e, m - n) * 180 / Math.PI, Math.atan2(tz - z, Math.hypot(tx - x, ty - y)) * 180 / Math.PI]; };
const POSES = { garden: pose(3, -26, 1.2, -1, -4, 3), living: pose(6.5, -1, 1.62, -3, -4, 1.2), 'his room': pose(4.85, -1.4, 4.92, 5, -5, 4.7), 'hall mirror': pose(5.4, 1.5, 1.62, 5.6, -0.3, 1.5), street: [1089.5, -4326.9, 1.7, 77, -3] };
const b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  await p.goto(`${arg('base', 'http://127.0.0.1:5423/index.html')}?harness=1&ui=0&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
  for (const [name, at] of Object.entries(POSES)) { const mirror = name === 'hall mirror';
    await p.evaluate((c) => window.__accra.look(...c), at); await p.evaluate(() => window.__accra.idle(15000)); await p.waitForTimeout(name === 'garden' ? 2500 : 700);
    const r = await p.evaluate(async ([mirror, rounds, frames]) => { const V = window.__accra, H = V.home(), f = () => new Promise((r) => requestAnimationFrame(r)), o = [[], []], calls = [0, 0], tris = [0, 0], M = H.house?.mirror, keep = { long: M?.long, far: H.house?.reach.far };
      const put = (on) => { if (!H.house) return; if (mirror) M.long = on ? keep.long : 0; else { H.house.reach.far = on ? keep.far : -1; H.dock.off = !on; if (on) H.lamps(); else { H.h.lights?.set('hero house', null); H.h.lights?.set('hero dock', null); } } };
      for (let k = 0; k < rounds; k++) for (const on of k % 2 ? [1, 0] : [0, 1]) { put(on); for (let i = 0; i < 25; i++) await f(); const t = []; let a = await f(); for (let i = 0; i < frames; i++) { const z = await f(); t.push(z - a); a = z; } t.sort((x, y) => x - y); o[on].push([t[t.length >> 1], t[Math.floor(t.length * 0.99)]]); const s = V.stats(); calls[on] = s.drawCalls ?? s.calls ?? s.draws; tris[on] = s.triangles ?? s.tris; }
      put(1); return { o, calls, tris }; }, [mirror, +arg('rounds', 5), +arg('frames', 160)]);
    const mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1], g = (k) => `${mid(r.o[k].map((v) => v[0])).toFixed(2)} ms (${r.o[k].map((v) => v[0].toFixed(1)).join(' ')}) p99 ${mid(r.o[k].map((v) => v[1])).toFixed(1)}, ${r.calls[k]} draws, ${(r.tris[k] / 1e6).toFixed(2)} M`; console.log(`${q} ${name}: without ${g(0)} -> with ${g(1)}`); }
} finally { await b.close(); }
