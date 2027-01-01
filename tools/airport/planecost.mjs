// What the plane costs a frame: the same picture with it and without, by turns, on one page.   node tools/airport/planecost.mjs [high] [jumbo]   (alone on the machine; 1600 x 900)
import { launchGpuBrowser } from '../lib.mjs';
const q = process.argv[2] ?? 'high', b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.route('**/__world', (r) => r.abort()); await p.goto(`http://localhost:5431/playground/plane.html?ui=0&hold=1&dpr=1&q=${q}&hour=16`); await p.waitForFunction(() => window.__plane); await p.evaluate(() => __plane.ready);
  const big = process.argv[3] === 'jumbo'; for (const v of big ? ['The jumbo', 'Its nose', 'Its engines'] : ['On the stand', 'The stairs', 'The middle', 'From the back']) console.log(q, v, JSON.stringify(await p.evaluate(async ([v, big]) => {
    __plane.view(v); __plane.draw(20); const root = big ? __plane.jumbo.group : __plane.plane.group.parent, on = [], off = []; const i = __plane.info();
    for (let r = 0; r < 4; r++) { root.visible = true; on.push((await __plane.cost({ rounds: 3, frames: 16 })).ms); root.visible = false; off.push((await __plane.cost({ rounds: 3, frames: 16 })).ms); } root.visible = true; on.sort((a, b) => a - b); off.sort((a, b) => a - b);
    return { with: on[1], without: off[1], plane: +(on[1] - off[1]).toFixed(2), calls: i.calls, triangles: i.drawn, seats: big ? undefined : i.seats }; }, [v, big])));
} finally { await b.close(); }
