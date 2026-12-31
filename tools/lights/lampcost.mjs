// What the lamps themselves cost in the game (:5411), by night on the N4, uncapped, 1920x1080: no lights, twelve lights with their lamps left out, and
// the same twelve with them, in turns on one page; then twenty-four with. Median frame interval over 90 frames a turn, median of the pairs' differences.
//   node tools/lights/lampcost.mjs [preset] [--rounds=16]
import { loadavg } from 'node:os';
import { launchGpuBrowser } from '../lib.mjs';
const q = process.argv[2] ?? 'high', rounds = +(process.argv.find((a) => a.startsWith('--rounds='))?.slice(9) ?? 16), at = [4799, 2036, 3.5, 15, -3], t0 = Date.now(), load = loadavg()[0].toFixed(1);
const b = await launchGpuBrowser({ uncapped: true }), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|WebSocket/.test(m.text())) console.error('  ', m.text().slice(0, 300)); });
await p.routeWebSocket(/.*/, () => {});
await p.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
await p.goto(`http://localhost:5411/index.html?harness=1&q=${q}&night=1&qset=sounds:0,engineVoices:0,sfxVoices:0`);
await p.waitForFunction(() => window.__accra?.ready, null, { timeout: 60000 });
const o = await p.evaluate(async ([at, rounds]) => {
  const a = __accra; await a.ready; a.look(...at); a.setNight(true); await a.idle(30000);
  const med = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
  const turn = (n) => new Promise((ok) => { const t = []; let last = 0; const f = (now) => { if (last) t.push(now - last); last = now; if (t.length < n) requestAnimationFrame(f); else ok(med(t.slice(4))); }; requestAnimationFrame(f); });
  const kinds = ['warm_bulb', 'porch_tube', 'security_flood', 'gate_panel', 'compact_fluorescent', 'double_tube', 'chandelier', 'pole_flood', 'enamel_pendant', 'bulkhead', 'globe_pendant', 'work_light'], [x, y] = at;
  const defs = Array.from({ length: 24 }, (_, i) => { const px = x + ((i % 4) - 1.5) * 2.6 + 1, py = y + 6 + ((i / 4) | 0) * 3; return { id: `t${i}`, kind: kinds[i % 12], at_m: [px, py, a.groundAt(px, py) + 2.6], bearing_deg: i * 70, mount: 'pole', lit: 'night' }; });
  const none = [], bare = [], lamps = [], many = [], show = (on) => a.lightsDebug({ bare: !on });
  let drawn = null, drawn24 = null;
  await turn(200);
  // (short turns, close together: what else the machine does falls on both)
  none.push(await turn(150));
  a.lights.place(defs.slice(0, 12)); await turn(60);
  for (let r = 0; r < rounds; r++) for (const on of r % 2 ? [true, false] : [false, true]) { show(on); await turn(24); (on ? lamps : bare).push(await turn(90)); if (on) drawn = a.stats().lights.lamps; }
  show(true); a.lights.place(defs.slice(12)); await turn(40); many.push(await turn(150)); drawn24 = a.stats().lights.lamps;
  a.lights.remove(defs.map((d) => d.id)); await turn(40);
  none.push(await turn(150));
  const mem = a.stats().memory, d = lamps.map((v, i) => v - bare[i]).sort((x, y) => x - y);
  return { none: med(none), bare: med(bare), lamps: med(lamps), many: med(many), mid: med(d), q: [d[d.length >> 2], d[(d.length * 3) >> 2]], ends: [none[0], none.at(-1)], drawn, drawn24, mem: (mem?.byKind?.lamps ?? mem?.lamps ?? 0) / 1e6 };
}, [at, rounds]);
const f = (v) => v.toFixed(2);
console.log(`${q}: none ${f(o.none)} ms (first ${f(o.ends[0])}, last ${f(o.ends[1])}), twelve without lamps ${f(o.bare)}, with ${f(o.lamps)} (${f(o.mid)}, half the rounds within ${o.q.map(f).join(' to ')}), 24 with ${f(o.many)}; drawn ${JSON.stringify(o.drawn)}, of 24 ${JSON.stringify(o.drawn24)}, ${o.mem.toFixed(2)} MB; load ${load}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await b.close();
