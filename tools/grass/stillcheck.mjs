// An edit made while the camera stands still shows all the same: the grass worker is asked only when something has
// changed (GrassBlades.update), and the patches' map drawn again only when an outline has (turfMap.ts). Each edit made
// on a page standing still, its picture against that of a page given the same patches before it looks there; the wind
// stopped. Nothing of the game runs: the playground alone.
//   node tools/grass/stillcheck.mjs [OUTDIR] [--base=http://localhost:5173/] [--q=high]
import { writeFileSync, mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const out = process.argv[2]?.startsWith('--') ? null : process.argv[2], opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (out) mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser();
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 240000).unref();
const open = async () => { const p = await browser.newPage({ viewport: { width: 1000, height: 620 } }); p.on('pageerror', (e) => console.log(String(e)));
  await p.goto(`${opt('base', 'http://localhost:5173/')}playground/grass.html?ui=0&q=${opt('q', 'high')}`); await p.waitForFunction(() => window.__grass, null, { timeout: 60000 });
  await p.evaluate(async () => { await window.__grass.ready; const u = window.__grass.grass.o.shared.uGrass.value; Object.defineProperty(u, 'x', { get: () => 40, set: () => {} }); }); return p; };
// (a patch made anew from the first three: f(list) changes it)
const EDITS = {
  'as it begins': '(l) => l',
  'cut higher': '(l) => { l[0].rec.mow.height = 0.09; return l; }',
  'mown off': '(l) => { l[0].rec.mow.on = false; return l; }',
  'withered': '(l) => { l[0].rec.wither = { amount: 0.7, patchy: 0.3, size: 5 }; return l; }',
  'pattern': '(l) => { l[0].rec.mow.pattern = 2; l[0].rec.mow.strength = 1; return l; }',
  'edges natural': '(l) => { l[0].edge = [0, 0, 0, 0]; return l; }',
  'moved 12 m': '(l) => { l[0].ring = l[0].ring.map(([x, y]) => [x + 12, y + 6]); return l; }',
  'hidden': '(l) => { l[0].hidden = true; return l; }',
  'gone': '(l) => l.slice(1)',
  'back': '(l) => l',
};
const VIEWS = { corner: [[-38, 4, 2.2], [-28, 16, 0]], eye: [[0, 6, 1.7], [0, 40, 0]] };
const still = Object.fromEntries(await Promise.all(Object.keys(VIEWS).map(async (v) => [v, await open()])));
const first = await still.corner.evaluate(() => JSON.stringify(window.__grass.patches()));
const settle = (p) => p.evaluate(async () => { const g = window.__grass.grass, raf = () => new Promise(requestAnimationFrame); for (let quiet = 0; quiet < 45;) { await raf(); quiet = g.making || g.asking || g.fields.some((f) => f.dirty || f.pending) ? 0 : quiet + 1; } });
const diff = (p, a, b) => p.evaluate(async ([a, b]) => { const px = async (s) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; }; const x = await px(a), y = await px(b); let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > 12) n++; return (400 * n) / x.length; }, [a.toString('base64'), b.toString('base64')]);
let bad = 0;
const was = {};
for (const [v, [c, t]] of Object.entries(VIEWS)) { await still[v].evaluate(([c, t]) => window.__grass.look(c, t), [c, t]); await settle(still[v]); }
for (const [name, f] of Object.entries(EDITS)) {
  const p = await open();
  await p.evaluate(([l, f]) => { window.__grass.look([400, 400, 900], [400, 401, 0]); window.__grass.set(eval(f)(JSON.parse(l))); }, [first, f]);
  for (const [v, [c, t]] of Object.entries(VIEWS)) {
    await still[v].evaluate(([l, f]) => window.__grass.set(eval(f)(JSON.parse(l))), [first, f]);
    await p.evaluate(([c, t]) => window.__grass.look(c, t), [c, t]);
    await Promise.all([settle(still[v]), settle(p)]);
    // (the fields' middles as they are on the page standing still: where they were last drawn round depends on the way
    // the camera came, and their texels with it)
    const mid = await still[v].evaluate(() => window.__grass.grass.fields.map((f) => [f.fc.x, f.fc.z]));
    await p.evaluate((m) => { const g = window.__grass.grass; g.fields.forEach((f, i) => { if (Number.isFinite(m[i][0])) g.drawField(f, m[i][0], m[i][1], true); }); }, mid);
    await settle(p);
    const a = await still[v].screenshot(), b = await p.screenshot(), d = await diff(p, a, b), e = was[v] ? await diff(p, a, was[v]) : 0, ok = d < 0.6;
    if (!ok) bad++;
    was[v] = a;
    console.log(`${v.padEnd(7)} ${name.padEnd(14)} ${d.toFixed(2)}% of the pixels differ from a fresh page (the edit itself changed ${e.toFixed(1)}%) ${ok ? 'ok' : 'WRONG'}`);
    if (out) { writeFileSync(`${out}/${v}-${name.replaceAll(' ', '-')}-still.png`, a); writeFileSync(`${out}/${v}-${name.replaceAll(' ', '-')}-fresh.png`, b); }
  }
  await p.close();
}
await browser.close(); console.log(bad ? `${bad} WRONG` : 'every edit shows while standing still'); process.exit(bad ? 1 : 0);
