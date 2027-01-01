// What drawing the halls' repeated things through the core's store saves, against every copy drawn whole: by turns on one page.   node tools/airport/hallstore.mjs [--q=low,medium,high,ultra]
import { launchGpuBrowser } from '../lib.mjs';
const qs = (process.argv.find((a) => a.startsWith('--q='))?.slice(4) ?? 'low,medium,high,ultra').split(','), VIEWS = { hall: ['In from the kerb', 'Along the desks', 'In the toilets'], arrivals: ['Passport hall', 'The whole claim'], airside: ['The walk to the gates', 'Passport control'] };
for (const q of qs) { const b = await launchGpuBrowser(); try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.route('**/__world', (r) => r.abort());
  for (const [place, views] of Object.entries(VIEWS)) { await p.goto(`http://localhost:5431/playground/airport.html?ui=0&hold=1&dpr=1&hour=11&q=${q}&place=${place}`); await p.waitForFunction(() => window.__airport, null, { timeout: 60000 }); await p.waitForTimeout(1500);
    for (const view of views) console.log(q.padEnd(7), view.padEnd(24), JSON.stringify(await p.evaluate((view) => {
      const A = __airport, mid = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2); A.view(view); A.draw(30); for (const h of A.halls) for (const m of h.still) if (!m.parent) { m.visible = false; m.frustumCulled = false; h.group.add(m); } // core: the old way, for the comparison only
      const old = (on) => { for (const h of A.halls) { h.store.group.visible = !on; for (const m of h.still) m.visible = on; } }, t = { old: [], now: [] }, n = {};
      for (let r = 0; r < 9; r++) for (const k of ['old', 'now']) { old(k === 'old'); A.draw(4); t[k].push(A.cost(12)); const i = A.info(); n[k] = [i.calls, Math.round(i.triangles / 1000) + 'k']; } old(false);
      return { old: [mid(t.old), ...n.old], now: [mid(t.now), ...n.now] }; }, view))); }
} finally { await b.close(); } }
