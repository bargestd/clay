// Every jet at the terminal that can be boarded: in by its door, seated, off, back, and out again. node tools/airport/boardall.mjs <out>
import { launchGpuBrowser } from '../lib.mjs';
const out = process.argv[2], b = await launchGpuBrowser(); let bad = 0; const errs = [];
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.goto('http://localhost:5431/playground/airport.html?q=medium&ui=0&hold=1&hour=15&dpr=1&place=airside'); await p.waitForFunction(() => window.__airport?.depart, null, { timeout: 60000 });
  const st = await p.evaluate(() => __airport.depart.stands.map((s) => [s.x, s.y, s.docked])); console.log('stands', JSON.stringify(st));
  const draw = (n) => p.evaluate((n) => __airport.draw(n), n), calm = async () => { for (let i = 0; i < 200; i++) { await draw(1); if (!(await p.evaluate(() => __airport.depart.busy))) break; await p.waitForTimeout(50); } await p.waitForTimeout(300); await draw(20); };
  const say = () => p.evaluate(() => { const D = __airport.depart, f = D.fly, s = __airport.state; return { on: D.aboard, out: D.outside, foot: f.walking, at: [s.x, s.y, s.z].map((v) => +v.toFixed(2)), air: Math.round(f.out[__airport.OUT?.GROUND ?? 0] ?? 0), no: f.no }; });
  const ok = (n, v, s) => { if (!v) bad++; console.log(v ? 'ok  ' : 'BAD ', n, JSON.stringify(s)); };
  for (let k = 0; k < st.length; k++) {
    // in by the real door, from just outside it, with the key held (the door is 4.8 m behind the nose, on the jet's left)
    await p.evaluate(([x, y]) => __airport.stand(x - 1.55, y - 4.8, 90, 0, 0, 66, -5.18), st[k]); await draw(2); await p.screenshot({ path: `${out}/j${k}-door.png` });
    await p.keyboard.down('w'); await draw(45); await p.keyboard.up('w'); await draw(5); let s = await say(); ok(`jet ${k}: through the door`, s.on && s.foot, s); if (!s.on) continue;
    await p.keyboard.press('e'); await calm(); s = await say(); ok(`jet ${k}: seated, outdoors`, s.out && !s.foot, s); await p.evaluate(() => { __airport.depart.fly.view = 1; }); await draw(40); await p.screenshot({ path: `${out}/j${k}-stand.png` });
    await p.keyboard.press('Enter'); await calm(); await p.keyboard.down('w'); await draw(60 * 15); await p.keyboard.up('w'); ok(`jet ${k}: flying`, await p.evaluate(() => !__airport.depart.fly.still), await say()); await p.screenshot({ path: `${out}/j${k}-air.png` });
    await p.keyboard.press('Escape'); await calm(); s = await say(); ok(`jet ${k}: back at its stand`, s.on && s.foot && !s.out, s);
    await p.evaluate(() => { const f = __airport.depart.fly; f.stand(0.5, 4.8, 2.32, Math.PI / 2, 0); }); await draw(2); await p.keyboard.down('w'); await draw(50); await p.keyboard.up('w'); await draw(3); s = await say(); ok(`jet ${k}: out of the door`, !s.on, s); await p.screenshot({ path: `${out}/j${k}-left.png` });
  }
} catch (e) { bad++; console.log(e.message.slice(0, 500)); } finally { await b.close(); }
console.log(errs.length ? [...new Set(errs)].slice(0, 6).join('\n') : 'no errors', bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0);
