// The core's list on its playground page (playground/core.html): 40 moments of a walk down a made-up street, each drawn with everything and with what the list leaves out (the two must be the
// same picture), with something left out in each, things that move, sway, hang in groups and come in copies among them; and a thing that waits to be drawn, behind the camera, drawn all the same.
//   node tools/core/pagecheck.mjs [--base=http://127.0.0.1:5271/]
import { launchGpuBrowser } from '../lib.mjs';
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5271/', b = await launchGpuBrowser(), bad = [];
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 600 } }); p.on('pageerror', (e) => bad.push(`page error: ${e.message.slice(0, 300)}`));
  await p.goto(`${base}playground/core.html?hold=1&ui=0`); await p.waitForFunction(() => window.__core); await p.evaluate(() => window.__core.ready);
  const r = await p.evaluate(() => window.__core.prove(40)), hid = await p.evaluate(async () => { let m = 0; for (let i = 0; i < 120; i++) { window.__core.draw(0.05); await new Promise((f) => setTimeout(f, 5)); m = Math.max(m, window.__core.stats().walls.hidden); } return m; });
  // the sun's shadows: a walk twice over, frame by frame, turning slowly and fast
  for (const turn of [0.004, 0.05]) { const s = await p.evaluate((t) => window.__core.replay(40, t), turn); if (s.wrong) bad.push(`shadows, turning ${turn}: ${s.wrong} of ${s.frames} frames differ, up to ${s.most} pixels`); if (s.noShade < 8) bad.push(`shadows, turning ${turn}: only ${s.noShade} casters left out`); }
  const shown = await p.evaluate(() => window.__core.breaks()); if (shown < 3) bad.push(`the shadows' proof cannot fail: walls left out that shade what is seen showed in ${shown} of 12 views`);
  if (!await p.evaluate(() => window.__core.waits())) bad.push('a thing that waits to be drawn was left out');
  // the store of placed things: its lists hold some that only cast, and leave most out
  const c = await p.evaluate(() => window.__core.stats().posts); if (!(c.seen > 0 && c.in > c.seen && c.in < c.placed)) bad.push(`the store: ${c.placed} placed, ${c.in} in the lists, ${c.seen} of them in the picture`);
  if (r.wrong) bad.push(`${r.wrong} of ${r.views} views differ, up to ${r.most} pixels`);
  if (r.out < 20) bad.push(`only ${r.out} things left out a view: the list does nothing`); if (hid < 5) bad.push(`never more than ${hid} boxes behind walls: the walls hide nothing`);
  console.log(`${r.views} views, ${r.out} things left out in each, up to ${hid} boxes behind walls; the store: ${c.placed} placed, ${c.in} in the lists, ${c.seen} in the picture, chosen in ${c.us.toFixed(0)} us`);
} finally { await b.close(); }
for (const x of bad) console.log(`FAIL ${x}`); if (!bad.length) console.log('ok'); process.exit(bad.length ? 1 : 0);
