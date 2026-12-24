// A placed dumpster's switches (the trash in it, the trash round it, its flies, its roaches: src/editor/panels/waste.tsx),
// seen in the game: one skip on Nima's open ground, shot round under each setting, then a drum and a heap with theirs. Into
// docs/screens/looks/wasteswitch/<tag>/ (git-ignored); prints what each list draws.
//   node tools/looks/wasteswitch.mjs [--base=http://127.0.0.1:5371/] [--q=high] [--tag=s1] [--sets=all,empty,...]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = join(ROOT, 'docs/screens/looks/wasteswitch', opt('tag', 's1'));
await mkdir(out, { recursive: true });
const C = { x: 2876.4, y: -1360.8, head: -1.0123 };
const at = (f, r) => ({ x: C.x + Math.sin(C.head) * (9 + f) + Math.cos(C.head) * r, y: C.y + Math.cos(C.head) * (9 + f) - Math.sin(C.head) * r });
const OFF = { trash: false, litter: false, flies: false, roaches: false };
const SETS = {
  all: undefined, empty: { trash: false }, nolitter: { litter: false }, behind: { behind: true }, noflies: { flies: false }, noroaches: { roaches: false }, none: OFF,
  roachesonly: { trash: false, litter: false, flies: false },
};
// (f ahead of its front, r to its right, height, aimed at f, r, height)
const VIEWS = {
  front: [5.5, 0, 1.75, 0, 0, 0.8], left: [2.5, -5, 1.75, 0, 0, 0.8], right: [2.5, 5, 1.75, 0, 0, 0.8], back: [-5, 1, 1.75, 0, 0, 0.8],
  into: [2.6, 1.2, 3.4, 0, 0, 0.4], top: [0.1, 0, 7, 0, 0, 0], ground: [3.4, 0.4, 1.72, 1.4, 0, 0], far40: [40, 3, 4, 0, 0, 1], far120: [118, 10, 14, 0, 0, 1],
};
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/waste|shader|program|error/i.test(m.text())) console.log('  console:', m.text().slice(0, 400)); });
  await page.goto(`${opt('base', 'http://127.0.0.1:5371/')}?harness=1&q=${opt('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await waitForApp(page);
  const put = async (list) => { await page.evaluate(async (l) => { const d = await window.__accra.assets(); await d.set(l); }, list); };
  const look = (v) => page.evaluate((v) => { const A = window.__accra, g = A.groundAt(v.x, v.y), tg = A.groundAt(v.tx, v.ty), d = Math.hypot(v.tx - v.x, v.ty - v.y); A.look(v.x, v.y, v.h, (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, Math.max(-89, (Math.atan2(tg + v.th - g - v.h, d) * 180) / Math.PI)); }, v);
  const shot = async (name, [f, r, h, tf, tr, th]) => {
    const p = at(f, r), t = at(tf, tr);
    await look({ x: p.x, y: p.y, h, tx: t.x, ty: t.y, th });
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 90 });
  };
  const lists = () => page.evaluate(() => { const b = window.__accra.wasteBins, k = b.kept; return { levels: b.shown.join('/'), fill: k.count(15), drum: k.count(16), flies: k.count(17), heapFlies: k.count(18), litter: k.count(19), roaches: k.count(20), bin: k.count(21), binFlies: k.count(22), binLitter: k.count(23), buzz: !!b.swarm(window.__cam ?? { x: 0, y: 0, z: 0 }) }; });
  const P = (id, asset, r, waste) => ({ id, asset, ...at(0, r), dz: 0, turn: -C.head, scale: [1, 1, 1], ...(waste ? { waste } : {}) });
  await shot('warm', VIEWS.front);
  for (const s of opt('sets', Object.keys(SETS).join(',')).split(',')) {
    await put([P('skip', 'accra/waste/skip', 0, SETS[s])]);
    for (const v of s === 'all' || s === 'empty' || s === 'none' ? Object.keys(VIEWS) : ['front', 'back', 'into', 'ground']) {
      await shot(`${s}-${v}`, VIEWS[v]);
      if (v === 'front') console.log(s, JSON.stringify(await lists()));
    }
  }
  await put([P('d1', 'accra/waste/drum', -1), P('d0', 'accra/waste/drum', 0, { trash: false }), P('h1', 'accra/waste/heap', 3), P('h0', 'accra/waste/heap', 6, { flies: false })]);
  await shot('drums-into', [1.5, -0.5, 2.3, 0, -0.5, 0.6]);
  await shot('drums-mid', [26, -0.5, 4, 0, -0.5, 0.5]);
  await shot('heaps', [4, 4.5, 1.8, 0, 4.5, 0.2]);
  console.log('drums, heaps', JSON.stringify(await lists()));
} finally { await browser.close(); }
