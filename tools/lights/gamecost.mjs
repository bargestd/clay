// What the placed lights cost in the game (:5411), by night on the N4, uncapped: the same street with their shapes compiled out (?qset=lightShapes:false),
// compiled in with none placed, and with twelve placed in view, in turns; median frame interval over 200 frames a turn. The shapes are in the programs, so
// they take a page each: off, on, off, and the two offs say how far the machine drifted.
//   node tools/lights/gamecost.mjs [preset] [--at=x,y,agl,heading,pitch] [--rounds=4]
import { launchGpuBrowser } from '../lib.mjs';
const q = process.argv[2] ?? 'high', opt = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const at = (opt.at ?? '4799,2036,3.5,15,-3').split(',').map(Number), rounds = +(opt.rounds ?? 4);
const b = await launchGpuBrowser({ uncapped: true });
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const run = async (shapes) => {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|WebSocket/.test(m.text())) console.error('  ', m.text().slice(0, 300)); });
  await p.routeWebSocket(/.*/, () => {});
  await p.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  await p.goto(`http://localhost:5411/index.html?harness=1&q=${q}&night=1&qset=sounds:0,engineVoices:0,sfxVoices:0${shapes ? '' : ',lightShapes:false'}`);
  await p.waitForFunction(() => window.__accra?.ready, null, { timeout: 60000 });
  const out = await p.evaluate(async ([at, rounds, shapes]) => {
    const a = __accra; await a.ready; a.look(...at); a.setNight(true); await a.idle(40000);
    const turn = (n) => new Promise((ok) => { const t = []; let last = 0; const f = (now) => { if (last) t.push(now - last); last = now; if (t.length < n) requestAnimationFrame(f); else ok(t.slice(20).sort((x, y) => x - y)[(t.length - 20) >> 1]); }; requestAnimationFrame(f); });
    const kinds = ['warm_bulb', 'porch_tube', 'security_flood', 'gate_panel'], [x, y] = at, defs = [];
    for (let i = 0; i < 12; i++) { const px = x + ((i % 3) - 1) * 4 + 1, py = y + 7 + ((i / 3) | 0) * 6; defs.push({ id: `t${i}`, kind: kinds[i % 4], at_m: [px, py, a.groundAt(px, py) + 2.6], bearing_deg: i * 70, lit: 'night' }); }
    const none = [], all = [];
    await turn(120);
    for (let r = 0; r < rounds; r++) {
      none.push(await turn(200));
      if (!shapes) continue;
      a.lights.place(defs); await turn(40); all.push(await turn(200)); a.lights.remove(defs.map((d) => d.id)); await turn(40);
    }
    return { none, all, st: a.stats?.()?.programs };
  }, [at, rounds, shapes]);
  await p.close();
  return out;
};
const t0 = Date.now(), A = await run(false), B = await run(true), C = await run(false), f = (v) => v.toFixed(2);
const off = med([...A.none, ...C.none]);
console.log(`${q}: shapes out ${f(med(A.none))} / ${f(med(C.none))} ms, in with none placed ${f(med(B.none))} (${f(med(B.none) - off)}), twelve in view ${f(med(B.all))} (+${f(med(B.all) - med(B.none))}); ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await b.close();
