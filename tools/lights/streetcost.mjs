// What the street's own lights (lamps, signals, the cars' lamps) cost by night at a signalled junction and on the Ring Road: lights on and off in turns on one
// page of the game (:5411), uncapped, 1920x1080, the median of the pairs' differences and its middle half.
//   node tools/lights/streetcost.mjs [preset] [--rounds=10] [--base=http://localhost:5411]
import { loadavg } from 'node:os';
import { launchGpuBrowser } from '../lib.mjs';
const q = process.argv[2] ?? 'high', opt = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const POSES = { junction: [2110.4, -6142.3, 1.7, 37.4, 4], ring: [1089.9, -4328.8, 1.7, 257, -6] };
const b = await launchGpuBrowser({ uncapped: true }), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await p.routeWebSocket(/.*/, () => {});
await p.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
await p.goto(`${opt.base ?? 'http://localhost:5411'}/index.html?harness=1&q=${q}&night=1&qset=sounds:0,engineVoices:0,sfxVoices:0`, { timeout: 60000 });
await p.waitForFunction(() => window.__accra?.ready, null, { timeout: 60000 });
for (const [name, at] of Object.entries(POSES)) {
  const o = await p.evaluate(async ([at, rounds]) => {
    const a = __accra; await a.ready; a.look(...at); a.setNight(true); await a.idle(15000);
    const med = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
    const turn = (n) => new Promise((ok) => { const t = []; let last = 0; const f = (now) => { if (last) t.push(now - last); last = now; if (t.length < n) requestAnimationFrame(f); else ok(med(t.slice(8))); }; requestAnimationFrame(f); });
    const off = [], d = []; await turn(80);
    for (let r = 0; r < rounds; r++) { a.lightsDebug({ on: false }); const n0 = await turn(70); a.lightsDebug({ on: true }); const l = await turn(70); a.lightsDebug({ on: false }); const n1 = await turn(70); off.push((n0 + n1) / 2); d.push(l - (n0 + n1) / 2); }
    a.lightsDebug({ on: true }); d.sort((x, y) => x - y);
    return [med(off), d[d.length >> 1], d[d.length >> 2], d[(d.length * 3) >> 2]].map((v) => v.toFixed(2));
  }, [at, +(opt.rounds ?? 10)]);
  console.log(`${q} ${name}: lights off ${o[0]} ms, on +${o[1]} (${o[2]} to ${o[3]}), load ${loadavg()[0].toFixed(1)}`);
}
await b.close();
