// The jet flown in its playground with real keys, a picture at each step: node tools/airport/flylook.mjs <out folder> [--q=high] [--hour=15] [--only=up|down]
import { launchGpuBrowser } from '../lib.mjs';
const S = process.argv[2], arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), hour = arg('hour', '15'), only = arg('only', '');
const b = await launchGpuBrowser(); const errs = [];
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.goto(`http://localhost:5431/playground/plane.html?hold=1&dpr=1&q=${q}&hour=${hour}`); await p.waitForFunction(() => window.__plane); await p.evaluate(() => __plane.ready);
  const run = (s) => p.evaluate((s) => { for (let i = 0; i < Math.round(s * 20); i++) { __plane.fly.step(1 / 20, __plane.camera); } const o = __plane.fly.out, O = __plane.OUT; return `${(o[O.SPEED] * 1.944).toFixed(0)} kt, ${o[O.GROUND].toFixed(0)} m, pitch ${(o[O.PITCH] * 57.3).toFixed(1)}, bank ${(o[O.BANK] * 57.3).toFixed(0)}, phase ${o[O.PHASE]}, along ${o[O.ALONG].toFixed(0)} across ${o[O.ACROSS].toFixed(0)}`; }, s);
  const shot = async (n, v) => { await p.evaluate((v) => { if (v !== undefined) __plane.fly.view = v; for (let i = 0; i < 6; i++) __plane.draw(1); }, v); await p.screenshot({ path: `${S}/f-${q}-${hour}-${n}.png` }); };
  if (only !== 'down') {
    await p.keyboard.press('Enter'); await shot('01-stand', 1); await shot('02-seat', 0); await p.keyboard.down('w'); console.log('2.5 s ', await run(2.5)); console.log('8 s   ', await run(5.5)); await shot('03-run', 1); console.log('13 s  ', await run(5)); await shot('04-lift', 1); await shot('05-beside', 3);
    await p.keyboard.up('w'); console.log('18 s  ', await run(4)); await p.keyboard.press('g'); console.log('24 s  ', await run(6)); await shot('06-climb', 0); await p.keyboard.down('ArrowRight'); console.log('turn  ', await run(4)); await shot('07-turn', 1); await shot('08-wing', 2); await p.keyboard.up('ArrowRight'); console.log('level ', await run(6)); await shot('09-level', 1); await shot('10-tower', 4);
  }
  if (only !== 'up') {
    await p.evaluate(() => { __plane.takeOff('approach'); __plane.fly.view = 0; }); await run(0.1); await shot('11-slope', 0); await p.keyboard.down('w'); await run(0.05); await p.keyboard.up('w');
    for (let i = 0; i < 46; i++) { await p.evaluate(() => { const f = __plane.fly, o = f.out, O = __plane.OUT; f.thrust = o[O.GROUND] < 8 ? 0 : Math.max(0, Math.min(1, 0.4 + (68 - o[O.SPEED]) * 0.08)); }); await run(1.5); const g = await p.evaluate(() => __plane.fly.out[3]); if (i === 20) await shot('12-nearer', 0); if (g < 7) break; }
    console.log('flare ', await run(0.3)); await shot('13-flare', 1); await p.evaluate(() => { __plane.fly.thrust = 0; }); console.log('down  ', await run(4), 'sink', await p.evaluate(() => __plane.fly.out[28].toFixed(2))); await shot('14-down', 1); await p.keyboard.down('s'); console.log('brakes', await run(14)); await p.keyboard.up('s'); await shot('15-stopped', 1);
  }
} catch (e) { console.log(e.message.slice(0, 400)); } finally { await b.close(); }
console.log(errs.length ? [...new Set(errs)].slice(0, 6).join('\n') : 'no errors');
