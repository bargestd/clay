// From the terminal into a jet and away, with real keys, a picture at each stretch: node tools/airport/boardlook.mjs <out folder> [--q=high] [--hour=15] [--only=walk|fly]
import { launchGpuBrowser } from '../lib.mjs';
const S = process.argv[2], arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), hour = arg('hour', '15'), only = arg('only', '');
const b = await launchGpuBrowser(), errs = [];
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 500)); });
  await p.goto(`http://localhost:5431/playground/airport.html?hold=1&dpr=1&ui=0&q=${q}&hour=${hour}&place=airside`); await p.waitForFunction(() => window.__airport?.depart, null, { timeout: 60000 });
  const draw = (n) => p.evaluate((n) => { __airport.draw(n); }, n), shot = async (n) => { await draw(4); await p.screenshot({ path: `${S}/b-${q}-${hour}-${n}.png` }); }, at = () => p.evaluate(() => { const a = __airport, s = a.state, f = a.depart.fly, o = f.out; return `x ${s.x.toFixed(2)} y ${s.y.toFixed(2)} z ${s.z.toFixed(2)} in the jet ${a.depart.aboard} foot ${f.walking} outdoors ${a.depart.outside} ${(o[0] * 1.944).toFixed(0)} kt ${(o[3] * 3.281).toFixed(0)} ft pushed ${f.pushed} no "${f.no}" says "${document.querySelector('.cab-say')?.textContent}"`; });
  const calm = async () => { for (let i = 0; i < 200; i++) { await draw(1); if (!(await p.evaluate(() => __airport.depart.busy))) return; await p.waitForTimeout(100); } throw new Error('the picture never changed'); };
  // the gate, the bridge, the door
  await p.evaluate(() => { __airport.stand(-38.4, -50, 180); }); await shot('01-gate');
  const way = [[-38.4, -56], [-37.9, -84], [-34.2, -89.2], [-14.2, -101.3], [-12.2, -102.2], [-10.0, -102.2]]; await p.keyboard.down('w'); let i = 0;
  for (const [x, y] of way) { let left = 1e9, t = 0; while (left > 0.35 && t++ < 500) { left = await p.evaluate(([x, y]) => { const a = __airport, s = a.state; if (a.depart.aboard) return 0; s.yaw = (Math.atan2(x - s.x, y - s.y) * 57.29578 + 360) % 360; a.draw(6); return Math.hypot(x - s.x, y - s.y); }, [x, y]); } console.log('to', x, y, '|', await at()); if (i++ === 3 || i === 2) { await p.keyboard.up('w'); await shot(`0${i}-way`); await p.keyboard.down('w'); } }
  await p.keyboard.up('w'); await shot('05-in-the-door'); await p.evaluate(() => { const f = __airport.depart.fly; f.turn(Math.PI - f.foot[3], -f.foot[4]); }); await p.keyboard.down('w'); await draw(200); await p.keyboard.up('w'); console.log('forward |', await at()); await p.evaluate(() => { __airport.depart.fly.turn(0, -0.55); }); await shot('06-flight-deck');
  await p.keyboard.press('e'); await draw(2); await calm(); await draw(60); console.log('sat |', await at()); await shot('07-seat');
  if (only !== 'walk') {
    await p.evaluate(() => { __airport.depart.fly.view = 1; }); await draw(90); await shot('08-from-behind'); await p.evaluate(() => { __airport.depart.fly.turn(2.4, -0.1); }); await shot('09-from-the-front'); await p.evaluate(() => { const f = __airport.depart.fly; f.view = 4; f.next(); });
    await p.keyboard.down('s'); await draw(900); console.log('pushed 15 s |', await at()); await p.keyboard.down('d'); await draw(600); await p.keyboard.up('d'); await p.keyboard.up('s'); await draw(120); console.log('let go |', await at()); await shot('10-pushed'); await p.evaluate(() => { __airport.depart.fly.view = 1; }); await draw(60); await shot('11-pushed-outside');
    await p.keyboard.press('Enter'); await draw(1); await calm(); await p.evaluate(() => { __airport.depart.fly.view = 0; }); await p.waitForTimeout(300); await draw(30); console.log('runway |', await at()); await shot('12-runway'); await p.keyboard.down('w'); await draw(60 * 15); await p.keyboard.up('w'); console.log('15 s |', await at()); await shot('13-off'); await p.evaluate(() => { __airport.depart.fly.view = 1; }); await draw(60); await shot('14-off-outside');
    await p.keyboard.press('Escape'); await draw(1); await calm(); await p.waitForTimeout(300); await draw(30); console.log('left |', await at()); await shot('15-back');
    await p.evaluate(() => { const f = __airport.depart.fly; f.stand(0.1, 4.786, 2.32, 0, 0); f.turn(Math.PI / 2, 0); }); await p.keyboard.down('w'); await draw(260); await p.keyboard.up('w'); console.log('out of the door |', await at()); await shot('16-bridge');
  }
} catch (e) { console.log(e.message.slice(0, 500)); } finally { await b.close(); }
console.log(errs.length ? [...new Set(errs)].slice(0, 6).join('\n') : 'no errors');
