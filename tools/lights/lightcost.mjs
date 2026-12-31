// What the placed lights cost on the playground (:5411), lights off / as plain points / with shapes and stops / with kept shadows /
// with every shadow drawn again each frame its cap allows, in turns, uncapped: node tools/lights/lightcost.mjs [presets] [views] [qset]
// `lamps` as a fourth: the lamp shed, every lamp against the plain lit face it stands in for (timed twice, `again`)
import { launchGpuBrowser } from '../lib.mjs';
const presets = (process.argv[2] ?? 'low,medium,high,ultra').split(','), views = (process.argv[3] ?? 'Compound,Kiosk').split(',');
const lamps = process.argv[5] === 'lamps';
const b = await launchGpuBrowser({ uncapped: true });
for (const q of presets) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto(`http://localhost:5411/playground/lights.html?fresh=1&hold=1&ui=0&dpr=1&person=0&q=${q}${lamps ? '&set=lamps' : ''}${process.argv[4] ? `&qset=${process.argv[4]}` : ''}`);
  await p.waitForFunction(() => window.__lights, null, { timeout: 60000 });
  await p.evaluate(() => __lights.ready);
  for (const v of views) console.log(q, v, JSON.stringify(await p.evaluate(async ([n, lamps]) => { __lights.view(n); __lights.draw(30); return __lights.cost({ rounds: lamps ? 9 : 5, frames: 20, lamps }).then((c) => (__lights.draw(3), { ...c, drawn: lamps ? __lights.lights.lamps?.drawn : undefined })); }, [v, lamps])));
  await p.close();
}
await b.close();
