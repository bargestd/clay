// What each part of the terminal costs: every group switched off and on by turns on one page, so a busy machine weighs on both alike.   node tools/airport/hallparts.mjs [--place=hall] [--view="In from the kerb"] [--q=low]
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.route('**/__world', (r) => r.abort()); await p.goto(`http://localhost:5431/playground/airport.html?ui=0&hold=1&dpr=1&hour=11&q=${arg('q', 'low')}&place=${arg('place', 'hall')}`); await p.waitForFunction(() => window.__airport, null, { timeout: 90000 });
  console.log(arg('q', 'low'), arg('view', 'In from the kerb'), JSON.stringify(await p.evaluate((view) => {
    const A = __airport, t0 = performance.now(), vis = (o) => (on) => o.forEach((m) => { m.visible = on; }), B = A.branches, parts = {};
    A.view(view); A.draw(20); const root = (B ? B.group : A.halls[0].group).parent; for (const o of root.children) if (o.visible && !o.isCamera && !o.isLight && o !== B?.group) parts[o.name || o.type] = vis([o]);
    if (B) { parts.branches = vis([B.group]); for (const o of B.group.children) parts['· ' + o.name] = vis([o]); }
    for (const h of A.halls) if (h.group.visible) for (const o of h.group.children) if (o.visible && o.name) parts['- ' + o.name] = vis([o]);
    const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], out = { all: [] }, draws = {}; for (const k in parts) out[k] = [];
    for (let r = 0; r < 7 && performance.now() - t0 < 45000; r++) for (const k in parts) { const on = A.cost(8), c = A.info(); parts[k](false); A.draw(1); const off = A.cost(8), d = A.info(); parts[k](true); A.draw(1); out[k].push(on - off); out.all.push(on); draws[k] = [c.calls - d.calls, c.triangles - d.triangles]; }
    const o = { all: +mid(out.all).toFixed(2), least: +Math.min(...out.all).toFixed(2), info: A.info() }; for (const [k, v] of Object.entries(out).filter(([k]) => k !== 'all').map(([k, v]) => [k, +mid(v).toFixed(2)]).sort((a, b) => b[1] - a[1]).slice(0, 14)) o[k] = [v, ...draws[k]]; return o;
  }, arg('view', 'In from the kerb'))));
} finally { await b.close(); }
