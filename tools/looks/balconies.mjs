// The balconies (Quality.balconies, src/render/balconies.ts): finds the balconies drawn round a place, picks the
// nearest few, and shoots each: from the street round its front half at eye level (12 m off), from under its slab
// looking up, standing on it (at its middle, looking along it and out), from 30 m, from 80 and 150 m, straight down from
// 25, 60 and 150 m and a 30 m oblique, into docs/screens/looks/balconies/<tag>/ (git-ignored). `--balc=` forces every
// building's balconies to a shape and rail (the planner's BalconyEdit: shape:wrap,rail:glass,...), so each style can
// be shot on its own.
//   node tools/looks/balconies.mjs [--base=http://127.0.0.1:5335/] [--q=ultra] [--tag=b1] [--at=8061,2652] [--n=2]
//     [--balc=shape:projecting,rail:balusters] [--views=street,below,on,mid,far,down,oblique] [--size=1600x900] [--qset=] [--time=]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5335/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '8061,2652').split(',').map(Number);
const N = Number(opt('n', 2));
const KINDS = opt('views', 'street,below,on,mid,far,down,oblique').split(',');
const outDir = join(ROOT, 'docs/screens/looks/balconies', opt('tag', 'b1'));
await mkdir(outDir, { recursive: true });

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/balcon|error|shader|program/i.test(m.text())) console.log('  console:', m.text().slice(0, 400)); });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  const balc = opt('balc', '');
  // (the dev server's reload channel answered by nothing: other sessions' edits would reload the page mid-run)
  await page.routeWebSocket(/./, () => {});
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}${balc ? `&balc=${balc}` : ''}${opt('time', '') ? `&time=${opt('time', '')}` : ''}${opt('carport', '') ? `&carport=${opt('carport', '')}` : ''}`);
  await waitForApp(page);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    window.__T = T;
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 60, 0, -89), [AX, AY]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(4000);
  // the balconies held round the place: each one's centre, radius, and its first slab (the wall's line and heading)
  const found = await page.evaluate(async ([ax, ay]) => {
    const B = window.__accra.balconies;
    if (!B) return null;
    // (the parts are held by the balconies' worker: src/workers/balcony.worker.ts, 17 floats a balcony)
    const f = await B.near(ax, ay, 250), out = [];
    for (let i = 0; i + 17 <= f.length; i += 17) {
      out.push({ x: f[i], y: f[i + 1], h: f[i + 2], r: f[i + 3], d: f[i + 4], wx: f[i + 5], wy: f[i + 6], head: f[i + 7], len: f[i + 8], dep: f[i + 9],
        counts: Array.from(f.subarray(i + 10, i + 17)) });
    }
    return { list: out, shown: B.shown, draws: B.draws };
  }, [AX, AY]);
  if (!found) throw new Error('no balconies renderer on the page (Quality.balconies 0?)');
  console.log(`${found.list.length} balconies within 250 m; shown ${JSON.stringify(found.shown)}, ${found.draws} draws`);
  const pick = found.list.sort((a, b) => a.d - b.d).filter((b, i, all) => all.findIndex((o) => Math.hypot(o.x - b.x, o.y - b.y) < 6) === i).slice(0, N);

  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, Math.max(0.4, v.z - g), (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - v.z, Math.max(dist, 0.01)) * 180) / Math.PI);
  }, v);
  const all = {};
  for (const [i, b] of pick.entries()) {
    // outward of the wall: to the right of its heading (sin, -cos); the slab's outer middle
    const ox = Math.sin(b.head), oy = -Math.cos(b.head), ux = Math.cos(b.head), uy = Math.sin(b.head);
    const sx = b.wx + ox * b.dep * 0.5, sy = b.wy + oy * b.dep * 0.5, top = b.h;
    const g = await page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [sx, sy]);
    console.log(`balcony ${i}: at ${b.x.toFixed(1)},${b.y.toFixed(1)}, slab ${top.toFixed(2)} m (${(top - g).toFixed(1)} up), ${b.len.toFixed(1)} x ${b.dep.toFixed(2)} m, parts ${b.counts.join('/')}`);
    const V = [];
    if (KINDS.includes('street')) for (const [k, a] of [-0.9, -0.45, 0, 0.45, 0.9].entries()) {
      const dx = ox * Math.cos(a) + ux * Math.sin(a), dy = oy * Math.cos(a) + uy * Math.sin(a);
      V.push({ id: `street${k}`, x: sx + dx * 12, y: sy + dy * 12, z: g + 1.7, tx: sx, ty: sy, tz: top + 0.5 });
    }
    if (KINDS.includes('below')) V.push({ id: 'below', x: sx + ox * 0.3, y: sy + oy * 0.3, z: Math.max(g + 1.0, top - 2.4), tx: sx + ox * 0.2 + ux * 0.6, ty: sy + oy * 0.2 + uy * 0.6, tz: top + 0.5 });
    if (KINDS.includes('on')) {
      V.push({ id: 'on-along', x: b.wx - ux * (b.len * 0.45) + ox * 0.5, y: b.wy - uy * (b.len * 0.45) + oy * 0.5, z: top + 1.6, tx: b.wx + ux * b.len, ty: b.wy + uy * b.len, tz: top + 0.6 });
      V.push({ id: 'on-out', x: b.wx + ox * 0.3, y: b.wy + oy * 0.3, z: top + 1.6, tx: sx + ox * 6, ty: sy + oy * 6, tz: top - 2 });
      V.push({ id: 'on-rail', x: sx + ox * 1.6 + ux * 0.8, y: sy + oy * 1.6 + uy * 0.8, z: top + 1.2, tx: sx, ty: sy, tz: top + 0.5 });
    }
    if (KINDS.includes('mid')) V.push({ id: 'mid30', x: sx + ox * 28, y: sy + oy * 28, z: top + 8, tx: sx, ty: sy, tz: top });
    if (KINDS.includes('far')) for (const r of [80, 150]) V.push({ id: `far${r}`, x: sx + ox * r, y: sy + oy * r, z: top + r * 0.3, tx: sx, ty: sy, tz: top });
    if (KINDS.includes('down')) for (const h of [25, 60, 150]) V.push({ id: `down${h}`, down: true, x: sx, y: sy, z: top + h });
    // (the fine parts' handover band: 70 m out, a little above, its middle also cut out at full size)
    if (KINDS.includes('band')) V.push({ id: 'band70', x: sx + ox * 70, y: sy + oy * 70, z: top + 4, tx: sx, ty: sy, tz: top + 0.5, crop: true });
    if (KINDS.includes('oblique')) V.push({ id: 'oblique30', x: sx + ox * 21 + ux * 8, y: sy + oy * 21 + uy * 8, z: top + 21, tx: sx, ty: sy, tz: top });
    for (const v of V) all[`b${i}-${v.id}`] = v;
    await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
    // (--fines=100,60: each view once a fine range, Quality.balconyFine switched live on the same page)
    const FINES = opt('fines', '') ? opt('fines', '').split(',').map(Number) : [null];
    for (const v of V) for (const fine of FINES) {
      if (fine !== null) await page.evaluate((m) => window.__accra.balconies.setFine(m), fine);
      await look(v);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1200);
      const s = await page.evaluate(() => { const a = window.__accra.balconies; return a ? `${a.shown.balconies}/${a.shown.parts}` : '-'; });
      const tag = `b${i}-${v.id}${fine !== null ? `-fine${fine}` : ''}`;
      await page.screenshot({ path: join(outDir, `${tag}.jpg`), type: 'jpeg', quality: 90 });
      if (v.crop) {
        const vp = page.viewportSize();
        await page.screenshot({ path: join(outDir, `${tag}-crop.png`), type: 'png', clip: { x: vp.width / 2 - 200, y: vp.height / 2 - 112, width: 400, height: 225 } });
      }
      console.log(`  ${tag}: balconies/parts ${s}`);
    }
  }
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
