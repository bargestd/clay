// What twelve placed lights together cost in the game (:5411), by night on the N4, uncapped, 1920x1080: with and without them in turns on one page, and with
// what `__accra.lightsDebug` can change (--vary='[{"perPixel":1}]'); --qset=lightShadows:0,... for what is in the programs. The median of the pairs' differences.
//   node tools/lights/overlapcost.mjs [preset] [--rounds=10] [--qset=] [--vary=] [--at=x,y,agl,heading,pitch] [--rep=4: the light loop so many times over the noise]
import { loadavg } from 'node:os';
import { launchGpuBrowser } from '../lib.mjs';
const q = process.argv[2] ?? 'high', opt = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const rep = +(opt.rep ?? 1), at = (opt.at ?? '4799,2036,3.5,15,-3').split(',').map(Number), vary = [...JSON.parse(opt.vary ?? "[{}]")], t0 = Date.now();
const b = await launchGpuBrowser({ uncapped: true }), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|WebSocket/.test(m.text())) console.error('  ', m.text().slice(0, 600)); });
await p.routeWebSocket(/.*/, () => {});
await p.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
// (--swap='[["what","in its place"]]': the light loop's text changed for this run alone, to see what a part of it costs)
if (opt.swap) await p.route('**/render/lights/glsl.ts*', async (r) => {
  const res = await r.fetch(); let t = await res.text();
  for (const [a, c] of JSON.parse(opt.swap)) { const n = t.replaceAll('\\n', '\n').split(a).length - 1; if (n !== 1) throw new Error(`${n} of: ${a}`); if (!t.includes(a)) { t = t.replace(a.replaceAll("\n", "\\n"), c.replaceAll("\n", "\\n")); } else t = t.replace(a, c); }
  await r.fulfill({ response: res, body: t });
});
await p.goto(`http://localhost:5411/index.html?harness=1&q=${q}&night=1&llrep=${rep}&qset=sounds:0,engineVoices:0,sfxVoices:0${opt.qset ? `,${opt.qset}` : ''}`);
await p.waitForFunction(() => window.__accra?.ready, null, { timeout: 60000 });
const o = await p.evaluate(async ([at, rounds, vary]) => {
  const a = __accra; await a.ready; a.look(...at); a.setNight(true); await a.idle(20000);
  const med = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
  const turn = (n) => new Promise((ok) => { const t = []; let last = 0; const f = (now) => { if (last) t.push(now - last); last = now; if (t.length < n) requestAnimationFrame(f); else ok(med(t.slice(4))); }; requestAnimationFrame(f); });
  const kinds = ['warm_bulb', 'porch_tube', 'security_flood', 'gate_panel', 'compact_fluorescent', 'double_tube', 'chandelier', 'pole_flood', 'enamel_pendant', 'bulkhead', 'globe_pendant', 'work_light'], [x, y] = at;
  const defs = kinds.map((kind, i) => { const px = x + ((i % 4) - 1.5) * 2.6 + 1, py = y + 6 + ((i / 4) | 0) * 3; return { id: `t${i}`, kind, at_m: [px, py, a.groundAt(px, py) + 2.6], bearing_deg: i * 70, mount: 'pole', lit: 'night' }; });
  const none = [], got = vary.map(() => []);
  a.lights.place(defs); await turn(80); a.lights.remove(defs.map((d) => d.id)); await turn(40);
  for (let r = 0; r < rounds; r++) {
    const n0 = await turn(70);
    a.lights.place(defs); await turn(24);
    const l = [];
    for (let i = 0; i < vary.length; i++) { const k = (i + r) % vary.length; a.lightsDebug({ on: true, ...vary[k] }); await turn(8); l[k] = await turn(70); }
    a.lightsDebug({ on: true }); a.lights.remove(defs.map((d) => d.id)); await turn(16);
    const n1 = await turn(70), n = (n0 + n1) / 2; none.push(n); l.forEach((v, i) => got[i].push(v - n));
  }
  return { none: med(none), got: got.map((l) => { const s = l.sort((a, b) => a - b); return [s[s.length >> 1], s[s.length >> 2], s[(s.length * 3) >> 2]]; }) };
}, [at, +(opt.rounds ?? 10), vary]);
console.log(`${opt.name ?? ''} ${q} x${rep} ${opt.qset ?? ''}: none ${o.none.toFixed(2)} ms; twelve ${o.got.map((g, i) => `${JSON.stringify(vary[i])} +${g[0].toFixed(2)} (${g[1].toFixed(2)} to ${g[2].toFixed(2)})`).join(', ')}; load ${loadavg()[0].toFixed(1)}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await b.close();
