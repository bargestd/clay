// The most that pictures in place of far things (octahedral impostors) could save: each picture of the airport with those draws left out altogether, by turns with all of them, on one page.
//   node tools/airport/hallfar.mjs [--q=high]        (sets: what is drawn by a far form already; the shops' goods, near and far; all of the hall's copies)
import { launchGpuBrowser } from '../lib.mjs';
const q = process.argv.find((a) => a.startsWith('--q='))?.slice(4) ?? 'high', VIEWS = { hall: ['In from the kerb', 'Along the desks', 'The gallery'], arrivals: ['Passport hall', 'The whole claim'], airside: ['Along the shops', 'The walk to the gates'] };
const b = await launchGpuBrowser(); try { const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.route('**/__world', (r) => r.abort());
  for (const [place, views] of Object.entries(VIEWS)) { await p.goto(`http://localhost:5431/playground/airport.html?ui=0&hold=1&dpr=1&hour=11&q=${q}&place=${place}`); await p.waitForFunction(() => window.__airport, null, { timeout: 60000 }); await p.waitForTimeout(1200);
    for (const view of views) console.log(q.padEnd(7), view.padEnd(24), JSON.stringify(await p.evaluate((view) => {
      const A = __airport, R = A.renderer, was = R.renderBufferDirect, mid = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2); A.view(view); A.draw(30); const goods = new Set(); A.branches?.fitout.group.traverse((o) => { if (o.isInstancedMesh) goods.add(o); });
      const SETS = { all: () => false, 'no far forms': (o) => /, far/.test(o.name), 'no goods': (o) => goods.has(o), 'neither': (o) => goods.has(o) || /, far/.test(o.name) }, t = {}, n = {}; let skip = SETS.all, tri = 0;
      R.renderBufferDirect = function (c, s, g, m, o, gr) { if (skip(o)) return undefined; tri += (o.isInstancedMesh ? o.count : 1) * Math.min(g.drawRange.count, gr ? gr.count : Infinity, (g.index ?? g.attributes.position).count) / 3; return was.call(this, c, s, g, m, o, gr); };
      for (let r = 0; r < 9; r++) for (const k of Object.keys(SETS)) { skip = SETS[k]; A.draw(3); (t[k] ??= []).push(A.cost(10)); tri = 0; A.draw(1); n[k] = Math.round(tri / 1000) + 'k'; } R.renderBufferDirect = was; return Object.fromEntries(Object.keys(SETS).map((k) => [k, [mid(t[k]), n[k]]])); }, view))); }
} finally { await b.close(); }
