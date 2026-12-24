// The city's own bins as a saved world.json has them, after a reload (src/render/wasteBins.ts setEdits as the world loads):
// the dumpster on Nima's open ground emptied, painted and moved, a home bin taken out, another given its litter and
// roaches. The page is handed the file with them in it (nothing is written). On High and Ultra, noon and night.
//   node tools/looks/binsreload.mjs [--base=http://127.0.0.1:5371/]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5371/';
const out = join(ROOT, 'docs/screens/looks/homebins/reload');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
let fail = 0, edits = null, keys = null;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; };
const open = async (q, with_, night) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => { console.error('  page error:', e.message); fail++; });
  if (with_) await page.route('**/edits/world.json*', async (r) => { const a = await r.fetch(), j = await a.json(); await r.fulfill({ response: a, json: { ...j, bins: with_ } }); });
  await page.goto(`${base}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${night ? '&night=1' : ''}`);
  await waitForApp(page);
  await page.evaluate(() => window.__accra.look(2868.8, -1356, 30, 0, -60)); await page.evaluate(() => window.__accra.idle(90000));
  return page;
};
const near = (page) => page.evaluate(() => window.__accra.wasteBins.within(2740, -1480, 3000, -1230));
const look = async (page, name, b, f, h) => {
  await page.evaluate(([b, f, h]) => { const A = window.__accra, x = b.x + Math.sin(b.head + 0.25) * f, y = b.y + Math.cos(b.head + 0.25) * f, g = A.groundAt(x, y); A.look(x, y, h, (Math.atan2(b.x - x, b.y - y) * 180) / Math.PI, (Math.atan2(b.z + 0.6 - g - h, f) * 180) / Math.PI); }, [b, f, h]);
  await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(/night/.test(name) ? 2500 : 700);
  await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 92 });
};
try {
  const key = (b) => `${b.type}:${b.x.toFixed(2)},${b.y.toFixed(2)}`;
  let p = await open('high'), all = await near(p), total = await p.evaluate(() => window.__accra.wasteBins.kept.total());
  const skip = all.find((b) => b.type === 42), homes = all.filter((b) => b.type === 41 && (b.variant & 7) === 0 && !(b.variant & 4096)).sort((a, b) => Math.hypot(a.x - 2868.8, a.y + 1356) - Math.hypot(b.x - 2868.8, b.y + 1356)), [, , , gone, lit] = homes;
  keys = [skip, gone, lit].map(key);
  edits = { [keys[0]]: { x: +(skip.x + 1).toFixed(2), y: skip.y, colour: '#24467a', waste: { trash: false } }, [keys[1]]: { hidden: true }, [keys[2]]: { waste: { litter: true, behind: false, roaches: true, flies: true } } };
  await look(p, 'high-before-gone', gone, 2.6, 1.75); await look(p, 'high-before-lit', lit, 2.6, 1.75);
  console.log(`High: ${total} kept about, edits ${JSON.stringify(edits)}`);
  await p.close();
  for (const q of ['high', 'ultra']) {
    p = await open(q, edits); all = await near(p);
    const of = keys.map((k) => all.find((b) => b.edit === k)), t = await p.evaluate(() => window.__accra.wasteBins.kept.total());
    check(of.every(Boolean), `${q}: after a reload each edit is on its own bin (${all.length} near, ${t} kept about)`);
    if (q === 'high') check(t === total - 1, `  one fewer drawn: ${total} -> ${t}`);
    const data = await p.evaluate(() => window.__accra.wasteBins.edits ?? null); check(JSON.stringify(data) === JSON.stringify(edits), '  as the file has them');
    await look(p, `${q}-skip`, skip, 8, 2.4); await look(p, `${q}-gone`, gone, 2.6, 1.75); await look(p, `${q}-lit`, lit, 2.6, 1.75);
    await p.close(); p = await open(q, edits, true);
    await look(p, `${q}-night-skip`, skip, 8, 2.4); await look(p, `${q}-night-lit`, lit, 2.6, 1.75);
    await p.close();
  }
} finally { await browser.close(); }
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
