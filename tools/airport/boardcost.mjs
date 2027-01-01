// What a jet boarded from the terminal costs: node tools/airport/boardcost.mjs [--q=low,medium,high,ultra]. ms a frame, a read-back each, medians of 3 x 40 in turn. Run it alone.
import { launchGpuBrowser } from '../lib.mjs';
const qs = (process.argv.find((a) => a.startsWith('--q='))?.slice(4) ?? 'low,medium,high,ultra').split(','), b = await launchGpuBrowser();
try { for (const q of qs) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.goto(`http://localhost:5431/playground/airport.html?hold=1&dpr=1&ui=0&q=${q}&hour=15&place=airside`); await p.waitForFunction(() => window.__airport?.depart, null, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    const A = window.__airport, D = A.depart, f = D.fly, med = (v) => v.sort((a, b) => a - b)[v.length >> 1].toFixed(2), calm = async () => { for (let i = 0; i < 300 && D.busy; i++) { A.draw(1); await new Promise((d) => setTimeout(d, 50)); } A.draw(60); }, wait = () => new Promise((d) => setTimeout(d, 20));
    const ab = async (set) => { const on = [], off = []; for (let i = 0; i < 3; i++) { set(true); A.draw(4); on.push(A.cost(40)); await wait(); set(false); A.draw(4); off.push(A.cost(40)); await wait(); } set(true); return [med(on), med(off)]; }, o = {};
    A.stand(-38.4, -50, 180); A.draw(30); o.gate = [med([A.cost(40), A.cost(40), A.cost(40)])]; A.stand(-10.9, -102.2, 90, 0, 0, 66, -5.18); A.draw(4); D.enter.call(D); Object.assign(A.state, { x: -10.5 }); D.enter(); A.draw(30);
    const deck = D.deck, frame = deck.frame.bind(deck), pl = f.plane.inside.children.filter((m) => /deck|ink/.test(m.name)), live = (v) => { deck.frame = v ? frame : () => {}; }, none = (v) => { live(v); for (const m of pl) m.scale.setScalar(v ? 1 : 0.0001); for (const m of pl) m.updateMatrixWorld(true); };
    o.aisleIndoors = [med([A.cost(40), A.cost(40), A.cost(40)])]; f.sit(); A.draw(1); await calm(); o.seatScreens = await ab(live); o.seatDeck = await ab(none); await D.runway(); A.draw(60); o.runwaySeat = [med([A.cost(40), A.cost(40), A.cost(40)])]; f.view = 1; A.draw(30); o.runwayBehind = [med([A.cost(40), A.cost(40), A.cost(40)])];
    let t = performance.now(); for (let i = 0; i < 2000; i++) f.core.write(); o.writeUs = ((performance.now() - t) / 2).toFixed(1); const info = A.info(); return { ...o, calls: info.calls, triangles: info.triangles, outside: D.outside }; });
  console.log(q, JSON.stringify(r)); await p.close(); } } catch (e) { console.log(e.message.slice(0, 400)); } finally { await b.close(); }
