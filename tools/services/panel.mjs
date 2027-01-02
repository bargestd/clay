// What the workshop's panel does when nobody is looking: Respray opens on the vehicle's own colour with nothing tried on, and the panel leaves by itself when the vehicle or its driver is gone.
// And no pump is offered from a canopy's roof. In the playground (playground/services.html), headless; nothing but GET leaves the page.
//   node tools/services/panel.mjs <out folder> [--base=http://127.0.0.1:5271]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, out = process.argv[2]; mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }); let bad = 0;
await p.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort())); p.on('pageerror', (e) => { bad++; console.log('page error', e.message); });
// (a colour is packed in eight bits a channel: a step or two either way)
const near = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 2);
const ok = (n, v, got) => { if (!v) bad++; console.log(v ? 'ok  ' : 'BAD ', n, v ? '' : JSON.stringify(got)); };
await p.goto(`${arg('base', 'http://127.0.0.1:5271')}/playground/services.html?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0&ui=0&hold=1&shop=tudu`, { timeout: 120000 });
await p.waitForFunction(() => window.__sv, null, { timeout: 120000 }); await p.evaluate(() => __sv.ready);
// the offsets as the game has them, and what the workshop tells the game
await p.evaluate(async () => { window.G = await import('/src/game/shared.ts'); window.hexOf = (await import('/src/services/paints.ts')).unpackHex; const h = __sv.play.host, t = h.trying, k = h.hold; window.tried = null; window.held = null; h.trying = (x) => { window.tried = x; t(x); }; h.hold = (x) => { window.held = x; k(x); }; });
const run = (n, dt = 0.05) => p.evaluate(([k, d]) => { for (let i = 0; i < k; i++) __sv.draw(1, d); }, [n, dt]), go = async (x) => { await p.evaluate((n) => __sv.go(n), x); await run(40); };
const now = () => p.evaluate(() => ({ busy: __sv.play.busy, open: __sv.play.panel.open, tried: window.tried, held: window.held }));
const bay = async () => { await p.evaluate(() => { __sv.snap[G.S.nVeh] = 1; __sv.hurt({ burnt: 0, paint: 0, finish: 0, dirt: 0.4 }); }); await go('On foot by the car, far from any'); await go('In the bay'); await run(20); return now(); };

let s = await bay(); ok('stopped in the bay, the panel opens', s.open && s.held === true, s);
await p.click('[data-job="paint"]'); await run(8); const look = () => p.evaluate(() => ({ tried: window.tried, hex: __sv.play.panel.hex, own: window.hexOf(__sv.drawn()), go: document.querySelector('.svc-act.main').disabled }));
let l = await look(); ok('Respray opens on the colour that is drawn, nothing tried on, nothing to spray yet', !l.tried && l.hex === l.own && l.go, l); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/paint-opens.jpg`, type: 'jpeg', quality: 90 });
await p.click('.svc-tin:nth-child(3)'); await run(8); l = await look(); ok('a tin picked is tried on and can be sprayed', !!l.tried && !l.go && near(l.hex, l.own), l); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/paint-picked.jpg`, type: 'jpeg', quality: 90 });
await p.click('.svc-act:not(.main)'); await run(8); s = await now(); ok('Back takes it off again', !s.tried && s.open, s); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/jobs.jpg`, type: 'jpeg', quality: 90 });

const gone = { 'cleared away': () => { __sv.snap[G.S.nVeh] = 0; }, 'blown up under them': () => __sv.hurt({ burnt: 1 }), 'the player out of it': () => { __sv.snap[G.S.mode] = 1; __sv.snap[G.VEH_OFF + G.V.flags] = 0; }, 'another model in its slot': () => { __sv.snap[G.VEH_OFF + G.V.model] += 1; }, 'moved off': () => { __sv.snap[G.VEH_OFF] += 30; } };
for (const during of [false, true]) for (const [n, f] of Object.entries(gone)) {
  s = await bay(); if (!s.open) { ok(`${n}: the panel opens first`, false, s); continue; } if (during) { await p.click('[data-job="wash"]'); await run(8); } const before = await p.evaluate(() => __sv.asked.length), m = await p.evaluate(() => __sv.snap[G.VEH_OFF + G.V.model]);
  await p.evaluate(`(${f})()`); await run(60); s = await now(); const asked = await p.evaluate(() => __sv.asked.length); ok(`${n}${during ? ', while it was being washed' : ''}: left, keys given back, nothing asked`, !s.busy && s.held === false && asked === before, { ...s, asked: asked - before });
  await p.evaluate((x) => { __sv.snap[G.VEH_OFF + G.V.model] = x; }, m);
}
const offer = () => p.evaluate(() => __sv.play.at); await p.evaluate(() => { __sv.snap[G.S.nVeh] = 1; __sv.hurt({ burnt: 0, fuel: 0.3 }); });
await go('At a pump'); ok('on the ground at a pump: offered', (await offer()) === 'pump', await offer()); await p.evaluate(() => { __sv.snap[G.VEH_OFF + 1] += 5; }); await run(20); ok('5 m over it, on the roof: not offered', (await offer()) === '', await offer());
console.log(bad ? `${bad} wrong` : 'all right'); await b.close(); process.exitCode = bad ? 1 : 0;
