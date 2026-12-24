// The home bins (the 240 L wheelies) with their trash, seen in the game: one placed on Nima's open ground and shot round
// under each setting of its switches, a row in the five paints, then the city's own there: as they stand, with the trash
// put round one, one taken out, one moved (src/editor/modules/cityBins.tsx's edits, handed to the renderer as the editor
// hands them). Into docs/screens/looks/homebins/<tag>/ (git-ignored).
//   node tools/looks/homebins.mjs [--base=http://127.0.0.1:5371/] [--q=high] [--tag=h1] [--only=placed,row,city] [--clock=12]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = join(ROOT, 'docs/screens/looks/homebins', opt('tag', 'h1')), only = opt('only', 'placed,row,city').split(',');
await mkdir(out, { recursive: true });
const C = { x: 2876.4, y: -1360.8, head: -1.0123 };
const from = (c, f, r) => ({ x: c.x + Math.sin(c.head) * f + Math.cos(c.head) * r, y: c.y + Math.cos(c.head) * f - Math.sin(c.head) * r });
const SPOT = { ...from(C, 9, 0), head: C.head };
const OFF = { trash: false, litter: false, flies: false, roaches: false };
const SETS = { full: undefined, shut: OFF, nolitter: { litter: false }, behind: { behind: true }, shutlitter: { trash: false } };
// (f ahead of its front, r to its right, height, aimed at f, r, height)
const VIEWS = {
  front: [2.3, 0, 1.7, 0, 0, 0.75], fleft: [1.6, -1.6, 1.7, 0, 0, 0.75], left: [0, -2.3, 1.7, 0, 0, 0.75], right: [0, 2.3, 1.7, 0, 0, 0.75], back: [-2.3, 0, 1.7, 0, 0, 0.75], bright: [-1.6, 1.6, 1.7, 0, 0, 0.75],
  into: [0.95, 0.35, 1.95, 0, 0, 1.12], under: [1.1, 0, 1.7, -0.1, 0, 1.25], top: [0.06, 0, 4, 0, 0, 0], ground: [2.1, 0.5, 1.75, 0.8, 0, 0], d8: [8, 1, 1.75, 0, 0, 0.6], d16: [16, 2, 2, 0, 0, 0.6], d30: [30, 3, 3, 0, 0, 0.6], d60: [60, 6, 8, 0, 0, 0.6],
};
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/waste|shader|program|error/i.test(m.text())) console.log('  console:', m.text().slice(0, 400)); });
  await page.goto(`${opt('base', 'http://127.0.0.1:5371/')}?harness=1&q=${opt('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0${opt('query', '')}`);
  await waitForApp(page);
  const put = (list) => page.evaluate(async (l) => { const d = await window.__accra.assets(); await d.set(l); }, list);
  const shot = async (name, c, [f, r, h, tf, tr, th]) => {
    const p = from(c, f, r), t = from(c, tf, tr);
    await page.evaluate((v) => { const A = window.__accra, g = A.groundAt(v.x, v.y), tg = v.tz ?? A.groundAt(v.tx, v.ty), d = Math.hypot(v.tx - v.x, v.ty - v.y); A.look(v.x, v.y, v.h, (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, Math.max(-89, (Math.atan2(tg + v.th - g - v.h, d) * 180) / Math.PI)); }, { x: p.x, y: p.y, h, tx: t.x, ty: t.y, th, tz: c.z });
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 92 });
  };
  const lists = () => page.evaluate(() => { const b = window.__accra.wasteBins, k = b.kept; return { levels: b.shown.join('/'), fill: k.count(21), flies: k.count(22), litter: k.count(23), roaches: k.count(20), skipLitter: k.count(19) }; });
  const P = (id, r, waste, colour) => ({ id, asset: 'accra/waste/wheelie-full', ...from(SPOT, 0, r), dz: 0, turn: -C.head, scale: [1, 1, 1], ...(waste ? { waste } : {}), ...(colour ? { colour } : {}) });
  await shot('warm', SPOT, VIEWS.front);
  if (only.includes('placed')) for (const s of Object.keys(SETS)) {
    await put([P('bin', 0, SETS[s])]);
    for (const v of s === 'full' || s === 'shut' ? Object.keys(VIEWS) : ['front', 'back', 'ground']) { await shot(`${s}-${v}`, SPOT, VIEWS[v]); if (v === 'front') console.log(s, JSON.stringify(await lists())); }
  }
  if (only.includes('row')) {
    await put(['#1f5e3a', '#24467a', '#3a3c3e', '#8a1f1f', '#d8b02a'].map((c, i) => P(`r${i}`, (i - 2) * 1.1, i % 2 ? OFF : undefined, c)));
    await shot('row-front', SPOT, [4, 0, 1.8, 0, 0, 0.7]); await shot('row-back', SPOT, [-4, 0, 1.8, 0, 0, 0.7]); await shot('row-far', SPOT, [40, 3, 4, 0, 0, 0.6]); await shot('row-air', SPOT, [14, 0, 25, 0, 0, 0]);
  }
  await put([]);
  if (only.includes('city')) {
    const all = await page.evaluate(([x, y]) => window.__accra.wasteBins.within(x - 120, y - 120, x + 120, y + 120), [SPOT.x, SPOT.y]);
    const home = all.filter((b) => b.type === 41 && (b.variant & 7) === 0), full = home.filter((b) => !(b.variant & 4096));
    console.log(`the city's within 120 m: ${all.length}, home bins ${home.length}, full ${full.length}, with flies ${full.filter((b) => !(b.variant & 8192)).length}`);
    const near = full.sort((a, b) => Math.hypot(a.x - SPOT.x, a.y - SPOT.y) - Math.hypot(b.x - SPOT.x, b.y - SPOT.y)).slice(0, 6);
    for (const [i, b] of near.entries()) { const c = { x: b.x, y: b.y, z: b.z, head: b.head }; await shot(`city${i}-front`, c, [2.6, 0.7, 1.7, 0, 0, 0.75]); await shot(`city${i}-off`, c, [7, 2, 1.8, 0, 0, 0.6]); }
    const b = near[+opt('edit', '4')], c = { x: b.x, y: b.y, z: b.z, head: b.head }, key = `${b.type}:${b.x.toFixed(2)},${b.y.toFixed(2)}`;
    const edits = (e) => page.evaluate((e) => window.__accra.wasteBins.setEdits(e), e);
    await edits({ [key]: { waste: { litter: true, behind: false, roaches: true } } }); await shot('edit-litter', c, [2.6, 0.7, 1.7, 0, 0, 0.5]); console.log('litter', JSON.stringify(await lists()));
    await edits({ [key]: { hidden: true } }); await shot('edit-out', c, [2.6, 0.7, 1.7, 0, 0, 0.75]);
    const m = from(c, 1, 0.6); await edits({ [key]: { x: m.x, y: m.y, hd: 0, colour: '#8a1f1f' } }); await shot('edit-moved', c, [3.4, 0.7, 1.8, 0, 0, 0.6]);
    await edits(undefined); await shot('edit-back', c, [2.6, 0.7, 1.7, 0, 0, 0.75]);
  }
} finally { await browser.close(); }
