// What parts of the airport's playground cost, each switched off and on by turns on one page, so that a busy machine weighs on both alike.   node tools/airport/hallcost.mjs [--place=arrivals] [--view="A belt"] [--q=high]
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.route('**/__world', (r) => r.abort()); await p.goto(`http://localhost:5431/playground/airport.html?ui=0&hold=1&dpr=1&hour=11&q=${arg('q', 'high')}&place=${arg('place', 'arrivals')}`); await p.waitForFunction(() => window.__airport, null, { timeout: 40000 });
  console.log(arg('q', 'high'), arg('place', 'arrivals'), JSON.stringify(await p.evaluate((view) => {
    const A = __airport, h = A.hall, t0 = performance.now(), named = (...n) => { const m = h.meshes.filter((m) => n.includes(m.name.replace(/ \d$/, ''))); return (on) => m.forEach((o) => { o.visible = on; }); }, F = h.mirror?.frame, L = A.lights?.frame;
    const parts = { belts: named('plate', 'bend', 'foot', 'bolt'), plates: named('plate'), 'every small thing': (on) => h.meshes.forEach((m) => { if (m.isInstancedMesh) m.visible = on; }), ...(h.mirror ? { 'the floor mirror': (on) => { h.mirror.frame = on ? F : () => {}; } } : {}), 'a second look at the lamps': (on) => { A.lights.frame = on ? L : function (c, n, s, a, w = 0, q = 0) { if (!w) L.call(this, c, n, s, a, w, q); }; } };
    A.view(view); A.draw(30); const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], out = { all: [] }; for (const k in parts) out[k] = [];
    for (let r = 0; r < 9 && performance.now() - t0 < 40000; r++) for (const k in parts) { const on = A.cost(16); parts[k](false); A.draw(2); const off = A.cost(16); parts[k](true); A.draw(2); out[k].push(on - off); out.all.push(on); }
    const o = {}; for (const k in out) o[k] = +mid(out[k]).toFixed(2); o.least = +Math.min(...out.all).toFixed(2); return o;
  }, arg('view', 'A belt'))));
} finally { await b.close(); }
